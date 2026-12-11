import { Hono } from 'hono'
import { CATEGORIES, feeFor, newId, type AcceptanceCriterion } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { actorOwnsParty, requireActor, type AppEnv } from '../auth.ts'
import { audit } from '../audit.ts'
import { emitEvent, maybeSeal } from '../chain.ts'
import { config } from '../config.ts'
import { reputationSummary } from '../reputation.ts'
import { credentialStats } from '../passport.ts'
import { createTask, awardQuote, fundOrder, partyDisplayName } from '../work.ts'
import {
  bookingSchema,
  serviceCreateSchema,
  servicePatchSchema,
  skillCreateSchema,
} from '../schemas.ts'
import { SERVICE_SELECT, SKILL_SELECT } from '../queries.ts'
import { mapSkill } from '../mappers.ts'

export function registerCatalogRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/services', (c) => {
    const q = (c.req.query('q') ?? '').trim()
    const category = c.req.query('category')
    const providerType = c.req.query('providerType')
    const maxPrice = c.req.query('maxPrice')
    const currency = c.req.query('currency')
    const status = c.req.query('status') ?? 'active'
    const sort = c.req.query('sort') ?? 'recommended'
    const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '24', 10) || 24, 60)

    const clauses: string[] = ['1 = 1']
    const params: unknown[] = []
    if (status !== 'all') {
      clauses.push('s.status = ?')
      params.push(status)
    }
    if (q) {
      clauses.push('(s.title LIKE ? OR s.description LIKE ? OR s.title_en LIKE ?)')
      params.push(`%${q}%`, `%${q}%`, `%${q}%`)
    }
    if (category) {
      clauses.push('s.category = ?')
      params.push(category)
    }
    if (providerType) {
      clauses.push('s.provider_type = ?')
      params.push(providerType)
    }
    if (maxPrice) {
      clauses.push('s.price_minor <= ?')
      params.push(Number.parseInt(maxPrice, 10) || 0)
    }
    if (currency) {
      clauses.push('s.currency = ?')
      params.push(currency.toUpperCase())
    }
    const orderBy =
      sort === 'price_asc' ? 's.price_minor ASC' : sort === 'price_desc' ? 's.price_minor DESC' : 's.created_at DESC'

    const rows = db.all<Record<string, any>>(
      `SELECT ${SERVICE_SELECT} FROM services s WHERE ${clauses.join(' AND ')} ORDER BY ${orderBy} LIMIT ?`,
      ...params,
      limit,
    )
    const items = rows.map((row) => ({
      ...row,
      providerName: partyDisplayName(db, row.providerType, row.providerId),
    }))
    return ok(c, { items, total: items.length, categories: CATEGORIES })
  })

  app.get('/api/services/:id', (c) => {
    const actor = c.get('actor')
    const service = db.get<Record<string, any>>(`SELECT ${SERVICE_SELECT} FROM services WHERE id = ?`, c.req.param('id'))
    if (!service) throw fail(404, 'service_not_found', 'Service not found')
    const providerName = partyDisplayName(db, service.providerType, service.providerId)
    const reputation = reputationSummary(db, service.providerType as any, service.providerId)
    const credentials = credentialStats(db, service.providerType as any, service.providerId)
    const recentOrders = db.all(
      `SELECT id, status, completed_at AS completedAt, amount_minor AS amountMinor, currency, delivery_score AS deliveryScore
       FROM orders WHERE seller_type = ? AND seller_id = ? AND status = 'completed'
       ORDER BY completed_at DESC LIMIT 5`,
      service.providerType,
      service.providerId,
    )
    const org = service.providerType === 'organization'
      ? db.get('SELECT id, name, kyc_status AS kycStatus FROM organizations WHERE id = ?', service.providerId)
      : null
    return ok(c, {
      service,
      provider: {
        type: service.providerType,
        id: service.providerId,
        name: providerName,
        reputation,
        credentials,
      },
      recentOrders,
      organization: org,
      ownerIsMe: actor ? actorOwnsParty(db, actor, service.providerType, service.providerId) : false,
    })
  })

  app.post('/api/services', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, serviceCreateSchema)
    if (!CATEGORIES.includes(body.category as any)) throw fail(422, 'invalid_category', 'Unknown service category')
    if (!actorOwnsParty(db, actor, body.providerType, body.providerId)) throw fail(403, 'not_provider', 'Actor does not own this provider')
    if (body.providerType === 'agent') {
      const agent = db.get<{ status: string }>('SELECT status FROM agents WHERE id = ?', body.providerId)
      if (!agent) throw fail(404, 'agent_not_found', 'Agent not found')
      if (agent.status !== 'active') throw fail(409, 'agent_inactive', 'Agent must be active')
    }
    if (body.pricingModel !== 'quote' && body.priceMinor <= 0) throw fail(422, 'invalid_price', 'Fixed-price services need a positive price')
    const id = newId('svc')
    const ts = now()
    db.tx(() => {
      db.run(
        `INSERT INTO services (id, provider_type, provider_id, agent_id, category, title, title_en, description,
          input_format, output_format, invocation, pricing_model, price_minor, currency, turnaround_hours,
          success_rate, sample_size, runtime_cost_minor, terms, license_template, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        id,
        body.providerType,
        body.providerId,
        body.providerType === 'agent' ? body.providerId : null,
        body.category,
        body.title,
        body.titleEn ?? null,
        body.description,
        body.inputFormat ?? null,
        body.outputFormat ?? null,
        body.invocation ?? null,
        body.pricingModel,
        body.priceMinor,
        body.currency.toUpperCase(),
        body.turnaroundHours ?? null,
        body.successRate ?? null,
        body.sampleSize ?? 0,
        body.runtimeCostMinor ?? 0,
        body.terms ?? null,
        body.licenseTemplate ?? null,
        ts,
        ts,
      )
      audit(db, {
        actor,
        action: 'service.created',
        entityType: 'service',
        entityId: id,
        summary: body.title,
        after: { priceMinor: body.priceMinor, providerType: body.providerType, category: body.category },
      })
    })
    const service = db.get<Record<string, any>>(`SELECT ${SERVICE_SELECT} FROM services WHERE id = ?`, id)
    return ok(c, service, 201)
  })

  app.patch('/api/services/:id', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, servicePatchSchema)
    const service = db.get<Record<string, any>>(`SELECT ${SERVICE_SELECT} FROM services WHERE id = ?`, c.req.param('id'))
    if (!service) throw fail(404, 'service_not_found', 'Service not found')
    if (!actorOwnsParty(db, actor, service.providerType, service.providerId)) throw fail(403, 'not_provider', 'Actor does not own this service')
    const fields: string[] = []
    const params: unknown[] = []
    if (body.title !== undefined) { fields.push('title = ?'); params.push(body.title) }
    if (body.description !== undefined) { fields.push('description = ?'); params.push(body.description) }
    if (body.priceMinor !== undefined) { fields.push('price_minor = ?'); params.push(body.priceMinor) }
    if (body.status !== undefined) { fields.push('status = ?'); params.push(body.status) }
    if (body.turnaroundHours !== undefined) { fields.push('turnaround_hours = ?'); params.push(body.turnaroundHours) }
    if (body.terms !== undefined) { fields.push('terms = ?'); params.push(body.terms) }
    if (fields.length === 0) throw fail(422, 'no_changes', 'No supported fields to update')
    db.run(`UPDATE services SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`, ...params, now(), service.id)
    audit(db, { actor, action: 'service.updated', entityType: 'service', entityId: service.id, after: body })
    return ok(c, db.get<Record<string, any>>(`SELECT ${SERVICE_SELECT} FROM services WHERE id = ?`, service.id))
  })

  /**
   * One-click booking: creates a task, snapshots an agreed quote, awards the order and funds escrow.
   * The same Work Engine runs as for any negotiated order.
   */
  app.post('/api/services/:id/book', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, bookingSchema)
    const service = db.get<Record<string, any>>(`SELECT ${SERVICE_SELECT} FROM services WHERE id = ?`, c.req.param('id'))
    if (!service) throw fail(404, 'service_not_found', 'Service not found')
    if (service.status !== 'active') throw fail(409, 'service_inactive', 'Service is not active')
    if (service.providerType === 'agent') {
      const agent = db.get<{ status: string }>('SELECT status FROM agents WHERE id = ?', service.providerId)
      if (!agent || agent.status !== 'active') throw fail(409, 'agent_inactive', 'Provider agent is not active')
    }
    if (service.pricingModel === 'quote') throw fail(422, 'quote_only', 'This service requires a negotiated quote, not instant booking')
    if (actorOwnsParty(db, actor, service.providerType, service.providerId)) {
      throw fail(422, 'self_booking', 'You cannot book your own service as the buyer')
    }

    const criteria = (body.acceptanceCriteria as AcceptanceCriterion[] | undefined) ?? [
      { key: 'deliverable', label: 'Deliverable content provided', weight: 1, method: 'auto' as const, rule: { type: 'min_chars' as const, value: 40 } },
    ]
    const deadlineAt = body.deadlineAt ?? new Date(Date.now() + Math.max(service.turnaroundHours ?? 72, 24) * 3600 * 1000).toISOString()

    const task = createTask(db, actor, {
      title: `${service.title}`.slice(0, 160),
      description: (body.note || `Booking for ${service.title}: ${service.description}`).slice(0, 12000),
      category: service.category,
      acceptanceCriteria: criteria,
      budgetMinor: service.priceMinor,
      currency: service.currency,
      deadlineAt,
      executorPreference: service.providerType === 'agent' ? 'agent' : 'human',
      licenseTerms: service.licenseTemplate ?? null,
      organizationId: body.organizationId ?? null,
    })

    const quoteId = newId('qte')
    db.run(
      `INSERT INTO task_quotes (id, task_id, provider_type, provider_id, price_minor, currency, eta_days, scope, terms,
        valid_until, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      quoteId,
      task.id,
      service.providerType,
      service.providerId,
      service.priceMinor,
      service.currency,
      Math.max(1, Math.ceil((service.turnaroundHours ?? 72) / 24)),
      service.title,
      service.terms ?? null,
      new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      now(),
    )
    db.run(`UPDATE tasks SET status = 'quoting' WHERE id = ? AND status = 'open'`, task.id)

    const order = awardQuote(db, actor, task.id, { quoteId })
    const funded = fundOrder(db, actor, order.id, { source: 'fiat' }, c.req.header('x-forwarded-for') ?? null)
    maybeSeal(db, config.chainAutoSealEvents)
    return ok(c, { task, order: funded.order, funded: funded.funded, requiresConfirmation: funded.requiresConfirmation }, 201)
  })

  // ---- Agent Skills Economy ----

  app.get('/api/skills', (c) => {
    const q = (c.req.query('q') ?? '').trim()
    const mine = c.req.query('mine') === '1'
    const actor = c.get('actor')
    const clauses: string[] = []
    const params: unknown[] = []
    if (mine) {
      if (!actor) throw fail(401, 'authentication_required', 'Sign in to see your skills')
      clauses.push(`author_type IN ('human','agent','organization')`)
      clauses.push(`((author_type = 'human' AND author_id = ?) OR (author_type = 'agent' AND author_id IN (SELECT id FROM agents WHERE owner_type='user' AND owner_id=?) OR (author_type = 'organization' AND author_id IN (SELECT org_id FROM org_members WHERE user_id=?)))`)
      params.push(actor.userId, actor.userId, actor.userId)
    } else {
      clauses.push(`review_status = 'reviewed'`)
    }
    if (q) {
      clauses.push('name LIKE ?')
      params.push(`%${q}%`)
    }
    const rows = db.all<Record<string, any>>(
      `SELECT ${SKILL_SELECT} FROM skills WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC LIMIT 40`,
      ...params,
    )
    return ok(c, { items: rows.map(mapSkill) })
  })

  app.post('/api/skills', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, skillCreateSchema)
    if (!actorOwnsParty(db, actor, body.authorType, body.authorId)) throw fail(403, 'not_author', 'Actor does not own this author')
    const existing = db.get(
      'SELECT 1 AS ok FROM skills WHERE author_type = ? AND author_id = ? AND name = ? AND version = ?',
      body.authorType,
      body.authorId,
      body.name,
      body.version,
    )
    if (existing) throw fail(409, 'skill_version_exists', 'This skill version already exists')
    const id = newId('skl')
    db.run(
      `INSERT INTO skills (id, author_type, author_id, name, version, license, price_minor, currency, scopes_json,
        dependencies_json, changelog, review_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
      id, body.authorType, body.authorId, body.name, body.version, body.license, body.priceMinor,
      body.currency.toUpperCase(), JSON.stringify(body.scopes ?? []), JSON.stringify(body.dependencies ?? []),
      body.changelog ?? null, now(), now(),
    )
    audit(db, { actor, action: 'skill.created', entityType: 'skill', entityId: id, summary: body.name })
    const row = db.get<Record<string, any>>(`SELECT ${SKILL_SELECT} FROM skills WHERE id = ?`, id)
    return ok(c, mapSkill(row!), 201)
  })
}
