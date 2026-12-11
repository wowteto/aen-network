import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashObject } from '@aen/shared'
import { buildCandidate, verifyCandidate, verifySignedBlock } from '../src/consensus.ts'
import { generateValidatorKey, signHash, validatorIdFor } from '../src/crypto.ts'
import { genesisBlock, genesisConfigHash, quorumFor } from '../src/genesis.ts'
import { ChainState } from '../src/state.ts'
import type { ChainTx, GenesisConfig, NodeRecord, SignedBlock } from '../src/types.ts'

function makeGenesis(): { genesis: GenesisConfig; keys: ReturnType<typeof generateValidatorKey>[] } {
  const keys = [generateValidatorKey(), generateValidatorKey(), generateValidatorKey()]
  const nodes: NodeRecord[] = keys.map((key, index) => ({
    id: `nd_v${index}`,
    name: `Validator ${index}`,
    operator: `Operator ${index}`,
    level: 3,
    status: 'active',
    publicKey: key.publicKey,
    validatorId: key.validatorId,
    capabilities: ['consensus'],
    appliedAt: '2026-01-01T00:00:00.000Z',
    source: 'genesis',
  }))
  const genesis: GenesisConfig = {
    chainId: 'aen-test',
    protocol: 'AEN Notary Chain 1.0',
    createdAt: '2026-01-01T00:00:00.000Z',
    blockIntervalMs: 3000,
    checkpointEvery: 5,
    produceEmptyBlocks: false,
    nodes,
    hash: '',
  }
  genesis.hash = genesisConfigHash(genesis)
  return { genesis, keys }
}

function makeTx(id: string, payload: Record<string, unknown>): ChainTx {
  return {
    id,
    type: 'notary.event',
    entityType: 'order',
    entityId: 'ord_test',
    eventType: 'order.funded',
    payload,
    payloadHash: hashObject(payload),
    actorType: 'user',
    actorId: 'usr_test',
    createdAt: '2026-01-01T00:00:01.000Z',
  }
}

test('quorum is two-thirds rounded up', () => {
  assert.equal(quorumFor(3), 2)
  assert.equal(quorumFor(4), 3)
  assert.equal(quorumFor(6), 4)
  assert.equal(quorumFor(7), 5)
})

test('validator set builds from genesis nodes and signs a quorum block', () => {
  const { genesis, keys } = makeGenesis()
  const state = new ChainState(genesis)
  assert.equal(state.validators().length, 3)
  assert.equal(state.quorum(), 2)
  assert.equal(state.height, 0)

  const txs = [makeTx('tx_1', { amountMinor: 100 }), makeTx('tx_2', { amountMinor: 200 })]
  const proposer = state.validators()[0]!
  const candidate = buildCandidate(state, proposer, txs, '2026-01-01T00:00:02.000Z')
  assert.equal(verifyCandidate(candidate, state).ok, true)

  const signatures = [0, 1].map((index) => ({
    validatorId: keys[index]!.validatorId,
    signature: signHash(keys[index]!.privateKey, candidate.hash),
  }))
  const block: SignedBlock = { header: candidate.header, hash: candidate.hash, txs, signatures }
  assert.equal(verifySignedBlock(block, state).ok, true)

  state.applyBlock(block)
  assert.equal(state.height, 1)
  assert.equal(state.eventCount(), 2)
  const proof = state.proof('tx_1')
  assert.ok(proof)
  assert.equal(proof?.valid, true)
  assert.equal(proof?.root, candidate.header.merkleRoot)
})

