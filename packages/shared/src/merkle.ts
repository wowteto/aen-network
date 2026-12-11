import { createHash } from 'node:crypto'

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex')
}

/** Deterministic JSON, so the same claim always produces the same digest. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value))
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue)
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key]
      if (v !== undefined) out[key] = sortValue(v)
    }
    return out
  }
  return value
}

export function hashObject(value: unknown): string {
  return sha256Hex(canonicalJson(value))
}

const LEAF_PREFIX = '00'
const NODE_PREFIX = '01'

export function hashLeaf(leaf: string): string {
  return sha256Hex(LEAF_PREFIX + leaf)
}

export function hashNode(left: string, right: string): string {
  return sha256Hex(NODE_PREFIX + left + right)
}

export function computeMerkleRoot(leaves: string[]): string {
  if (leaves.length === 0) return sha256Hex('aen:empty')
  let level = leaves.map(hashLeaf)
  while (level.length > 1) {
    const next: string[] = []
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!
      const right = level[i + 1] ?? left
      next.push(hashNode(left, right))
    }
    level = next
  }
  return level[0]!
}

export interface MerkleProofItem {
  side: 'left' | 'right'
  hash: string
}

export interface MerkleProof {
  root: string
  leaf: string
  index: number
  total: number
  proof: MerkleProofItem[]
}

export function merkleProof(leaves: string[], index: number): MerkleProof {
  if (index < 0 || index >= leaves.length) throw new Error('leaf index out of range')
  let level = leaves.map(hashLeaf)
  let cursor = index
  const proof: MerkleProofItem[] = []
  while (level.length > 1) {
    const isRight = cursor % 2 === 1
    const siblingIndex = isRight ? cursor - 1 : cursor + 1
    const sibling = level[siblingIndex] ?? level[cursor]!
    proof.push({ side: isRight ? 'left' : 'right', hash: sibling })
    const next: string[] = []
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!
      const right = level[i + 1] ?? left
      next.push(hashNode(left, right))
    }
    cursor = Math.floor(cursor / 2)
    level = next
  }
  return { root: level[0]!, leaf: hashLeaf(leaves[index]!), index, total: leaves.length, proof }
}

export function verifyMerkleProof(leafHash: string, proof: MerkleProofItem[], root: string): boolean {
  let cursor = leafHash
  for (const item of proof) {
    cursor = item.side === 'left' ? hashNode(item.hash, cursor) : hashNode(cursor, item.hash)
  }
  return cursor === root
}
