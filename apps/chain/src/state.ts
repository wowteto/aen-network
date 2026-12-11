import { computeMerkleRoot, hashObject, merkleProof, verifyMerkleProof } from '@aen/shared'
import type { ChainStats, ChainTx, GenesisConfig, NodeRecord, SignedBlock, Validator } from './types.ts'
import { genesisBlock, initialValidators, quorumFor } from './genesis.ts'

export interface TxLocation {
  blockHeight: number
  index: number
  seq: number
  tx: ChainTx
}

export interface RegistryState {
  nodes: Map<string, NodeRecord>
}

export class ChainState {
  readonly genesis: GenesisConfig
  readonly genesisBlock: SignedBlock
  blocks: SignedBlock[] = []
  private locations: Map<string, TxLocation> = new Map()
  nodes: Map<string, NodeRecord> = new Map()
  private seq = 0
  readonly initialValidators: Validator[]

  constructor(genesis: GenesisConfig, storedBlocks: SignedBlock[] = []) {
    this.genesis = genesis
    this.genesisBlock = genesisBlock(genesis)
    this.initialValidators = initialValidators(genesis)
    for (const node of genesis.nodes) {
      this.nodes.set(node.id, { ...node, source: 'genesis' })
    }
    const stored = storedBlocks.filter((block) => block.header.height > 0)
    for (const block of stored) {
      if (block.header.prevHash !== this.headHash) throw new Error(`Stored chain broken at height ${block.header.height}`)
      if (block.header.height !== this.height + 1) throw new Error(`Stored chain gap at height ${block.header.height}`)
      this.applyBlock(block)
    }
  }

  get height(): number {
    return this.blocks.length === 0 ? 0 : this.blocks[this.blocks.length - 1]!.header.height
  }

  get headHash(): string {
    return this.blocks.length === 0 ? this.genesisBlock.hash : this.blocks[this.blocks.length - 1]!.hash
  }

  get head(): SignedBlock {
    return this.blocks.length === 0 ? this.genesisBlock : this.blocks[this.blocks.length - 1]!
  }

  validators(): Validator[] {
    const active = [...this.nodes.values()].filter(
      (node) => node.level === 3 && node.status === 'active' && node.publicKey && node.validatorId,
    )
    const validators: Validator[] = active.map((node) => ({
      id: node.validatorId!,
      nodeId: node.id,
      publicKey: node.publicKey!,
      name: node.name,
      source: node.source ?? 'registry',
    }))
    if (validators.length === 0) return this.initialValidators
    return validators.sort((a, b) => a.id.localeCompare(b.id))
  }

  quorum(): number {
    return quorumFor(this.validators().length)
  }

  applyBlock(block: SignedBlock): void {
    if (block.header.height === 0) return
    this.blocks.push(block)
    for (let index = 0; index < block.txs.length; index += 1) {
      const tx = block.txs[index]!
      this.seq += 1
      this.locations.set(tx.id, { blockHeight: block.header.height, index, seq: this.seq, tx })
      this.applyRegistryTx(tx)
    }
  }

  private applyRegistryTx(tx: ChainTx): void {
    if (tx.type === 'node.apply') {
      const payload = tx.payload as {
        nodeId: string
        name: string
        operator: string
        level: 1 | 2 | 3 | 4
        publicKey?: string
        validatorId?: string
        capabilities?: string[]
        bond?: NodeRecord['bond']
      }
      if (!payload.nodeId) return
      const status: NodeRecord['status'] = payload.level <= 2 ? 'active' : 'applied'
      this.nodes.set(payload.nodeId, {
        id: payload.nodeId,
        name: payload.name,
        operator: payload.operator,
        level: payload.level,
        status,
        publicKey: payload.publicKey,
        validatorId: payload.validatorId,
        capabilities: payload.capabilities ?? [],
        bond: payload.bond,
        appliedAt: tx.createdAt,
        source: 'registry',
      })
      return
    }
    if (tx.type === 'node.approve') {
      const payload = tx.payload as { nodeId: string; status: NodeRecord['status']; notes?: string }
      const node = this.nodes.get(payload.nodeId)
      if (!node) return
      node.status = payload.status
      node.notes = payload.notes
      node.approvedAt = tx.createdAt
      if (payload.status !== 'active') node.approvedAt = tx.createdAt
      return
    }
    if (tx.type === 'node.bond') {
      const payload = tx.payload as { nodeId: string; bond: NodeRecord['bond'] }
      const node = this.nodes.get(payload.nodeId)
      if (node && payload.bond) node.bond = payload.bond
    }
  }

  txLocation(id: string): TxLocation | undefined {
    return this.locations.get(id)
  }

  eventCount(): number {
    return [...this.locations.values()].filter((loc) => loc.tx.type === 'notary.event').length
  }

  stats(mempoolSize = 0): ChainStats {
    const levels: Record<string, number> = { citizen: 0, service: 0, validator: 0, infrastructure: 0 }
    for (const node of this.nodes.values()) {
      const key = node.level === 1 ? 'citizen' : node.level === 2 ? 'service' : node.level === 3 ? 'validator' : 'infrastructure'
      levels[key] = (levels[key] ?? 0) + 1
    }
    return {
      chain: 'AEN Notary Chain',
      mode: 'coinless-public-devnet',
      chainId: this.genesis.chainId,
      nativeToken: null,
      gasToken: 'none',
      gasSponsored: true,
      blocks: this.blocks.length + 1,
      height: this.height,
      headHash: this.headHash,
      anchoredEvents: this.eventCount(),
      pendingEvents: mempoolSize,
      validators: this.validators().length,
      quorum: this.quorum(),
      checkpointHeight: this.checkpointHeight(),
      nodeLevels: levels,
      note: 'No token, no mining, no gas coin. Validators sign blocks; relayers sponsor writes; fiat fees settle off-chain.',
    }
  }

