import { Hono } from 'hono'
import { feeFor, newId, type AcceptanceCriterion } from '@aen/shared'
import type { AppDb } from '../db.ts'
import { now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { actorOwnsParty, requireActor, type AppEnv } from '../auth.ts'
import { audit } from '../audit.ts'
import { emitEvent, maybeSeal } from '../chain.ts'
import { config } from '../config.ts'
import { reputationSummary } from '../reputation.ts'
import { createTask, submitQuote, awardQuote, partyDisplayName, loadOrder } from '../work.ts'
import { QUOTE_SELECT, TASK_SELECT } from '../queries.ts'
import { mapOrder, mapTask } from '../mappers.ts'
import { quoteCreateSchema, awardSchema, taskCreateSchema } from '../schemas.ts'
import { progressForUser } from '../daily.ts'

function quoteWithProvider(db: AppDb, quote: Record<string, any>) {
  return {
    ...quote,
    providerName: partyDisplayName(db, quote.providerType, quote.providerId),
    providerReputation: reputationSummary(db, quote.providerType as any, quote.providerId),
  }
}

export function registerTaskRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/tasks', (c) => {
    const q = (c.req.query('q') ?? '').trim()
    const category = c.req.query('category')
    const executor = c.req.query('executor')
    const status = c.req.query('status') ?? 'open,quoting'
    const minBudget = c.req.query('minBudget')
    const maxBudget = c.req.query('maxBudget')
    const currency = c.req.query('currency')
    const mine = c.req.query('mine') === '1'
    const sort = c.req.query('sort') ?? 'newest'
    const limit = Math.min(Number.parseInt(c.req.query('limit') ?? '30', 10) || 30, 60)
    const actor = c.get('actor')

    const clauses: string[] = ['1 = 1']
    const params: unknown[] = []
    if (status !== 'all') {
      const statuses = status.split(',').map((s) => s.trim()).filter(Boolean)
      clauses.push(`status IN (${statuses.map(() => '?').join(',')})`)
      params.push(...statuses)
    }
    if (q) { clauses.push('(title LIKE ? OR description LIKE ?)'); params.push(`%${q}%`, `%${q}%`) }
    if (category) { clauses.push('category = ?'); params.push(category) }
    if (executor) { clauses.push(`(executor_preference = ? OR executor_preference = 'any')`); params.push(executor) }
    if (minBudget) { clauses.push('budget_minor >= ?'); params.push(Number.parseInt(minBudget, 10) || 0) }
    if (maxBudget) { clauses.push('budget_minor <= ?'); params.push(Number.parseInt(maxBudget, 10) || 0) }
    if (currency) { clauses.push('currency = ?'); params.push(currency.toUpperCase()) }
    if (mine) {
      if (!actor) throw fail(401, 'authentication_required', 'Sign in to see your tasks')
      clauses.push(`((creator_type = 'user' AND creator_id = ?) OR (creator_type = 'organization' AND creator_id IN (SELECT org_id FROM org_members WHERE user_id = ?)))`)
      params.push(actor.userId, actor.userId)
    } else {
      clauses.push(`visibility = 'public'`)
    }
    const orderBy = sort === 'budget' ? 'budget_minor DESC' : 'created_at DESC'

    const rows = db.all<Record<string, any>>(
      `SELECT ${TASK_SELECT},
        (SELECT COUNT(*) FROM task_quotes qq WHERE qq.task_id = tasks.id AND qq.status = 'pending') AS quoteCount
       FROM tasks WHERE ${clauses.join(' AND ')} ORDER BY ${orderBy} LIMIT ?`,
      ...params,
      limit,
    )
    const items = rows.map((row) => {
      const task = mapTask(row)
      return {
        ...task,
        creatorName: partyDisplayName(db, task.creatorType, task.creatorId),
        isOwner: actor ? actorOwnsParty(db, actor, task.creatorType, task.creatorId) : false,
      }
    })
    return ok(c, { items })
  })

  app.post('/api/tasks', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, taskCreateSchema)
    const task = createTask(db, actor, {
      ...body,
      acceptanceCriteria: body.acceptanceCriteria as AcceptanceCriterion[],
      organizationId: body.organizationId ?? null,
    }, c.req.header('x-forwarded-for') ?? null)
    return ok(c, task, 201)
  })

  app.get('/api/tasks/:id', (c) => {
    const actor = c.get('actor')
    const row = db.get<Record<string, any>>(`SELECT ${TASK_SELECT} FROM tasks WHERE id = ?`, c.req.param('id'))
    if (!row) throw fail(404, 'task_not_found', 'Task not found')
    const task = mapTask(row)
    const quotes = db
      .all<Record<string, any>>(`SELECT ${QUOTE_SELECT} FROM task_quotes WHERE task_id = ? ORDER BY price_minor ASC`, task.id)
      .map((quote) => quoteWithProvider(db, quote))
    const orderRow = db.get<Record<string, any>>(
      `SELECT o.* FROM orders o WHERE o.task_id = ? ORDER BY o.created_at DESC LIMIT 1`,
      task.id,
    )
    const order = orderRow ? loadOrder(db, orderRow.id) : null
    const feeBps = config.platformFeeBps
    const feeMinor = feeFor(task.budgetMinor, feeBps, config.minFeeMinor)
    const myQuote = actor
      ? db.get<Record<string, any>>(
          `SELECT ${QUOTE_SELECT} FROM task_quotes WHERE task_id = ? AND provider_type = 'human' AND provider_id = ? AND status = 'pending'`,
          task.id, actor.userId,
        )
      : undefined
    return ok(c, {
      task,
      creator: { type: task.creatorType, id: task.creatorId, name: partyDisplayName(db, task.creatorType, task.creatorId) },
      quotes,
      order,
      isOwner: actor ? actorOwnsParty(db, actor, task.creatorType, task.creatorId) : false,
      myQuote: myQuote ?? null,
      feePreview: {
        bps: feeBps,
        feeMinor,
        netMinor: task.budgetMinor - feeMinor,
        currency: task.currency,
        note: 'Preview at the default marketplace rate; the accepted quote snapshots its own fee and a 5% rate applies to subtasks.',
      },
      canQuote: Boolean(actor) && !(task.creatorType === 'user' && task.creatorId === actor?.userId) && ['open', 'quoting'].includes(task.status)
        && (task.requiredLevel ?? 0) <= (actor ? progressForUser(db, actor.userId).level : 0),
      requiresLevel: task.requiredLevel ?? 0,
    })
  })

  app.post('/api/tasks/:id/quotes', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, quoteCreateSchema)
    const quote = submitQuote(db, actor, c.req.param('id'), {
      ...body,
      scope: body.scope ?? null,
      terms: body.terms ?? null,
    }, c.req.header('x-forwarded-for') ?? null)
    return ok(c, quote, 201)
  })

  app.get('/api/tasks/:id/quotes', (c) => {
    const rows = db.all<Record<string, any>>(
      `SELECT ${QUOTE_SELECT} FROM task_quotes WHERE task_id = ? ORDER BY price_minor ASC`,
      c.req.param('id'),
    )
    return ok(c, { items: rows.map((quote) => quoteWithProvider(db, quote)) })
  })

  app.post('/api/tasks/:id/award', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, awardSchema)
    const order = awardQuote(db, actor, c.req.param('id'), { quoteId: body.quoteId }, c.req.header('x-forwarded-for') ?? null)
    return ok(c, { order }, 201)
  })

  app.post('/api/tasks/:id/cancel', async (c) => {
    const actor = requireActor(c)
    const task = mapTask(db.get<Record<string, any>>(`SELECT ${TASK_SELECT} FROM tasks WHERE id = ?`, c.req.param('id')) ?? {})
    if (!task.id) throw fail(404, 'task_not_found', 'Task not found')
    if (!actorOwnsParty(db, actor, task.creatorType, task.creatorId)) throw fail(403, 'not_owner', 'Only the creator can cancel a task')
    if (!['open', 'quoting'].includes(task.status)) throw fail(409, 'task_not_cancellable', `Task is ${task.status}`)
    db.tx(() => {
      db.run(`UPDATE tasks SET status = 'cancelled', updated_at = ? WHERE id = ?`, now(), task.id)
      db.run(`UPDATE task_quotes SET status = 'withdrawn' WHERE task_id = ? AND status = 'pending'`, task.id)
      audit(db, { actor, action: 'task.cancelled', entityType: 'task', entityId: task.id })
      emitEvent(db, {
        entityType: 'task',
        entityId: task.id,
        eventType: 'task.cancelled',
        payload: { taskId: task.id, cancelledAt: now() },
        actorType: actor.type,
        actorId: actor.userId,
      })
    })
    maybeSeal(db, config.chainAutoSealEvents)
    return ok(c, { cancelled: true, taskId: task.id })
  })
}
