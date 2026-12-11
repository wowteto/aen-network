import { hashObject } from '@aen/shared'
import { blockHashOf, verifyHash, validatorSetHash } from './crypto.ts'
import { quorumFor } from './genesis.ts'
import type { ChainState } from './state.ts'
import type { BlockHeader, ChainTx, SignedBlock, Validator } from './types.ts'

export interface Candidate {
  header: BlockHeader
  hash: string
  txs: ChainTx[]
}

export function buildCandidate(
  state: ChainState,
  proposer: Validator,
  txs: ChainTx[],
  timestamp = new Date().toISOString(),
): Candidate {
  const validators = state.validators()
  const header: BlockHeader = {
    chainId: state.genesis.chainId,
    height: state.height + 1,
    prevHash: state.headHash,
    merkleRoot: state.merkleRootFor(txs),
    txCount: txs.length,
    proposer: proposer.id,
    validatorSetHash: validatorSetHash(validators.map((validator) => validator.id)),
    timestamp,
  }
  return { header, hash: blockHashOf(header), txs }
}

export function verifyCandidate(candidate: Candidate, state: ChainState): { ok: boolean; reason: string } {
  if (candidate.header.chainId !== state.genesis.chainId) return { ok: false, reason: 'chain id mismatch' }
  if (candidate.header.height !== state.height + 1) return { ok: false, reason: 'height is not next' }
  if (candidate.header.prevHash !== state.headHash) return { ok: false, reason: 'prev hash mismatch' }
  const validators = state.validators()
  if (!validators.some((validator) => validator.id === candidate.header.proposer)) {
    return { ok: false, reason: 'proposer is not an active validator' }
  }
  if (candidate.header.validatorSetHash !== validatorSetHash(validators.map((validator) => validator.id))) {
    return { ok: false, reason: 'validator set hash mismatch' }
  }
  if (candidate.header.txCount !== candidate.txs.length) return { ok: false, reason: 'tx count mismatch' }
  if (candidate.header.merkleRoot !== state.merkleRootFor(candidate.txs)) {
    return { ok: false, reason: 'merkle root mismatch' }
  }
  if (!verifyTxs(candidate.txs)) return { ok: false, reason: 'invalid transaction payload' }
  if (candidate.hash !== hashObject({ ...candidate.header })) return { ok: false, reason: 'candidate hash mismatch' }
  return { ok: true, reason: 'candidate valid' }
}

export function verifyTxs(txs: ChainTx[]): boolean {
  const ids = new Set<string>()
  for (const tx of txs) {
    if (!tx.id || ids.has(tx.id)) return false
    ids.add(tx.id)
    if (!tx.payload || typeof tx.payload !== 'object') return false
    if (hashObject(tx.payload) !== tx.payloadHash) return false
    if (!['notary.event', 'node.apply', 'node.approve', 'node.bond'].includes(tx.type)) return false
  }
  return true
}

export function verifySignedBlock(block: SignedBlock, state: ChainState): { ok: boolean; reason: string } {
  if (block.header.height !== state.height + 1) return { ok: false, reason: 'block height is not next' }
  if (block.header.prevHash !== state.headHash) return { ok: false, reason: 'block prev hash mismatch' }
  if (block.hash !== hashObject({ ...block.header })) return { ok: false, reason: 'block hash mismatch' }
  const candidate: Candidate = { header: block.header, hash: block.hash, txs: block.txs }
  const candidateResult = verifyCandidate(candidate, state)
  if (!candidateResult.ok) return candidateResult

  const validators = state.validators()
  const byId = new Map(validators.map((validator) => [validator.id, validator]))
  const seen = new Set<string>()
  for (const signature of block.signatures) {
    if (seen.has(signature.validatorId)) return { ok: false, reason: 'duplicate validator signature' }
    seen.add(signature.validatorId)
    const validator = byId.get(signature.validatorId)
    if (!validator) return { ok: false, reason: `unknown validator ${signature.validatorId}` }
    if (!verifyHash(validator.publicKey, block.hash, signature.signature)) {
      return { ok: false, reason: `invalid signature from ${signature.validatorId}` }
    }
  }
  const quorum = quorumFor(validators.length)
  if (block.signatures.length < quorum) {
    return { ok: false, reason: `quorum not met: ${block.signatures.length}/${quorum}` }
  }
  return { ok: true, reason: 'block valid' }
}
