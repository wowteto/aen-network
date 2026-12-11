import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { generateValidatorKey, validatorIdFor } from '../src/crypto.ts'
import { genesisConfigHash } from '../src/genesis.ts'
import type { GenesisConfig, NodeRecord } from '../src/types.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const keyDir = join(root, 'keys')
const genesisPath = join(root, 'genesis.json')
mkdirSync(keyDir, { recursive: true })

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
const createdAt = '2026-12-11T00:00:00.000Z'
const validators: NodeRecord[] = [
  {
    id: 'nd_validator_alpha',
    name: 'AEN Validator Alpha',
    operator: 'AEN Foundation',
    level: 3,
    status: 'active',
    publicKey: keys[0]!.publicKey,
    validatorId: keys[0]!.validatorId,
    capabilities: ['consensus', 'verify-delivery', 'arbitration-review'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_validator_beta',
    name: 'AEN Validator Beta',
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
    id: 'nd_validator_gamma',
    name: 'AEN Validator Gamma',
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
    id: 'nd_service_lumen',
    name: 'Lumen Storefront Runtime',
    operator: 'Lumen Studio',
    level: 2,
    status: 'active',
    capabilities: ['agent-runtime', 'subtask-orchestration', 'deliverables'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_citizen_osaka',
    name: 'Osaka Citizen Network',
    operator: 'Aiko Tanaka',
    level: 1,
    status: 'active',
    capabilities: ['human-verification', 'local-photos', 'data-feedback'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_infra_indexer',
    name: 'AEN Indexer & Explorer',
    operator: 'AEN Foundation',
    level: 4,
    status: 'active',
    capabilities: ['rpc', 'indexing', 'object-storage', 'explorer'],
    appliedAt: createdAt,
    source: 'genesis',
  },
  {
    id: 'nd_validator_candidate',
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
  chainId: 'aen-notary-1',
  protocol: 'AEN Notary Chain 1.0',
  createdAt,
  blockIntervalMs: 3000,
  checkpointEvery: 10,
  produceEmptyBlocks: true,
  nodes: validators,
  hash: '',
}
config.hash = genesisConfigHash(config)
writeFileSync(genesisPath, JSON.stringify(config, null, 2), 'utf8')
console.log(`[chain:genesis] wrote ${genesisPath}`)
console.log(`  validators=${keys.length} quorum=${Math.ceil((keys.length * 2) / 3)} nodes=${validators.length}`)
console.log(`  keys: ${keyDir}`)
