import { randomInt, randomBytes, createHmac, timingSafeEqual } from 'node:crypto'
import type { Context, Next } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { newId, sha256Hex } from '@aen/shared'
import type { Db } from '@aen/database'
import { config } from './config.ts'
import { now } from './db.ts'
import { USER_SELECT } from './queries.ts'
import { fail } from './http.ts'

export interface UserRow {
  id: string
  handle: string
  email: string
  displayName: string
  locale: string
  country: string | null
  role: 'member' | 'admin'
  kycStatus: string
  headline: string | null
  accountKind: 'email' | 'guest'
  createdAt: string
}

export interface Actor {
  type: 'user' | 'api_key'
  via: 'session' | 'api_key'
  userId: string
  user: UserRow
  keyId?: string
  scopes?: string[]
}

export type AppEnv = { Variables: { actor: Actor | undefined } }

export const SESSION_COOKIE = 'aen_session'
export const GUEST_COOKIE = 'aen_guest'

export function findUserByEmail(db: Db, email: string): UserRow | undefined {
  return db.get<UserRow>(`SELECT ${USER_SELECT} FROM users WHERE email = ?`, email.toLowerCase())
}

export function findUserById(db: Db, id: string): UserRow | undefined {
  return db.get<UserRow>(`SELECT ${USER_SELECT} FROM users WHERE id = ?`, id)
}

export function usernameFromEmail(email: string): string {
  return email.split('@')[0]?.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'member'
}

function uniqueHandle(db: Db, base: string): string {
  let candidate = base
  let i = 1
  while (db.get('SELECT 1 AS ok FROM users WHERE handle = ?', candidate)) {
    candidate = `${base}${i}`
    i += 1
  }
  return candidate
}

export function createUser(db: Db, input: { email: string; displayName?: string; locale?: string }): UserRow {
  const email = input.email.toLowerCase()
  const id = newId('usr')
  const handle = uniqueHandle(db, usernameFromEmail(email))
  const ts = now()
  const displayName = input.displayName?.trim() || handle
  db.run(
    `INSERT INTO users (id, handle, email, display_name, locale, country, role, kyc_status, headline, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, 'member', 'unverified', NULL, ?, ?)`,
    id,
    handle,
    email,
    displayName,
    input.locale ?? 'zh',
    ts,
    ts,
  )
  return findUserById(db, id)!
}

/** Testnet guest account: no email, unique handle and a device cookie for continuity. */
export function createGuestUser(db: Db, locale = 'zh'): UserRow {
  const suffix = randomBytes(6).toString('hex')
  const id = newId('usr')
  const handle = uniqueHandle(db, `guest-${suffix}`)
  const email = `guest-${suffix}@guest.aen.local`
  const displayName = `探索者 ${randomInt(1000, 9999)}`
  const ts = now()
  db.run(
    `INSERT INTO users (id, handle, email, display_name, locale, country, role, kyc_status, headline, account_kind, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, 'member', 'unverified', NULL, 'guest', ?, ?)`,
    id,
    handle,
    email,
    displayName,
    locale,
    ts,
    ts,
  )
  return findUserById(db, id)!
}

function hashCode(id: string, code: string): string {
  return createHmac('sha256', config.otpPepper).update(`${id}:${code}`).digest('hex')
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  try {
    return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
  } catch {
    return false
  }
}

const otpRate: Map<string, number[]> = new Map()
const OTP_WINDOW_MS = 10 * 60 * 1000
const OTP_MAX_PER_WINDOW = 5

export function requestLoginCode(db: Db, email: string): { challengeId: string; code: string; expiresAt: string } {
  const normalized = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) throw fail(422, 'invalid_email', 'A valid email is required')

  const nowMs = Date.now()
  const attempts = (otpRate.get(normalized) ?? []).filter((ts) => nowMs - ts < OTP_WINDOW_MS)
  if (attempts.length >= OTP_MAX_PER_WINDOW) throw fail(429, 'too_many_otp_requests', 'Too many login code requests; try again later')
  attempts.push(nowMs)
  otpRate.set(normalized, attempts)

  const code = String(randomInt(100000, 999999))
  const id = newId('otp')
  const createdAt = now()
  const expiresAt = new Date(nowMs + config.otpTtlMinutes * 60 * 1000).toISOString()
  db.run('UPDATE login_codes SET used_at = ? WHERE email = ? AND used_at IS NULL', createdAt, normalized)
  db.run(
    `INSERT INTO login_codes (id, email, code_hash, expires_at, used_at, attempts, created_at)
     VALUES (?, ?, ?, ?, NULL, 0, ?)`,
    id,
    normalized,
    hashCode(id, code),
    expiresAt,
    createdAt,
  )
  if (config.demoMode) console.log(`[auth] OTP for ${normalized}: ${code}`)
  return { challengeId: id, code, expiresAt }
}

export function verifyLoginCode(db: Db, challengeId: string, code: string): { email: string } {
  const row = db.get<{
    id: string
    email: string
    code_hash: string
    expires_at: string
    used_at: string | null
    attempts: number
  }>('SELECT * FROM login_codes WHERE id = ?', challengeId)
  if (!row) throw fail(401, 'invalid_code', 'Login code is invalid or expired')
  if (row.used_at) throw fail(401, 'code_used', 'Login code has already been used')
  if (row.attempts >= 5) throw fail(429, 'too_many_attempts', 'Too many attempts, request a new code')
  if (new Date(row.expires_at).getTime() < Date.now()) throw fail(401, 'code_expired', 'Login code expired')
  db.run('UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?', challengeId)
  if (!safeEqualHex(row.code_hash, hashCode(row.id, code))) throw fail(401, 'invalid_code', 'Login code is incorrect')
  db.run('UPDATE login_codes SET used_at = ? WHERE id = ?', now(), challengeId)
  return { email: row.email }
}