test('tampering, under-quorum and duplicate signatures are rejected', () => {
  const { genesis, keys } = makeGenesis()
  const state = new ChainState(genesis)
  const proposer = state.validators()[0]!
  const candidate = buildCandidate(state, proposer, [makeTx('tx_1', { amountMinor: 100 })])

  const oneSignature: SignedBlock = {
    header: candidate.header,
    hash: candidate.hash,
    txs: candidate.txs,
    signatures: [{ validatorId: keys[0]!.validatorId, signature: signHash(keys[0]!.privateKey, candidate.hash) }],
  }
  assert.equal(verifySignedBlock(oneSignature, state).ok, false)

  const duplicate: SignedBlock = {
    ...oneSignature,
    signatures: [
      { validatorId: keys[0]!.validatorId, signature: signHash(keys[0]!.privateKey, candidate.hash) },
      { validatorId: keys[0]!.validatorId, signature: signHash(keys[0]!.privateKey, candidate.hash) },
    ],
  }
  assert.equal(verifySignedBlock(duplicate, state).ok, false)

  const tamperedTxs = [{ ...candidate.txs[0]!, payload: { amountMinor: 999 } }]
  const tampered: SignedBlock = {
    header: { ...candidate.header, merkleRoot: state.merkleRootFor(tamperedTxs) },
    hash: candidate.hash,
    txs: tamperedTxs,
    signatures: candidate.txs.length
      ? [0, 1].map((index) => ({
          validatorId: keys[index]!.validatorId,
          signature: signHash(keys[index]!.privateKey, candidate.hash),
        }))
      : [],
  }
  assert.equal(verifySignedBlock(tampered, state).ok, false)
})

test('a citizen node application becomes active on inclusion, validator stays applied', () => {
  const { genesis, keys } = makeGenesis()
  const state = new ChainState(genesis)
  const proposer = state.validators()[0]!

  const citizenTx: ChainTx = {
    id: 'tx_citizen',
    type: 'node.apply',
    payload: { nodeId: 'nd_citizen', name: 'Citizen', operator: 'Aiko', level: 1, capabilities: ['photos'] },
    payloadHash: '',
    createdAt: '2026-01-01T00:00:02.000Z',
  }
  citizenTx.payloadHash = hashObject(citizenTx.payload)

  const candidate = buildCandidate(state, proposer, [citizenTx])
  const block: SignedBlock = {
    header: candidate.header,
    hash: candidate.hash,
    txs: candidate.txs,
    signatures: [0, 1].map((index) => ({
      validatorId: keys[index]!.validatorId,
      signature: signHash(keys[index]!.privateKey, candidate.hash),
    })),
  }
  assert.equal(verifySignedBlock(block, state).ok, true)
  state.applyBlock(block)
  assert.equal(state.nodes.get('nd_citizen')?.status, 'active')
  assert.equal(state.validators().length, 3)

  const validatorKey = generateValidatorKey()
  const validatorTx: ChainTx = {
    id: 'tx_validator',
    type: 'node.apply',
    payload: {
      nodeId: 'nd_validator',
      name: 'New validator',
      operator: 'Community',
      level: 3,
      publicKey: validatorKey.publicKey,
      validatorId: validatorKey.validatorId,
      capabilities: ['consensus'],
    },
    payloadHash: '',
    createdAt: '2026-01-01T00:00:03.000Z',
  }
  validatorTx.payloadHash = hashObject(validatorTx.payload)
  const candidate2 = buildCandidate(state, proposer, [validatorTx])
  const block2: SignedBlock = {
    header: candidate2.header,
    hash: candidate2.hash,
    txs: candidate2.txs,
    signatures: [0, 1].map((index) => ({
      validatorId: keys[index]!.validatorId,
      signature: signHash(keys[index]!.privateKey, candidate2.hash),
    })),
  }
  assert.equal(verifySignedBlock(block2, state).ok, true)
  state.applyBlock(block2)
  assert.equal(state.nodes.get('nd_validator')?.status, 'applied')
  assert.equal(state.validators().length, 3)
})

test('genesis block is deterministic', () => {
  const { genesis } = makeGenesis()
  const first = genesisBlock(genesis)
  const second = genesisBlock(genesis)
  assert.equal(first.hash, second.hash)
  assert.equal(first.header.height, 0)
})
