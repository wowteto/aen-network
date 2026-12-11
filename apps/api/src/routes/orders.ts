import { Hono } from 'hono'
import type { AppDb } from '../db.ts'
import { parseJson } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { actorOwnsParty, requireActor, type AppEnv, type Actor } from '../auth.ts'
import { withIdempotency, requireIdempotencyKey } from '../idempotency.ts'
import {
  loadOrder,
  fundOrder,
  startOrder,
  deliverOrder,
  verifyOrder,
  autoVerifyOrder,
  releaseOrder,
  openDispute,
  cancelOrder,
  createSubtask,
  partyDisplayName,
} from '../work.ts'
import { transactionEntries } from '../ledger.ts'
import { maybeSeal } from '../chain.ts'
import { config } from '../config.ts'
import { audit } from '../audit.ts'
import {
  DELIVERABLE_SELECT,
  DISPUTE_SELECT,
  LICENSE_SELECT,
  ORDER_SELECT,
  SETTLEMENT_SELECT,
  TXN_SELECT,
  VERIFICATION_SELECT,
} from '../queries.ts'
import {
  mapDeliverable,
  mapDispute,
  mapLicense,
  mapOrder,
  mapSettlement,
  mapTxn,
  mapVerification,
} from '../mappers.ts'
import { deliverSchema, disputeSchema, fundSchema, subtaskSchema, verifySchema } from '../schemas.ts'

