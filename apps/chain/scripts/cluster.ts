import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { genesisConfigHash } from '../src/genesis.ts'
import type { GenesisConfig } from '../src/types.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const genesisPath = join(root, 'genesis.json')
const keyDir = join(root, 'keys')
const dataRoot = join(root, 'data')
const reset = process.argv.includes('--reset')

if (reset) {
  rmSync(dataRoot, { recursive: true, force: true })
  console.log('[chain:cluster] data reset')
}

if (!existsSync(genesisPath) || reset) {
  // eslint-disable-next-line no-console
  console.log('[chain:cluster] generating genesis')
  const { execFileSync } = await import('node:child_process')
  execFileSync(process.execPath, ['--import', 'tsx', join(root, 'scripts', 'genesis.ts')], { cwd: root, stdio: 'inherit' })
}

const genesis = JSON.parse(readFileSync(genesisPath, 'utf8')) as GenesisConfig
if (genesis.hash !== genesisConfigHash(genesis)) throw new Error('genesis hash mismatch — run with --reset or regenerate')

const keys = [1, 2, 3].map((index) => JSON.parse(readFileSync(join(keyDir, `val${index}.json`), 'utf8')) as { privateKey: string })
const token = process.env.AEN_CHAIN_P2P_TOKEN ?? 'aen-devnet-p2p'
const rpcKey = process.env.AEN_CHAIN_RPC_KEY ?? 'aen-devnet-rpc'
const governorKey = process.env.AEN_CHAIN_GOVERNOR_KEY ?? 'aen-devnet-governor'

const nodes: Array<{ name: string; port: number; peers: string[]; key?: string }> = [
  { name: 'val-alpha', port: 9101, peers: ['http://127.0.0.1:9102', 'http://127.0.0.1:9103', 'http://127.0.0.1:9104'], key: keys[0]!.privateKey },
  { name: 'val-beta', port: 9102, peers: ['http://127.0.0.1:9101', 'http://127.0.0.1:9103', 'http://127.0.0.1:9104'], key: keys[1]!.privateKey },
  { name: 'val-gamma', port: 9103, peers: ['http://127.0.0.1:9101', 'http://127.0.0.1:9102', 'http://127.0.0.1:9104'], key: keys[2]!.privateKey },
  { name: 'observer-indexer', port: 9104, peers: ['http://127.0.0.1:9101', 'http://127.0.0.1:9102', 'http://127.0.0.1:9103'] },
]

const nodeArgs = ['--import', 'tsx', 'src/node.ts']
const children = new Set<ChildProcess>()
let stopping = false

function launch(node: (typeof nodes)[number]): void {
  const child = spawn(process.execPath, nodeArgs, {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      AEN_CHAIN_PORT: String(node.port),
      AEN_CHAIN_DATA: join(dataRoot, node.name),
      AEN_CHAIN_PEERS: node.peers.join(','),
      AEN_CHAIN_GENESIS: genesisPath,
      AEN_CHAIN_VALIDATOR_KEY: node.key,
      AEN_CHAIN_NODE_NAME: node.name,
      AEN_CHAIN_P2P_TOKEN: token,
      AEN_CHAIN_RPC_KEY: rpcKey,
      AEN_CHAIN_GOVERNOR_KEY: governorKey,
    },
  })
  children.add(child)
  child.on('exit', (code) => {
    children.delete(child)
    console.log(`[chain:cluster] ${node.name} exited (${code})`)
    if (!stopping) setTimeout(() => launch(node), 1200)
  })
}

for (const node of nodes) launch(node)

function shutdown(): void {
  stopping = true
  for (const child of children) child.kill()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

console.log(`[chain:cluster] rpc http://127.0.0.1:9101/rpc  ·  rpcKey=${rpcKey}  ·  governorKey=${governorKey}`)
