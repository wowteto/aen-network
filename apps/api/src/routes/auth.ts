import { Hono } from 'hono'
import { deleteCookie, getCookie } from 'hono/cookie'
import { sha256Hex } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { ok, readJson } from '../http.ts'
import {
  createSession,
  createUser,
  findUserByEmail,
  guestLogin,
  requestLoginCode,
  resolveActor,
  setSessionCookie,
  SESSION_COOKIE,
  verifyLoginCode,
  type AppEnv,
} from '../auth.ts'
import { config } from '../config.ts'
import { otpRequestSchema, otpVerifySchema } from '../schemas.ts'

export function registerAuthRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.post('/api/auth/otp/request', async (c) => {
    const body = await readJson(c, otpRequestSchema)
    const result = requestLoginCode(db, body.email)
    return ok(c, {
      challengeId: result.challengeId,
      expiresAt: result.expiresAt,
      devCode: config.demoMode ? result.code : undefined,
      delivery: config.demoMode ? 'demo_console' : 'email',
    })
  })

  app.post('/api/auth/otp/verify', async (c) => {
    const body = await readJson(c, otpVerifySchema)
    const { email } = verifyLoginCode(db, body.challengeId, body.code)
    let user = findUserByEmail(db, email)
    let isNew = false
    if (!user) {
      user = createUser(db, { email })
      isNew = true
    }
    const session = createSession(db, user.id, c.req.header('user-agent') ?? null)
    setSessionCookie(c, session.token)
    return ok(c, { user, isNew, expiresAt: session.expiresAt })
  })

  app.post('/api/auth/guest', (c) => {
    const current = resolveActor(db, c)
    if (current) {
      return ok(c, {
        user: current.user,
        isNew: false,
        expiresAt: null,
        accountKind: current.user.accountKind,
      })
    }
    const result = guestLogin(db, c)
    return ok(c, {
      user: result.user,
      isNew: result.isNew,
      expiresAt: result.expiresAt,
      accountKind: 'guest',
    })
  })

  app.get('/api/auth/session', (c) => {
    const actor = resolveActor(db, c)
    if (!actor) return ok(c, { user: null, demoMode: config.demoMode })
    const orgs = db.all(
      `SELECT o.id, o.name, o.slug, o.kind, o.kyc_status AS kycStatus, m.role
       FROM organizations o JOIN org_members m ON m.org_id = o.id
       WHERE m.user_id = ? ORDER BY o.name`,
      actor.userId,
    )
    return ok(c, { user: actor.user, orgs, demoMode: config.demoMode, via: actor.via })
  })

  app.post('/api/auth/logout', (c) => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token) db.run('DELETE FROM sessions WHERE token_hash = ?', sha256Hex(token))
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return ok(c, { signedOut: true, at: now() })
  })
}
