import { computeMerkleRoot, hashObject, merkleProof, newId, verifyMerkleProof } from '@aen/shared'
import type { Db } from '@aen/database'
import { now, parseJson, toJson } from './db.ts'
import { BLOCK_SELECT, EVENT_SELECT } from './queries.ts'
import { mapEvent } from './mappers.ts'
import { enqueueWebhookDeliveries } from './webhooks.ts'
import { publishChainEvent } from './chain-client.ts'

export const GENESIS_HASH = '0'.repeat(64)

export interface ChainEventInput {
  entityType: string
  entityId: string
  eventType: string
  payload: Record<string, unknown>
  actorType?: string | null
  actorId?: string | null
}

/**
 * AEN Notary Chain is coinless: this log stores hashes + lifecycle metadata only.
 * It is an append-only, operator-signed notary devnet that can later anchor roots to a public chain.
 */
export function emitEvent(db: Db, input: ChainEventInput): { id: string; payloadHash: string } {
  const payloadHash = hashObject(input.payload)
  const existing = db.get<{ id: string }>(
    `SELECT id FROM chain_events WHERE event_type = ? AND entity_id = ? AND payload_hash = ?`,
    input.eventType,
    input.entityId,
    payloadHash,
  )
  if (existing) return { id: existing.id, payloadHash }

  const nextSeq =
    (db.get<{ n: number }>('SELECT COALESCE(MAX(seq), 0) AS n FROM chain_events')?.n ?? 0) + 1
  const id = newId('evt')
  db.run(
    `INSERT INTO chain_events (id, seq, block_height, entity_type, entity_id, event_type, payload_json, payload_hash, actor_type, actor_id, created_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    nextSeq,
    input.entityType,
    input.entityId,
    input.eventType,
    toJson(input.payload),
    payloadHash,
    input.actorType ?? null,
    input.actorId ?? null,
    now(),
  )
  enqueueWebhookDeliveries(db, {
    id,
    eventType: input.eventType,
    entityType: input.entityType,
    entityId: input.entityId,
    payload: input.payload,
  })
  publishChainEvent(input, id)
  return { id, payloadHash }
}

export function ensureGenesis(db: Db): void {
  const existing = db.get('SELECT 1 AS ok FROM chain_blocks WHERE height = 0')
  if (existing) return
  const createdAt = now()
  const merkleRoot = computeMerkleRoot([])
  const hash = hashObject({ height: 0, prevHash: GENESIS_HASH, merkleRoot, eventCount: 0, createdAt })
  db.run(
    `INSERT INTO chain_blocks (height, hash, prev_hash, merkle_root, event_count, created_at, sealed_by)
     VALUES (0, ?, ?, ?, 0, ?, 'genesis')`,
    hash,
    GENESIS_HASH,
    merkleRoot,
    createdAt,
  )
}

export function countPending(db: Db): number {
  return db.get<{ n: number }>('SELECT COUNT(*) AS n FROM chain_events WHERE block_height IS NULL')?.n ?? 0
}

export function sealPending(db: Db, sealedBy = 'relayer'): { height: number; eventCount: number } | null {
  return db.tx(() => {
    const pending = db.all<{ id: string; payload_hash: string }>(
      'SELECT id, payload_hash FROM chain_events WHERE block_height IS NULL ORDER BY seq ASC',
    )
    if (pending.length === 0) return null

    const leaves = pending.map((e) => e.payload_hash)
    const merkleRoot = computeMerkleRoot(leaves)
    const last = db.get<{ height: number; hash: string }>(
      'SELECT height, hash FROM chain_blocks ORDER BY height DESC LIMIT 1',
    )
    const height = (last?.height ?? -1) + 1
    const prevHash = last?.hash ?? GENESIS_HASH
    const createdAt = now()
    const hash = hashObject({ height, prevHash, merkleRoot, eventCount: pending.length, createdAt })
    db.run(
      `INSERT INTO chain_blocks (height, hash, prev_hash, merkle_root, event_count, created_at, sealed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      height,
      hash,
      prevHash,
      merkleRoot,
      pending.length,
      createdAt,
      sealedBy,
    )
    for (const event of pending) {
      db.run('UPDATE chain_events SET block_height = ? WHERE id = ?', height, event.id)
    }
    return { height, eventCount: pending.length }
  })
}

export function maybeSeal(db: Db, threshold: number, sealedBy = 'relayer'): { height: number; eventCount: number } | null {
  if (threshold <= 0 || countPending(db) < threshold) return null
  return sealPending(db, sealedBy)
}

