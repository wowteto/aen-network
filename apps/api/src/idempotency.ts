import { hashObject } from '@aen/shared'
import type { Db } from '@aen/database'
import { fail } from './http.ts'
import { now } from './db.ts'

/**
 * Idempotency for money-moving operations.
 * Replays return the originally stored response; concurrent duplicates get 409.
 */
export function withIdempotency<T>(
  db: Db,
  scope: string,
  key: string,
  request: unknown,
  fn: () => T,
): { replayed: boolean; value: T } {
  const requestHash = hashObject(request)
  const existing = db.get<{
    request_hash: string
    response_json: string | null
    status: string
  }>('SELECT request_hash, response_json, status FROM idempotency_keys WHERE key = ? AND scope = ?', key, scope)

  if (existing) {
    if (existing.request_hash !== requestHash) {
      throw fail(409, 'idempotency_key_reused', 'This idempotency key was used with a different request')
    }
    if (existing.status !== 'completed' || !existing.response_json) {
      throw fail(409, 'idempotency_in_progress', 'A request with this idempotency key is still in progress')
    }
    return { replayed: true, value: JSON.parse(existing.response_json) as T }
  }

  db.run(
    `INSERT INTO idempotency_keys (key, scope, request_hash, response_json, status, created_at)
     VALUES (?, ?, ?, NULL, 'in_progress', ?)`,
    key,
    scope,
    requestHash,
    now(),
  )

  try {
    const value = fn()
    db.run(
      `UPDATE idempotency_keys SET response_json = ?, status = 'completed' WHERE key = ? AND scope = ?`,
      JSON.stringify(value),
      key,
      scope,
    )
    return { replayed: false, value }
  } catch (error) {
    db.run('DELETE FROM idempotency_keys WHERE key = ? AND scope = ?', key, scope)
    throw error
  }
}

export function requireIdempotencyKey(raw: string | undefined): string {
  if (!raw || raw.length < 8 || raw.length > 128) {
    throw fail(400, 'idempotency_key_required', 'Provide an Idempotency-Key header (8-128 characters) for this operation')
  }
  return raw
}
