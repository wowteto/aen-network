import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serve } from '@hono/node-server'
import { hashObject, merkleProof, newId, verifyMerkleProof } from '@aen/shared'
import { BlockStore } from './store.ts'
import { ChainState } from './state.ts'
import { buildCandidate, verifyCandidate, verifySignedBlock, verifyTxs } from './consensus.ts'
import { loadGenesis, quorumFor, ZERO_HASH } from './genesis.ts'
import { publicKeyFromPrivate, signHash, validatorIdFor, verifyHash } from './crypto.ts'
import type { ChainTx, GenesisConfig, NodeLevel, SignedBlock, Validator, ValidatorSignature } from './types.ts'

export interface NodeConfig {
  port: number
  peers: string[]
  dataDir: string
  genesisPath?: string
  p2pToken: string
  rpcKey: string
  governorKey: string
  privateKey?: string
  name: string
}

function readConfig(): NodeConfig {
  const port = Number.parseInt(process.env.AEN_CHAIN_PORT ?? '9101', 10)
  const peers = (process.env.AEN_CHAIN_PEERS ?? '')
    .split(',')
    .map((peer) => peer.trim().replace(/\/$/, ''))
    .filter(Boolean)
  return {
    port,
    peers,
    dataDir: process.env.AEN_CHAIN_DATA ?? new URL('../data/node', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
    genesisPath: process.env.AEN_CHAIN_GENESIS,
    p2pToken: process.env.AEN_CHAIN_P2P_TOKEN ?? '',
    rpcKey: process.env.AEN_CHAIN_RPC_KEY ?? 'dev-chain-rpc-key',
    governorKey: process.env.AEN_CHAIN_GOVERNOR_KEY ?? 'dev-governor-key',
    privateKey: process.env.AEN_CHAIN_VALIDATOR_KEY,
    name: process.env.AEN_CHAIN_NODE_NAME ?? 'aen-node',
  }
}

interface PendingProposal {
  hash: string
  until: number
}

export class AenNode {
  readonly config: NodeConfig
  readonly genesis: GenesisConfig
  readonly state: ChainState
  readonly store: BlockStore
  readonly mempool = new Map<string, ChainTx>()
  readonly validator?: Validator
  private proposing = false
  private pending: PendingProposal | null = null
  private lastBlockAt = Date.now()
  private syncTimer?: NodeJS.Timeout
  private produceTimer?: NodeJS.Timeout
  private startedAt = Date.now()
  private server: { close: (callback?: () => void) => void } | null = null
  private readonly applyRate = new Map<string, number[]>()

  constructor(config: NodeConfig = readConfig()) {
    this.config = config
    this.genesis = loadGenesis(config.genesisPath)
    this.store = new BlockStore(config.dataDir)
    this.state = new ChainState(this.genesis)
    for (const block of this.store.load()) {
      if (block.header.height <= this.state.height) continue
      const check = verifySignedBlock(block, this.state)
      if (!check.ok) throw new Error(`Stored block ${block.header.height} invalid: ${check.reason}`)
      this.state.applyBlock(block)
    }
    this.validator = config.privateKey ? this.resolveValidator(config.privateKey) : undefined
    this.lastBlockAt = Date.now()
  }

  private resolveValidator(privateKey: string): Validator | undefined {
    const publicKey = publicKeyFromPrivate(privateKey)
    const id = validatorIdFor(publicKey)
    const active = this.state.validators().find((validator) => validator.id === id)
    return active
  }

  get validatorId(): string | null {
    if (!this.config.privateKey) return null
    return validatorIdFor(publicKeyFromPrivate(this.config.privateKey))
  }

  isValidator(): boolean {
    const id = this.validatorId
    return Boolean(id) && this.state.validators().some((validator) => validator.id === id)
  }

  private sign(hash: string): string | null {
    if (!this.config.privateKey) return null
    return signHash(this.config.privateKey, hash)
  }

  start(): void {
    if (this.server) return
    const app = this.createApp()
    this.server = serve({ fetch: app.fetch, port: this.config.port, hostname: '127.0.0.1' }, () => {
      console.log(
        `[chain:${this.config.name}] rpc=http://127.0.0.1:${this.config.port}/rpc height=${this.state.height} ` +
          `validators=${this.state.validators().length} quorum=${this.state.quorum()} localValidator=${this.isValidator()}`,
      )
    })
    this.produceTimer = setInterval(() => void this.produceLoop(), 1000)
    this.syncTimer = setInterval(() => void this.syncFromPeers(), 5000)
    this.startedAt = Date.now()
    setTimeout(() => void this.syncFromPeers(), 1200)
  }

  stop(): void {
    if (this.produceTimer) clearInterval(this.produceTimer)
    if (this.syncTimer) clearInterval(this.syncTimer)
    this.produceTimer = undefined
    this.syncTimer = undefined
    if (this.server) {
      this.server.close()
      this.server = null
    }
  }

  get running(): boolean {
    return Boolean(this.server)
  }

  private async produceLoop(): Promise<void> {
    if (!this.isValidator() || this.proposing) return
    if (this.lastBlockAt && Date.now() - this.lastBlockAt < this.genesis.blockIntervalMs) return
    if (this.mempool.size === 0 && !this.genesis.produceEmptyBlocks) return
    await this.proposeNow()
  }

  leaderForNextHeight(): Validator | undefined {
    const validators = this.state.validators()
    if (validators.length === 0) return undefined
    const headTime = new Date(this.state.head.header.timestamp).getTime()
    const elapsed = Math.max(0, Date.now() - headTime)
    const roundMs = Math.max(8000, this.genesis.blockIntervalMs * 3)
    const round = Math.floor(Math.max(0, elapsed - this.genesis.blockIntervalMs) / roundMs)
    return validators[(this.state.height + round) % validators.length]
  }

  async proposeNow(): Promise<{ ok: boolean; height?: number; reason?: string }> {
    const proposerId = this.validatorId
    if (!proposerId) return { ok: false, reason: 'this node has no validator key' }
    const proposer = this.state.validators().find((validator) => validator.id === proposerId)
    if (!proposer) return { ok: false, reason: 'this key is not an active validator' }
    const leader = this.leaderForNextHeight()
    if (!leader || leader.id !== proposerId) {
      return { ok: false, reason: `not the leader for height ${this.state.height + 1} (leader ${leader?.id ?? 'none'})` }
    }
    if (this.proposing) return { ok: false, reason: 'proposal already in progress' }

    this.proposing = true
    try {
      const txs = [...this.mempool.values()]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
        .slice(0, 200)
      const candidate = buildCandidate(this.state, proposer, txs)
      const ownSignature = this.sign(candidate.hash)
      if (!ownSignature) return { ok: false, reason: 'missing validator key' }
      const signatures: ValidatorSignature[] = [{ validatorId: proposerId, signature: ownSignature }]

      const responses = await Promise.allSettled(
        this.config.peers.map((peer) => this.peerPost(peer, '/p2p/propose', { candidate })),
      )
      for (const response of responses) {
        if (response.status !== 'fulfilled') continue
        const body = response.value as { validatorId?: string; signature?: string; error?: string }
        if (!body?.validatorId || !body.signature) continue
        const validator = this.state.validators().find((item) => item.id === body.validatorId)
        if (!validator) continue
        if (!verifyHash(validator.publicKey, candidate.hash, body.signature)) continue
        if (!signatures.some((sig) => sig.validatorId === body.validatorId)) {
          signatures.push({ validatorId: body.validatorId, signature: body.signature })
        }
      }

      if (signatures.length < this.state.quorum()) {
        return { ok: false, reason: `quorum not met ${signatures.length}/${this.state.quorum()}` }
      }
      const block: SignedBlock = {
        header: candidate.header,
        hash: candidate.hash,
        txs: candidate.txs,
        signatures,
      }
      const check = verifySignedBlock(block, this.state)
      if (!check.ok) return { ok: false, reason: check.reason }
      this.appendBlock(block)
      void this.broadcastBlock(block)
      return { ok: true, height: block.header.height }
    } finally {
      this.proposing = false
    }
  }

  private appendBlock(block: SignedBlock): void {
    this.state.applyBlock(block)
    this.store.append(block)
    for (const tx of block.txs) this.mempool.delete(tx.id)
    this.lastBlockAt = Date.now()
    this.pending = null
    console.log(
      `[chain:${this.config.name}] block ${block.header.height} · ${block.txs.length} tx · ${block.signatures.length} sig · ${block.hash.slice(0, 12)}`,
    )
  }

  async addTx(input: Partial<ChainTx> & { type: ChainTx['type']; payload: Record<string, unknown> }, fromPeer = false) {
    const id = input.id ?? newId('ctx')
    if (this.state.txLocation(id) || this.mempool.has(id)) {
      return { added: false, tx: this.mempool.get(id) ?? undefined, reason: 'duplicate' }
    }
    const tx: ChainTx = {
      id,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      payload: input.payload,
      payloadHash: hashObject(input.payload),
      actorType: input.actorType ?? null,
      actorId: input.actorId ?? null,
      submitter: input.submitter ?? null,
      createdAt: input.createdAt ?? new Date().toISOString(),
    }
    if (!verifyTxs([tx])) return { added: false, tx, reason: 'invalid transaction' }
    this.mempool.set(tx.id, tx)
    if (!fromPeer) void this.broadcastTx(tx)
    return { added: true, tx }
  }

  private async broadcastTx(tx: ChainTx): Promise<void> {
    await Promise.allSettled(
      this.config.peers.map((peer) => this.peerPost(peer, '/p2p/tx', { tx }, 1500)),
    )
  }

  private async broadcastBlock(block: SignedBlock): Promise<void> {
    await Promise.allSettled(
      this.config.peers.map((peer) => this.peerPost(peer, '/p2p/block', { block }, 2500)),
    )
  }

  async receiveBlock(block: SignedBlock, fromPeer = true): Promise<{ ok: boolean; reason: string }> {
    if (block.header.height <= this.state.height) return { ok: false, reason: 'already have block' }
    if (block.header.height > this.state.height + 1) {
      await this.syncFromPeers()
      if (block.header.height > this.state.height + 1) return { ok: false, reason: 'gap; syncing' }
    }
    const check = verifySignedBlock(block, this.state)
    if (!check.ok) return { ok: false, reason: check.reason }
    this.appendBlock(block)
    if (!fromPeer) void this.broadcastBlock(block)
    return { ok: true, reason: 'appended' }
  }

  async receiveProposal(candidate: {
    header: SignedBlock['header']
    hash: string
    txs: ChainTx[]
  }): Promise<{ validatorId: string; signature: string } | { error: string }> {
    const leader = this.leaderForNextHeight()
    if (!leader || candidate.header.proposer !== leader.id) {
      return { error: `not the leader for height ${this.state.height + 1}` }
    }
    if (this.pending && this.pending.until > Date.now() && this.pending.hash !== candidate.hash) {
      return { error: 'another proposal is locked for this height' }
    }
    const result = verifyCandidate(candidate, this.state)
    if (!result.ok) return { error: result.reason }
    this.pending = { hash: candidate.hash, until: Date.now() + 10_000 }
    if (!this.isValidator()) return { error: 'not an active validator' }
    const signature = this.sign(candidate.hash)
    if (!signature) return { error: 'missing validator key' }
    return { validatorId: this.validatorId!, signature }
  }

  async syncFromPeers(): Promise<void> {
    if (this.config.peers.length === 0) return
    for (const peer of this.config.peers) {
      try {
        const response = await this.peerGet(peer, `/p2p/blocks?from=${this.state.height + 1}&limit=100`)
        const blocks = (response as { blocks?: SignedBlock[] })?.blocks ?? []
        for (const block of blocks) {
          if (block.header.height !== this.state.height + 1) break
          const check = verifySignedBlock(block, this.state)
          if (!check.ok) {
            console.error(`[chain:${this.config.name}] sync rejected ${block.header.height}: ${check.reason}`)
            break
          }
          this.appendBlock(block)
        }
      } catch {
        // peer offline
      }
    }
  }

  private async peerPost(peer: string, path: string, body: unknown, timeoutMs = 2000): Promise<unknown> {
    const response = await fetch(`${peer}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(this.config.p2pToken ? { 'x-aen-p2p-token': this.config.p2pToken } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    return response.json()
  }

  private async peerGet(peer: string, path: string, timeoutMs = 3000): Promise<unknown> {
    const response = await fetch(`${peer}${path}`, {
      headers: this.config.p2pToken ? { 'x-aen-p2p-token': this.config.p2pToken } : {},
      signal: AbortSignal.timeout(timeoutMs),
    })
    return response.json()
  }

  peerStatuses() {
    return this.config.peers.map((url) => ({ url, online: false as boolean }))
  }

  async livePeerStatuses() {
    return (
      await Promise.all(
        this.config.peers.map(async (url) => {
          try {
            const status = (await this.peerGet(url, '/p2p/status', 1200)) as { height?: number; nodeId?: string }
            return { url, id: status.nodeId ?? null, height: status.height ?? null, online: true }
          } catch (error) {
            return { url, id: null, height: null, online: false, error: error instanceof Error ? error.message : 'offline' }
          }
        }),
      )
    )
  }

  private async applyNodeApplication(body: Record<string, unknown>) {
    const level = Number(body.level) as NodeLevel
    if (![1, 2, 3, 4].includes(level)) throw new Error('level must be 1–4')
    const name = String(body.name ?? '').trim()
    const operator = String(body.operator ?? '').trim()
    if (name.length < 3 || operator.length < 2) throw new Error('name and operator are required')
    const publicKey = typeof body.publicKey === 'string' ? body.publicKey : undefined
    if (level === 3 && !publicKey) throw new Error('validator nodes require an Ed25519 public key')
    if (publicKey) {
      const validatorId = validatorIdFor(publicKey)
      const existing = this.state.registry().find((node) => node.publicKey === publicKey)
      if (existing) throw new Error('public key already registered')
      if (this.state.validators().some((validator) => validator.id === validatorId)) {
        throw new Error('validator already active')
      }
    }
    const capabilities = Array.isArray(body.capabilities) ? body.capabilities.map(String).slice(0, 12) : []
    const bond = body.bond && typeof body.bond === 'object' ? (body.bond as Record<string, unknown>) : undefined
    if (bond) {
      if (!Number.isInteger(bond.amountMinor) || Number(bond.amountMinor) <= 0) throw new Error('bond amountMinor must be positive')
      if (!/^[A-Z]{3}$/.test(String(bond.currency ?? ''))) throw new Error('bond currency must be ISO-4217')
    }
    const nodeId = newId('nd', 14)
    const payload = {
      nodeId,
      name,
      operator,
      level,
      publicKey: publicKey ?? null,
      validatorId: publicKey ? validatorIdFor(publicKey) : null,
      capabilities,
      bond: bond
        ? {
            amountMinor: Number(bond.amountMinor),
            currency: String(bond.currency),
            referenceHash: typeof bond.referenceHash === 'string' ? bond.referenceHash : null,
            status: 'declared',
          }
        : null,
    }
    const result = await this.addTx({ type: 'node.apply', payload })
    return { nodeId, txId: result.tx?.id, status: level <= 2 ? 'active_on_next_block' : 'applied_pending_approval', node: payload }
  }

  private async approveNode(body: Record<string, unknown>) {
    const nodeId = String(body.nodeId ?? '')
    const status = String(body.status ?? '')
    if (!['active', 'suspended', 'rejected'].includes(status)) throw new Error('invalid status')
    const node = this.state.nodes.get(nodeId)
    if (!node) throw new Error('node not found in finalized registry')
    if (node.level === 3 && status === 'active' && !node.publicKey) throw new Error('validator node has no public key')
    const payload = { nodeId, status, notes: typeof body.notes === 'string' ? body.notes.slice(0, 500) : null }
    const result = await this.addTx({ type: 'node.approve', payload })
    const warning =
      node.level === 3 && status === 'active'
        ? 'Validator quorum expands on the next block; ensure the new validator node is online before adding several validators at once.'
        : undefined
    return { accepted: result.added, txId: result.tx?.id, warning }
  }

  private async setBond(body: Record<string, unknown>) {
    const nodeId = String(body.nodeId ?? '')
    const node = this.state.nodes.get(nodeId)
    if (!node) throw new Error('node not found')
    const bond = body.bond as Record<string, unknown> | undefined
    if (!bond) throw new Error('bond is required')
    if (!Number.isInteger(bond.amountMinor) || Number(bond.amountMinor) <= 0) throw new Error('invalid bond amount')
    if (!/^[A-Z]{3}$/.test(String(bond.currency ?? ''))) throw new Error('invalid bond currency')
    const payload = {
      nodeId,
      bond: {
        amountMinor: Number(bond.amountMinor),
        currency: String(bond.currency),
        referenceHash: typeof bond.referenceHash === 'string' ? bond.referenceHash : null,
        status: String(bond.status ?? 'declared'),
      },
    }
    return this.addTx({ type: 'node.bond', payload })
  }

  private createApp() {
    const app = new Hono()
    app.use('*', cors({ origin: '*', allowHeaders: ['content-type', 'x-aen-p2p-token', 'x-aen-rpc-key', 'x-aen-governor-key'] }))
    app.use('*', async (c, next) => {
      await next()
      c.header('X-Content-Type-Options', 'nosniff')
      c.header('Referrer-Policy', 'no-referrer')
    })

    const requireP2p = (c: any) => {
      if (!this.config.p2pToken) return true
      return c.req.header('x-aen-p2p-token') === this.config.p2pToken
    }
    const requireRpc = (c: any) => !this.config.rpcKey || c.req.header('x-aen-rpc-key') === this.config.rpcKey
    const requireGovernor = (c: any) => !this.config.governorKey || c.req.header('x-aen-governor-key') === this.config.governorKey

    app.get('/', (c) =>
      c.json({
        chain: 'AEN Notary Chain',
        mode: 'coinless-public-devnet',
        token: null,
        rpc: '/rpc',
        p2p: '/p2p',
        node: this.config.name,
        height: this.state.height,
        validators: this.state.validators().length,
      }),
    )

    app.get('/rpc/health', (c) => c.json({ ok: true, height: this.state.height, headHash: this.state.headHash, node: this.config.name }))
    app.get('/rpc/stats', (c) =>
      c.json({
        ...this.state.stats(this.mempool.size),
        node: this.config.name,
        role: this.isValidator() ? 'validator' : 'observer',
        validatorId: this.validatorId,
        leaderForNextHeight: this.leaderForNextHeight()?.id ?? null,
        peers: this.config.peers.length,
        uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      }),
    )
    app.get('/rpc/validators', (c) =>
      c.json({ items: this.state.validators(), quorum: this.state.quorum(), total: this.state.validators().length }),
    )
    app.get('/rpc/nodes', (c) =>
      c.json({
        items: this.state.registry(),
        counts: this.state.stats().nodeLevels,
        principle: 'Open participation. No mandatory staking. Optional fiat performance bond for high-risk roles.',
      }),
    )
    app.get('/rpc/checkpoints', (c) => c.json({ items: this.state.checkpoints() }))
    app.get('/rpc/blocks', (c) => {
      const limit = Number.parseInt(c.req.query('limit') ?? '20', 10) || 20
      const fromRaw = c.req.query('from')
      return c.json({ items: this.state.listBlocks(limit, fromRaw ? Number.parseInt(fromRaw, 10) : undefined) })
    })
    app.get('/rpc/blocks/:height', (c) => {
      const height = Number.parseInt(c.req.param('height'), 10)
      const block = this.state.getBlock(height)
      if (!block) return c.json({ error: { code: 'block_not_found', message: 'Block not found' } }, 404)
      return c.json(block)
    })
    app.get('/rpc/blocks/:height/raw', (c) => {
      const height = Number.parseInt(c.req.param('height'), 10)
      const block = this.state.getRawBlock(height)
      if (!block) return c.json({ error: { code: 'block_not_found', message: 'Block not found' } }, 404)
      return c.json(block)
    })
    app.get('/rpc/events', (c) =>
      c.json({
        items: this.state.listEvents({
          type: c.req.query('type') ?? undefined,
          entityId: c.req.query('entityId') ?? undefined,
          limit: Number.parseInt(c.req.query('limit') ?? '50', 10),
        }),
      }),
    )
    app.get('/rpc/events/:id', (c) => {
      const location = this.state.txLocation(c.req.param('id'))
      if (!location) return c.json({ error: { code: 'event_not_found', message: 'Event not found' } }, 404)
      return c.json(this.state.eventOf(location))
    })
    app.get('/rpc/proof/:eventId', (c) => {
      const proof = this.state.proof(c.req.param('eventId'))
      if (!proof) return c.json({ error: { code: 'event_not_found', message: 'Event not found' } }, 404)
      return c.json(proof)
    })
    app.post('/rpc/verify', async (c) => {
      const body = (await c.req.json().catch(() => ({}))) as Record<string, any>
      if (body.eventId) {
        const proof = this.state.proof(body.eventId)
        if (!proof) return c.json({ valid: false, reason: 'unknown event' })
        return c.json({ valid: proof.valid, reason: proof.valid ? 'proof verified against anchored root' : 'proof mismatch', proof })
      }
      if (body.leaf && body.proof && body.root) {
        const valid = verifyMerkleProof(String(body.leaf), body.proof, String(body.root))
        return c.json({ valid, reason: valid ? 'client proof verified' : 'client proof invalid' })
      }
      return c.json({ valid: false, reason: 'provide eventId or leaf+proof+root' }, 422)
    })

    app.post('/rpc/tx', async (c) => {
      if (!requireRpc(c)) return c.json({ error: { code: 'rpc_key_required', message: 'Invalid chain RPC key' } }, 401)
      const body = (await c.req.json().catch(() => null)) as Record<string, any> | null
      if (!body || typeof body !== 'object') return c.json({ error: { code: 'invalid_tx', message: 'Invalid transaction body' } }, 422)
      const result = await this.addTx({
        id: typeof body.id === 'string' ? body.id : undefined,
        type: 'notary.event',
        entityType: typeof body.entityType === 'string' ? body.entityType : 'event',
        entityId: typeof body.entityId === 'string' ? body.entityId : undefined,
        eventType: typeof body.eventType === 'string' ? body.eventType : 'chain.event',
        payload: body.payload && typeof body.payload === 'object' ? body.payload : {},
        actorType: typeof body.actorType === 'string' ? body.actorType : null,
        actorId: typeof body.actorId === 'string' ? body.actorId : null,
        submitter: typeof body.submitter === 'string' ? body.submitter : null,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      })
      return c.json({ accepted: result.added, txId: result.tx?.id, mempool: this.mempool.size, reason: result.reason ?? null }, result.added ? 202 : 200)
    })

    app.post('/rpc/nodes/apply', async (c) => {
      const ip = c.req.header('x-forwarded-for') ?? 'local'
      const bucket = this.applyRate.get(ip) ?? []
      const filtered = bucket.filter((time) => Date.now() - time < 3600_000)
      if (filtered.length >= 30) return c.json({ error: { code: 'rate_limited', message: 'Too many applications' } }, 429)
      filtered.push(Date.now())
      this.applyRate.set(ip, filtered)
      const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
      if (!body) return c.json({ error: { code: 'invalid_body', message: 'Invalid application' } }, 422)
      try {
        return c.json(await this.applyNodeApplication(body))
      } catch (error) {
        return c.json({ error: { code: 'invalid_application', message: error instanceof Error ? error.message : 'Invalid application' } }, 422)
      }
    })

    app.post('/rpc/nodes/:id/approve', async (c) => {
      if (!requireGovernor(c)) return c.json({ error: { code: 'governor_key_required', message: 'Governor key required' } }, 401)
      const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
      try {
        return c.json(await this.approveNode({ ...body, nodeId: c.req.param('id') }))
      } catch (error) {
        return c.json({ error: { code: 'invalid_approval', message: error instanceof Error ? error.message : 'Invalid approval' } }, 422)
      }
    })

    app.post('/rpc/nodes/:id/bond', async (c) => {
      if (!requireRpc(c)) return c.json({ error: { code: 'rpc_key_required', message: 'Invalid chain RPC key' } }, 401)
      const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
      try {
        return c.json(await this.setBond({ ...body, nodeId: c.req.param('id') }))
      } catch (error) {
        return c.json({ error: { code: 'invalid_bond', message: error instanceof Error ? error.message : 'Invalid bond' } }, 422)
      }
    })

    app.post('/rpc/admin/seal', async (c) => {
      if (!requireRpc(c)) return c.json({ error: { code: 'rpc_key_required', message: 'Invalid chain RPC key' } }, 401)
      if (!this.isValidator()) return c.json({ error: { code: 'not_validator', message: 'This node is not an active validator' } }, 409)
      const result = await this.proposeNow()
      return c.json(result, result.ok ? 202 : 409)
    })

    app.get('/rpc/peers', async (c) => c.json({ items: await this.livePeerStatuses() }))

    // ---- P2P ----
    app.get('/p2p/status', (c) => {
      if (!requireP2p(c)) return c.json({ error: { code: 'p2p_token_required', message: 'Invalid P2P token' } }, 401)
      return c.json({
        nodeId: this.config.name,
        height: this.state.height,
        headHash: this.state.headHash,
        validators: this.state.validators().length,
        role: this.isValidator() ? 'validator' : 'observer',
      })
    })
    app.get('/p2p/peers', (c) => {
      if (!requireP2p(c)) return c.json({ error: { code: 'p2p_token_required', message: 'Invalid P2P token' } }, 401)
      return c.json({ peers: this.config.peers })
    })
    app.get('/p2p/blocks', (c) => {
      if (!requireP2p(c)) return c.json({ error: { code: 'p2p_token_required', message: 'Invalid P2P token' } }, 401)
      const from = Number.parseInt(c.req.query('from') ?? '1', 10) || 1
      const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '100', 10) || 100, 200)
      const blocks = [this.state.genesisBlock, ...this.state.blocks]
        .filter((block) => block.header.height >= from)
        .slice(0, limit)
      return c.json({ blocks })
    })
    app.post('/p2p/tx', async (c) => {
      if (!requireP2p(c)) return c.json({ error: { code: 'p2p_token_required', message: 'Invalid P2P token' } }, 401)
      const body = (await c.req.json().catch(() => null)) as { tx?: ChainTx } | null
      if (!body?.tx) return c.json({ error: { code: 'invalid_tx', message: 'Missing tx' } }, 422)
      const tx = body.tx
      if (this.state.txLocation(tx.id) || this.mempool.has(tx.id)) return c.json({ accepted: true, duplicate: true })
      const result = await this.addTx({ ...tx, payload: tx.payload }, true)
      if (result.added) void this.broadcastTx(result.tx!)
      return c.json({ accepted: result.added, reason: result.reason ?? null })
    })
    app.post('/p2p/propose', async (c) => {
      if (!requireP2p(c)) return c.json({ error: { code: 'p2p_token_required', message: 'Invalid P2P token' } }, 401)
      const body = (await c.req.json().catch(() => null)) as { candidate?: { header: SignedBlock['header']; hash: string; txs: ChainTx[] } } | null
      if (!body?.candidate) return c.json({ error: { code: 'invalid_candidate', message: 'Missing candidate' } }, 422)
      return c.json(await this.receiveProposal(body.candidate))
    })
    app.post('/p2p/block', async (c) => {
      if (!requireP2p(c)) return c.json({ error: { code: 'p2p_token_required', message: 'Invalid P2P token' } }, 401)
      const body = (await c.req.json().catch(() => null)) as { block?: SignedBlock } | null
      if (!body?.block) return c.json({ error: { code: 'invalid_block', message: 'Missing block' } }, 422)
      return c.json(await this.receiveBlock(body.block, true))
    })

    app.notFound((c) => c.json({ error: { code: 'not_found', message: `No route ${c.req.path}` } }, 404))
    app.onError((error, c) => {
      console.error(`[chain:${this.config.name}]`, error)
      return c.json({ error: { code: 'internal_error', message: error.message } }, 500)
    })
    return app
  }
}

if (process.argv[1]?.includes('node.ts') || process.argv[1]?.endsWith('node.js')) {
  const node = new AenNode()
  node.start()
  const shutdown = () => {
    node.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