export function chainStats(db: Db) {
  const blocks = db.get<{ n: number; events: number }>(
    'SELECT COUNT(*) AS n, COALESCE(SUM(event_count), 0) AS events FROM chain_blocks',
  )
  const pending = countPending(db)
  return {
    chain: 'AEN Notary Chain',
    mode: 'coinless-local-notary',
    nativeToken: null,
    gasToken: 'none',
    gasSponsored: true,
    blocks: blocks?.n ?? 0,
    anchoredEvents: blocks?.events ?? 0,
    pendingEvents: pending,
    note: 'No token, no mining, no gas coin. Relayers sponsor writes; fiat fees settle off-chain.',
  }
}

export function listBlocks(db: Db, limit = 20) {
  return db.all(`SELECT ${BLOCK_SELECT} FROM chain_blocks ORDER BY height DESC LIMIT ?`, limit)
}

export function getBlock(db: Db, height: number) {
  const block = db.get(`SELECT ${BLOCK_SELECT} FROM chain_blocks WHERE height = ?`, height)
  if (!block) return null
  const events = db
    .all<Record<string, any>>(`SELECT ${EVENT_SELECT} FROM chain_events WHERE block_height = ? ORDER BY seq ASC`, height)
    .map(mapEvent)
  return { ...block, events }
}

export function listEvents(db: Db, filter: { type?: string; entityId?: string; limit?: number } = {}) {
  const clauses: string[] = []
  const params: unknown[] = []
  if (filter.type) {
    clauses.push('event_type = ?')
    params.push(filter.type)
  }
  if (filter.entityId) {
    clauses.push('entity_id = ?')
    params.push(filter.entityId)
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const limit = Math.min(Math.max(filter.limit ?? 30, 1), 100)
  return db
    .all<Record<string, any>>(`SELECT ${EVENT_SELECT} FROM chain_events ${where} ORDER BY seq DESC LIMIT ?`, ...params, limit)
    .map(mapEvent)
}

export function getEventProof(db: Db, eventId: string) {
  const event = db.get<Record<string, any>>(`SELECT ${EVENT_SELECT} FROM chain_events WHERE id = ?`, eventId)
  if (!event) return null
  const parsed = mapEvent(event)
  if (parsed.blockHeight === null) {
    return { event: parsed, anchored: false, proof: null, valid: false, reason: 'Event pending anchoring' }
  }
  const siblings = db.all<{ id: string; payload_hash: string }>(
    'SELECT id, payload_hash FROM chain_events WHERE block_height = ? ORDER BY seq ASC',
    parsed.blockHeight,
  )
  const index = siblings.findIndex((s) => s.id === eventId)
  const leaves = siblings.map((s) => s.payload_hash)
  const proof = merkleProof(leaves, index)
  const block = db.get<{ merkle_root: string; hash: string }>(
    'SELECT merkle_root, hash FROM chain_blocks WHERE height = ?',
    parsed.blockHeight,
  )
  const valid = Boolean(block) && verifyMerkleProof(proof.leaf, proof.proof, block!.merkle_root)
  return {
    event: parsed,
    anchored: true,
    blockHeight: parsed.blockHeight,
    blockHash: block?.hash ?? null,
    root: block?.merkle_root ?? null,
    valid,
    proof: proof.proof,
    leaf: proof.leaf,
    index,
    total: proof.total,
  }
}

export function verifyAnchoredEvent(
  db: Db,
  input: { eventId: string; leaf?: string; proof?: Array<{ side: 'left' | 'right'; hash: string }>; root?: string },
): { valid: boolean; reason: string } {
  const event = db.get<{ payload_hash: string; block_height: number | null }>(
    'SELECT payload_hash, block_height FROM chain_events WHERE id = ?',
    input.eventId,
  )
  if (!event) return { valid: false, reason: 'Unknown event' }
  if (event.block_height === null) return { valid: false, reason: 'Event not yet anchored' }

  if (!input.leaf || !input.proof || !input.root) {
    const generated = getEventProof(db, input.eventId)
    if (!generated || !generated.anchored || !generated.proof) return { valid: false, reason: 'No proof available' }
    const ok = verifyMerkleProof(generated.leaf!, generated.proof, generated.root!)
    return { valid: ok, reason: ok ? 'Proof verified against anchored root' : 'Proof does not match root' }
  }
  const ok = verifyMerkleProof(input.leaf, input.proof, input.root)
  return { valid: ok, reason: ok ? 'Client-supplied proof verified' : 'Client-supplied proof invalid' }
}

export function eventPayload(db: Db, eventId: string): Record<string, unknown> {
  const row = db.get<{ payload_json: string }>('SELECT payload_json FROM chain_events WHERE id = ?', eventId)
  return parseJson<Record<string, unknown>>(row?.payload_json, {})
}
