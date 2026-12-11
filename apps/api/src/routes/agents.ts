import { Hono } from 'hono'
import { z } from 'zod'
import { newId, hashObject } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { actorOwnsParty, requireActor, type AppEnv } from '../auth.ts'
import { audit } from '../audit.ts'
import { emitEvent, maybeSeal } from '../chain.ts'
import { config } from '../config.ts'
import { agentBudgetSnapshot, expireGrants } from '../agent-budget.ts'
import { reputationSummary } from '../reputation.ts'
import { listCredentials, credentialStats } from '../passport.ts'
import { platformAccount, postTransaction } from '../ledger.ts'
import { partyDisplayName } from '../work.ts'
import {
  agentCreateSchema,
  agentPatchSchema,
  agentVersionSchema,
  grantSchema,
} from '../schemas.ts'
import { AGENT_SELECT, AGENT_VERSION_SELECT, GRANT_SELECT, SERVICE_SELECT, SETTLEMENT_SELECT } from '../queries.ts'
import { mapAgent, mapGrant } from '../mappers.ts'

const budgetTopUpSchema = z.object({ amountMinor: z.number().int().positive().max(100_000_000), grantId: z.string().optional() })

export function registerAgentRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/agents', (c) => {
    expireGrants(db)
    const q = (c.req.query('q') ?? '').trim()
    const category = c.req.query('category')
    const status = c.req.query('status') ?? 'active'
    const ownerType = c.req.query('ownerType')
    const ownerId = c.req.query('ownerId')
    const mine = c.req.query('mine') === '1'
    const actor = c.get('actor')
    const clauses: string[] = ['1 = 1']
    const params: unknown[] = []
    if (status !== 'all') { clauses.push('status = ?'); params.push(status) }
    if (q) { clauses.push('(name LIKE ? OR description LIKE ? OR handle LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`) }
    if (category) { clauses.push('category = ?'); params.push(category) }
    if (ownerType) { clauses.push('owner_type = ?'); params.push(ownerType) }
    if (ownerId) { clauses.push('owner_id = ?'); params.push(ownerId) }
    if (mine) {
      if (!actor) throw fail(401, 'authentication_required', 'Sign in to see your agents')
      clauses.push(`((owner_type = 'user' AND owner_id = ?) OR (owner_type = 'organization' AND owner_id IN (SELECT org_id FROM org_members WHERE user_id = ?)))`)
      params.push(actor.userId, actor.userId)
    }
    const rows = db.all<Record<string, any>>(
      `SELECT ${AGENT_SELECT} FROM agents WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT 60`,
      ...params,
    )
    const items = rows.map((row) => {
      const agent = mapAgent(row)
      const completed = db.get<{ n: number }>(
        `SELECT COUNT(*) AS n FROM orders WHERE seller_type = 'agent' AND seller_id = ? AND status = 'completed'`,
        agent.id,
      )?.n ?? 0
      const earnings = db.get<{ total: number }>(
        `SELECT COALESCE(SUM(net_minor), 0) AS total FROM settlements WHERE seller_type = 'agent' AND seller_id = ?`,
        agent.id,
      )?.total ?? 0
      const services = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM services WHERE agent_id = ? AND status = ?', agent.id, 'active')?.n ?? 0
      return {
        ...agent,
        ownerName: partyDisplayName(db, agent.ownerType, agent.ownerId),
        completedOrders: completed,
        lifetimeNetMinor: earnings,
        services,
      }
    })
    return ok(c, { items })
  })

  app.post('/api/agents', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, agentCreateSchema)
    const ownerType = body.ownerType ?? 'user'
    const ownerId = body.ownerId ?? (ownerType === 'user' ? actor.userId : null)
    if (!ownerId) throw fail(422, 'owner_required', 'Organization owners must provide ownerId')
    if (!actorOwnsParty(db, actor, ownerType, ownerId)) throw fail(403, 'not_owner', 'Actor does not own this agent owner')
    if (db.get('SELECT 1 AS ok FROM agents WHERE handle = ?', body.handle)) throw fail(409, 'handle_taken', 'Agent handle is taken')
    const category = body.category
    const currency = (body.currency ?? 'USD').toUpperCase()
    const spendLimit = body.spendLimitMinor
    const id = newId('agt')
    const ts = now()

    const agent = db.tx(() => {
      db.run(
        `INSERT INTO agents (id, handle, name, owner_type, owner_id, description, status, category, scopes_json,
          currency, spend_limit_minor, spent_minor, model_family, runtime, endpoint_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
        id, body.handle, body.name, ownerType, ownerId, body.description, category,
        JSON.stringify(body.scopes), currency, spendLimit, body.modelFamily ?? null,
        body.runtime ?? null, body.endpointUrl ?? null, ts, ts,
      )
      db.run(
        `INSERT INTO agent_versions (id, agent_id, version, model, config_hash, notes, status, created_at)
         VALUES (?, ?, '1.0.0', ?, ?, 'Initial registration', 'live', ?)`,
        newId('ver'),
        id,
        body.modelFamily ?? 'unspecified',
        hashObject({ agentId: id, model: body.modelFamily ?? 'unspecified', scopes: body.scopes, runtime: body.runtime ?? null }),
        ts,
      )
      if (spendLimit > 0) {
        db.run(
          `INSERT INTO agent_grants (id, agent_id, granted_by_user_id, scopes_json, spend_limit_minor, spent_minor, currency, expires_at, status, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, NULL, 'active', ?)`,
          newId('grn'), id, actor.userId, JSON.stringify(body.scopes), spendLimit, currency, ts,
        )
        const clearing = platformAccount(db, 'psp_clearing', currency)
        const budget = db.get<{ id: string }>(
          `SELECT id FROM accounts WHERE kind = 'agent_budget' AND owner_type = 'agent' AND owner_id = ? AND currency = ?`,
          id, currency,
        )?.id ?? null
        const budgetAccount = budget ?? (() => {
          const accountId = newId('acc')
          db.run(
            `INSERT INTO accounts (id, kind, owner_type, owner_id, currency, created_at)
             VALUES (?, 'agent_budget', 'agent', ?, ?, ?)`,
            accountId, id, currency, ts,
          )
          return accountId
        })()
        postTransaction(db, {
          kind: 'adjustment',
          actor,
          amountMinor: spendLimit,
          currency,
          provider: 'sandbox_fiat',
          entries: [
            { accountId: clearing, direction: 'debit', amountMinor: spendLimit, memo: 'Owner funds agent budget (sandbox)' },
            { accountId: budgetAccount, direction: 'credit', amountMinor: spendLimit, memo: 'Agent budget allocation' },
          ],
          meta: { agentId: id, purpose: 'agent_budget_funding', sandbox: true },
        })
      }
      audit(db, { actor, action: 'agent.registered', entityType: 'agent', entityId: id, summary: body.name, after: { ownerType, ownerId, spendLimit } })
      emitEvent(db, {
        entityType: 'agent',
        entityId: id,
        eventType: 'agent.registered',
        payload: { agentId: id, handle: body.handle, ownerType, category, scopes: body.scopes, registeredAt: ts },
        actorType: actor.type,
        actorId: actor.userId,
      })
      return mapAgent(db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, id)!)
    })
    maybeSeal(db, config.chainAutoSealEvents)
    return ok(c, agent, 201)
  })

  app.get('/api/agents/:id', (c) => {
    const actor = c.get('actor')
    const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'agent_not_found', 'Agent not found')
    const agent = mapAgent(row)
    const versions = db.all<Record<string, any>>(
      `SELECT ${AGENT_VERSION_SELECT} FROM agent_versions WHERE agent_id = ? ORDER BY created_at DESC`,
      agent.id,
    )
    const grants = db
      .all<Record<string, any>>(`SELECT ${GRANT_SELECT} FROM agent_grants WHERE agent_id = ? ORDER BY created_at DESC`, agent.id)
      .map(mapGrant)
    const services = db.all<Record<string, any>>(
      `SELECT ${SERVICE_SELECT} FROM services WHERE agent_id = ? ORDER BY created_at DESC`,
      agent.id,
    )
    const budget = agentBudgetSnapshot(db, agent.id)
    const reputation = reputationSummary(db, 'agent', agent.id)
    const credentials = listCredentials(db, 'agent', agent.id)
    const orders = db.all(
      `SELECT o.id, o.status, o.amount_minor AS amountMinor, o.currency, o.created_at AS createdAt,
              o.parent_order_id AS parentOrderId, o.seller_type AS sellerType, o.seller_id AS sellerId
       FROM orders o WHERE (o.seller_type = 'agent' AND o.seller_id = ?) OR (o.buyer_type = 'agent' AND o.buyer_id = ?)
       ORDER BY o.created_at DESC LIMIT 10`,
      agent.id, agent.id,
    )
    const earnings = db
      .all<Record<string, any>>(`SELECT ${SETTLEMENT_SELECT} FROM settlements WHERE seller_type = 'agent' AND seller_id = ? ORDER BY released_at DESC LIMIT 10`, agent.id)
    return ok(c, {
      agent,
      ownerName: partyDisplayName(db, agent.ownerType, agent.ownerId),
      ownerIsMe: actor ? actorOwnsParty(db, actor, agent.ownerType, agent.ownerId) : false,
      versions,
      grants,
      services,
      budget,
      reputation,
      credentials,
      credentialCounts: credentialStats(db, 'agent', agent.id),
      orders,
      earnings,
      scopes: agent.scopes,
    })
  })

  app.patch('/api/agents/:id', async (c) => {
    const actor = requireActor(c)
    const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'agent_not_found', 'Agent not found')
    const agent = mapAgent(row)
    if (!actorOwnsParty(db, actor, agent.ownerType, agent.ownerId)) throw fail(403, 'not_owner', 'Only the owner can update this agent')
    const body = await readJson(c, agentPatchSchema)
    const fields: string[] = []
    const params: unknown[] = []
    if (body.name !== undefined) { fields.push('name = ?'); params.push(body.name) }
    if (body.description !== undefined) { fields.push('description = ?'); params.push(body.description) }
    if (body.status !== undefined) { fields.push('status = ?'); params.push(body.status) }
    if (body.endpointUrl !== undefined) { fields.push('endpoint_url = ?'); params.push(body.endpointUrl) }
    if (!fields.length) throw fail(422, 'no_changes', 'No supported fields')
    db.run(`UPDATE agents SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...params, now(), agent.id)
    audit(db, { actor, action: 'agent.updated', entityType: 'agent', entityId: agent.id, after: body })
    return ok(c, mapAgent(db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, agent.id)!))
  })

  app.post('/api/agents/:id/versions', async (c) => {
    const actor = requireActor(c)
    const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'agent_not_found', 'Agent not found')
    const agent = mapAgent(row)
    if (!actorOwnsParty(db, actor, agent.ownerType, agent.ownerId)) throw fail(403, 'not_owner', 'Only the owner can publish a version')
    const body = await readJson(c, agentVersionSchema)
    const existing = db.get('SELECT 1 AS ok FROM agent_versions WHERE agent_id = ? AND version = ?', agent.id, body.version)
    if (existing) throw fail(409, 'version_exists', 'Version already exists')
    const id = newId('ver')
    db.run(
      `INSERT INTO agent_versions (id, agent_id, version, model, config_hash, notes, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'live', ?)`,
      id, agent.id, body.version, body.model, hashObject({ agentId: agent.id, version: body.version, model: body.model, notes: body.notes ?? null }), body.notes ?? null, now(),
    )
    audit(db, { actor, action: 'agent.version_published', entityType: 'agent', entityId: agent.id, summary: body.version })
    return ok(c, db.get(`SELECT ${AGENT_VERSION_SELECT} FROM agent_versions WHERE id = ?`, id), 201)
  })

  app.post('/api/agents/:id/grants', async (c) => {
    const actor = requireActor(c)
    const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'agent_not_found', 'Agent not found')
    const agent = mapAgent(row)
    if (!actorOwnsParty(db, actor, agent.ownerType, agent.ownerId)) throw fail(403, 'not_owner', 'Only the owner can grant permissions')
    const body = await readJson(c, grantSchema)
    if (body.expiresAt && new Date(body.expiresAt).getTime() <= Date.now()) throw fail(422, 'invalid_expiry', 'Grant expiry must be in the future')
    const currency = (body.currency ?? agent.currency).toUpperCase()
    if (currency !== agent.currency) throw fail(422, 'currency_mismatch', 'Grant currency must match agent currency')
    const id = newId('grn')
    db.run(
      `INSERT INTO agent_grants (id, agent_id, granted_by_user_id, scopes_json, spend_limit_minor, spent_minor, currency, expires_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, 'active', ?)`,
      id, agent.id, actor.userId, JSON.stringify(body.scopes), body.spendLimitMinor, currency, body.expiresAt ?? null, now(),
    )
    audit(db, { actor, action: 'agent.grant_created', entityType: 'agent', entityId: agent.id, after: { grantId: id, scopes: body.scopes, spendLimitMinor: body.spendLimitMinor } })
    return ok(c, mapGrant(db.get<Record<string, any>>(`SELECT ${GRANT_SELECT} FROM agent_grants WHERE id = ?`, id)!), 201)
  })

  app.post('/api/agents/:id/grants/:grantId/revoke', async (c) => {
    const actor = requireActor(c)
    const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'agent_not_found', 'Agent not found')
    const agent = mapAgent(row)
    if (!actorOwnsParty(db, actor, agent.ownerType, agent.ownerId)) throw fail(403, 'not_owner', 'Only the owner can revoke permissions')
    const grant = db.get('SELECT 1 AS ok FROM agent_grants WHERE id = ? AND agent_id = ?', c.req.param('grantId'), agent.id)
    if (!grant) throw fail(404, 'grant_not_found', 'Grant not found')
    db.run(`UPDATE agent_grants SET status = 'revoked' WHERE id = ?`, c.req.param('grantId'))
    audit(db, { actor, action: 'agent.grant_revoked', entityType: 'agent', entityId: agent.id, summary: c.req.param('grantId') })
    emitEvent(db, {
      entityType: 'agent',
      entityId: agent.id,
      eventType: 'agent.grant_revoked',
      payload: { agentId: agent.id, grantId: c.req.param('grantId'), revokedAt: now() },
      actorType: actor.type,
      actorId: actor.userId,
    })
    return ok(c, { revoked: true })
  })

  app.post('/api/agents/:id/budget', async (c) => {
    const actor = requireActor(c)
    const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'agent_not_found', 'Agent not found')
    const agent = mapAgent(row)
    if (!actorOwnsParty(db, actor, agent.ownerType, agent.ownerId)) throw fail(403, 'not_owner', 'Only the owner can fund this budget')
    const body = await readJson(c, budgetTopUpSchema)
    const result = db.tx(() => {
      const ts = now()
      const currency = agent.currency
      const budgetAccount = db.get<{ id: string }>(
        `SELECT id FROM accounts WHERE kind = 'agent_budget' AND owner_type = 'agent' AND owner_id = ? AND currency = ?`,
        agent.id, currency,
      )?.id
      if (!budgetAccount) throw fail(500, 'budget_account_missing', 'Agent budget account missing')
      postTransaction(db, {
        kind: 'adjustment',
        actor,
        amountMinor: body.amountMinor,
        currency,
        provider: 'sandbox_fiat',
        entries: [
          { accountId: platformAccount(db, 'psp_clearing', currency), direction: 'debit', amountMinor: body.amountMinor, memo: 'Owner tops up agent budget (sandbox)' },
          { accountId: budgetAccount, direction: 'credit', amountMinor: body.amountMinor, memo: 'Agent budget top-up' },
        ],
        meta: { agentId: agent.id, purpose: 'agent_budget_topup', sandbox: true },
      })
      const grantId = body.grantId ?? db.get<{ id: string }>(
        `SELECT id FROM agent_grants WHERE agent_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1`,
        agent.id,
      )?.id
      if (grantId) {
        db.run('UPDATE agent_grants SET spend_limit_minor = spend_limit_minor + ? WHERE id = ?', body.amountMinor, grantId)
      } else {
        db.run(
          `INSERT INTO agent_grants (id, agent_id, granted_by_user_id, scopes_json, spend_limit_minor, spent_minor, currency, expires_at, status, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, NULL, 'active', ?)`,
          newId('grn'), agent.id, actor.userId, JSON.stringify(agent.scopes), body.amountMinor, currency, ts,
        )
      }
      db.run('UPDATE agents SET spend_limit_minor = spend_limit_minor + ?, updated_at = ? WHERE id = ?', body.amountMinor, ts, agent.id)
      audit(db, { actor, action: 'agent.budget_funded', entityType: 'agent', entityId: agent.id, after: { amountMinor: body.amountMinor, currency } })
      return agentBudgetSnapshot(db, agent.id)
    })
    return ok(c, result)
  })

  app.get('/api/agents/:id/earnings', (c) => {
    const agentId = c.req.param('id')
    const settlements = db
      .all<Record<string, any>>(`SELECT ${SETTLEMENT_SELECT} FROM settlements WHERE seller_type = 'agent' AND seller_id = ? ORDER BY released_at DESC`, agentId)
    const byCurrency: Record<string, { grossMinor: number; feeMinor: number; netMinor: number; orders: number }> = {}
    for (const settlement of settlements) {
      const entry = (byCurrency[settlement.currency] ??= { grossMinor: 0, feeMinor: 0, netMinor: 0, orders: 0 })
      entry.grossMinor += settlement.grossMinor
      entry.feeMinor += settlement.feeMinor
      entry.netMinor += settlement.netMinor
      entry.orders += 1
    }
    return ok(c, { settlements, byCurrency })
  })

  app.get('/api/agents/:id/credentials', (c) => {
    return ok(c, { credentials: listCredentials(db, 'agent', c.req.param('id')) })
  })
}
