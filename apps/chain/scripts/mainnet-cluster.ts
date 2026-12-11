import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { genesisConfigHash } from '../src/genesis.ts'
import type { GenesisConfig } from '../src/types.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const profileDir = join(root, 'mainnet')
const genesisPath = join(profileDir, 'genesis.json')
const keyDir = join(profileDir, 'keys')
const dataRoot = join(profileDir, 'data')
const reset = process.argv.includes('--reset')

if (reset) {
  rmSync(dataRoot, { recursive: true, force: true })
  console.log('[mainnet:cluster] candidate data reset')
}

if (!existsSync(genesisPath) || reset) {
  const { execFileSync } = await import('node:child_process')
  execFileSync(process.execPath, ['--import', 'tsx', join(root, 'scripts', 'mainnet-genesis.ts')], { cwd: root, stdio: 'inherit' })
}

const genesis = JSON.parse(readFileSync(genesisPath, 'utf8')) as GenesisConfig
if (genesis.hash !== genesisConfigHash(genesis)) throw new Error('candidate genesis hash mismatch')

const keys = [1, 2, 3].map((index) => JSON.parse(readFileSync(join(keyDir, `val${index}.json`), 'utf8')) as { privateKey: string })
const token = process.env.AEN_MAINNET_P2P_TOKEN ?? 'aen-mainnet-candidate-p2p'
const rpcKey = process.env.AEN_MAINNET_RPC_KEY ?? 'aen-mainnet-candidate-rpc'
const governorKey = process.env.AEN_MAINNET_GOVERNOR_KEY ?? 'aen-mainnet-candidate-governor'

const nodes: Array<{ name: string; port: number; peers: string[]; key?: string }> = [
  { name: 'mc-val-alpha', port: 9201, peers: ['http://127.0.0.1:9202', 'http://127.0.0.1:9203', 'http://127.0.0.1:9204'], key: keys[0]!.privateKey },
  { name: 'mc-val-beta', port: 9202, peers: ['http://127.0.0.1:9201', 'http://127.0.0.1:9203', 'http://127.0.0.1:9204'], key: keys[1]!.privateKey },
  { name: 'mc-val-gamma', port: 9203, peers: ['http://127.0.0.1:9201', 'http://127.0.0.1:9202', 'http://127.0.0.1:9204'], key: keys[2]!.privateKey },
  { name: 'mc-observer-indexer', port: 9204, peers: ['http://127.0.0.1:9201', 'http://127.0.0.1:9202', 'http://127.0.0.1:9203'] },
]

const children = new Set<ChildProcess>()
let stopping = false

function launch(node: (typeof nodes)[number]): void {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/node.ts'], {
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
    console.log(`[mainnet:cluster] ${node.name} exited (${code})`)
    if (!stopping) setTimeout(() => launch(node), 1500)
  })
}

console.log('[mainnet:cluster] starting mainnet-candidate profile — TESTNET ONLY, NO FUNDS, NO TOKEN')
for (const node of nodes) launch(node)

function shutdown(): void {
  stopping = true
  for (const child of children) child.kill()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

console.log('[mainnet:cluster] rpc http://127.0.0.1:9201/rpc · observer http://127.0.0.1:9204/rpc')
