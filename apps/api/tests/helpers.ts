import { Db, migrate } from '@aen/database'
import type { Hono } from 'hono'
import { buildApp } from '../src/app.ts'
import { createSession, createUser, type AppEnv } from '../src/auth.ts'
import { ensureGenesis } from '../src/chain.ts'

export interface TestCtx {
  db: Db
  app: Hono<AppEnv>
}

export function makeTestApp(): TestCtx {
  const db = new Db(':memory:')
  migrate(db)
  ensureGenesis(db)
  const app = buildApp(db, { quiet: true })
  return { db, app }
}

export function makeUser(db: Db, handle: string) {
  const user = createUser(db, {
    email: `${handle}@test.aen`,
    displayName: handle[0]!.toUpperCase() + handle.slice(1),
  })
  const session = createSession(db, user.id, 'test')
  return { user, token: session.token, cookie: `aen_session=${session.token}` }
}

export interface ApiResult<T = any> {
  status: number
  body: { data?: T; error?: { code: string; message: string; details?: any } }
  data: T
  error: { code: string; message: string; details?: any } | undefined
}

export async function api<T = any>(
  app: Hono<AppEnv>,
  method: string,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(options.token ? { cookie: `aen_session=${options.token}` } : {}),
    ...(options.headers ?? {}),
  }
  const init: RequestInit = { method, headers }
  if (options.body !== undefined) init.body = JSON.stringify(options.body)
  const response = await app.request(path, init)
  const body = (await response.json()) as ApiResult<T>['body']
  return { status: response.status, body, data: body.data as T, error: body.error }
}

export function future(days: number): string {
  return new Date(Date.now() + days * 24 * 3600 * 1000).toISOString()
}

export function ledgerBalance(db: Db, kind: string, ownerType: string, ownerId: string, currency = 'USD'): number {
  const account = db.get<{ id: string }>(
    "SELECT id FROM accounts WHERE kind = ? AND owner_type = ? AND owner_id = ? AND currency = ?",
    kind,
    ownerType,
    ownerId,
    currency,
  )
  if (!account) return 0
  const row = db.get<{ balance: number }>(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_minor ELSE -amount_minor END), 0) AS balance
     FROM ledger_entries WHERE account_id = ?`,
    account.id,
  )
  return row?.balance ?? 0
}

export function countRows(db: Db, table: string, where = '1 = 1', ...params: unknown[]): number {
  return db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...params)?.n ?? 0
}
