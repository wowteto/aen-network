import { Hono } from 'hono'
import { newId, sha256Hex } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { requireActor, type AppEnv } from '../auth.ts'
import { chainStats, getBlock, getEventProof, listBlocks, listEvents, sealPending, verifyAnchoredEvent } from '../chain.ts'
import { emitEvent } from '../chain.ts'
import { audit } from '../audit.ts'
import { attemptDelivery } from '../webhooks.ts'
import { config } from '../config.ts'
import { chainGet, chainPost, chainGovernorPost, chainStatsExternal } from '../chain-client.ts'
import { apiKeyCreateSchema, webhookCreateSchema } from '../schemas.ts'
import { BLOCK_SELECT } from '../queries.ts'
import { openApiDocument } from '../openapi.ts'
import { z } from 'zod'

const verifyChainSchema = z.object({
  eventId: z.string().min(4),
  leaf: z.string().optional(),
  root: z.string().optional(),
  proof: z.array(z.object({ side: z.enum(['left', 'right']), hash: z.string() })).optional(),
})

export function registerNetworkRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/public/stats', async (c) => {
    const externalChain = await chainStatsExternal()
    const openTasks = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM tasks WHERE status IN ('open','quoting')")?.n ?? 0
    const completedOrders = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE status = 'completed'")?.n ?? 0
    const gmv = db.all<{ currency: string; gross: number }>(
      `SELECT currency, COALESCE(SUM(amount_minor),0) AS gross FROM orders WHERE status = 'completed' GROUP BY currency`,
    )
    const activeOrders = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE status IN ('created','funded','in_progress','delivered','verified')")?.n ?? 0
    const activeAgents = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM agents WHERE status = 'active'")?.n ?? 0
    const paidContributors = db.get<{ n: number }>("SELECT COUNT(DISTINCT seller_id) AS n FROM settlements WHERE seller_type = 'user'")?.n ?? 0
    const credentials = db.all<{ kind: string; n: number }>('SELECT kind, COUNT(*) AS n FROM passport_credentials WHERE status = ? GROUP BY kind', 'active')
    const credentialCounts: Record<string, number> = { contribution: 0, quality: 0, license: 0, payment: 0 }
    for (const row of credentials) credentialCounts[row.kind] = row.n

    const settlements = db.all<{ currency: string; gross: number; fee: number; net: number; n: number }>(
      `SELECT currency, COALESCE(SUM(gross_minor),0) AS gross, COALESCE(SUM(fee_minor),0) AS fee,
              COALESCE(SUM(net_minor),0) AS net, COUNT(*) AS n
       FROM settlements GROUP BY currency`,
    )
    const mix = db.get<{
      hh: number; ha: number; ah: number; aa: number; hybrid: number; enterprise: number
    }>(
      `SELECT
        SUM(CASE WHEN seller_type = 'user' AND buyer_type IN ('user','organization') THEN 1 ELSE 0 END) AS hh,
        SUM(CASE WHEN seller_type = 'agent' AND buyer_type IN ('user','organization') THEN 1 ELSE 0 END) AS ha,
        SUM(CASE WHEN seller_type = 'user' AND buyer_type = 'agent' THEN 1 ELSE 0 END) AS ah,
        SUM(CASE WHEN seller_type = 'agent' AND buyer_type = 'agent' THEN 1 ELSE 0 END) AS aa,
        SUM(CASE WHEN executor_type = 'hybrid' THEN 1 ELSE 0 END) AS hybrid,
        SUM(CASE WHEN buyer_type = 'organization' THEN 1 ELSE 0 END) AS enterprise
       FROM orders WHERE status = 'completed'`,
    )
    const repeatBuyers = db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM (SELECT buyer_type, buyer_id FROM orders WHERE status='completed'
       GROUP BY buyer_type, buyer_id HAVING COUNT(*) >= 2)`,
    )?.n ?? 0
    const disputes = db.get<{ total: number; open: number }>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status <> 'resolved' THEN 1 ELSE 0 END) AS open FROM disputes`,
    ) ?? { total: 0, open: 0 }
    const refunds = db.get<{ total: number }>("SELECT COALESCE(SUM(amount_minor),0) AS total FROM transactions WHERE kind='refund'")?.total ?? 0
    const escrow = db.all<{ currency: string; total: number }>(
      `SELECT a.currency, COALESCE(SUM(CASE WHEN le.direction='credit' THEN le.amount_minor ELSE -le.amount_minor END),0) AS total
       FROM accounts a JOIN ledger_entries le ON le.account_id = a.id
       WHERE a.kind = 'escrow' GROUP BY a.currency`,
    )

    return ok(c, {
      protocol: 'AEN 5.1',
      mode: 'sandbox',
      productionRevenue: false,
      tasks: { open: openTasks },
      orders: { completed: completedOrders, active: activeOrders, gmvByCurrency: gmv.map((row) => ({ currency: row.currency, grossMinor: row.gross })) },
      agents: { active: activeAgents },
      humans: { paidContributors },
      settlements: settlements.map((s) => ({ currency: s.currency, grossMinor: s.gross, feeMinor: s.fee, netMinor: s.net, orders: s.n })),
      escrowHeld: escrow,
      mix: {
        humanHuman: mix?.hh ?? 0,
        humanAgent: mix?.ha ?? 0,
        agentHuman: mix?.ah ?? 0,
        agentAgent: mix?.aa ?? 0,
        hybrid: mix?.hybrid ?? 0,
        enterprise: mix?.enterprise ?? 0,
      },
      repeatBuyers,
      disputes: { total: disputes.total ?? 0, open: disputes.open ?? 0 },
      refundsMinor: refunds,
      passport: credentialCounts,
      fees: { defaultBps: 1000, a2aBps: 500, minFeeMinor: 50, note: 'Fee is deducted from executor gross; published and snapshotted per order.' },
      chain: externalChain ?? chainStats(db),
      disclaimer: 'All amounts are sandbox fiat in a local demo. No production payment, custody or revenue is claimed.',
    })
  })

  app.get('/api/public/activity', (c) => {
    const items = db.all<{ id: string; eventType: string; entityType: string; entityId: string; createdAt: string; payloadJson: string; blockHeight: number | null }>(
      `SELECT id, event_type AS eventType, entity_type AS entityType, entity_id AS entityId,
              created_at AS createdAt, payload_json AS payloadJson, block_height AS blockHeight
       FROM chain_events ORDER BY seq DESC LIMIT 25`,
    )
    return ok(c, {
      items: items.map((event) => ({
        id: event.id,
        type: event.eventType,
        entityType: event.entityType,
        entityId: event.entityId,
        at: event.createdAt,
        blockHeight: event.blockHeight,
        payload: JSON.parse(event.payloadJson) as Record<string, unknown>,
      })),
    })
  })

  // ---- Coinless notary chain ----

  app.get('/api/chain/stats', async (c) => {
    const external = await chainGet<Record<string, unknown>>('/rpc/stats')
    return ok(c, external ?? chainStats(db))
  })

  app.get('/api/chain/blocks', async (c) => {
    const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '20', 10) || 20, 50)
    const external = await chainGet<{ items: unknown[] }>(`/rpc/blocks?limit=${limit}`)
    if (external?.items) return ok(c, external)
    return ok(c, { items: listBlocks(db, limit) })
  })

  app.get('/api/chain/blocks/:height', async (c) => {
    const height = Number.parseInt(c.req.param('height'), 10)
    if (!Number.isFinite(height)) throw fail(422, 'invalid_height', 'Block height must be a number')
    const external = await chainGet<Record<string, unknown>>(`/rpc/blocks/${height}`)
    if (external) return ok(c, external)
    const block = getBlock(db, height)
    if (!block) throw fail(404, 'block_not_found', 'Block not found')
    return ok(c, block)
  })

  app.get('/api/chain/events', async (c) => {
    const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '30', 10) || 30, 100)
    const query = new URLSearchParams({ limit: String(limit) })
    if (c.req.query('type')) query.set('type', c.req.query('type')!)
    if (c.req.query('entityId')) query.set('entityId', c.req.query('entityId')!)
    const external = await chainGet<{ items: unknown[] }>(`/rpc/events?${query}`)
    if (external?.items) return ok(c, external)
    return ok(c, {
      items: listEvents(db, {
        type: c.req.query('type') ?? undefined,
        entityId: c.req.query('entityId') ?? undefined,
        limit,
      }),
    })
  })

  app.get('/api/chain/proof/:eventId', async (c) => {
    const external = await chainGet<Record<string, unknown>>(`/rpc/proof/${c.req.param('eventId')}`)
    if (external) return ok(c, external)
    const proof = getEventProof(db, c.req.param('eventId'))
    if (!proof) throw fail(404, 'event_not_found', 'Event not found')
    return ok(c, proof)
  })

  app.post('/api/chain/verify', async (c) => {
    const body = await readJson(c, verifyChainSchema)
    if (config.chainProxy) {
      const external = await chainPost<Record<string, unknown>>('/rpc/verify', body, '')
      if (external) return ok(c, external)
    }
    const result = verifyAnchoredEvent(db, body)
    return ok(c, result)
  })

  app.post('/api/admin/chain/seal', async (c) => {
    const actor = requireActor(c)
    if (actor.user.role !== 'admin') throw fail(403, 'admin_required', 'Admin role required')
    if (config.chainProxy) {
      const external = await chainPost<{ ok: boolean; height?: number; reason?: string }>('/rpc/admin/seal', {})
      if (external?.ok) {
        audit(db, { actor, action: 'chain.sealed', entityType: 'chain_block', entityId: String(external.height ?? '') })
        return ok(c, { sealed: true, height: external.height, network: 'aen-notary-chain' })
      }
      if (external?.reason) return ok(c, { sealed: false, reason: external.reason })
    }
    const result = sealPending(db, `user:${actor.userId}`)
    if (!result) return ok(c, { sealed: false, reason: 'no pending events' })
    audit(db, { actor, action: 'chain.sealed', entityType: 'chain_block', entityId: String(result.height) })
    return ok(c, { sealed: true, ...result })
  })

  // ---- Universal Node Network ----

  app.get('/api/network/nodes', async (c) => {
    const external = await chainGet<Record<string, unknown>>('/rpc/nodes')
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    return ok(c, external)
  })

  app.get('/api/network/validators', async (c) => {
    const external = await chainGet<Record<string, unknown>>('/rpc/validators')
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    return ok(c, external)
  })

  app.get('/api/network/checkpoints', async (c) => {
    const external = await chainGet<Record<string, unknown>>('/rpc/checkpoints')
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    return ok(c, external)
  })

  app.get('/api/network/peers', async (c) => {
    const external = await chainGet<Record<string, unknown>>('/rpc/peers')
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    return ok(c, external)
  })

  app.post('/api/network/nodes/apply', async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) throw fail(422, 'invalid_application', 'Application body is required')
    const external = await chainPost<Record<string, unknown>>('/rpc/nodes/apply', body, '')
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    return ok(c, external, 202)
  })

  app.post('/api/network/nodes/:id/approve', async (c) => {
    const admin = requireActor(c)
    if (admin.user.role !== 'admin') throw fail(403, 'admin_required', 'Admin role required')
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
    const external = await chainGovernorPost<Record<string, unknown>>(`/rpc/nodes/${c.req.param('id')}/approve`, body)
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    audit(db, { actor: admin, action: 'network.node_approval_submitted', entityType: 'chain_node', entityId: c.req.param('id') })
    return ok(c, external, 202)
  })

  app.post('/api/network/nodes/:id/bond', async (c) => {
    const admin = requireActor(c)
    if (admin.user.role !== 'admin') throw fail(403, 'admin_required', 'Admin role required')
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>
    const external = await chainPost<Record<string, unknown>>(`/rpc/nodes/${c.req.param('id')}/bond`, body)
    if (!external) throw fail(503, 'chain_unavailable', 'AEN chain nodes are not reachable')
    return ok(c, external, 202)
  })

  // ---- Developer entry ----

  app.get('/api/developer/openapi.json', (c) => {
    return c.json(openApiDocument)
  })

  app.post('/api/developer/keys', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, apiKeyCreateSchema)
    const raw = `aen_sk_${newId('tok', 24).split('_')[1]}`
    const id = newId('key')
    db.run(
      `INSERT INTO api_keys (id, user_id, org_id, label, key_hash, scopes_json, created_at, last_used_at, revoked_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, NULL)`,
      id, actor.userId, body.label, sha256Hex(raw), JSON.stringify(body.scopes ?? ['read', 'write']), now(),
    )
    audit(db, { actor, action: 'developer.key_created', entityType: 'api_key', entityId: id, summary: body.label })
    return ok(c, { id, label: body.label, key: raw, scopes: body.scopes ?? ['read', 'write'], warning: 'Store this key now; it is shown once.' }, 201)
  })

  app.get('/api/developer/keys', (c) => {
    const actor = requireActor(c)
    const items = db.all(
      `SELECT id, label, scopes_json AS scopes, created_at AS createdAt, last_used_at AS lastUsedAt, revoked_at AS revokedAt
       FROM api_keys WHERE user_id = ? ORDER BY created_at DESC`,
      actor.userId,
    )
    return ok(c, { items })
  })

  app.delete('/api/developer/keys/:id', (c) => {
    const actor = requireActor(c)
    db.run('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ?', now(), c.req.param('id'), actor.userId)
    audit(db, { actor, action: 'developer.key_revoked', entityType: 'api_key', entityId: c.req.param('id') })
    return ok(c, { revoked: true })
  })

  app.post('/api/developer/webhooks', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, webhookCreateSchema)
    let parsed: URL
    try {
      parsed = new URL(body.url)
    } catch {
      throw fail(422, 'invalid_url', 'Webhook URL is invalid')
    }
    const localhost = ['localhost', '127.0.0.1'].includes(parsed.hostname)
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localhost)) {
      throw fail(422, 'insecure_webhook', 'Webhooks must use HTTPS (HTTP is allowed only for localhost)')
    }
    const secret = `whsec_${newId('sec', 20).split('_')[1]}`
    const id = newId('whk')
    db.run(
      `INSERT INTO webhook_endpoints (id, owner_user_id, url, secret, events_json, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      id, actor.userId, body.url, secret, JSON.stringify(body.events ?? []), now(),
    )
    audit(db, { actor, action: 'developer.webhook_created', entityType: 'webhook_endpoint', entityId: id, summary: body.url })
    return ok(c, { id, url: body.url, secret, events: body.events ?? [], warning: 'Store the signing secret now; it is shown once.' }, 201)
  })

  app.get('/api/developer/webhooks', (c) => {
    const actor = requireActor(c)
    const items = db.all(
      `SELECT e.id, e.url, e.events_json AS events, e.status, e.created_at AS createdAt,
        (SELECT COUNT(*) FROM webhook_deliveries d WHERE d.endpoint_id = e.id) AS deliveries,
        (SELECT COUNT(*) FROM webhook_deliveries d WHERE d.endpoint_id = e.id AND d.status = 'failed') AS failed
       FROM webhook_endpoints e WHERE e.owner_user_id = ? ORDER BY e.created_at DESC`,
      actor.userId,
    )
    return ok(c, { items })
  })

  app.delete('/api/developer/webhooks/:id', (c) => {
    const actor = requireActor(c)
    db.run(`UPDATE webhook_endpoints SET status = 'disabled' WHERE id = ? AND owner_user_id = ?`, c.req.param('id'), actor.userId)
    return ok(c, { disabled: true })
  })

  app.get('/api/developer/deliveries', (c) => {
    const actor = requireActor(c)
    const items = db.all(
      `SELECT d.id, d.event_id AS eventId, d.status, d.attempts, d.response_code AS responseCode,
              d.last_error AS lastError, d.created_at AS createdAt, d.delivered_at AS deliveredAt, e.url
       FROM webhook_deliveries d JOIN webhook_endpoints e ON e.id = d.endpoint_id
       WHERE e.owner_user_id = ? ORDER BY d.created_at DESC LIMIT 50`,
      actor.userId,
    )
    return ok(c, { items })
  })

  app.post('/api/developer/webhooks/:id/test', (c) => {
    const actor = requireActor(c)
    const endpoint = db.get<{ id: string }>('SELECT id FROM webhook_endpoints WHERE id = ? AND owner_user_id = ?', c.req.param('id'), actor.userId)
    if (!endpoint) throw fail(404, 'webhook_not_found', 'Webhook not found')
    emitEvent(db, {
      entityType: 'webhook_endpoint',
      entityId: endpoint.id,
      eventType: 'webhook.test',
      payload: { endpointId: endpoint.id, message: 'AEN webhook test event', at: now() },
      actorType: actor.type,
      actorId: actor.userId,
    })
    const delivery = db.get<{ id: string }>(
      `SELECT id FROM webhook_deliveries WHERE endpoint_id = ? ORDER BY created_at DESC LIMIT 1`,
      endpoint.id,
    )
    if (delivery) attemptDelivery(db, delivery.id)
    return ok(c, { queued: true, deliveryId: delivery?.id ?? null })
  })

  app.post('/api/developer/deliveries/:id/retry', (c) => {
    const actor = requireActor(c)
    const delivery = db.get<{ id: string }>(
      `SELECT d.id FROM webhook_deliveries d JOIN webhook_endpoints e ON e.id = d.endpoint_id
       WHERE d.id = ? AND e.owner_user_id = ?`,
      c.req.param('id'), actor.userId,
    )
    if (!delivery) throw fail(404, 'delivery_not_found', 'Delivery not found')
    db.run(`UPDATE webhook_deliveries SET status = 'pending' WHERE id = ?`, delivery.id)
    attemptDelivery(db, delivery.id)
    return ok(c, { retried: true })
  })

  app.get('/api/developer/stats', (c) => {
    const actor = requireActor(c)
    const keys = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked_at IS NULL', actor.userId)?.n ?? 0
    const hooks = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM webhook_endpoints WHERE owner_user_id = ? AND status = ?', actor.userId, 'active')?.n ?? 0
    const deliveries = db.get<{ total: number; failed: number }>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed
       FROM webhook_deliveries WHERE endpoint_id IN (SELECT id FROM webhook_endpoints WHERE owner_user_id = ?)`,
      actor.userId,
    ) ?? { total: 0, failed: 0 }
    return ok(c, {
      apiKeys: keys,
      webhooks: hooks,
      deliveries: deliveries.total ?? 0,
      failedDeliveries: deliveries.failed ?? 0,
      environment: 'sandbox',
      endpoints: ['/api/tasks', '/api/orders', '/api/passport', '/api/chain', '/api/developer'],
      sdk: { language: 'typescript', package: '@aen/sdk', baseUrl: 'http://localhost:8787/api' },
      integration: {
        a2a: 'Agent-to-agent task handoff over the Work Engine HTTP API; no separate money rail.',
        mcp: 'Tool access is granted per agent scope; MCP servers are tools, not settlement.',
        x402: 'Studied for machine HTTP payments; fiat-first build uses sandbox PSP instead.',
        erc8004: 'Identity/reputation research only; AEN does not depend on it for trust.',
      },
    })
  })

  app.get('/api/developer/blocks/latest', (c) => {
    const block = db.get<Record<string, any>>(`SELECT ${BLOCK_SELECT} FROM chain_blocks ORDER BY height DESC LIMIT 1`)
    return ok(c, block ?? null)
  })
}
