import { newId } from '@aen/shared'
import type { Db } from '@aen/database'
import { now, toJson } from './db.ts'
import type { Actor } from './auth.ts'

export interface AuditInput {
  actor?: Actor | null
  action: string
  entityType: string
  entityId: string
  summary?: string
  before?: unknown
  after?: unknown
  ip?: string | null
}

export function audit(db: Db, input: AuditInput): string {
  const id = newId('aud')
  db.run(
    `INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, summary, before_json, after_json, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.actor?.type ?? 'anonymous',
    input.actor?.userId ?? null,
    input.action,
    input.entityType,
    input.entityId,
    input.summary ?? null,
    input.before === undefined ? null : toJson(input.before),
    input.after === undefined ? null : toJson(input.after),
    input.ip ?? null,
    now(),
  )
  return id
}

export function readAudit(
  db: Db,
  filter: { entityType?: string; entityId?: string; actorId?: string; limit?: number },
) {
  const clauses: string[] = []
  const params: unknown[] = []
  if (filter.entityType) {
    clauses.push('entity_type = ?')
    params.push(filter.entityType)
  }
  if (filter.entityId) {
    clauses.push('entity_id = ?')
    params.push(filter.entityId)
  }
  if (filter.actorId) {
    clauses.push('actor_id = ?')
    params.push(filter.actorId)
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200)
  return db.all(
    `SELECT id, actor_type AS actorType, actor_id AS actorId, action, entity_type AS entityType,
            entity_id AS entityId, summary, created_at AS createdAt
     FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ${limit}`,
    ...params,
  )
}