export function createSession(db: Db, userId: string, userAgent?: string | null): { token: string; expiresAt: string } {
  const id = newId('ses')
  const token = randomBytes(32).toString('hex')
  const createdAt = now()
  const expiresAt = new Date(Date.now() + config.sessionDays * 24 * 3600 * 1000).toISOString()
  db.run(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
    id,
    userId,
    sha256Hex(token),
    expiresAt,
    createdAt,
    userAgent ?? null,
  )
  return { token, expiresAt }
}

export function setSessionCookie(c: Context<any>, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: config.sessionDays * 24 * 3600,
  })
}

function setGuestCookie(c: Context<any>, token: string): void {
  setCookie(c, GUEST_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: 365 * 24 * 3600,
  })
}

/** One-tap testnet account. A device cookie keeps the same account until it is cleared. */
export function guestLogin(db: Db, c: Context<any>): { user: UserRow; isNew: boolean; expiresAt: string } {
  const existingToken = getCookie(c, GUEST_COOKIE)
  let token = existingToken
  let user: UserRow | undefined
  let isNew = false

  if (token) {
    const device = db.get<{ user_id: string }>('SELECT user_id FROM guest_devices WHERE token_hash = ?', sha256Hex(token))
    if (device) {
      user = findUserById(db, device.user_id)
      if (user) {
        db.run('UPDATE guest_devices SET last_seen_at = ? WHERE token_hash = ?', now(), sha256Hex(token))
      }
    }
  }

  if (!user) {
    user = createGuestUser(db)
    token = randomBytes(24).toString('hex')
    const ts = now()
    db.run(
      `INSERT INTO guest_devices (token_hash, user_id, created_at, last_seen_at) VALUES (?, ?, ?, ?)`,
      sha256Hex(token),
      user.id,
      ts,
      ts,
    )
    isNew = true
  }

  setGuestCookie(c, token!)
  const session = createSession(db, user.id, c.req.header('user-agent') ?? null)
  setSessionCookie(c, session.token)
  return { user, isNew, expiresAt: session.expiresAt }
}

export function clearSessionCookie(c: Context<any>): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

function apiKeyActor(db: Db, raw: string): Actor | null {
  const hash = sha256Hex(raw)
  const row = db.get<{
    id: string
    user_id: string
    scopes_json: string
    revoked_at: string | null
  }>('SELECT id, user_id, scopes_json, revoked_at FROM api_keys WHERE key_hash = ?', hash)
  if (!row || row.revoked_at) return null
  const user = findUserById(db, row.user_id)
  if (!user) return null
  db.run('UPDATE api_keys SET last_used_at = ? WHERE id = ?', now(), row.id)
  let scopes: string[] = []
  try {
    scopes = JSON.parse(row.scopes_json) as string[]
  } catch {
    scopes = []
  }
  return { type: 'api_key', via: 'api_key', userId: user.id, user, keyId: row.id, scopes }
}

export function resolveActor(db: Db, c: Context<any>): Actor | undefined {
  const rawKey = c.req.header('x-aen-key') || (c.req.header('authorization')?.toLowerCase().startsWith('bearer ')
    ? c.req.header('authorization')!.slice(7).trim()
    : null)
  if (rawKey?.startsWith('aen_sk_')) {
    const actor = apiKeyActor(db, rawKey)
    if (actor) return actor
  }

  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return undefined
  const row = db.get<{ user_id: string; expires_at: string }>(
    'SELECT user_id, expires_at FROM sessions WHERE token_hash = ?',
    sha256Hex(token),
  )
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return undefined
  const user = findUserById(db, row.user_id)
  if (!user) return undefined
  return { type: 'user', via: 'session', userId: user.id, user }
}

export function authMiddleware(db: Db) {
  return async (c: Context<any>, next: Next) => {
    const actor = resolveActor(db, c)
    if (actor) c.set('actor', actor)
    await next()
  }
}

export function requireActor(c: Context<any>): Actor {
  const actor = c.get('actor') as Actor | undefined
  if (!actor) throw fail(401, 'authentication_required', 'Sign in or provide an API key')
  return actor
}

export function requireAdmin(c: Context<any>): Actor {
  const actor = requireActor(c)
  if (actor.user.role !== 'admin') throw fail(403, 'admin_required', 'Admin role required')
  return actor
}

export function isOrgMember(db: Db, userId: string, orgId: string): boolean {
  return Boolean(
    db.get(
      `SELECT 1 AS ok FROM org_members WHERE org_id = ? AND user_id = ?
       UNION SELECT 1 AS ok FROM organizations WHERE id = ? AND owner_user_id = ?`,
      orgId,
      userId,
      orgId,
      userId,
    ),
  )
}

export function actorOwnsParty(db: Db, actor: Actor, type: string, id: string): boolean {
  if (type === 'user' || type === 'human') return id === actor.userId
  if (type === 'organization') return isOrgMember(db, actor.userId, id)
  if (type === 'agent') {
    const agent = db.get<{ owner_type: string; owner_id: string; status: string }>(
      'SELECT owner_type, owner_id, status FROM agents WHERE id = ?',
      id,
    )
    if (!agent) return false
    if (agent.owner_type === 'user') return agent.owner_id === actor.userId
    if (agent.owner_type === 'organization') return isOrgMember(db, actor.userId, agent.owner_id)
    return false
  }
  return false
}

export function assertPartyOwner(db: Db, actor: Actor, type: string, id: string): void {
  if (!actorOwnsParty(db, actor, type, id)) throw fail(403, 'not_authorized_for_party', `Actor cannot act for ${type} ${id}`)
}