  checkpointHeight(): number {
    const every = Math.max(1, this.genesis.checkpointEvery)
    return Math.floor(this.height / every) * every
  }

  checkpoints(): Array<Record<string, unknown>> {
    const every = Math.max(1, this.genesis.checkpointEvery)
    const checkpointBlocks = this.blocks.filter(
      (block) => block.header.height > 0 && block.header.height % every === 0,
    )
    const items = checkpointBlocks.map((block) => ({
      height: block.header.height,
      blockHash: block.hash,
      merkleRoot: block.header.merkleRoot,
      validatorSetHash: block.header.validatorSetHash,
      txCount: block.header.txCount,
      timestamp: block.header.timestamp,
      signatures: block.signatures.length,
      checkpointHash: hashObject({
        chainId: this.genesis.chainId,
        height: block.header.height,
        blockHash: block.hash,
        merkleRoot: block.header.merkleRoot,
        validatorSetHash: block.header.validatorSetHash,
      }),
    }))
    return items
  }

  proof(eventId: string) {
    const location = this.locations.get(eventId)
    if (!location) return null
    const block = this.blocks.find((item) => item.header.height === location.blockHeight)!
    const leaves = block.txs.map((tx) => tx.payloadHash)
    const proof = merkleProof(leaves, location.index)
    return {
      event: this.eventOf(location),
      anchored: true,
      blockHeight: location.blockHeight,
      blockHash: block.hash,
      root: block.header.merkleRoot,
      valid: verifyMerkleProof(proof.leaf, proof.proof, block.header.merkleRoot),
      proof: proof.proof,
      leaf: proof.leaf,
      index: location.index,
      total: leaves.length,
      signatures: block.signatures.length,
    }
  }

  eventOf(location: TxLocation) {
    const tx = location.tx
    return {
      id: tx.id,
      seq: location.seq,
      blockHeight: location.blockHeight,
      entityType: tx.entityType ?? 'chain',
      entityId: tx.entityId ?? tx.id,
      eventType: tx.eventType ?? tx.type,
      payloadHash: tx.payloadHash,
      payload: tx.payload,
      actorType: tx.actorType ?? null,
      actorId: tx.actorId ?? null,
      createdAt: tx.createdAt,
    }
  }

  listEvents(filter: { type?: string; entityId?: string; limit?: number } = {}) {
    const locations = [...this.locations.values()].sort((a, b) => b.seq - a.seq)
    const filtered = locations.filter((location) => {
      const tx = location.tx
      if (filter.type && tx.eventType !== filter.type) return false
      if (filter.entityId && tx.entityId !== filter.entityId) return false
      return true
    })
    return filtered.slice(0, Math.min(Math.max(filter.limit ?? 50, 1), 200)).map((location) => this.eventOf(location))
  }

  listBlocks(limit = 20, from?: number) {
    const blocks = [this.genesisBlock, ...this.blocks]
    const sliced = from !== undefined ? blocks.filter((b) => b.header.height >= from) : blocks
    return sliced.reverse().slice(0, Math.min(Math.max(limit, 1), 100)).map((block) => this.blockView(block))
  }

  blockView(block: SignedBlock) {
    return {
      height: block.header.height,
      hash: block.hash,
      prevHash: block.header.prevHash,
      merkleRoot: block.header.merkleRoot,
      eventCount: block.header.txCount,
      createdAt: block.header.timestamp,
      sealedBy: block.header.height === 0 ? 'genesis' : `quorum:${block.signatures.length}/${this.validators().length}`,
      proposer: block.header.proposer,
      validatorSetHash: block.header.validatorSetHash,
      signatures: block.signatures.map((sig) => sig.validatorId),
      txCount: block.header.txCount,
    }
  }

  getBlock(height: number) {
    if (height === 0) return { ...this.blockView(this.genesisBlock), events: [] }
    const block = this.blocks.find((item) => item.header.height === height)
    if (!block) return null
    return {
      ...this.blockView(block),
      events: block.txs.map((tx, index) => {
        const seq = this.locations.get(tx.id)?.seq ?? 0
        return {
          id: tx.id,
          seq,
          blockHeight: height,
          entityType: tx.entityType ?? 'chain',
          entityId: tx.entityId ?? tx.id,
          eventType: tx.eventType ?? tx.type,
          payloadHash: tx.payloadHash,
          payload: tx.payload,
          actorType: tx.actorType ?? null,
          actorId: tx.actorId ?? null,
          createdAt: tx.createdAt,
        }
      }),
    }
  }

  getRawBlock(height: number): SignedBlock | null {
    if (height === 0) return this.genesisBlock
    return this.blocks.find((item) => item.header.height === height) ?? null
  }

  registry(): NodeRecord[] {
    return [...this.nodes.values()].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
  }

  merkleRootFor(txs: ChainTx[]): string {
    return computeMerkleRoot(txs.map((tx) => tx.payloadHash))
  }
}
