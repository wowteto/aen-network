import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateKeyPairSync } from 'node:crypto'
import { hashObject, sha256Hex } from '@aen/shared'
import { genesisConfigHash } from '@aen/chain/genesis'
import type { GenesisConfig, NodeRecord } from '@aen/chain/types'

export interface NodeAppConfig {
  nodeName: string
  level: 'observer' | 'validator'
  chainPort: number
  adminPort: number
  dataDir: string
  genesisPath: string
  validatorKeyPath: string | null
  peers: string[]
  p2pToken: string
  rpcKey: string
  governorKey: string
  autoStart: boolean
  openBrowser: boolean
  profile: 'local' | 'joined'
  noFundsNotice: string
}

export interface EnsuredProfile {
  config: NodeAppConfig
  genesis: GenesisConfig
  created: boolean
}

function validatorIdFor(publicKey: string): string {
  return `val_${sha256Hex(publicKey).slice(0, 16)}`
}

function generateValidatorKey(): { validatorId: string; publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  return {
    validatorId: validatorIdFor(pub),
    publicKey: pub,
    privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  }
}

export function configPath(dataDir: string): string {
  return join(dataDir, 'node-config.json')
}

export function loadConfig(dataDir: string, adminPort = 9310): NodeAppConfig {
  const path = configPath(dataDir)
  if (existsSync(path)) {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as NodeAppConfig
    return { ...parsed, dataDir, genesisPath: parsed.genesisPath || join(dataDir, 'genesis.json') }
  }
  return {
    nodeName: 'AEN Node',
    level: 'validator',
    chainPort: 9311,
    adminPort,
    dataDir,
    genesisPath: join(dataDir, 'genesis.json'),
    validatorKeyPath: join(dataDir, 'keys', 'validator.json'),
    peers: [],
    p2pToken: `app-${Math.random().toString(16).slice(2)}`,
    rpcKey: `app-rpc-${Math.random().toString(16).slice(2)}`,
    governorKey: `app-gov-${Math.random().toString(16).slice(2)}`,
    autoStart: true,
    openBrowser: true,
    profile: 'local',
    noFundsNotice: 'Local node app · no funds, no token, no public mainnet. This app only runs the coinless notary chain.',
  }
}

export function ensureLocalProfile(dataDir: string, config = loadConfig(dataDir)): EnsuredProfile {
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(join(dataDir, 'keys'), { recursive: true })
  const keyPath = config.validatorKeyPath ?? join(dataDir, 'keys', 'validator.json')
  let key: { validatorId: string; publicKey: string; privateKey: string }
  let created = false
  if (existsSync(keyPath)) {
    key = JSON.parse(readFileSync(keyPath, 'utf8')) as typeof key
  } else {
    key = generateValidatorKey()
    writeFileSync(keyPath, JSON.stringify(key, null, 2), 'utf8')
    created = true
  }
  const createdAt = existsSync(config.genesisPath)
    ? (JSON.parse(readFileSync(config.genesisPath, 'utf8')) as GenesisConfig).createdAt
    : new Date().toISOString()

  const nodes: NodeRecord[] = [
    {
      id: 'nd_app_validator',
      name: config.nodeName,
      operator: 'Local operator',
      level: 3,
      status: 'active',
      publicKey: key.publicKey,
      validatorId: key.validatorId,
      capabilities: ['consensus', 'local-rpc', 'explorer'],
      appliedAt: createdAt,
      source: 'genesis',
    },
    {
      id: 'nd_app_infra',
      name: 'Local indexer',
      operator: 'Local operator',
      level: 4,
      status: 'active',
      capabilities: ['rpc', 'indexing', 'storage'],
      appliedAt: createdAt,
      source: 'genesis',
    },
    {
      id: 'nd_app_citizen',
      name: 'Local citizen',
      operator: 'Local operator',
      level: 1,
      status: 'active',
      capabilities: ['human-verification'],
      appliedAt: createdAt,
      source: 'genesis',
    },
  ]

  let genesis: GenesisConfig
  if (existsSync(config.genesisPath)) {
    genesis = JSON.parse(readFileSync(config.genesisPath, 'utf8')) as GenesisConfig
  } else {
    genesis = {
      chainId: 'aen-local-node-1',
      protocol: 'AEN Notary Local Node 1.0',
      createdAt,
      blockIntervalMs: 3000,
      checkpointEvery: 10,
      produceEmptyBlocks: true,
      nodes,
      hash: '',
    }
    genesis.hash = genesisConfigHash(genesis)
    writeFileSync(config.genesisPath, JSON.stringify(genesis, null, 2), 'utf8')
    created = true
  }

  const nextConfig: NodeAppConfig = {
    ...config,
    validatorKeyPath: keyPath,
    genesisPath: config.genesisPath,
  }
  writeFileSync(configPath(dataDir), JSON.stringify(nextConfig, null, 2), 'utf8')
  return { config: nextConfig, genesis, created }
}

export function readValidatorKey(config: NodeAppConfig): { validatorId: string; publicKey: string; privateKey: string } | null {
  if (!config.validatorKeyPath || !existsSync(config.validatorKeyPath)) return null
  return JSON.parse(readFileSync(config.validatorKeyPath, 'utf8')) as { validatorId: string; publicKey: string; privateKey: string }
}

export function configHash(config: NodeAppConfig): string {
  return hashObject({ ...config, validatorKeyPath: config.validatorKeyPath ? '[local]' : null })
}
