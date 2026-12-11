import { serve } from '@hono/node-server'
import { config } from './config.ts'
import { openDb } from './db.ts'
import { buildApp } from './app.ts'
import { maybeSeal, countPending } from './chain.ts'
import { deliverPending } from './webhooks.ts'

const db = openDb()
const app = buildApp(db)

const server = serve(
  { fetch: app.fetch, port: config.apiPort, hostname: '127.0.0.1' },
  (info) => {
    // eslint-disable-next-line no-console
    console.log(`\n  AEN Universal Work Engine  ·  v${config.version}`)
    console.log(`  ${config.apiUrl}`)
    console.log(`  mode=sandbox fiat  chain=coinless notary  demo=${config.demoMode}`)
    console.log(`  db=${config.dbPath}\n`)
  },
)

// The relayer seals pending notary events without any gas coin; no token is minted or spent.
const sealTimer = setInterval(() => {
  try {
    maybeSeal(db, config.chainAutoSealEvents, 'relayer:cron')
    if (countPending(db) > 0 && countPending(db) % 10 === 0) {
      // keep the public notary fresh without hammering SQLite
      maybeSeal(db, 1, 'relayer:cron')
    }
    const pending = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM webhook_deliveries WHERE status='pending'")?.n ?? 0
    if (pending > 0) deliverPending(db, 10)
  } catch (error) {
    console.error('[relayer]', error)
  }
}, 30_000)
sealTimer.unref()

function shutdown(): void {
  clearInterval(sealTimer)
  server.close(() => {
    db.close()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
