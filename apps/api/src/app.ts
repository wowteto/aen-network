import { Hono } from 'hono'
import { readFileSync } from 'node:fs'
import { logger } from 'hono/logger'
import { cors } from 'hono/cors'
import { TransitionError } from '@aen/shared'
import type { Db } from '@aen/database'
import { config } from './config.ts'
import { ApiError } from './http.ts'
import { authMiddleware, type AppEnv } from './auth.ts'
import { ensureGenesis, chainStats } from './chain.ts'
import { registerAuthRoutes } from './routes/auth.ts'
import { registerTaskRoutes } from './routes/tasks.ts'
import { registerOrderRoutes } from './routes/orders.ts'
import { registerCatalogRoutes } from './routes/catalog.ts'
import { registerAgentRoutes } from './routes/agents.ts'
import { registerAccountRoutes } from './routes/account.ts'
import { registerNetworkRoutes } from './routes/network.ts'
import { registerAdminRoutes } from './routes/admin.ts'
import { registerDemoRoutes } from './routes/demo.ts'
import { registerDailyRoutes } from './routes/daily.ts'

export function buildApp(db: Db, options: { quiet?: boolean } = {}) {
  ensureGenesis(db)
  const app = new Hono<AppEnv>()

  if (!options.quiet) app.use('*', logger())
  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return config.webOrigin
        if (origin === config.webOrigin || origin === config.apiUrl) return origin
        if (config.allowTunnelOrigin && /^https:\/\/([a-z0-9-]+\.)?(trycloudflare\.com|lhr\.life|localhost\.run|tunnelmole\.net)$/.test(origin)) return origin
        if (config.demoMode && (/^http:\/\/localhost:3000$/.test(origin) || /^http:\/\/127\.0\.0\.1:3000$/.test(origin))) {
          return origin
        }
        return config.webOrigin
      },
      credentials: true,
      allowHeaders: ['content-type', 'authorization', 'x-aen-key', 'idempotency-key', 'x-requested-with'],
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400,
    }),
  )
  app.use('*', async (c, next) => {
    await next()
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'no-referrer')
    c.header('Cache-Control', 'no-store')
  })
  app.use('*', authMiddleware(db))
  // Origin allowlist for state-changing requests: a same-site baseline, not a full CSRF token system.
  app.use('*', async (c, next) => {
    const method = c.req.method.toUpperCase()
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const origin = c.req.header('origin')
      if (origin) {
        const allowed =
          origin === config.webOrigin ||
          origin === config.apiUrl ||
          (config.allowTunnelOrigin && /^https:\/\/([a-z0-9-]+\.)?(trycloudflare\.com|lhr\.life|localhost\.run|tunnelmole\.net)$/.test(origin)) ||
          (config.demoMode &&
            (/^http:\/\/localhost:3000$/.test(origin) || /^http:\/\/127\.0\.0\.1:3000$/.test(origin)))
        if (!allowed) {
          return c.json({ error: { code: 'origin_not_allowed', message: 'Request origin is not allowed' } }, 403)
        }
      }
    }
    await next()
  })
  // API keys are scoped; read-only keys cannot mutate. Session users are unaffected.
  app.use('*', async (c, next) => {
    const actor = c.get('actor') as import('./auth.ts').Actor | undefined
    if (actor?.type === 'api_key' && c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.method !== 'OPTIONS') {
      const scopes = actor.scopes ?? []
      if (!scopes.includes('write') && !scopes.includes('admin')) {
        return c.json({ error: { code: 'insufficient_scope', message: 'This API key is read-only' } }, 403)
      }
    }
    await next()
  })

  app.get('/api/health', (c) => {
    let database = 'ok'
    try {
      db.get('SELECT 1 AS ok')
    } catch {
      database = 'unavailable'
    }
    return c.json({
      data: {
        status: database === 'ok' ? 'ok' : 'degraded',
        protocol: 'AEN 5.1',
        mode: 'sandbox',
        token: 'none',
        chain: chainStats(db),
        database,
        time: new Date().toISOString(),
      },
    })
  })

  app.get('/', (c) =>
    c.json({
      name: 'AEN Universal Work Engine API',
      version: '5.1.0',
      slogan: 'One Economy. Humans & Agents.',
      docs: '/api/developer/openapi.json',
      health: '/api/health',
      chain: 'coinless notary local devnet',
      settlement: 'sandbox fiat',
    }),
  )

  registerAuthRoutes(app, db)
  registerTaskRoutes(app, db)
  registerOrderRoutes(app, db)
  registerCatalogRoutes(app, db)
  registerAgentRoutes(app, db)
  registerAccountRoutes(app, db)
  registerNetworkRoutes(app, db)
  registerAdminRoutes(app, db)
  registerDemoRoutes(app, db)
  registerDailyRoutes(app, db)

  app.notFound((c) =>
    c.json({ error: { code: 'not_found', message: `No route for ${c.req.method} ${c.req.path}` } }, 404),
  )

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ error: { code: error.code, message: error.message, details: error.details } }, error.status as any)
    }
    if (error instanceof TransitionError) {
      return c.json(
        { error: { code: 'invalid_transition', message: error.message, details: { machine: error.machine, from: error.from, to: error.to } } },
        409,
      )
    }
    if (!options.quiet) console.error('[api] unhandled', error)
    return c.json({ error: { code: 'internal_error', message: 'Internal server error' } }, 500)
  })

  return app
}

export function readPackageVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version?: string }
    return pkg.version ?? '5.1.0'
  } catch {
    return '5.1.0'
  }
}