export function buildOrderDetail(db: AppDb, orderId: string, actor?: Actor) {
  const order = loadOrder(db, orderId)
  if (!order) throw fail(404, 'order_not_found', 'Order not found')

  const buyerName = partyDisplayName(db, order.buyerType, order.buyerId)
  const sellerName = partyDisplayName(db, order.sellerType, order.sellerId)
  const agentOwnerName = order.agentOwnerType && order.agentOwnerId
    ? partyDisplayName(db, order.agentOwnerType, order.agentOwnerId)
    : null
  const task = order.taskId
    ? db.get<{ id: string; title: string; category: string; status: string }>(
        'SELECT id, title, category, status FROM tasks WHERE id = ?',
        order.taskId,
      )
    : null
  const deliverables = db
    .all<Record<string, any>>(
      `SELECT ${DELIVERABLE_SELECT} FROM deliverables WHERE order_id = ? ORDER BY created_at ASC`,
      orderId,
    )
    .map(mapDeliverable)
  const verifications = db
    .all<Record<string, any>>(
      `SELECT ${VERIFICATION_SELECT} FROM verification_records WHERE order_id = ? ORDER BY created_at ASC`,
      orderId,
    )
    .map(mapVerification)
  const disputeRow = db.get<Record<string, any>>(
    `SELECT ${DISPUTE_SELECT} FROM disputes WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`,
    orderId,
  )
  const dispute = disputeRow ? mapDispute(disputeRow) : null
  const settlementRow = db.get<Record<string, any>>(`SELECT ${SETTLEMENT_SELECT} FROM settlements WHERE order_id = ?`, orderId)
  const settlement = settlementRow ? mapSettlement(settlementRow) : null
  const licenseRow = db.get<Record<string, any>>(
    `SELECT ${LICENSE_SELECT} FROM licenses WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`,
    orderId,
  )
  const license = licenseRow ? mapLicense(licenseRow) : null
  const txns = db
    .all<Record<string, any>>(`SELECT ${TXN_SELECT} FROM transactions WHERE order_id = ? ORDER BY created_at ASC`, orderId)
    .map((row) => {
      const txn = mapTxn(row)
      return { ...txn, entries: transactionEntries(db, txn.id) }
    })

  const children = db
    .all<Record<string, any>>(`SELECT ${ORDER_SELECT} FROM orders WHERE parent_order_id = ? ORDER BY created_at ASC`, orderId)
    .map(mapOrder)
    .map((child) => ({ ...child, sellerName: partyDisplayName(db, child.sellerType, child.sellerId) }))

  const childGross = children.reduce((sum, child) => sum + child.amountMinor, 0)
  const childFees = children.reduce((sum, child) => sum + child.feeMinor, 0)
  const net = order.amountMinor - order.feeMinor
  const costs = {
    buyerPaidMinor: order.amountMinor,
    platformFeeMinor: order.feeMinor,
    sellerGrossMinor: order.amountMinor,
    sellerNetMinor: net,
    procuredSubtaskMinor: childGross,
    subtaskFeesMinor: childFees,
    executorMarginMinor: net - childGross,
    platformRevenueMinor: order.feeMinor + childFees,
    currency: order.currency,
    note: 'Executor margin = seller net minus procured subtask spend, before the executor’s own runtime costs.',
  }

  const audits = db.all<{
    id: string
    action: string
    actorType: string
    actorId: string | null
    summary: string | null
    createdAt: string
  }>(
    `SELECT id, action, actor_type AS actorType, actor_id AS actorId, summary, created_at AS createdAt
     FROM audit_logs WHERE (entity_type = 'order' AND entity_id = ?)
       OR (entity_type = 'dispute' AND entity_id IN (SELECT id FROM disputes WHERE order_id = ?))
     ORDER BY created_at ASC LIMIT 100`,
    orderId, orderId,
  )
  const events = db.all<{ id: string; eventType: string; createdAt: string; payloadJson: string }>(
    `SELECT id, event_type AS eventType, created_at AS createdAt, payload_json AS payloadJson
     FROM chain_events WHERE entity_type = 'order' AND entity_id = ? ORDER BY seq ASC`,
    orderId,
  )
  const timeline = [
    ...audits.map((a) => ({ id: a.id, source: 'audit' as const, type: a.action, at: a.createdAt, actorType: a.actorType, summary: a.summary, payload: null as unknown })),
    ...events.map((e) => ({ id: e.id, source: 'chain' as const, type: e.eventType, at: e.createdAt, actorType: null, summary: null, payload: parseJson<Record<string, unknown>>(e.payloadJson, {}) })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())

  const ownsBuyer = actor ? actorOwnsParty(db, actor, order.buyerType, order.buyerId) : false
  const ownsSeller = actor ? actorOwnsParty(db, actor, order.sellerType, order.sellerId) : false
  const isAdmin = actor?.user.role === 'admin'
  const disputeOpen = order.disputeStatus === 'open' || order.disputeStatus === 'reviewing'
  const can = {
    fund: ownsBuyer && order.status === 'created' && order.paymentStatus === 'unpaid',
    start: ownsSeller && order.status === 'funded',
    deliver: ownsSeller && ['funded', 'in_progress'].includes(order.status),
    verify: (ownsBuyer || isAdmin) && order.status === 'delivered',
    autoVerify: (ownsBuyer || ownsSeller || isAdmin) && order.status === 'delivered',
    release: (ownsBuyer || isAdmin) && order.status === 'verified' && !disputeOpen,
    dispute: (ownsBuyer || ownsSeller) && ['funded', 'in_progress', 'delivered', 'verified'].includes(order.status) && order.disputeStatus === 'none',
    cancel: ownsBuyer && ['created', 'funded'].includes(order.status),
    procure: ownsSeller && ['funded', 'in_progress', 'delivered'].includes(order.status),
  }

  return {
    order,
    buyerName,
    sellerName,
    agentOwnerName,
    task,
    deliverables,
    verifications,
    dispute,
    settlement,
    license,
    transactions: txns,
    children,
    costs,
    timeline,
    can,
    viewer: actor ? { userId: actor.userId, ownsBuyer, ownsSeller, isAdmin } : null,
    sandbox: true,
    fees: { bps: order.feeBps, feeMinor: order.feeMinor, minFeeMinor: config.minFeeMinor },
  }
}

export function registerOrderRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/orders', (c) => {
    const actor = requireActor(c)
    const role = c.req.query('role') ?? 'all'
    const status = c.req.query('status')
    const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '30', 10) || 30, 60)
    const clauses: string[] = ['1 = 1']
    const params: unknown[] = []
    if (role === 'buyer') {
      clauses.push(`((buyer_type = 'user' AND buyer_id = ?) OR (buyer_type = 'organization' AND buyer_id IN (SELECT org_id FROM org_members WHERE user_id = ?)) OR (buyer_type = 'agent' AND buyer_id IN (SELECT id FROM agents WHERE owner_type = 'user' AND owner_id = ?)))`)
      params.push(actor.userId, actor.userId, actor.userId)
    } else if (role === 'seller') {
      clauses.push(`((seller_type = 'user' AND seller_id = ?) OR (seller_type = 'organization' AND seller_id IN (SELECT org_id FROM org_members WHERE user_id = ?)) OR (seller_type = 'agent' AND seller_id IN (SELECT id FROM agents WHERE owner_type = 'user' AND owner_id = ?)))`)
      params.push(actor.userId, actor.userId, actor.userId)
    } else {
      clauses.push(`((buyer_type = 'user' AND buyer_id = ?) OR (seller_type = 'user' AND seller_id = ?)
        OR (buyer_type = 'organization' AND buyer_id IN (SELECT org_id FROM org_members WHERE user_id = ?))
        OR (seller_type = 'organization' AND seller_id IN (SELECT org_id FROM org_members WHERE user_id = ?))
        OR (buyer_type = 'agent' AND buyer_id IN (SELECT id FROM agents WHERE owner_type = 'user' AND owner_id = ?))
        OR (seller_type = 'agent' AND seller_id IN (SELECT id FROM agents WHERE owner_type = 'user' AND owner_id = ?)))`)
      params.push(actor.userId, actor.userId, actor.userId, actor.userId, actor.userId, actor.userId)
    }
    if (status) {
      const statuses = status.split(',').map((s) => s.trim()).filter(Boolean)
      clauses.push(`status IN (${statuses.map(() => '?').join(',')})`)
      params.push(...statuses)
    }
    const rows = db.all<Record<string, any>>(
      `SELECT ${ORDER_SELECT} FROM orders WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT ?`,
      ...params,
      limit,
    )
    const items = rows.map((row) => {
      const order = mapOrder(row)
      const task = order.taskId ? db.get<{ title: string }>('SELECT title FROM tasks WHERE id = ?', order.taskId) : null
      const terms = order.terms as Record<string, unknown> | null
      const counterpartyType = order.buyerType === 'user' && order.buyerId === actor.userId ? order.sellerType : order.buyerType
      const counterpartyId = order.buyerType === 'user' && order.buyerId === actor.userId ? order.sellerId : order.buyerId
      return {
        ...order,
        title: task?.title ?? String(terms?.serviceTitle ?? terms?.taskTitle ?? 'Order'),
        counterpartyName: partyDisplayName(db, counterpartyType, counterpartyId),
      }
    })
    return ok(c, { items })
  })

  app.get('/api/orders/:id', (c) => {
    return ok(c, buildOrderDetail(db, c.req.param('id'), c.get('actor')))
  })

  app.post('/api/orders/:id/fund', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, fundSchema)
    const key = requireIdempotencyKey(c.req.header('idempotency-key'))
    const result = withIdempotency(db, 'order.fund', key, { orderId: c.req.param('id'), body }, () =>
      fundOrder(db, actor, c.req.param('id'), body, c.req.header('x-forwarded-for') ?? null),
    )
    return ok(c, result.value, result.replayed ? 200 : 201)
  })

  app.post('/api/orders/:id/start', (c) => {
    const actor = requireActor(c)
    return ok(c, startOrder(db, actor, c.req.param('id'), c.req.header('x-forwarded-for') ?? null))
  })

  app.post('/api/orders/:id/deliver', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, deliverSchema)
    return ok(c, deliverOrder(db, actor, c.req.param('id'), body, c.req.header('x-forwarded-for') ?? null), 201)
  })

  app.post('/api/orders/:id/verify', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, verifySchema)
    return ok(c, verifyOrder(db, actor, c.req.param('id'), body, c.req.header('x-forwarded-for') ?? null))
  })

  app.post('/api/orders/:id/auto-verify', (c) => {
    const actor = requireActor(c)
    return ok(c, autoVerifyOrder(db, actor, c.req.param('id'), c.req.header('x-forwarded-for') ?? null))
  })

  app.post('/api/orders/:id/release', (c) => {
    const actor = requireActor(c)
    const key = requireIdempotencyKey(c.req.header('idempotency-key'))
    const result = withIdempotency(db, 'order.release', key, { orderId: c.req.param('id') }, () =>
      releaseOrder(db, actor, c.req.param('id'), c.req.header('x-forwarded-for') ?? null),
    )
    return ok(c, result.value)
  })

  app.post('/api/orders/:id/dispute', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, disputeSchema)
    const result = openDispute(db, actor, c.req.param('id'), body, c.req.header('x-forwarded-for') ?? null)
    audit(db, { actor, action: 'dispute.created_via_order', entityType: 'order', entityId: c.req.param('id') })
    return ok(c, result, 201)
  })

  app.post('/api/orders/:id/cancel', async (c) => {
    const actor = requireActor(c)
    let body: { reason?: string } = {}
    try {
      const raw = await c.req.json()
      if (raw && typeof raw.reason === 'string') body = { reason: raw.reason.slice(0, 2000) }
    } catch {
      body = {}
    }
    return ok(c, cancelOrder(db, actor, c.req.param('id'), body.reason, c.req.header('x-forwarded-for') ?? null))
  })

  app.post('/api/orders/:id/subtasks', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, subtaskSchema)
    const headerKey = c.req.header('idempotency-key')
    const execute = () => createSubtask(db, actor, c.req.param('id'), body, c.req.header('x-forwarded-for') ?? null)
    if (headerKey) {
      const result = withIdempotency(db, 'order.subtask', headerKey, { orderId: c.req.param('id'), body }, execute)
      return ok(c, result.value, result.replayed ? 200 : 201)
    }
    return ok(c, execute(), 201)
  })

  app.get('/api/orders/:id/costs', (c) => {
    const detail = buildOrderDetail(db, c.req.param('id'), c.get('actor'))
    return ok(c, detail.costs)
  })

  app.get('/api/orders/:id/timeline', (c) => {
    const detail = buildOrderDetail(db, c.req.param('id'), c.get('actor'))
    return ok(c, { items: detail.timeline })
  })
}
