import { Hono } from 'hono'
import { newId } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { requireAdmin, type AppEnv } from '../auth.ts'
import { audit, readAudit } from '../audit.ts'
import { accountBalance, ensureAccount, postTransaction } from '../ledger.ts'
import { getPsp } from '../psp.ts'
import { emitEvent, sealPending, countPending } from '../chain.ts'
import { resolveDispute, confirmManualFunding } from '../work.ts'
import { ORG_SELECT, TXN_SELECT, USER_SELECT } from '../queries.ts'
import { mapTxn } from '../mappers.ts'
import { kycReviewSchema, resolveDisputeSchema, skillReviewSchema } from '../schemas.ts'
import { z } from 'zod'

const kycTargetSchema = z.object({ subjectType: z.enum(['user', 'organization']), subjectId: z.string().min(3) })
const kycReviewFullSchema = kycTargetSchema.merge(kycReviewSchema)

export function registerAdminRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/admin/metrics', (c) => {
    requireAdmin(c)
    const gmv = db.get<{ gross: number; fee: number; net: number; n: number }>(
      `SELECT COALESCE(SUM(gross_minor),0) AS gross, COALESCE(SUM(fee_minor),0) AS fee,
              COALESCE(SUM(net_minor),0) AS net, COUNT(*) AS n FROM settlements`,
    ) ?? { gross: 0, fee: 0, net: 0, n: 0 }
    const orders = db.get<{ total: number; funded: number; completed: number; active: number; refunded: number }>(
      `SELECT COUNT(*) AS total,
        SUM(CASE WHEN status IN ('funded','in_progress','delivered','verified') THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS refunded,
        SUM(CASE WHEN payment_status IN ('funded','released','partially_refunded') THEN 1 ELSE 0 END) AS funded
       FROM orders`,
    ) ?? { total: 0, funded: 0, completed: 0, active: 0, refunded: 0 }
    const disputes = db.get<{ total: number; open: number }>(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN status <> 'resolved' THEN 1 ELSE 0 END) AS open FROM disputes`,
    ) ?? { total: 0, open: 0 }
    const refunded = db.get<{ total: number; n: number }>(
      "SELECT COALESCE(SUM(amount_minor),0) AS total, COUNT(*) AS n FROM transactions WHERE kind = 'refund'",
    ) ?? { total: 0, n: 0 }
    const repeatBuyers = db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM (SELECT buyer_type, buyer_id FROM orders WHERE status='completed' GROUP BY buyer_type, buyer_id HAVING COUNT(*) >= 2)`,
    )?.n ?? 0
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
    const daily = db.all<{ day: string; gross: number; fee: number; orders: number }>(
      `SELECT substr(released_at,1,10) AS day, COALESCE(SUM(gross_minor),0) AS gross,
              COALESCE(SUM(fee_minor),0) AS fee, COUNT(*) AS orders
       FROM settlements WHERE released_at >= ? GROUP BY day ORDER BY day`,
      new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString(),
    )
    const topProviders = db.all<{ partyType: string; partyId: string; net: number; orders: number }>(
      `SELECT seller_type AS partyType, seller_id AS partyId, COALESCE(SUM(net_minor),0) AS net, COUNT(*) AS orders
       FROM settlements GROUP BY seller_type, seller_id ORDER BY net DESC LIMIT 8`,
    )
    const liabilities = db.all<{ kind: string; currency: string; balance: number }>(
      `SELECT a.kind, a.currency,
        COALESCE(SUM(CASE WHEN le.direction='credit' THEN le.amount_minor ELSE -le.amount_minor END),0) AS balance
       FROM accounts a JOIN ledger_entries le ON le.account_id = a.id
       WHERE a.kind IN ('escrow','provider_payable','agent_budget','platform_revenue') GROUP BY a.kind, a.currency`,
    )
    const payouts = db.get<{ pending: number; paid: number }>(
      `SELECT SUM(CASE WHEN status='pending' THEN amount_minor ELSE 0 END) AS pending,
              SUM(CASE WHEN status='succeeded' THEN amount_minor ELSE 0 END) AS paid
       FROM transactions WHERE kind='payout'`,
    ) ?? { pending: 0, paid: 0 }
    const pendingSeal = countPending(db)

    return ok(c, {
      mode: 'sandbox',
      productionRevenue: false,
      gmv: { grossMinor: gmv.gross, feeMinor: gmv.fee, netMinor: gmv.net, settledOrders: gmv.n },
      takeRate: gmv.gross > 0 ? Math.round((gmv.fee / gmv.gross) * 10000) / 10000 : null,
      orders,
      disputes: { ...disputes, disputeRate: orders.funded > 0 ? Math.round(((disputes.total ?? 0) / orders.funded) * 10000) / 10000 : null },
      refunds: { count: refunded.n, amountMinor: refunded.total, refundRate: gmv.gross > 0 ? Math.round((refunded.total / gmv.gross) * 10000) / 10000 : null },
      repeatBuyers,
      mix: {
        humanHuman: mix?.hh ?? 0,
        humanAgent: mix?.ha ?? 0,
        agentHuman: mix?.ah ?? 0,
        agentAgent: mix?.aa ?? 0,
        hybrid: mix?.hybrid ?? 0,
        enterprise: mix?.enterprise ?? 0,
      },
      daily,
      topProviders,
      liabilities,
      payouts: { pendingMinor: payouts.pending ?? 0, paidMinor: payouts.paid ?? 0 },
      chain: { pendingEvents: pendingSeal },
      note: 'All financial metrics derive from sandbox ledger movements. They are not production revenue or GMV claims.',
    })
  })

  app.get('/api/admin/queue', (c) => {
    requireAdmin(c)
    const disputes = db.all(
      `SELECT d.id, d.order_id AS orderId, d.reason, d.status, d.created_at AS createdAt, d.evidence_json AS evidence,
              o.amount_minor AS amountMinor, o.currency
       FROM disputes d JOIN orders o ON o.id = d.order_id WHERE d.status <> 'resolved' ORDER BY d.created_at ASC`,
    )
    const payouts = db.all(
      `SELECT ${TXN_SELECT} FROM transactions WHERE kind = 'payout' AND status = 'pending' ORDER BY created_at ASC`,
    )
    const kycUsers = db.all(
      `SELECT ${USER_SELECT} FROM users WHERE kyc_status = 'pending' ORDER BY created_at ASC`,
    )
    const kycOrgs = db.all(
      `SELECT ${ORG_SELECT} FROM organizations WHERE kyc_status = 'pending' ORDER BY created_at ASC`,
    )
    const skills = db.all(
      `SELECT id, name, version, author_type AS authorType, author_id AS authorId, review_status AS reviewStatus, created_at AS createdAt
       FROM skills WHERE review_status = 'draft' ORDER BY created_at ASC`,
    )
    const manualPayments = db.all(
      `SELECT id, order_id AS orderId, amount_minor AS amountMinor, currency, provider, status, created_at AS createdAt
       FROM payment_intents WHERE status IN ('requires_confirmation','processing') ORDER BY created_at ASC`,
    )
    return ok(c, {
      disputes: disputes.map((d) => ({ ...d, evidence: JSON.parse((d.evidence as string) || '[]') })),
      payouts: payouts.map(mapTxn),
      kyc: { users: kycUsers, organizations: kycOrgs },
      skills,
      manualPayments,
    })
  })

  app.post('/api/admin/disputes/:id/resolve', async (c) => {
    const admin = requireAdmin(c)
    const body = await readJson(c, resolveDisputeSchema)
    const result = resolveDispute(db, admin, c.req.param('id'), body, c.req.header('x-forwarded-for') ?? null)
    return ok(c, result)
  })

  app.post('/api/admin/payments/:intentId/confirm', (c) => {
    const admin = requireAdmin(c)
    const result = confirmManualFunding(db, admin, c.req.param('intentId'), c.req.header('x-forwarded-for') ?? null)
    return ok(c, result)
  })

  app.post('/api/admin/payouts/:id/approve', (c) => {
    const admin = requireAdmin(c)
    const result = db.tx(() => {
      const txn = db.get<Record<string, any>>(`SELECT ${TXN_SELECT} FROM transactions WHERE id = ?`, c.req.param('id'))
      if (!txn) throw fail(404, 'payout_not_found', 'Payout not found')
      if (txn.kind !== 'payout') throw fail(422, 'not_a_payout', 'Transaction is not a payout')
      if (txn.status !== 'pending') throw fail(409, 'payout_not_pending', 'Payout is not pending')
      const meta = JSON.parse((txn.metaJson as string) || '{}') as { partyType?: string; partyId?: string }
      if (!meta.partyType || !meta.partyId) throw fail(422, 'missing_payout_party', 'Payout party missing')
      const partyType = meta.partyType as 'user' | 'agent' | 'organization'
      const accountId = ensureAccount(db, 'provider_payable', partyType === 'agent' ? 'agent' : partyType === 'organization' ? 'organization' : 'user', meta.partyId, txn.currency)
      const balance = accountBalance(db, accountId)
      if (balance < txn.amountMinor) throw fail(409, 'insufficient_payable', 'Provider payable balance is insufficient')
      const psp = getPsp()
      const payout = psp.payout({ partyType, partyId: meta.partyId, amountMinor: txn.amountMinor, currency: txn.currency, reference: txn.id })
      postTransaction(db, {
        kind: 'payout',
        transactionId: txn.id,
        actor: admin,
        amountMinor: txn.amountMinor,
        currency: txn.currency,
        provider: psp.name,
        providerRef: payout.providerRef,
        entries: [
          { accountId, direction: 'debit', amountMinor: txn.amountMinor, memo: 'Provider payout via sandbox PSP' },
          { accountId: ensureAccount(db, 'psp_clearing', 'platform', 'platform', txn.currency), direction: 'credit', amountMinor: txn.amountMinor, memo: 'Payout clearing' },
        ],
        meta: { payoutTransactionId: txn.id, sandbox: psp.mode !== 'live' },
      })
      if (payout.status === 'pending') {
        db.run(`UPDATE transactions SET status = 'pending' WHERE id = ?`, txn.id)
      }
      audit(db, { actor: admin, action: 'payout.approved', entityType: 'transaction', entityId: txn.id, after: { amountMinor: txn.amountMinor, currency: txn.currency } })
      emitEvent(db, {
        entityType: 'transaction',
        entityId: txn.id,
        eventType: 'payout.paid',
        payload: { transactionId: txn.id, amountMinor: txn.amountMinor, currency: txn.currency, partyType, sandbox: true, paidAt: now() },
        actorType: admin.type,
        actorId: admin.userId,
      })
      return { transaction: mapTxn(db.get<Record<string, any>>(`SELECT ${TXN_SELECT} FROM transactions WHERE id = ?`, txn.id)!), providerRef: payout.providerRef }
    })
    return ok(c, result)
  })

  app.get('/api/admin/disputes', (c) => {
    requireAdmin(c)
    const status = c.req.query('status') ?? 'open'
    const rows = db.all(
      `SELECT d.id, d.order_id AS orderId, d.reason, d.status, d.outcome, d.created_at AS createdAt,
              o.amount_minor AS amountMinor, o.currency, o.buyer_type AS buyerType, o.buyer_id AS buyerId,
              o.seller_type AS sellerType, o.seller_id AS sellerId
       FROM disputes d JOIN orders o ON o.id = d.order_id
       WHERE (? = 'all' OR d.status = ?) ORDER BY d.created_at DESC LIMIT 50`,
      status, status,
    )
    return ok(c, { items: rows })
  })

  app.get('/api/admin/kyc', (c) => {
    requireAdmin(c)
    const users = db.all(`SELECT ${USER_SELECT} FROM users WHERE kyc_status IN ('pending','unverified') ORDER BY created_at DESC LIMIT 50`)
    const orgs = db.all(`SELECT ${ORG_SELECT} FROM organizations WHERE kyc_status IN ('pending','unverified') ORDER BY created_at DESC LIMIT 50`)
    return ok(c, { users, organizations: orgs })
  })

  app.post('/api/admin/kyc/review', async (c) => {
    const admin = requireAdmin(c)
    const body = await readJson(c, kycReviewFullSchema)
    const target = { subjectType: body.subjectType, subjectId: body.subjectId }
    const review = { status: body.status }
    if (target.subjectType === 'user') {
      const user = db.get('SELECT 1 AS ok FROM users WHERE id = ?', target.subjectId)
      if (!user) throw fail(404, 'user_not_found', 'User not found')
      db.run('UPDATE users SET kyc_status = ?, updated_at = ? WHERE id = ?', review.status, now(), target.subjectId)
    } else {
      const org = db.get('SELECT 1 AS ok FROM organizations WHERE id = ?', target.subjectId)
      if (!org) throw fail(404, 'org_not_found', 'Organization not found')
      db.run('UPDATE organizations SET kyc_status = ? WHERE id = ?', review.status, target.subjectId)
    }
    audit(db, { actor: admin, action: 'kyc.reviewed', entityType: target.subjectType, entityId: target.subjectId, after: review })
    emitEvent(db, {
      entityType: target.subjectType,
      entityId: target.subjectId,
      eventType: 'kyc.reviewed',
      payload: { subjectType: target.subjectType, subjectId: target.subjectId, status: review.status, reviewedAt: now() },
      actorType: admin.type,
      actorId: admin.userId,
    })
    return ok(c, { reviewed: true, status: review.status })
  })

  app.post('/api/admin/skills/:id/review', async (c) => {
    const admin = requireAdmin(c)
    const body = await readJson(c, skillReviewSchema)
    const skill = db.get<{ id: string }>('SELECT id FROM skills WHERE id = ?', c.req.param('id'))
    if (!skill) throw fail(404, 'skill_not_found', 'Skill not found')
    db.run('UPDATE skills SET review_status = ?, updated_at = ? WHERE id = ?', body.status, now(), skill.id)
    audit(db, { actor: admin, action: 'skill.reviewed', entityType: 'skill', entityId: skill.id, after: { status: body.status } })
    return ok(c, { reviewed: true, status: body.status })
  })

  app.get('/api/admin/audit', (c) => {
    requireAdmin(c)
    return ok(c, { items: readAudit(db, { entityType: c.req.query('entityType') ?? undefined, entityId: c.req.query('entityId') ?? undefined, limit: 100 }) })
  })

  app.get('/api/admin/users', (c) => {
    requireAdmin(c)
    return ok(c, { items: db.all(`SELECT ${USER_SELECT} FROM users ORDER BY created_at DESC LIMIT 100`) })
  })
}
