import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AenNode, type NodeConfig } from '@aen/chain/node'
import { genesisConfigHash } from '@aen/chain/genesis'
import { hashObject } from '@aen/shared'
import type { GenesisConfig } from '@aen/chain/types'
import { configPath, ensureLocalProfile, loadConfig, readValidatorKey, type NodeAppConfig } from './profile.ts'

const appDir = dirname(process.argv[1] ?? process.cwd())
const dataDir = process.env.AEN_NODE_DATA ?? join(appDir, 'data')
const adminPortOverride = Number.parseInt(process.env.AEN_NODE_ADMIN_PORT ?? '', 10)
const noOpen = process.env.AEN_NODE_NO_OPEN === '1'

const profile = ensureLocalProfile(dataDir)
let config: NodeAppConfig = {
  ...profile.config,
  adminPort: Number.isFinite(adminPortOverride) ? adminPortOverride : profile.config.adminPort,
}

function buildNode(c: NodeAppConfig): AenNode {
  const validatorKey = c.level === 'validator' ? readValidatorKey(c) : null
  const genesis = JSON.parse(readFileSync(c.genesisPath, 'utf8')) as GenesisConfig
  const nodeConfig: NodeConfig = {
    name: c.nodeName,
    port: c.chainPort,
    dataDir: join(c.dataDir, `chain-${genesis.hash.slice(0, 12)}`),
    peers: c.peers,
    genesisPath: c.genesisPath,
    p2pToken: c.p2pToken,
    rpcKey: c.rpcKey,
    governorKey: c.governorKey,
    privateKey: validatorKey?.privateKey,
  }
  return new AenNode(nodeConfig)
}

let node = buildNode(config)
const startedAt = Date.now()
let lastError: string | null = null

if (config.autoStart) {
  try {
    node.start()
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error)
  }
}

function webDir(): string | null {
  const candidates = [
    process.env.AEN_NODE_WEB_DIR,
    join(appDir, 'web'),
    join(appDir, '..', 'web'),
    join(process.cwd(), 'apps', 'node-app', 'web'),
  ].filter(Boolean) as string[]
  return candidates.find((candidate) => existsSync(join(candidate, 'index.html'))) ?? null
}

const app = new Hono()

app.use('*', async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('Cache-Control', 'no-store')
})

app.get('/api/health', (c) => c.json({ ok: true, running: node.running, height: node.state.height, node: config.nodeName }))

app.get('/api/overview', (c) => {
  const stats = node.state.stats(node.mempool.size)
  const activeValidators = node.state.validators()
  const currentKey = config.level === 'validator' ? readValidatorKey(config) : null
  const currentGenesis = JSON.parse(readFileSync(config.genesisPath, 'utf8')) as GenesisConfig
  return c.json({
    nodeName: config.nodeName,
    version: '5.1.0',
    running: node.running,
    role: node.isValidator() ? 'validator' : config.level === 'validator' ? 'observer (key inactive)' : 'observer',
    validatorId: node.validatorId,
    chainId: currentGenesis.chainId,
    genesisHash: currentGenesis.hash,
    profile: config.profile,
    stats,
    validators: activeValidators.map((validator) => ({
      id: validator.id,
      nodeId: validator.nodeId,
      name: validator.name,
    })),
    quorum: node.state.quorum(),
    mempool: node.mempool.size,
    peers: config.peers,
    rpcUrl: `http://127.0.0.1:${config.chainPort}/rpc`,
    adminUrl: `http://127.0.0.1:${config.adminPort}`,
    dataDir,
    configPath: configPath(dataDir),
    startedAt: new Date(startedAt).toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    noFunds: config.noFundsNotice,
    lastError,
    config: {
      chainPort: config.chainPort,
      adminPort: config.adminPort,
      level: config.level,
      autoStart: config.autoStart,
      genesisPath: config.genesisPath,
      validatorKey: currentKey ? `${currentKey.validatorId} (local, private key hidden)` : null,
      peers: config.peers,
    },
  })
})

app.post('/api/start', (c) => {
  try {
    if (!node.running) node.start()
    lastError = null
    return c.json({ ok: true, running: node.running })
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error)
    return c.json({ ok: false, error: lastError }, 500)
  }
})

app.post('/api/stop', (c) => {
  node.stop()
  return c.json({ ok: true, running: node.running })
})

app.post('/api/restart', (c) => {
  node.stop()
  try {
    node.start()
    lastError = null
    return c.json({ ok: true, running: node.running })
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error)
    return c.json({ ok: false, error: lastError }, 500)
  }
})

app.get('/api/network/package', (c) => {
  const currentGenesis = JSON.parse(readFileSync(config.genesisPath, 'utf8')) as GenesisConfig
  return c.json({
    packageVersion: 1,
    chainId: currentGenesis.chainId,
    genesis: currentGenesis,
    peers: config.peers,
    p2pToken: config.p2pToken,
    rpcKey: config.rpcKey,
    note: 'Share this package only with operators you trust. It contains public validator keys and local RPC keys, no private keys.',
  })
})

