import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { generateValidatorKey, validatorIdFor } from '../src/crypto.ts'
import { genesisConfigHash } from '../src/genesis.ts'
import type { GenesisConfig, NodeRecord } from '../src/types.ts'

/**
 * AEN Notary Mainnet Candidate genesis.
 * This is a candidate profile: no token, no funds, no custody, not publicly reachable.
 * It is isolated from the testnet used by the Work Engine sandbox.
 */
const root = fileURLToPath(new URL('..', import.meta.url))
const profileDir = join(root, 'mainnet')
const keyDir = join(profileDir, 'keys')
const genesisPath = join(profileDir, 'genesis.json')
const publicGenesisPath = join(root, 'deployments', 'mainnet-candidate', 'genesis.json')
mkdirSync(keyDir, { recursive: true })
mkdirSync(dirname(publicGenesisPath), { recursive: true })

function loadOrCreateKey(index: number) {
  const path = join(keyDir, `val${index}.json`)
  if (existsSync(path)) {
    const saved = JSON.parse(readFileSync(path, 'utf8')) as { validatorId: string; publicKey: string; privateKey: string }
    return { ...saved, validatorId: validatorIdFor(saved.publicKey) }
  }
  const generated = generateValidatorKey()
  writeFileSync(path, JSON.stringify(generated, null, 2), 'utf8')
  return generated
}

const keys = [loadOrCreateKey(1), loadOrCreateKey(2), loadOrCreateKey(3), loadOrCreateKey(4)]
const createdAt = new Date().toISOString()
const genesisNodes: NodeRecord[] = [
  {
    id: 'nd_mc_validator_alpha',
    name: 'AEN Mainnet Candidate Alpha',
    operator: 'AEN Foundation',
    level: 3,
    status: 'active',
    publicKey: keys[0]!.publicKey,
    validatorId: keys[0]!.validatorId,
    capabilities: ['consensus', 'verify-delivery', 'checkpoint-signing'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_mc_validator_beta',
    name: 'AEN Mainnet Candidate Beta',
    operator: 'OpenNotary Collective',
    level: 3,
    status: 'active',
    publicKey: keys[1]!.publicKey,
    validatorId: keys[1]!.validatorId,
    capabilities: ['consensus', 'verify-credentials'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_mc_validator_gamma',
    name: 'AEN Mainnet Candidate Gamma',
    operator: 'Independent Operator',
    level: 3,
    status: 'active',
    publicKey: keys[2]!.publicKey,
    validatorId: keys[2]!.validatorId,
    capabilities: ['consensus', 'indexing'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_mc_service_runtime',
    name: 'Mainnet Candidate Service Runtime',
    operator: 'AEN Foundation',
    level: 2,
    status: 'active',
    capabilities: ['agent-runtime', 'api', 'compute'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_mc_citizen_cell',
    name: 'Candidate Citizen Cell',
    operator: 'Community',
    level: 1,
    status: 'active',
    capabilities: ['human-verification', 'data-feedback'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_mc_infrastructure',
    name: 'Mainnet Candidate Indexer',
    operator: 'AEN Foundation',
    level: 4,
    status: 'active',
    capabilities: ['rpc', 'indexing', 'explorer', 'archive'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_mc_validator_candidate',
    name: 'OpenNotary Candidate 01',
    operator: 'Community Operator',
    level: 3,
    status: 'applied',
    publicKey: keys[3]!.publicKey,
    validatorId: keys[3]!.validatorId,
    capabilities: ['consensus', 'delivery-verification'],
    bond: { amountMinor: 50000, currency: 'USD', referenceHash: null, status: 'declared' },
    appliedAt: createdAt,
    source: 'genesis',
  },
]

const config: GenesisConfig = {
  chainId: 'aen-mainnet-candidate-1',
  protocol: 'AEN Notary Chain 1.0 (Mainnet Candidate)',
  createdAt,
  blockIntervalMs: 2000,
  checkpointEvery: 10,
  produceEmptyBlocks: true,
  nodes: genesisNodes,
  hash: '',
}
config.hash = genesisConfigHash(config)
writeFileSync(genesisPath, JSON.stringify(config, null, 2), 'utf8')
writeFileSync(
  publicGenesisPath,
  JSON.stringify(
    {
      ...config,
      status: 'candidate-testnet-only',
      funds: { custody: false, token: null, note: 'No funds, no token, no public mainnet claim.' },
    },
    null,
    2,
  ),
  'utf8',
)
console.log(`[mainnet:genesis] ${config.chainId} written`)
console.log(`  public genesis: ${publicGenesisPath}`)
console.log(`  validators=${keys.length - 1} active, quorum=${Math.ceil(((keys.length - 1) * 2) / 3)}`)
console.log(`  candidate key reserved for governance pipeline (not signing)`)
