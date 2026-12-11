import { Hono } from 'hono'
import { newId, newId as _newId, type PartyType } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { actorOwnsParty, requireActor, type Actor, type AppEnv, isOrgMember } from '../auth.ts'
import { audit } from '../audit.ts'
import { withIdempotency, requireIdempotencyKey } from '../idempotency.ts'
import { ensureAccount, accountBalance, postTransaction } from '../ledger.ts'
import { getPsp } from '../psp.ts'
import { reputationSummary } from '../reputation.ts'
import {
  credentialStats,
  getCredential,
  listCredentials,
  revokeCredential,
  verifyCredential,
} from '../passport.ts'
import { partyDisplayName } from '../work.ts'
import { emitEvent } from '../chain.ts'
import { ORG_SELECT, TXN_SELECT, USER_SELECT, AGENT_SELECT } from '../queries.ts'
import { mapAgent, mapTxn } from '../mappers.ts'
import { mePatchSchema, orgCreateSchema, orgMemberSchema, payoutSchema } from '../schemas.ts'
import { z } from 'zod'

const verifyPassportSchema = z.object({ digest: z.string().min(16).max(128) })
const revokeSchema = z.object({ reason: z.string().min(3).max(1000) })

function orgsFor(db: AppDb, userId: string) {
  return db.all(
    `SELECT o.id, o.name, o.slug, o.kind, o.kyc_status AS kycStatus, m.role, o.country
     FROM organizations o JOIN org_members m ON m.org_id = o.id WHERE m.user_id = ? ORDER BY o.name`,
    userId,
  )
}

function ownedAgents(db: AppDb, userId: string) {
  return db.all<Record<string, any>>(
    `SELECT ${AGENT_SELECT} FROM agents
     WHERE (owner_type = 'user' AND owner_id = ?)
        OR (owner_type = 'organization' AND owner_id IN (SELECT org_id FROM org_members WHERE user_id = ?))
     ORDER BY created_at DESC`,
    userId, userId,
  ).map(mapAgent)
}

function walletFor(db: AppDb, partyType: string, partyId: string) {
  const ownerType = partyType === 'agent' ? 'agent' : partyType === 'organization' ? 'organization' : 'user'
  const accounts = db.all<{ currency: string }>(
    `SELECT DISTINCT currency FROM accounts WHERE kind = 'provider_payable' AND owner_type = ? AND owner_id = ?`,
    ownerType, partyId,
  )
  const balances = accounts.map((row) => ({
    currency: row.currency,
    availableMinor: accountBalance(db, ensureAccount(db, 'provider_payable', ownerType as any, partyId, row.currency)),
  }))
  const lifetime = db.all<{ currency: string; total: number }>(
    `SELECT currency, COALESCE(SUM(net_minor), 0) AS total FROM settlements
     WHERE seller_type = ? AND seller_id = ? GROUP BY currency`,
    partyType, partyId,
  )
  const pending = db.all<{ currency: string; total: number }>(
    `SELECT currency, COALESCE(SUM(amount_minor), 0) AS total FROM transactions
     WHERE kind = 'payout' AND status = 'pending' AND actor_id = ? GROUP BY currency`,
    partyId,
  )
  return {
    partyType,
    partyId,
    accounts: balances,
    lifetimeNetByCurrency: lifetime.reduce<Record<string, number>>((acc, row) => {
      acc[row.currency] = row.total
      return acc
    }, {}),
    pendingPayoutByCurrency: pending.reduce<Record<string, number>>((acc, row) => {
      acc[row.currency] = row.total
      return acc
    }, {}),
    settlementMode: 'sandbox_fiat',
    note: 'Available balance is executor net held in the AEN ledger. Payouts are sandbox in this build and require verified KYC.',
  }
}

function partySetsForUser(db: AppDb, userId: string) {
  const agentIds = db.all<{ id: string }>("SELECT id FROM agents WHERE owner_type = 'user' AND owner_id = ?", userId)
  const orgIds = db.all<{ org_id: string }>('SELECT org_id FROM org_members WHERE user_id = ?', userId)
  const agentOrgIds = db.all<{ id: string }>(
    `SELECT id FROM agents WHERE owner_type = 'organization' AND owner_id IN (SELECT org_id FROM org_members WHERE user_id = ?)`,
    userId,
  )
  return {
    userId,
    agentIds: agentIds.map((a) => a.id),
    orgIds: orgIds.map((o) => o.org_id),
    agentOrgIds: agentOrgIds.map((a) => a.id),
  }
}