app.post('/api/network/join', async (c) => {
  try {
    const body = (await c.req.json()) as {
      name?: string
      genesis?: GenesisConfig | string
      peers?: string[]
      validatorKey?: { validatorId: string; publicKey: string; privateKey: string } | null
      p2pToken?: string
      rpcKey?: string
    }
    const genesis =
      typeof body.genesis === 'string'
        ? (JSON.parse(body.genesis) as GenesisConfig)
        : body.genesis
    if (!genesis || !Array.isArray(genesis.nodes)) throw new Error('genesis must contain a nodes array')
    const expected = genesisConfigHash(genesis)
    if (genesis.hash && genesis.hash !== expected) throw new Error('genesis hash mismatch')
    genesis.hash = expected
    const peers = (body.peers ?? []).map((peer) => peer.trim().replace(/\/$/, '')).filter(Boolean)
    for (const peer of peers) {
      if (!/^(http|https):\/\/[a-z0-9.-]+(:[0-9]+)?/.test(peer)) throw new Error(`invalid peer URL: ${peer}`)
    }
    const genesisPath = join(dataDir, `network-${genesis.hash.slice(0, 12)}-genesis.json`)
    writeFileSync(genesisPath, JSON.stringify(genesis, null, 2), 'utf8')
    let validatorKeyPath: string | null = null
    if (body.validatorKey) {
      const key = body.validatorKey
      if (!key.privateKey || !key.publicKey) throw new Error('validator key needs publicKey and privateKey')
      const keyPath = join(dataDir, `network-${genesis.hash.slice(0, 12)}-key.json`)
      writeFileSync(keyPath, JSON.stringify(key, null, 2), 'utf8')
      validatorKeyPath = keyPath
    }
    config = {
      ...config,
      nodeName: body.name?.trim() || config.nodeName,
      profile: 'joined',
      genesisPath,
      validatorKeyPath,
      level: validatorKeyPath ? 'validator' : 'observer',
      peers,
      p2pToken: body.p2pToken ?? config.p2pToken,
      rpcKey: body.rpcKey ?? config.rpcKey,
    }
    writeFileSync(configPath(dataDir), JSON.stringify(config, null, 2), 'utf8')
    node.stop()
    node = buildNode(config)
    node.start()
    lastError = null
    return c.json({ ok: true, chainId: genesis.chainId, role: node.isValidator() ? 'validator' : 'observer', peers: peers.length })
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error)
    return c.json({ ok: false, error: lastError }, 400)
  }
})

app.get('/api/blocks', (c) => (c.json({ items: node.state.listBlocks(Number.parseInt(c.req.query('limit') ?? '12', 10) || 12) })))
app.get('/api/blocks/:height', (c) => {
  const block = node.state.getBlock(Number.parseInt(c.req.param('height'), 10))
  return block ? c.json(block) : c.json({ error: { code: 'block_not_found', message: 'Block not found' } }, 404)
})
app.get('/api/events', (c) => c.json({ items: node.state.listEvents({ limit: Number.parseInt(c.req.query('limit') ?? '20', 10) || 20 }) }))
app.get('/api/validators', (c) => c.json({ items: node.state.validators(), quorum: node.state.quorum() }))
app.get('/api/nodes', (c) => c.json({ items: node.state.registry() }))
app.get('/api/checkpoints', (c) => c.json({ items: node.state.checkpoints() }))
app.get('/api/proof/:eventId', (c) => {
  const proof = node.state.proof(c.req.param('eventId'))
  return proof ? c.json(proof) : c.json({ error: { code: 'event_not_found', message: 'Event not found' } }, 404)
})

app.get('/', (c) => {
  const dir = webDir()
  if (!dir) return c.text('AEN Node web assets missing. Reinstall the app.', 500)
  return c.html(readFileSync(join(dir, 'index.html'), 'utf8'))
})
app.get('/styles.css', (c) => {
  const dir = webDir()
  if (!dir) return c.text('', 404)
  c.header('content-type', 'text/css; charset=utf-8')
  return c.body(readFileSync(join(dir, 'styles.css'), 'utf8'))
})
app.get('/app.js', (c) => {
  const dir = webDir()
  if (!dir) return c.text('', 404)
  c.header('content-type', 'text/javascript; charset=utf-8')
  return c.body(readFileSync(join(dir, 'app.js'), 'utf8'))
})

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404))

serve({ fetch: app.fetch, port: config.adminPort, hostname: '127.0.0.1' }, () => {
  console.log(`[node-app] http://127.0.0.1:${config.adminPort}`)
  console.log(`[node-app] chain rpc http://127.0.0.1:${config.chainPort}/rpc · role=${node.isValidator() ? 'validator' : 'observer'}`)
  console.log(`[node-app] data=${dataDir}`)
  if (!noOpen) openBrowser(`http://127.0.0.1:${config.adminPort}`)
})

function openBrowser(url: string): void {
  try {
    if (process.platform === 'win32') {
      execFile('cmd', ['/c', 'start', '', url], { windowsHide: true })
    } else if (process.platform === 'darwin') {
      execFile('open', [url])
    } else {
      execFile('xdg-open', [url])
    }
  } catch {
    // browser auto-open is best effort
  }
}

function shutdown(): void {
  node.stop()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
