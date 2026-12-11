import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import {
  computeMerkleRoot,
  evaluateAcceptance,
  feeFor,
  formatMoney,
  merkleProof,
  parseDecimalToMinor,
  sha256Hex,
  splitSettlement,
  assertOrderTransition,
  TransitionError,
  verifyMerkleProof,
  hashObject,
  canonicalJson,
} from '@aen/shared'

test('money: integer minor units, fees and splits are exact', () => {
  assert.equal(parseDecimalToMinor('19.99'), 1999)
  assert.equal(parseDecimalToMinor('0.5'), 50)
  assert.equal(feeFor(6000, 1000, 50), 600)
  assert.equal(feeFor(10, 1000, 50), 10) // fee is capped at gross, never negative net
  assert.deepEqual(splitSettlement(52000, 5200), { grossMinor: 52000, feeMinor: 5200, netMinor: 46800 })
  assert.equal(formatMoney(5400, 'USD').includes('54'), true)
  assert.throws(() => feeFor(1000, 6000), /fee bps/)
})

test('portable sha256 matches the platform implementation', () => {
  for (const value of ['', 'aen', '{"a":1}', 'x'.repeat(1000), '订单 ord_123']) {
    assert.equal(sha256Hex(value), createHash('sha256').update(value).digest('hex'))
  }
  assert.equal(
    sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
})

test('canonical hashing is order-independent and stable', () => {
  const a = hashObject({ b: 2, a: 1, nested: { y: true, x: 'z' } })
  const b = hashObject({ nested: { x: 'z', y: true }, a: 1, b: 2 })
  assert.equal(a, b)
  assert.equal(canonicalJson({ b: 2, a: 1 }), '{"a":1,"b":2}')
})

test('merkle: proofs verify for every leaf and reject tampering', () => {
  const leaves = ['ord_1', 'ord_2', 'ord_3', 'ord_4', 'ord_5']
  const root = computeMerkleRoot(leaves)
  for (let i = 0; i < leaves.length; i += 1) {
    const proof = merkleProof(leaves, i)
    assert.equal(proof.root, root)
    assert.equal(verifyMerkleProof(proof.leaf, proof.proof, root), true)
  }
  const proof = merkleProof(leaves, 2)
  assert.equal(verifyMerkleProof(proof.leaf, proof.proof, computeMerkleRoot(['x', 'y'])), false)
})

test('state machine: settlement cannot skip verification', () => {
  assert.doesNotThrow(() => assertOrderTransition('delivered', 'verified'))
  assert.doesNotThrow(() => assertOrderTransition('verified', 'completed'))
  assert.throws(() => assertOrderTransition('funded', 'completed'), TransitionError)
  assert.throws(() => assertOrderTransition('completed', 'refunded'), TransitionError)
})

test('acceptance rubric: weights, threshold, human review requirement', () => {
  const criteria = [
    { key: 'content', label: 'Content', weight: 2, method: 'auto' as const, rule: { type: 'min_chars' as const, value: 10 } },
    { key: 'files', label: 'Files', weight: 1, method: 'auto' as const, rule: { type: 'min_files' as const, value: 1 } },
  ]
  const pass = evaluateAcceptance(criteria, { content: 'a'.repeat(12), files: ['x'] }, 0.8)
  assert.equal(pass.fullyAuto, true)
  assert.equal(pass.score, 1)
  assert.equal(pass.passed, true)

  const fail = evaluateAcceptance(criteria, { content: 'a'.repeat(12), files: [] }, 0.8)
  assert.equal(fail.passed, false)
  assert.equal(fail.score, 0.667)

  const human = evaluateAcceptance(
    [...criteria, { key: 'judgment', label: 'Judgment', weight: 2, method: 'human' as const }],
    { content: 'a'.repeat(12), files: ['x'] },
  )
  assert.equal(human.fullyAuto, false)
  assert.equal(human.passed, null)
})