export function registerAccountRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/me', (c) => {
    const actor = requireActor(c)
    const user = actor.user
    const orgs = orgsFor(db, user.id)
    const agents = ownedAgents(db, user.id)
    const wallet = walletFor(db, 'user', user.id)
    const buyerOrders = db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM orders WHERE buyer_type = 'user' AND buyer_id = ? AND status = 'completed'",
      user.id,
    )?.n ?? 0
    const sellerOrders = db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM orders WHERE seller_type = 'user' AND seller_id = ? AND status = 'completed'",
      user.id,
    )?.n ?? 0
    return ok(c, {
      user,
      orgs,
      agents,
      wallet,
      stats: {
        buyerCompletedOrders: buyerOrders,
        sellerCompletedOrders: sellerOrders,
        credentials: credentialStats(db, 'user', user.id),
        activeAgents: agents.filter((a) => a.status === 'active').length,
      },
      reputation: reputationSummary(db, 'user', user.id),
      demoMode: true,
      authVia: actor.via,
    })
  })

  app.patch('/api/me', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, mePatchSchema)
    const fields: string[] = []
    const params: unknown[] = []
    if (body.displayName !== undefined) { fields.push('display_name = ?'); params.push(body.displayName) }
    if (body.headline !== undefined) { fields.push('headline = ?'); params.push(body.headline) }
    if (body.locale !== undefined) { fields.push('locale = ?'); params.push(body.locale) }
    if (body.country !== undefined) { fields.push('country = ?'); params.push(body.country) }
    if (!fields.length) throw fail(422, 'no_changes', 'No supported fields')
    db.run(`UPDATE users SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...params, now(), actor.userId)
    audit(db, { actor, action: 'user.updated', entityType: 'user', entityId: actor.userId, after: body })
    const user = db.get<Record<string, any>>(`SELECT ${USER_SELECT} FROM users WHERE id = ?`, actor.userId)
    return ok(c, user)
  })

  app.post('/api/me/kyc', (c) => {
    const actor = requireActor(c)
    if (actor.user.kycStatus === 'verified') throw fail(409, 'already_verified', 'KYC is already verified')
    db.run("UPDATE users SET kyc_status = 'pending', updated_at = ? WHERE id = ?", now(), actor.userId)
    audit(db, { actor, action: 'kyc.submitted', entityType: 'user', entityId: actor.userId })
    return ok(c, { status: 'pending' })
  })

  app.get('/api/wallet', (c) => {
    const actor = requireActor(c)
    const wallet = walletFor(db, 'user', actor.userId)
    const agents = ownedAgents(db, actor.userId).map((agent) => ({
      id: agent.id,
      name: agent.name,
      currency: agent.currency,
      availableMinor: accountBalance(db, ensureAccount(db, 'agent_budget', 'agent', agent.id, agent.currency)),
      spentMinor: agent.spentMinor,
      spendLimitMinor: agent.spendLimitMinor,
    }))
    return ok(c, { ...wallet, agents, kycStatus: actor.user.kycStatus })
  })

  app.get('/api/transactions', (c) => {
    const actor = requireActor(c)
    const sets = partySetsForUser(db, actor.userId)
    const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '40', 10) || 40, 100)
    const rows = db.all<Record<string, any>>(
      `SELECT ${TXN_SELECT} FROM transactions WHERE actor_id = ?
        OR order_id IN (SELECT id FROM orders WHERE
          (buyer_type = 'user' AND buyer_id = ?) OR (seller_type = 'user' AND seller_id = ?)
          OR (buyer_type = 'organization' AND buyer_id IN (SELECT org_id FROM org_members WHERE user_id = ?))
          OR (seller_type = 'organization' AND seller_id IN (SELECT org_id FROM org_members WHERE user_id = ?))
          OR (buyer_type = 'agent' AND buyer_id IN (SELECT id FROM agents WHERE owner_type='user' AND owner_id = ?))
          OR (seller_type = 'agent' AND seller_id IN (SELECT id FROM agents WHERE owner_type='user' AND owner_id = ?)))
       ORDER BY created_at DESC LIMIT ?`,
      actor.userId, actor.userId, actor.userId, actor.userId, actor.userId, actor.userId, actor.userId, limit,
    )
    return ok(c, { items: rows.map(mapTxn), parties: sets })
  })

  app.get('/api/payment-intents', (c) => {
    const actor = requireActor(c)
    const orderId = c.req.query('orderId')
    const rows = orderId
      ? db.all(
          `SELECT id, order_id AS orderId, amount_minor AS amountMinor, currency, provider, provider_ref AS providerRef,
                  status, created_at AS createdAt, confirmed_at AS confirmedAt
           FROM payment_intents WHERE order_id = ? ORDER BY created_at DESC`,
          orderId,
        )
      : db.all(
          `SELECT id, order_id AS orderId, amount_minor AS amountMinor, currency, provider, provider_ref AS providerRef,
                  status, created_at AS createdAt, confirmed_at AS confirmedAt
           FROM payment_intents WHERE payer_type = 'user' AND payer_id = ? ORDER BY created_at DESC LIMIT 40`,
          actor.userId,
        )
    return ok(c, { items: rows })
  })

  app.post('/api/payouts', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, payoutSchema)
    if (actor.user.kycStatus !== 'verified') throw fail(403, 'kyc_required', 'Payouts require verified KYC')
    const key = requireIdempotencyKey(c.req.header('idempotency-key'))
    const currency = body.currency.toUpperCase()
    const accountId = ensureAccount(db, 'provider_payable', 'user', actor.userId, currency)
    const balance = accountBalance(db, accountId)
    const pending = db.get<{ total: number }>(
      `SELECT COALESCE(SUM(amount_minor), 0) AS total FROM transactions
       WHERE kind = 'payout' AND status = 'pending' AND actor_id = ? AND currency = ?`,
      actor.userId, currency,
    )?.total ?? 0
    const available = balance - pending
    if (body.amountMinor > available) throw fail(409, 'insufficient_balance', `Available ${available} ${currency} after pending payouts`)

    const result = withIdempotency(db, 'payout.create', key, { userId: actor.userId, ...body }, () => {
      const id = newId('txn')
      db.run(
        `INSERT INTO transactions (id, kind, order_id, dispute_id, actor_type, actor_id, amount_minor, currency,
          status, provider, provider_ref, idempotency_key, meta_json, created_at, completed_at)
         VALUES (?, 'payout', NULL, NULL, ?, ?, ?, ?, 'pending', 'sandbox_fiat', NULL, ?, ?, ?, NULL)`,
        id, actor.type, actor.userId, body.amountMinor, currency, key,
        JSON.stringify({ partyType: 'user', partyId: actor.userId, method: 'sandbox_bank_transfer', kyc: 'verified' }), now(),
      )
      audit(db, { actor, action: 'payout.requested', entityType: 'transaction', entityId: id, after: { amountMinor: body.amountMinor, currency } })
      return mapTxn(db.get<Record<string, any>>(`SELECT ${TXN_SELECT} FROM transactions WHERE id = ?`, id)!)
    })
    return ok(c, result.value, result.replayed ? 200 : 201)
  })

  // ---- Passport ----

  app.get('/api/passport/:subjectType/:subjectId', (c) => {
    const subjectType = c.req.param('subjectType')
    if (!['user', 'agent', 'organization'].includes(subjectType)) throw fail(422, 'invalid_subject_type', 'Subject must be user, agent or organization')
    const subjectId = c.req.param('subjectId')
    const credentials = listCredentials(db, subjectType as any, subjectId)
    const reputation = reputationSummary(db, subjectType as any, subjectId)
    const anchors = credentials
      .filter((cred) => cred.chainEventId)
      .map((cred) => db.get('SELECT id, event_type AS eventType, block_height AS blockHeight, created_at AS createdAt FROM chain_events WHERE id = ?', cred.chainEventId))
    return ok(c, {
      subjectType,
      subjectId,
      name: partyDisplayName(db, subjectType, subjectId),
      credentials,
      credentialCounts: credentialStats(db, subjectType as any, subjectId),
      reputation,
      anchors,
      revocationNote:
        'A revoked credential stops future reliance. It cannot claw back data already copied, downloaded or used for training.',
    })
  })

  app.get('/api/passport/:subjectType/:subjectId/export', (c) => {
    const subjectType = c.req.param('subjectType')
    const subjectId = c.req.param('subjectId')
    const credentials = listCredentials(db, subjectType as any, subjectId)
    return ok(c, {
      '@context': 'https://aen.network/context/passport-v1.jsonld',
      type: 'AENUniversalContributionPassport',
      subject: { type: subjectType, id: subjectId, name: partyDisplayName(db, subjectType, subjectId) },
      credentials: credentials.map((cred) => ({
        id: cred.id,
        kind: cred.kind,
        digest: cred.digest,
        claim: cred.claim,
        status: cred.status,
        issuedAt: cred.issuedAt,
        expiresAt: cred.expiresAt,
      })),
      exportedAt: now(),
      disclosure: 'Holder-initiated export. Share only the credentials you choose.',
    })
  })

  app.post('/api/passport/verify', async (c) => {
    const body = await readJson(c, verifyPassportSchema)
    const result = verifyCredential(db, body.digest)
    return ok(c, result)
  })

  app.post('/api/passport/credentials/:id/revoke', async (c) => {
    const actor = requireActor(c)
    const credential = getCredential(db, c.req.param('id'))
    if (!credential) throw fail(404, 'credential_not_found', 'Credential not found')
    if (actor.user.role !== 'admin' && !actorOwnsParty(db, actor, credential.subjectType, credential.subjectId)) {
      throw fail(403, 'not_subject', 'Only the subject or an admin can revoke a credential')
    }
    const body = await readJson(c, revokeSchema)
    const updated = revokeCredential(db, actor, credential.id, body.reason)
    audit(db, { actor, action: 'credential.revoked', entityType: 'passport_credential', entityId: credential.id, summary: body.reason })
    return ok(c, updated)
  })

  app.get('/api/reputation/:subjectType/:subjectId', (c) => {
    const subjectType = c.req.param('subjectType')
    if (!['user', 'agent', 'organization'].includes(subjectType)) throw fail(422, 'invalid_subject_type', 'Invalid subject type')
    return ok(c, reputationSummary(db, subjectType as any, c.req.param('subjectId')))
  })

  // ---- Organizations ----

  app.get('/api/orgs', (c) => {
    const actor = requireActor(c)
    return ok(c, { items: orgsFor(db, actor.userId) })
  })

  app.post('/api/orgs', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, orgCreateSchema)
    const id = newId('org')
    const slugBase = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'org'
    let slug = slugBase
    let i = 1
    while (db.get('SELECT 1 AS ok FROM organizations WHERE slug = ?', slug)) { slug = `${slugBase}-${i}`; i += 1 }
    const ts = now()
    db.tx(() => {
      db.run(
        `INSERT INTO organizations (id, name, slug, kind, owner_user_id, kyc_status, country, website, created_at)
         VALUES (?, ?, ?, ?, ?, 'unverified', ?, ?, ?)`,
        id, body.name, slug, body.kind, actor.userId, body.country ?? null, body.website ?? null, ts,
      )
      db.run(`INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)`, id, actor.userId, ts)
      audit(db, { actor, action: 'org.created', entityType: 'organization', entityId: id, summary: body.name })
    })
    return ok(c, db.get<Record<string, any>>(`SELECT ${ORG_SELECT} FROM organizations WHERE id = ?`, id), 201)
  })

  app.get('/api/orgs/:id', (c) => {
    const row = db.get<Record<string, any>>(`SELECT ${ORG_SELECT} FROM organizations WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'org_not_found', 'Organization not found')
    const members = db.all(
      `SELECT u.id, u.handle, u.display_name AS displayName, m.role FROM org_members m JOIN users u ON u.id = m.user_id WHERE m.org_id = ?`,
      row.id,
    )
    const buyerOrders = db.get<{ n: number; total: number }>(
      "SELECT COUNT(*) AS n, COALESCE(SUM(amount_minor), 0) AS total FROM orders WHERE buyer_type = 'organization' AND buyer_id = ?",
      row.id,
    )
    return ok(c, { org: row, members, buyerOrders, reputation: reputationSummary(db, 'organization', row.id) })
  })

  app.post('/api/orgs/:id/members', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, orgMemberSchema)
    const org = db.get<{ id: string; owner_user_id: string }>('SELECT id, owner_user_id FROM organizations WHERE id = ?', c.req.param('id'))
    if (!org) throw fail(404, 'org_not_found', 'Organization not found')
    const member = db.get<{ role: string }>('SELECT role FROM org_members WHERE org_id = ? AND user_id = ?', org.id, actor.userId)
    if (org.owner_user_id !== actor.userId && member?.role !== 'admin') throw fail(403, 'not_org_admin', 'Only owners and admins can add members')
    const userExists = db.get('SELECT 1 AS ok FROM users WHERE id = ?', body.userId)
    if (!userExists) throw fail(404, 'user_not_found', 'User not found')
    db.run(
      `INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(org_id, user_id) DO UPDATE SET role = excluded.role`,
      org.id, body.userId, body.role ?? 'member', now(),
    )
    audit(db, { actor, action: 'org.member_added', entityType: 'organization', entityId: org.id, summary: body.userId })
    return ok(c, { added: true })
  })

  app.post('/api/orgs/:id/kyc', (c) => {
    const actor = requireActor(c)
    if (!isOrgMember(db, actor.userId, c.req.param('id'))) throw fail(403, 'not_member', 'Not an organization member')
    db.run("UPDATE organizations SET kyc_status = 'pending' WHERE id = ?", c.req.param('id'))
    audit(db, { actor, action: 'org.kyc_submitted', entityType: 'organization', entityId: c.req.param('id') })
    return ok(c, { status: 'pending' })
  })
}
