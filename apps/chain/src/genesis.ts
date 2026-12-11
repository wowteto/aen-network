import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { computeMerkleRoot, hashObject } from '@aen/shared'
import { validatorSetHash } from './crypto.ts'
import type { GenesisConfig, SignedBlock } from './types.ts'

export const ZERO_HASH = '0'.repeat(64)

/** Resolve the default genesis without assuming CJS/ESM or a bundle layout. */
const moduleDir = (() => {
  try {
    const url = (import.meta as { url?: string }).url
    return url ? fileURLToPath(new URL('.', url)) : process.cwd()
  } catch {
    return process.cwd()
  }
})()
export const DEFAULT_GENESIS_PATH = process.env.AEN_CHAIN_GENESIS ?? join(moduleDir, '..', 'genesis.json')

export function loadGenesis(path = process.env.AEN_CHAIN_GENESIS ?? DEFAULT_GENESIS_PATH): GenesisConfig {
  if (!existsSync(path)) throw new Error(`Genesis not found at ${path}. Run npm -w @aen/chain run genesis first.`)
  const config = JSON.parse(readFileSync(path, 'utf8')) as GenesisConfig
  const expectedHash = genesisConfigHash(config)
  if (config.hash && config.hash !== expectedHash) throw new Error('Genesis hash mismatch')
  return config
}

export function genesisConfigHash(config: Omit<GenesisConfig, 'hash'> | GenesisConfig): string {
  return hashObject({
    chainId: config.chainId,
    protocol: config.protocol,
    createdAt: config.createdAt,
    blockIntervalMs: config.blockIntervalMs,
    checkpointEvery: config.checkpointEvery,
    produceEmptyBlocks: config.produceEmptyBlocks,
    nodes: config.nodes,
  })
}

export function initialValidators(config: GenesisConfig) {
  return config.nodes
    .filter((node) => node.level === 3 && node.status === 'active' && node.publicKey)
    .map((node) => ({
      id: node.validatorId!,
      nodeId: node.id,
      publicKey: node.publicKey!,
      name: node.name,
      source: node.source ?? ('genesis' as const),
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

export function genesisBlock(config: GenesisConfig): SignedBlock {
  const validators = initialValidators(config)
  const header = {
    chainId: config.chainId,
    height: 0,
    prevHash: ZERO_HASH,
    merkleRoot: computeMerkleRoot([]),
    txCount: 0,
    proposer: 'genesis',
    validatorSetHash: validatorSetHash(validators.map((v) => v.id)),
    timestamp: config.createdAt,
  }
  return { header, hash: hashObject(header), txs: [], signatures: [] }
}

export function quorumFor(validatorCount: number): number {
  return Math.ceil((validatorCount * 2) / 3)
}
