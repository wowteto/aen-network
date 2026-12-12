import {
  assertDisputeTransition,
  assertOrderTransition,
  assertPaymentTransition,
  assertTaskTransition,
  evaluateAcceptance,
  feeFor,
  hashObject,
  newId,
  platformFeeBpsFor,
  sha256Hex,
  validateCriteria,
  type AcceptanceCriterion,
  type PartyType,
} from '@aen/shared'
import type { Db } from '@aen/database'
import { config } from './config.ts'
import { now, parseJson, toJson } from './db.ts'
import { audit } from './audit.ts'
import { emitEvent, maybeSeal } from './chain.ts'
import { accountBalance, ensureAccount, postTransaction, platformAccount } from './ledger.ts'
import { getPsp } from './psp.ts'
import { issueCredential } from './passport.ts'
import { recordReputation } from './reputation.ts'
import { grantOrderXp, progressForUser } from './daily.ts'
import { evaluateAgentSpend } from './agent-budget.ts'
import { assertPartyOwner, actorOwnsParty, type Actor } from './auth.ts'
import { fail } from './http.ts'
import { CATEGORIES } from '@aen/shared'
import {
  AGENT_SELECT,
  DELIVERABLE_SELECT,
  DISPUTE_SELECT,
  LICENSE_SELECT,
  ORDER_SELECT,
  QUOTE_SELECT,
  SETTLEMENT_SELECT,
  TASK_SELECT,
  TXN_SELECT,
  VERIFICATION_SELECT,
} from './queries.ts'
import {
  mapDeliverable,
  mapDispute,
  mapLicense,
  mapOrder,
  mapSettlement,
  mapTask,
  mapTxn,
  mapVerification,
} from './mappers.ts'

export const CATEGORY_VALUES: readonly string[] = CATEGORIES

function loadTask(db: Db, id: string): any {
  const row = db.get<Record<string, any>>(`SELECT ${TASK_SELECT} FROM tasks WHERE id = ?`, id)
  return row ? mapTask(row) : null
}

export function loadOrder(db: Db, id: string): any {
  const row = db.get<Record<string, any>>(`SELECT ${ORDER_SELECT} FROM orders WHERE id = ?`, id)
  return row ? mapOrder(row) : null
}

function loadQuote(db: Db, id: string): any {
  const row = db.get<Record<string, any>>(`SELECT ${QUOTE_SELECT} FROM task_quotes WHERE id = ?`, id)
  return row ? mapQuote(row) : null
}

function mapQuote(row: Record<string, any>): any {
  return { ...row }
}

function loadAgent(db: Db, id: string): any {
  const row = db.get<Record<string, any>>(`SELECT ${AGENT_SELECT} FROM agents WHERE id = ?`, id)
  return row ? { ...row, scopes: parseJson<string[]>(row.scopesJson, []) } : null
}

export function partyDisplayName(db: Db, type: string, id: string): string {
  if (type === 'user' || type === 'human') {
    const row = db.get<{ displayName: string }>('SELECT display_name AS displayName FROM users WHERE id = ?', id)
    return row?.displayName ?? 'Unknown user'
  }
  if (type === 'agent') {
    const row = db.get<{ name: string }>('SELECT name FROM agents WHERE id = ?', id)
    return row?.name ?? 'Unknown agent'
  }
  const row = db.get<{ name: string }>('SELECT name FROM organizations WHERE id = ?', id)
  return row?.name ?? 'Unknown organization'
}

function assertTaskCategory(category: string): void {
  if (!CATEGORY_VALUES.includes(category)) throw fail(422, 'invalid_category', `Unknown task category: ${category}`)
}

function assertFuture(iso: string, field: string): void {
  const ts = new Date(iso).getTime()
  if (!Number.isFinite(ts)) throw fail(422, 'invalid_date', `${field} must be an ISO date`)
  if (ts <= Date.now()) throw fail(422, 'date_in_past', `${field} must be in the future`)
}

export interface CreateTaskInput {
  title: string
  description: string
  category: string
  acceptanceCriteria: AcceptanceCriterion[]
  budgetMinor: number
  currency: string
  deadlineAt: string
  executorPreference?: 'human' | 'agent' | 'hybrid' | 'any'
  visibility?: 'public' | 'invited'
  organizationId?: string | null
  tags?: string[]
  licenseTerms?: string | null
  dataPermissions?: string | null
  threshold?: number
  requiredLevel?: number
}

export function createTask(db: Db, actor: Actor, input: CreateTaskInput, ip?: string | null) {
  assertTaskCategory(input.category)
  validateCriteria(input.acceptanceCriteria)
  if (!Number.isInteger(input.budgetMinor) || input.budgetMinor <= 0) throw fail(422, 'invalid_budget', 'Budget must be a positive integer in minor units')
  if (!/^[A-Z]{3}$/.test(input.currency)) throw fail(422, 'invalid_currency', 'Currency must be an ISO 4217 code')
  assertFuture(input.deadlineAt, 'deadlineAt')
  if (!input.title.trim() || input.title.length > 160) throw fail(422, 'invalid_title', 'Title is required (max 160 chars)')
  if (!input.description.trim() || input.description.length > 12000) throw fail(422, 'invalid_description', 'Description is required (max 12000 chars)')
  const threshold = input.threshold ?? 0.8
  if (threshold < 0 || threshold > 1) throw fail(422, 'invalid_threshold', 'Threshold must be between 0 and 1')
  const requiredLevel = input.requiredLevel ?? 0
  if (!Number.isInteger(requiredLevel) || requiredLevel < 0 || requiredLevel > 5) {
    throw fail(422, 'invalid_required_level', 'requiredLevel must be an integer from 0 to 5')
  }

  let creatorType: PartyType = 'user'
  let creatorId = actor.userId
  let organizationId: string | null = null
  if (input.organizationId) {
    assertPartyOwner(db, actor, 'organization', input.organizationId)
    creatorType = 'organization'
    creatorId = input.organizationId
    organizationId = input.organizationId
  }

  const id = newId('tsk')
  const ts = now()
  const task = db.tx(() => {
    db.run(
      `INSERT INTO tasks (id, creator_type, creator_id, organization_id, title, description, category, tags_json,
        acceptance_criteria_json, threshold, budget_minor, currency, deadline_at, license_terms, data_permissions,
        executor_preference, visibility, required_level, status, awarded_order_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', NULL, ?, ?)`,
      id,
      creatorType,
      creatorId,
      organizationId,
      input.title.trim(),
      input.description.trim(),
      input.category,
      toJson(input.tags ?? []),
      toJson(input.acceptanceCriteria),
      threshold,
      input.budgetMinor,
      input.currency.toUpperCase(),
      input.deadlineAt,
      input.licenseTerms ?? null,
      input.dataPermissions ?? null,
      input.executorPreference ?? 'any',
      input.visibility ?? 'public',
      requiredLevel,
      ts,
      ts,
    )
    audit(db, {
      actor,
      action: 'task.created',
      entityType: 'task',
      entityId: id,
      summary: input.title,
      after: { budgetMinor: input.budgetMinor, currency: input.currency, category: input.category },
      ip,
    })
    emitEvent(db, {
      entityType: 'task',
      entityId: id,
      eventType: 'task.created',
      payload: {
        taskId: id,
        category: input.category,
        budgetMinor: input.budgetMinor,
        currency: input.currency.toUpperCase(),
        executorPreference: input.executorPreference ?? 'any',
        criterionCount: input.acceptanceCriteria.length,
        createdAt: ts,
      },
      actorType: actor.type,
      actorId: actor.userId,
    })
    return loadTask(db, id)!
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return task
}

export interface SubmitQuoteInput {
  providerType: 'human' | 'agent' | 'organization'
  providerId: string
  priceMinor: number
  etaDays: number
  scope?: string | null
  terms?: string | null
  validUntil: string
}

export function submitQuote(db: Db, actor: Actor, taskId: string, input: SubmitQuoteInput, ip?: string | null) {
  const task = loadTask(db, taskId)
  if (!task) throw fail(404, 'task_not_found', 'Task not found')
  if (task.status !== 'open' && task.status !== 'quoting') throw fail(409, 'task_not_quoting', 'Task is not accepting quotes')
  assertPartyOwner(db, actor, input.providerType, input.providerId)
  if (
    actorOwnsParty(db, actor, input.providerType, input.providerId)
    && actorOwnsParty(db, actor, task.creatorType, task.creatorId)
  ) {
    throw fail(422, 'self_quote', 'You cannot quote work you posted yourself')
  }
  const requiredLevel = (task.requiredLevel ?? 0) as number
  const actorLevel = progressForUser(db, actor.userId).level
  if (requiredLevel > actorLevel) {
    throw fail(403, 'level_required', `This task requires level ${requiredLevel}; you are level ${actorLevel}`)
  }
  if (!Number.isInteger(input.priceMinor) || input.priceMinor <= 0) throw fail(422, 'invalid_price', 'Quote price must be positive')
  if (input.priceMinor > task.budgetMinor * 2) throw fail(422, 'price_out_of_range', 'Quote exceeds 2x the stated budget')
  if (!Number.isInteger(input.etaDays) || input.etaDays < 1 || input.etaDays > 180) throw fail(422, 'invalid_eta', 'ETA must be 1–180 days')
  assertFuture(input.validUntil, 'validUntil')
  if (new Date(input.validUntil).getTime() > Date.now() + 30 * 24 * 3600 * 1000) {
    throw fail(422, 'validity_too_long', 'Quote validity cannot exceed 30 days')
  }
  const existing = db.get(
    `SELECT 1 AS ok FROM task_quotes WHERE task_id = ? AND provider_type = ? AND provider_id = ? AND status = 'pending'`,
    taskId,
    input.providerType,
    input.providerId,
  )
  if (existing) throw fail(409, 'duplicate_quote', 'A pending quote already exists from this provider')

  const id = newId('qte')
  const ts = now()
  const quote = db.tx(() => {
    if (task.status === 'open') {
      assertTaskTransition('open', 'quoting')
      db.run(`UPDATE tasks SET status = 'quoting', updated_at = ? WHERE id = ?`, ts, taskId)
    }
    db.run(
      `INSERT INTO task_quotes (id, task_id, provider_type, provider_id, price_minor, currency, eta_days, scope, terms,
        valid_until, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      id,
      taskId,
      input.providerType,
      input.providerId,
      input.priceMinor,
      task.currency,
      input.etaDays,
      input.scope ?? null,
      input.terms ?? null,
      input.validUntil,
      ts,
    )
    audit(db, {
      actor,
      action: 'quote.submitted',
      entityType: 'task',
      entityId: taskId,
      summary: `Quote ${id}`,
      after: { priceMinor: input.priceMinor, providerType: input.providerType },
      ip,
    })
    return loadQuote(db, id)!
  })
  return quote
}

export interface AwardInput {
  quoteId?: string
}

export function awardQuote(db: Db, actor: Actor, taskId: string, input: AwardInput, ip?: string | null) {
  const result = db.tx(() => {
    const task = loadTask(db, taskId)
    if (!task) throw fail(404, 'task_not_found', 'Task not found')
    if (task.status !== 'open' && task.status !== 'quoting') throw fail(409, 'task_not_awardable', 'Task is not open for award')
    assertPartyOwner(db, actor, task.creatorType, task.creatorId)

    const quote = input.quoteId
      ? loadQuote(db, input.quoteId)
      : db.get<Record<string, any>>(
          `SELECT ${QUOTE_SELECT} FROM task_quotes WHERE task_id = ? AND status = 'pending' ORDER BY price_minor ASC LIMIT 1`,
          taskId,
        )
    if (!quote) throw fail(404, 'quote_not_found', 'No pending quote found')
    if (quote.taskId !== taskId) throw fail(422, 'quote_task_mismatch', 'Quote belongs to another task')
    if (quote.status !== 'pending') throw fail(409, 'quote_not_pending', 'Quote is no longer pending')
    if (new Date(quote.validUntil).getTime() < Date.now()) throw fail(409, 'quote_expired', 'Quote has expired')

    const executorType =
      quote.providerType === 'agent' ? 'agent' : quote.providerType === 'organization' ? 'organization' : 'human'
    const feeBps = platformFeeBpsFor({ executorType, parentOrderId: null })
    const feeMinor = feeFor(quote.priceMinor, feeBps, config.minFeeMinor)
    let agentOwnerType: string | null = null
    let agentOwnerId: string | null = null
    if (quote.providerType === 'agent') {
      const agent = loadAgent(db, quote.providerId)
      if (!agent) throw fail(404, 'agent_not_found', 'Agent not found')
      if (agent.status !== 'active') throw fail(409, 'agent_inactive', 'Agent is not active')
      agentOwnerType = agent.ownerType
      agentOwnerId = agent.ownerId
    }

    const ts = now()
    const orderId = newId('ord')
    const etaDeadline = new Date(Date.now() + quote.etaDays * 24 * 3600 * 1000).toISOString()
    const deadlineAt = new Date(Math.min(new Date(task.deadlineAt).getTime(), new Date(etaDeadline).getTime())).toISOString()
    const sellerType = partyTypeForProvider(quote.providerType)
    const terms = {
      quoteScope: quote.scope,
      quoteTerms: quote.terms,
      taskTitle: task.title,
      licenseTerms: task.licenseTerms,
      dataPermissions: task.dataPermissions,
      etaDays: quote.etaDays,
      source: 'quote',
      priceMinor: quote.priceMinor,
      currency: task.currency,
    }

    db.run(
      `INSERT INTO orders (id, task_id, quote_id, buyer_type, buyer_id, seller_type, seller_id, executor_type,
        agent_owner_type, agent_owner_id, parent_order_id, amount_minor, fee_bps, fee_minor, currency, status,
        payment_status, dispute_status, funding_source, terms_json, acceptance_criteria_json, threshold,
        deadline_at, delivery_score, created_at, updated_at, funded_at, verified_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 'created', 'unpaid', 'none', 'fiat', ?, ?, ?, ?, NULL, ?, ?, NULL, NULL, NULL)`,
      orderId,
      taskId,
      quote.id,
      task.creatorType,
      task.creatorId,
      sellerType,
      quote.providerId,
      executorType,
      agentOwnerType,
      agentOwnerId,
      quote.priceMinor,
      feeBps,
      feeMinor,
      task.currency,
      toJson(terms),
      toJson(task.acceptanceCriteria),
      task.threshold,
      deadlineAt,
      ts,
      ts,
    )

    db.run(`UPDATE task_quotes SET status = 'rejected' WHERE task_id = ? AND id <> ? AND status = 'pending'`, taskId, quote.id)
    db.run(`UPDATE task_quotes SET status = 'accepted' WHERE id = ?`, quote.id)
    if (task.status === 'quoting') assertTaskTransition('quoting', 'awarded')
    else assertTaskTransition(task.status as any, 'awarded')
    db.run(`UPDATE tasks SET status = 'awarded', awarded_order_id = ?, updated_at = ? WHERE id = ?`, orderId, ts, taskId)

    audit(db, {
      actor,
      action: 'task.awarded',
      entityType: 'order',
      entityId: orderId,
      summary: `Awarded quote ${quote.id}`,
      after: { amountMinor: quote.priceMinor, feeBps, sellerType: quote.providerType, sellerId: quote.providerId },
      ip,
    })
    emitEvent(db, {
      entityType: 'order',
      entityId: orderId,
      eventType: 'task.awarded',
      payload: {
        orderId,
        taskId,
        amountMinor: quote.priceMinor,
        currency: task.currency,
        feeBps,
        executorType,
        sellerType: quote.providerType,
        awardedAt: ts,
      },
      actorType: actor.type,
      actorId: actor.userId,
    })
    return loadOrder(db, orderId)!
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

export interface FundOrderInput {
  source?: 'fiat' | 'agent_budget' | 'org_credit'
  idempotencyKey?: string
}

interface FundOutcome {
  order: ReturnType<typeof loadOrder>
  funded: boolean
  paymentIntentId: string | null
  provider: string | null
  requiresConfirmation: boolean
}

function fundOrderCore(db: Db, actor: Actor, orderId: string, input: FundOrderInput, ip?: string | null): FundOutcome {
  const order = loadOrder(db, orderId)
  if (!order) throw fail(404, 'order_not_found', 'Order not found')
  if (order.status !== 'created') throw fail(409, 'order_not_fundable', `Order is ${order.status}`)
  assertPartyOwner(db, actor, order.buyerType, order.buyerId)

  const source = input.source ?? 'fiat'
  const psp = getPsp()
  const ts = now()
  let provider: string | null = null
  let paymentIntentId: string | null = null
  let requiresConfirmation = false

  if (source === 'agent_budget') {
    if (order.buyerType !== 'agent') throw fail(422, 'not_agent_buyer', 'Agent budget can only fund agent-owned orders')
    const check = evaluateAgentSpend(db, order.buyerId, order.amountMinor, order.currency, 'procure')
    if (!check.ok) {
      audit(db, {
        actor,
        action: 'agent.spend_denied',
        entityType: 'agent',
        entityId: order.buyerId,
        summary: check.reason,
        after: check,
        ip,
      })
      throw fail(402, 'agent_budget_denied', check.reason, check)
    }
    db.run('UPDATE agents SET spent_minor = spent_minor + ?, updated_at = ? WHERE id = ?', order.amountMinor, ts, order.buyerId)
    if (check.grantId) {
      db.run('UPDATE agent_grants SET spent_minor = spent_minor + ? WHERE id = ?', order.amountMinor, check.grantId)
    }
    const escrowAccount = ensureAccount(db, 'escrow', 'order', orderId, order.currency)
    const budgetAccount = ensureAccount(db, 'agent_budget', 'agent', order.buyerId, order.currency)
    postTransaction(db, {
      kind: 'agent_spend',
      orderId,
      actor,
      amountMinor: order.amountMinor,
      currency: order.currency,
      provider: 'agent_budget',
      entries: [
        { accountId: budgetAccount, direction: 'debit', amountMinor: order.amountMinor, memo: 'Agent procurement spend' },
        { accountId: escrowAccount, direction: 'credit', amountMinor: order.amountMinor, memo: 'Escrow for order' },
      ],
      meta: { grantId: check.grantId, agentId: order.buyerId },
    })
    provider = 'agent_budget'
  } else {
    const intentId = newId('pi')
    const pspResult = psp.createIntent({
      orderId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      payerType: order.buyerType,
      payerId: order.buyerId,
      idempotencyKey: input.idempotencyKey ?? `fund-${orderId}`,
    })
    db.run(
      `INSERT INTO payment_intents (id, order_id, payer_type, payer_id, amount_minor, currency, provider, provider_ref,
        status, idempotency_key, created_at, confirmed_at, failure_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      intentId,
      orderId,
      order.buyerType,
      order.buyerId,
      order.amountMinor,
      order.currency,
      pspResult.providerRef ? psp.name : psp.name,
      pspResult.providerRef,
      pspResult.status === 'succeeded' ? 'succeeded' : 'requires_confirmation',
      input.idempotencyKey ?? `fund-${orderId}`,
      ts,
      pspResult.status === 'succeeded' ? ts : null,
    )
    paymentIntentId = intentId
    provider = psp.name

    if (pspResult.status !== 'succeeded') {
      requiresConfirmation = true
      return { order: loadOrder(db, orderId), funded: false, paymentIntentId, provider, requiresConfirmation }
    }

    const clearing = platformAccount(db, 'psp_clearing', order.currency)
    const escrowAccount = ensureAccount(db, 'escrow', 'order', orderId, order.currency)
    postTransaction(db, {
      kind: 'fund',
      orderId,
      actor,
      amountMinor: order.amountMinor,
      currency: order.currency,
      provider: psp.name,
      providerRef: pspResult.providerRef,
      entries: [
        { accountId: clearing, direction: 'debit', amountMinor: order.amountMinor, memo: 'Fiat received via sandbox PSP' },
        { accountId: escrowAccount, direction: 'credit', amountMinor: order.amountMinor, memo: 'Order escrow liability' },
      ],
      meta: { paymentIntentId: intentId, sandbox: psp.mode !== 'live' },
    })
  }

  assertOrderTransition('created', 'funded')
  assertPaymentTransition('unpaid', 'funded')
  db.run(
    `UPDATE orders SET status = 'funded', payment_status = 'funded', funding_source = ?, funded_at = ?, updated_at = ? WHERE id = ?`,
    source,
    ts,
    ts,
    orderId,
  )
  audit(db, {
    actor,
    action: 'order.funded',
    entityType: 'order',
    entityId: orderId,
    summary: `Funded ${order.amountMinor} ${order.currency} via ${source}`,
    after: { status: 'funded', paymentStatus: 'funded', source, provider },
    ip,
  })
  emitEvent(db, {
    entityType: 'order',
    entityId: orderId,
    eventType: 'order.funded',
    payload: {
      orderId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      fundingSource: source,
      provider,
      sandbox: provider === 'sandbox_fiat' || provider === 'manual_fiat' || provider === 'agent_budget',
      fundedAt: ts,
    },
    actorType: actor.type,
    actorId: actor.userId,
  })
  return { order: loadOrder(db, orderId), funded: true, paymentIntentId, provider, requiresConfirmation: false }
}

export function fundOrder(db: Db, actor: Actor, orderId: string, input: FundOrderInput = {}, ip?: string | null) {
  const result = db.tx(() => fundOrderCore(db, actor, orderId, input, ip))
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

export function confirmManualFunding(db: Db, actor: Actor, intentId: string, ip?: string | null) {
  return db.tx(() => {
    const intent = db.get<{
      id: string
      order_id: string
      amount_minor: number
      currency: string
      status: string
      provider: string
      provider_ref: string | null
    }>('SELECT id, order_id, amount_minor, currency, status, provider, provider_ref FROM payment_intents WHERE id = ?', intentId)
    if (!intent) throw fail(404, 'payment_intent_not_found', 'Payment intent not found')
    if (intent.status !== 'requires_confirmation') throw fail(409, 'intent_not_pending', 'Payment intent is not awaiting confirmation')
    const order = loadOrder(db, intent.order_id)
    if (!order) throw fail(404, 'order_not_found', 'Order not found')
    if (order.status !== 'created') throw fail(409, 'order_not_fundable', 'Order is no longer fundable')

    const clearing = platformAccount(db, 'psp_clearing', intent.currency)
    const escrow = ensureAccount(db, 'escrow', 'order', intent.order_id, intent.currency)
    postTransaction(db, {
      kind: 'fund',
      orderId: intent.order_id,
      actor,
      amountMinor: intent.amount_minor,
      currency: intent.currency,
      provider: intent.provider,
      providerRef: intent.provider_ref,
      entries: [
        { accountId: clearing, direction: 'debit', amountMinor: intent.amount_minor, memo: 'Manual fiat confirmed by ops' },
        { accountId: escrow, direction: 'credit', amountMinor: intent.amount_minor, memo: 'Order escrow liability' },
      ],
      meta: { paymentIntentId: intent.id, manual: true },
    })
    db.run(`UPDATE payment_intents SET status = 'succeeded', confirmed_at = ? WHERE id = ?`, now(), intentId)
    assertOrderTransition(order.status, 'funded')
    assertPaymentTransition('unpaid', 'funded')
    db.run(
      `UPDATE orders SET status = 'funded', payment_status = 'funded', funding_source = 'fiat', funded_at = ?, updated_at = ? WHERE id = ?`,
      now(),
      now(),
      intent.order_id,
    )
    audit(db, { actor, action: 'payment.manual_confirmed', entityType: 'payment_intent', entityId: intentId, ip })
    emitEvent(db, {
      entityType: 'order',
      entityId: intent.order_id,
      eventType: 'order.funded',
      payload: { orderId: intent.order_id, amountMinor: intent.amount_minor, currency: intent.currency, fundingSource: 'fiat', provider: intent.provider, sandbox: true, fundedAt: now() },
      actorType: actor.type,
      actorId: actor.userId,
    })
    return { order: loadOrder(db, intent.order_id), intentId }
  })
}

export function startOrder(db: Db, actor: Actor, orderId: string, ip?: string | null) {
  const result = db.tx(() => {
    const order = loadOrder(db, orderId)
    if (!order) throw fail(404, 'order_not_found', 'Order not found')
    assertPartyOwner(db, actor, order.sellerType, order.sellerId)
    if (order.status !== 'funded') throw fail(409, 'order_not_startable', `Order is ${order.status}; funding is required`)
    assertOrderTransition('funded', 'in_progress')
    const ts = now()
    db.run(`UPDATE orders SET status = 'in_progress', updated_at = ? WHERE id = ?`, ts, orderId)
    audit(db, { actor, action: 'order.started', entityType: 'order', entityId: orderId, ip })
    emitEvent(db, {
      entityType: 'order',
      entityId: orderId,
      eventType: 'order.started',
      payload: { orderId, startedAt: ts, executorType: order.executorType },
      actorType: actor.type,
      actorId: actor.userId,
    })
    return loadOrder(db, orderId)
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

export interface DeliverInput {
  summary: string
  content: string
  files?: string[]
}

export function deliverOrder(db: Db, actor: Actor, orderId: string, input: DeliverInput, ip?: string | null) {
  const result = db.tx(() => {
    const order = loadOrder(db, orderId)
    if (!order) throw fail(404, 'order_not_found', 'Order not found')
    if (order.status === 'completed' || order.status === 'refunded' || order.status === 'cancelled') {
      throw fail(409, 'order_closed', 'Order is closed')
    }
    assertPartyOwner(db, actor, order.sellerType, order.sellerId)
    if (order.status === 'funded') {
      assertOrderTransition('funded', 'in_progress')
      db.run(`UPDATE orders SET status = 'in_progress', updated_at = ? WHERE id = ?`, now(), orderId)
      order.status = 'in_progress'
    }
    if (order.status !== 'in_progress') throw fail(409, 'order_not_deliverable', `Order is ${order.status}`)
    if (!input.summary.trim()) throw fail(422, 'summary_required', 'Delivery summary is required')
    const files = input.files ?? []
    if (!Array.isArray(files) || files.length > 50) throw fail(422, 'invalid_files', 'At most 50 file references')
    for (const f of files) {
      if (typeof f !== 'string' || f.length > 500) throw fail(422, 'invalid_file_ref', 'File references must be strings up to 500 chars')
    }

    const contentHash = hashObject({ content: input.content, files })
    const deliverableId = newId('dlv')
    const ts = now()
    db.run(
      `INSERT INTO deliverables (id, order_id, submitted_by_type, submitted_by_id, summary, content, files_json,
        content_hash, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?)`,
      deliverableId,
      orderId,
      order.sellerType,
      order.sellerId,
      input.summary.trim(),
      input.content,
      toJson(files),
      contentHash,
      ts,
    )
    assertOrderTransition('in_progress', 'delivered')
    db.run(`UPDATE orders SET status = 'delivered', updated_at = ? WHERE id = ?`, ts, orderId)

    audit(db, {
      actor,
      action: 'deliverable.submitted',
      entityType: 'order',
      entityId: orderId,
      summary: input.summary,
      after: { deliverableId, contentHash, fileCount: files.length },
      ip,
    })
    emitEvent(db, {
      entityType: 'order',
      entityId: orderId,
      eventType: 'order.delivered',
      payload: {
        orderId,
        deliverableId,
        contentHash,
        fileCount: files.length,
        submittedByType: order.sellerType,
        deliveredAt: ts,
        deadlineAt: order.deadlineAt,
      },
      actorType: actor.type,
      actorId: actor.userId,
    })
    const row = db.get<Record<string, any>>(`SELECT ${DELIVERABLE_SELECT} FROM deliverables WHERE id = ?`, deliverableId)
    return { order: loadOrder(db, orderId), deliverable: mapDeliverable(row!) }
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

function latestDeliverable(db: Db, orderId: string) {
  const row = db.get<Record<string, any>>(
    `SELECT ${DELIVERABLE_SELECT} FROM deliverables WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`,
    orderId,
  )
  return row ? mapDeliverable(row) : null
}

function recordVerification(
  db: Db,
  actor: Actor,
  orderId: string,
  deliverableId: string | null,
  verdict: 'pass' | 'fail' | 'needs_revision',
  score: number | null,
  rubric: unknown[],
  notes: string | null,
  verifierType: 'auto' | 'human' | 'agent_admin',
) {
  const id = newId('vrf')
  db.run(
    `INSERT INTO verification_records (id, order_id, deliverable_id, verifier_type, verdict, score, rubric_json, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    orderId,
    deliverableId,
    verifierType,
    verdict,
    score,
    toJson(rubric),
    notes,
    now(),
  )
  audit(db, {
    actor,
    action: 'verification.recorded',
    entityType: 'order',
    entityId: orderId,
    summary: `${verifierType} verification: ${verdict}`,
    after: { verdict, score },
  })
  emitEvent(db, {
    entityType: 'order',
    entityId: orderId,
    eventType: 'verification.recorded',
    payload: { orderId, verificationId: id, verdict, score, verifierType, deliverableId, recordedAt: now() },
    actorType: actor.type,
    actorId: actor.userId,
  })
  return id
}

function applyVerification(
  db: Db,
  actor: Actor,
  orderId: string,
  verdict: 'pass' | 'fail' | 'needs_revision',
  score: number | null,
  rubric: unknown[],
  notes: string | null,
  verifierType: 'auto' | 'human' | 'agent_admin',
  ip?: string | null,
) {
  const order = loadOrder(db, orderId)
  if (!order) throw fail(404, 'order_not_found', 'Order not found')
  if (order.status !== 'delivered') throw fail(409, 'order_not_verifiable', `Order is ${order.status}`)
  const deliverable = latestDeliverable(db, orderId)
  const ts = now()

  recordVerification(db, actor, orderId, deliverable?.id ?? null, verdict, score, rubric, notes, verifierType)

  if (verdict === 'pass') {
    assertOrderTransition('delivered', 'verified')
    db.run(
      `UPDATE orders SET status = 'verified', verified_at = ?, delivery_score = ?, updated_at = ? WHERE id = ?`,
      ts,
      score,
      ts,
      orderId,
    )
    if (deliverable) db.run(`UPDATE deliverables SET status = 'accepted' WHERE id = ?`, deliverable.id)
  } else {
    assertOrderTransition('delivered', 'in_progress')
    db.run(`UPDATE orders SET status = 'in_progress', delivery_score = ?, updated_at = ? WHERE id = ?`, score, ts, orderId)
    if (deliverable) {
      db.run(
        `UPDATE deliverables SET status = ? WHERE id = ?`,
        verdict === 'fail' ? 'rejected' : 'revision_requested',
        deliverable.id,
      )
    }
  }
  audit(db, {
    actor,
    action: verdict === 'pass' ? 'order.verified' : 'order.revision_requested',
    entityType: 'order',
    entityId: orderId,
    summary: notes ?? undefined,
    ip,
  })
  return loadOrder(db, orderId)
}

export function verifyOrder(
  db: Db,
  actor: Actor,
  orderId: string,
  input: { verdict: 'pass' | 'fail' | 'needs_revision'; score?: number | null; rubric?: unknown[]; notes?: string | null },
  ip?: string | null,
) {
  const order = loadOrder(db, orderId)
  if (!order) throw fail(404, 'order_not_found', 'Order not found')
  if (!(actor.user.role === 'admin') && !actorOwnsParty(db, actor, order.buyerType, order.buyerId)) {
    throw fail(403, 'not_buyer', 'Only the buyer or an admin can verify delivery')
  }
  if (order.status !== 'delivered') throw fail(409, 'order_not_verifiable', `Order is ${order.status}`)
  if (input.score !== undefined && input.score !== null && (input.score < 0 || input.score > 1)) {
    throw fail(422, 'invalid_score', 'Score must be between 0 and 1')
  }
  const result = db.tx(() => {
    const updated = applyVerification(
      db,
      actor,
      orderId,
      input.verdict,
      input.score ?? null,
      input.rubric ?? [],
      input.notes ?? null,
      actor.user.role === 'admin' ? 'agent_admin' : 'human',
      ip,
    )
    if (input.verdict === 'pass') recordReputation(db, {
      subjectType: order.sellerType as 'user' | 'agent' | 'organization',
      subjectId: order.sellerId,
      orderId,
      kind: 'quality_verified',
      weight: input.score ?? 0.8,
      meta: { verifierType: 'human', score: input.score ?? null },
    })
    return updated
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

export function autoVerifyOrder(db: Db, actor: Actor, orderId: string, ip?: string | null) {
  const order = loadOrder(db, orderId)
  if (!order) throw fail(404, 'order_not_found', 'Order not found')
  if (actor.user.role !== 'admin' && !actorOwnsParty(db, actor, order.buyerType, order.buyerId) && !actorOwnsParty(db, actor, order.sellerType, order.sellerId)) {
    throw fail(403, 'not_order_party', 'Only the buyer, seller or an admin can run auto-verification')
  }
  if (order.status !== 'delivered') throw fail(409, 'order_not_verifiable', `Order is ${order.status}`)
  const deliverable = latestDeliverable(db, orderId)
  if (!deliverable) throw fail(409, 'deliverable_missing', 'No deliverable to verify')

  const evaluation = evaluateAcceptance(order.acceptanceCriteria, { content: deliverable.content, files: deliverable.files }, order.threshold)
  if (!evaluation.fullyAuto) {
    throw fail(422, 'human_review_required', 'Acceptance criteria include human judgement; a human verifier must decide', evaluation)
  }
  const verdict = evaluation.passed ? 'pass' : 'fail'
  const result = db.tx(() =>
    applyVerification(db, actor, orderId, verdict, evaluation.score, evaluation.details, `Automatic rubric: ${evaluation.score}`, 'auto', ip),
  )
  if (verdict === 'pass') {
    recordReputation(db, {
      subjectType: order.sellerType as 'user' | 'agent' | 'organization',
      subjectId: order.sellerId,
      orderId,
      kind: 'quality_verified',
      weight: evaluation.score ?? 0,
      meta: { verifierType: 'auto' },
    })
  }
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

function buyerUserId(db: Db, order: ReturnType<typeof loadOrder>): string | null {
  if (!order) return null
  if (order.buyerType === 'user') return order.buyerId
  if (order.buyerType === 'organization') return null
  return null
}

function sellerUserId(db: Db, order: ReturnType<typeof loadOrder>): string | null {
  if (!order) return null
  if (order.sellerType === 'user') return order.sellerId
  if (order.sellerType === 'agent') {
    const agent = loadAgent(db, order.sellerId)
    if (agent?.ownerType === 'user') return agent.ownerId
    return null
  }
  return null
}

function accountOwnerType(partyType: string): 'user' | 'agent' | 'organization' {
  if (partyType === 'agent') return 'agent'
  if (partyType === 'organization') return 'organization'
  return 'user'
}

/** Quote/provider types use `human`; order parties use `user`. Normalise at the order boundary. */
function partyTypeForProvider(providerType: string): 'user' | 'agent' | 'organization' {
  if (providerType === 'agent') return 'agent'
  if (providerType === 'organization') return 'organization'
  return 'user'
}

export function releaseOrder(db: Db, actor: Actor, orderId: string, ip?: string | null) {
  const result = db.tx(() => releaseOrderCore(db, actor, orderId, false, ip))
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

interface ReleaseOptions {
  bypassVerification?: boolean
}

function releaseOrderCore(
  db: Db,
  actor: Actor,
  orderId: string,
  bypassVerification: boolean,
  ip?: string | null,
) {
  const order = loadOrder(db, orderId)
  if (!order) throw fail(404, 'order_not_found', 'Order not found')
  if (!bypassVerification) {
    if (actor.user.role !== 'admin' && !actorOwnsParty(db, actor, order.buyerType, order.buyerId)) {
      throw fail(403, 'not_buyer', 'Only the buyer can release escrow')
    }
    if (order.status !== 'verified') throw fail(409, 'order_not_releasable', `Order is ${order.status}; verification is required`)
  }
  if (order.paymentStatus !== 'funded') throw fail(409, 'payment_not_funded', 'Order is not funded')
  if (order.disputeStatus === 'open' || order.disputeStatus === 'reviewing') {
    throw fail(409, 'dispute_hold', 'Funds are held while a dispute is open')
  }
  const existingSettlement = db.get('SELECT 1 AS ok FROM settlements WHERE order_id = ?', orderId)
  if (existingSettlement) throw fail(409, 'already_settled', 'Order already has a settlement')

  const ts = now()
  const escrow = ensureAccount(db, 'escrow', 'order', orderId, order.currency)
  const escrowBalance = accountBalance(db, escrow)
  if (escrowBalance < order.amountMinor) throw fail(409, 'escrow_underfunded', 'Escrow balance does not cover settlement')

  const net = order.amountMinor - order.feeMinor
  const sellerPayable = ensureAccount(db, 'provider_payable', accountOwnerType(order.sellerType), order.sellerId, order.currency)
  const entries = [
    { accountId: escrow, direction: 'debit' as const, amountMinor: order.amountMinor, memo: 'Release escrow' },
    { accountId: sellerPayable, direction: 'credit' as const, amountMinor: net, memo: 'Executor net earnings' },
  ]
  if (order.feeMinor > 0) {
    entries.push({
      accountId: platformAccount(db, 'platform_revenue', order.currency),
      direction: 'credit' as const,
      amountMinor: order.feeMinor,
      memo: 'Platform fee',
    })
  }
  const txn = postTransaction(db, {
    kind: 'release',
    orderId,
    actor,
    amountMinor: order.amountMinor,
    currency: order.currency,
    provider: 'ledger',
    entries,
    meta: { feeMinor: order.feeMinor, netMinor: net },
  })

  const settlementId = newId('stl')
  db.run(
    `INSERT INTO settlements (id, order_id, seller_type, seller_id, gross_minor, fee_minor, net_minor, currency, status, released_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'released', ?)`,
    settlementId,
    orderId,
    order.sellerType,
    order.sellerId,
    order.amountMinor,
    order.feeMinor,
    net,
    order.currency,
    ts,
  )

  if (order.status === 'verified') {
    assertOrderTransition('verified', 'completed')
    assertPaymentTransition('funded', 'released')
  }
  db.run(
    `UPDATE orders SET status = 'completed', payment_status = 'released', completed_at = ?, updated_at = ? WHERE id = ?`,
    ts,
    ts,
    orderId,
  )
  if (order.taskId) {
    const task = db.get<{ status: string }>('SELECT status FROM tasks WHERE id = ?', order.taskId)
    if (task?.status === 'awarded') {
      assertTaskTransition('awarded', 'closed')
      db.run(`UPDATE tasks SET status = 'closed', updated_at = ? WHERE id = ?`, ts, order.taskId)
    }
  }

  // Game XP for the human who did the work (or the human owner of the selling agent).
  // XP is non-spendable and keyed by order id, so retries cannot double-award.
  grantOrderXp(db, order)

  const deliverable = latestDeliverable(db, orderId)
  const taskCategory = order.taskId
    ? db.get<{ category: string }>('SELECT category FROM tasks WHERE id = ?', order.taskId)?.category ?? null
    : (order.terms as Record<string, unknown> | null)?.category ?? null
  const licenseScope = String((order.terms as Record<string, unknown> | null)?.licenseTerms ?? 'delivery-use-only')
  const allowedUses = ['use-for-intended-business-purpose', 'internal-review']
  const licenseId = newId('lic')
  db.run(
    `INSERT INTO licenses (id, order_id, scope, allowed_uses_json, expires_at, revocable, status, created_at)
     VALUES (?, ?, ?, ?, NULL, 1, 'active', ?)`,
    licenseId,
    orderId,
    licenseScope,
    toJson(allowedUses),
    ts,
  )

  const sellerType = order.sellerType as 'user' | 'agent' | 'organization'
  issueCredential(db, {
    subjectType: sellerType,
    subjectId: order.sellerId,
    kind: 'contribution',
    orderId,
    claim: {
      orderId,
      taskId: order.taskId,
      category: taskCategory,
      deliverableHash: deliverable?.contentHash ?? null,
      completedAt: ts,
      executorType: order.executorType,
    },
    actor,
  })
  if (order.deliveryScore !== null) {
    issueCredential(db, {
      subjectType: sellerType,
      subjectId: order.sellerId,
      kind: 'quality',
      orderId,
      claim: { orderId, score: order.deliveryScore, threshold: order.threshold, verifiedAt: ts },
      actor,
    })
  }
  issueCredential(db, {
    subjectType: sellerType,
    subjectId: order.sellerId,
    kind: 'license',
    orderId,
    claim: { orderId, scope: licenseScope, allowedUses, revocable: true, licenseId },
    actor,
  })
  issueCredential(db, {
    subjectType: order.buyerType as 'user' | 'agent' | 'organization',
    subjectId: order.buyerId,
    kind: 'payment',
    orderId,
    claim: {
      orderId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      provider: txn?.provider ?? 'sandbox_fiat',
      receiptTxnId: txn?.id ?? null,
      paidAt: ts,
      sandbox: true,
    },
    actor,
  })

  recordReputation(db, {
    subjectType: sellerType,
    subjectId: order.sellerId,
    orderId,
    kind: 'order_completed',
    weight: 1,
    meta: { amountMinor: order.amountMinor, currency: order.currency },
  })
  if (deliverable) {
    const onTime = new Date(deliverable.createdAt).getTime() <= new Date(order.deadlineAt).getTime()
    recordReputation(db, {
      subjectType: sellerType,
      subjectId: order.sellerId,
      orderId,
      kind: onTime ? 'delivery_on_time' : 'delivery_late',
      weight: onTime ? 1 : -1,
      meta: { deadlineAt: order.deadlineAt, deliveredAt: deliverable.createdAt },
    })
  }

  emitEvent(db, {
    entityType: 'order',
    entityId: orderId,
    eventType: 'settlement.released',
    payload: {
      orderId,
      settlementId,
      sellerType: order.sellerType,
      sellerId: order.sellerId,
      grossMinor: order.amountMinor,
      feeMinor: order.feeMinor,
      netMinor: net,
      currency: order.currency,
      releasedAt: ts,
      provider: 'sandbox_ledger',
    },
    actorType: actor.type,
    actorId: actor.userId,
  })
  audit(db, {
    actor,
    action: 'settlement.released',
    entityType: 'order',
    entityId: orderId,
    summary: `Released ${net} ${order.currency} to seller, fee ${order.feeMinor}`,
    after: { settlementId, netMinor: net, feeMinor: order.feeMinor },
    ip,
  })

  return {
    order: loadOrder(db, orderId),
    settlement: mapSettlement(db.get<Record<string, any>>(`SELECT ${SETTLEMENT_SELECT} FROM settlements WHERE id = ?`, settlementId)!),
    license: mapLicense(db.get<Record<string, any>>(`SELECT ${LICENSE_SELECT} FROM licenses WHERE id = ?`, licenseId)!),
    transactionId: txn?.id ?? null,
  }
}

function refundCore(
  db: Db,
  actor: Actor,
  order: ReturnType<typeof loadOrder>,
  amountMinor: number,
  paymentStatus: 'refunded' | 'partially_refunded',
  disputeId?: string | null,
  ip?: string | null,
) {
  if (!order) throw fail(404, 'order_not_found', 'Order not found')
  if (amountMinor <= 0) throw fail(422, 'invalid_refund', 'Refund must be positive')
  if (amountMinor > order.amountMinor) throw fail(422, 'refund_exceeds_order', 'Refund exceeds order amount')
  const escrow = ensureAccount(db, 'escrow', 'order', order.id, order.currency)
  if (accountBalance(db, escrow) < amountMinor) throw fail(409, 'escrow_underfunded', 'Escrow cannot cover refund')

  const clearing = platformAccount(db, 'psp_clearing', order.currency)
  const psp = getPsp()
  const pspRef = psp.refund({ providerRef: `order:${order.id}`, amountMinor, currency: order.currency })
  const txn = postTransaction(db, {
    kind: 'refund',
    orderId: order.id,
    disputeId: disputeId ?? null,
    actor,
    amountMinor,
    currency: order.currency,
    provider: psp.name,
    providerRef: pspRef.providerRef,
    entries: [
      { accountId: escrow, direction: 'debit', amountMinor, memo: 'Refund from escrow' },
      { accountId: clearing, direction: 'credit', amountMinor, memo: 'Refund via sandbox PSP' },
    ],
    meta: { sandbox: psp.mode !== 'live' },
  })
  assertPaymentTransition('funded', paymentStatus)
  db.run(`UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?`, paymentStatus, now(), order.id)
  audit(db, {
    actor,
    action: 'payment.refunded',
    entityType: 'order',
    entityId: order.id,
    summary: `Refunded ${amountMinor} ${order.currency}`,
    after: { amountMinor, paymentStatus },
    ip,
  })
  return txn
}

export function cancelOrder(db: Db, actor: Actor, orderId: string, reason?: string, ip?: string | null) {
  const result = db.tx(() => {
    const order = loadOrder(db, orderId)
    if (!order) throw fail(404, 'order_not_found', 'Order not found')
    if (actor.user.role !== 'admin' && !actorOwnsParty(db, actor, order.buyerType, order.buyerId)) {
      throw fail(403, 'not_buyer', 'Only the buyer can cancel before delivery')
    }
    if (order.status === 'delivered' || order.status === 'verified') {
      throw fail(409, 'use_dispute', 'Delivery already submitted; open a dispute instead')
    }
    const ts = now()
    if (order.status === 'created') {
      assertOrderTransition('created', 'cancelled')
      db.run(`UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?`, ts, orderId)
    } else if (order.status === 'funded') {
      refundCore(db, actor, order, order.amountMinor, 'refunded', null, ip)
      assertOrderTransition('funded', 'cancelled')
      db.run(`UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?`, ts, orderId)
      assertOrderTransition('cancelled', 'refunded')
      db.run(`UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?`, ts, orderId)
    } else if (order.status === 'in_progress') {
      throw fail(409, 'open_dispute', 'Work is in progress; open a dispute to stop it')
    } else {
      throw fail(409, 'not_cancellable', `Order is ${order.status}`)
    }
    if (order.taskId) {
      const task = loadTask(db, order.taskId)
      if (task?.status === 'awarded') {
        db.run(`UPDATE tasks SET status = 'open', awarded_order_id = NULL, updated_at = ? WHERE id = ?`, ts, order.taskId)
      }
    }
    audit(db, {
      actor,
      action: 'order.cancelled',
      entityType: 'order',
      entityId: orderId,
      summary: reason ?? 'Cancelled by buyer',
      after: { status: loadOrder(db, orderId)?.status },
      ip,
    })
    emitEvent(db, {
      entityType: 'order',
      entityId: orderId,
      eventType: 'order.cancelled',
      payload: { orderId, amountMinor: order.amountMinor, currency: order.currency, reason: reason ?? null, cancelledAt: ts },
      actorType: actor.type,
      actorId: actor.userId,
    })
    return loadOrder(db, orderId)
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

export interface OpenDisputeInput {
  reason: string
  evidence?: string[]
}

export function openDispute(db: Db, actor: Actor, orderId: string, input: OpenDisputeInput, ip?: string | null) {
  const result = db.tx(() => {
    const order = loadOrder(db, orderId)
    if (!order) throw fail(404, 'order_not_found', 'Order not found')
    const isBuyer = actorOwnsParty(db, actor, order.buyerType, order.buyerId)
    const isSeller = actorOwnsParty(db, actor, order.sellerType, order.sellerId)
    if (!isBuyer && !isSeller && actor.user.role !== 'admin') throw fail(403, 'not_order_party', 'Only order parties can open a dispute')
    if (!['funded', 'in_progress', 'delivered', 'verified'].includes(order.status)) {
      throw fail(409, 'not_disputable', `Order is ${order.status}`)
    }
    if (order.disputeStatus !== 'none') throw fail(409, 'dispute_exists', 'A dispute already exists for this order')
    const reason = input.reason.trim()
    if (!reason || reason.length > 2000) throw fail(422, 'invalid_reason', 'Dispute reason is required (max 2000 chars)')
    const evidence = input.evidence ?? []
    const ts = now()
    const id = newId('dsp')
    const openSide = isBuyer ? order.buyerType : order.sellerType
    const openId = isBuyer ? order.buyerId : order.sellerId
    assertDisputeTransition('none', 'open')
    db.run(
      `INSERT INTO disputes (id, order_id, opened_by_type, opened_by_id, reason, evidence_json, status, outcome,
        resolution_notes, resolved_by_user_id, created_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', NULL, NULL, NULL, ?, NULL)`,
      id,
      orderId,
      openSide,
      openId,
      reason,
      toJson(evidence),
      ts,
    )
    db.run(`UPDATE orders SET dispute_status = 'open', updated_at = ? WHERE id = ?`, ts, orderId)
    audit(db, { actor, action: 'dispute.opened', entityType: 'dispute', entityId: id, summary: reason, after: { orderId }, ip })
    emitEvent(db, {
      entityType: 'order',
      entityId: orderId,
      eventType: 'dispute.opened',
      payload: { orderId, disputeId: id, openedByType: openSide, openedAt: ts },
      actorType: actor.type,
      actorId: actor.userId,
    })
    const row = db.get<Record<string, any>>(`SELECT ${DISPUTE_SELECT} FROM disputes WHERE id = ?`, id)
    return { dispute: mapDispute(row!), order: loadOrder(db, orderId) }
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

export interface ResolveDisputeInput {
  outcome: 'buyer_refund' | 'seller_paid' | 'split'
  notes: string
  splitRatio?: number
}

export function resolveDispute(db: Db, admin: Actor, disputeId: string, input: ResolveDisputeInput, ip?: string | null) {
  if (admin.user.role !== 'admin') throw fail(403, 'admin_required', 'Admin arbitration required')
  const result = db.tx(() => {
    const dispute = db.get<Record<string, any>>(`SELECT ${DISPUTE_SELECT} FROM disputes WHERE id = ?`, disputeId)
    if (!dispute) throw fail(404, 'dispute_not_found', 'Dispute not found')
    if (dispute.status === 'resolved') throw fail(409, 'already_resolved', 'Dispute already resolved')
    const order = loadOrder(db, dispute.orderId)
    if (!order) throw fail(404, 'order_not_found', 'Order not found')
    const ts = now()

    if (input.outcome === 'buyer_refund') {
      refundCore(db, admin, order, order.amountMinor, 'refunded', disputeId, ip)
      assertOrderTransition(order.status, 'refunded')
      db.run(`UPDATE orders SET status = 'refunded', dispute_status = 'resolved', updated_at = ? WHERE id = ?`, ts, order.id)
      recordReputation(db, { subjectType: order.sellerType as any, subjectId: order.sellerId, orderId: order.id, kind: 'dispute_lost', weight: -1, meta: { disputeId, outcome: input.outcome } })
      recordReputation(db, { subjectType: order.buyerType as any, subjectId: order.buyerId, orderId: order.id, kind: 'dispute_won', weight: 1, meta: { disputeId, outcome: input.outcome } })
    } else if (input.outcome === 'seller_paid') {
      if (order.status === 'delivered') {
        assertOrderTransition('delivered', 'verified')
        applyVerification(db, admin, order.id, 'pass', order.deliveryScore, [], 'Arbitration accepted delivery', 'agent_admin', ip)
      }
      db.run(`UPDATE orders SET dispute_status = 'resolved', updated_at = ? WHERE id = ?`, ts, order.id)
      const released = releaseOrderCore(db, admin, order.id, true, ip)
      db.run(`UPDATE orders SET dispute_status = 'resolved', updated_at = ? WHERE id = ?`, ts, dispute.id)
      recordReputation(db, { subjectType: order.sellerType as any, subjectId: order.sellerId, orderId: order.id, kind: 'dispute_won', weight: 1, meta: { disputeId, outcome: input.outcome } })
      recordReputation(db, { subjectType: order.buyerType as any, subjectId: order.buyerId, orderId: order.id, kind: 'dispute_lost', weight: -1, meta: { disputeId, outcome: input.outcome } })
      db.run(`UPDATE orders SET dispute_status = 'resolved' WHERE id = ?`, order.id)
      return { dispute: finishDispute(db, disputeId, input, admin, ts), order: loadOrder(db, order.id), released, settlement: released }
    } else {
      const ratio = input.splitRatio ?? 0.5
      if (ratio <= 0 || ratio >= 1) throw fail(422, 'invalid_split', 'splitRatio must be between 0 and 1')
      const releasedMinor = Math.round(order.amountMinor * ratio)
      const refundMinor = order.amountMinor - releasedMinor
      if (releasedMinor <= 0 || refundMinor <= 0) throw fail(422, 'invalid_split', 'Split produces a zero side')
      if (order.status === 'delivered') {
        assertOrderTransition('delivered', 'verified')
        applyVerification(db, admin, order.id, 'pass', order.deliveryScore, [], 'Split arbitration: partial acceptance', 'agent_admin', ip)
      }
      const feeMinor = feeFor(releasedMinor, order.feeBps, config.minFeeMinor)
      const net = releasedMinor - feeMinor
      const escrow = ensureAccount(db, 'escrow', 'order', order.id, order.currency)
      if (accountBalance(db, escrow) < order.amountMinor) throw fail(409, 'escrow_underfunded', 'Escrow insufficient for split')
      const clearing = platformAccount(db, 'psp_clearing', order.currency)
      const sellerPayable = ensureAccount(db, 'provider_payable', accountOwnerType(order.sellerType), order.sellerId, order.currency)
      const psp = getPsp()
      const pspRef = psp.refund({ providerRef: `order:${order.id}`, amountMinor: refundMinor, currency: order.currency })
      const refundTxn = postTransaction(db, {
        kind: 'refund',
        orderId: order.id,
        disputeId,
        actor: admin,
        amountMinor: refundMinor,
        currency: order.currency,
        provider: psp.name,
        providerRef: pspRef.providerRef,
        entries: [
          { accountId: escrow, direction: 'debit', amountMinor: refundMinor, memo: 'Split refund' },
          { accountId: clearing, direction: 'credit', amountMinor: refundMinor, memo: 'Split refund via sandbox PSP' },
        ],
      })
      const releaseEntries = [
        { accountId: escrow, direction: 'debit' as const, amountMinor: releasedMinor, memo: 'Split release' },
        { accountId: sellerPayable, direction: 'credit' as const, amountMinor: net, memo: 'Split executor net' },
      ]
      if (feeMinor > 0) {
        releaseEntries.push({ accountId: platformAccount(db, 'platform_revenue', order.currency), direction: 'credit' as const, amountMinor: feeMinor, memo: 'Split platform fee' })
      }
      const releaseTxn = postTransaction(db, { kind: 'release', orderId: order.id, disputeId, actor: admin, amountMinor: releasedMinor, currency: order.currency, provider: 'ledger', entries: releaseEntries })
      const settlementId = newId('stl')
      db.run(
        `INSERT INTO settlements (id, order_id, seller_type, seller_id, gross_minor, fee_minor, net_minor, currency, status, released_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'released', ?)`,
        settlementId, order.id, order.sellerType, order.sellerId, releasedMinor, feeMinor, net, order.currency, ts,
      )
      assertPaymentTransition('funded', 'partially_refunded')
      const currentStatus = loadOrder(db, order.id)?.status
      if (currentStatus) assertOrderTransition(currentStatus, 'completed')
      db.run(
        `UPDATE orders SET status = 'completed', payment_status = 'partially_refunded', dispute_status = 'resolved', completed_at = ?, updated_at = ? WHERE id = ?`,
        ts, ts, order.id,
      )
      recordReputation(db, { subjectType: order.sellerType as any, subjectId: order.sellerId, orderId: order.id, kind: 'order_completed', weight: 0.5, meta: { split: true } })
      const splitDeliverable = latestDeliverable(db, order.id)
      const splitLicenseId = newId('lic')
      db.run(
        `INSERT INTO licenses (id, order_id, scope, allowed_uses_json, expires_at, revocable, status, created_at)
         VALUES (?, ?, ?, ?, NULL, 1, 'active', ?)`,
        splitLicenseId, order.id, 'delivery-use-only',
        toJson(['use-for-intended-business-purpose', 'partial-acceptance']), ts,
      )
      issueCredential(db, {
        subjectType: order.sellerType as any,
        subjectId: order.sellerId,
        kind: 'contribution',
        orderId: order.id,
        claim: { orderId: order.id, deliverableHash: splitDeliverable?.contentHash ?? null, completedAt: ts, partial: true, acceptedMinor: releasedMinor },
        actor: admin,
      })
      if (order.deliveryScore !== null) {
        issueCredential(db, {
          subjectType: order.sellerType as any,
          subjectId: order.sellerId,
          kind: 'quality',
          orderId: order.id,
          claim: { orderId: order.id, score: order.deliveryScore, partial: true },
          actor: admin,
        })
      }
      issueCredential(db, {
        subjectType: order.sellerType as any,
        subjectId: order.sellerId,
        kind: 'license',
        orderId: order.id,
        claim: { orderId: order.id, scope: 'delivery-use-only', licenseId: splitLicenseId, partial: true },
        actor: admin,
      })
      issueCredential(db, {
        subjectType: order.buyerType as any,
        subjectId: order.buyerId,
        kind: 'payment',
        orderId: order.id,
        claim: { orderId: order.id, amountMinor: releasedMinor, refundedMinor: refundMinor, currency: order.currency, partial: true, sandbox: true },
        actor: admin,
      })
      db.run(`UPDATE disputes SET status = 'resolved' WHERE id = ?`, disputeId)
      if (order.taskId) {
        const task = db.get<{ status: string }>('SELECT status FROM tasks WHERE id = ?', order.taskId)
        if (task?.status === 'awarded') db.run(`UPDATE tasks SET status = 'closed', updated_at = ? WHERE id = ?`, ts, order.taskId)
      }
      return { dispute: finishDispute(db, disputeId, input, admin, ts), order: loadOrder(db, order.id), releasedMinor, refundMinor, refundTxn: refundTxn?.id, releaseTxn: releaseTxn?.id, settlementId }
    }

    return { dispute: finishDispute(db, disputeId, input, admin, ts), order: loadOrder(db, order.id) }
  })

  maybeSeal(db, config.chainAutoSealEvents)
  return result
}

function finishDispute(db: Db, disputeId: string, input: ResolveDisputeInput, admin: Actor, ts: string) {
  const current = db.get<{ status: string }>('SELECT status FROM disputes WHERE id = ?', disputeId)
  if (current && current.status !== 'resolved') {
    assertDisputeTransition(current.status as any, 'resolved')
  }
  db.run(
    `UPDATE disputes SET status = 'resolved', outcome = ?, resolution_notes = ?, resolved_by_user_id = ?, resolved_at = ? WHERE id = ?`,
    input.outcome,
    input.notes,
    admin.userId,
    ts,
    disputeId,
  )
  const dispute = db.get<Record<string, any>>(`SELECT ${DISPUTE_SELECT} FROM disputes WHERE id = ?`, disputeId)
  const orderId = dispute?.orderId
  emitEvent(db, {
    entityType: 'order',
    entityId: orderId,
    eventType: 'dispute.resolved',
    payload: { orderId, disputeId, outcome: input.outcome, resolvedAt: ts },
    actorType: admin.type,
    actorId: admin.userId,
  })
  audit(db, {
    actor: admin,
    action: 'dispute.resolved',
    entityType: 'dispute',
    entityId: disputeId,
    summary: input.notes,
    after: { outcome: input.outcome },
  })
  return mapDispute(dispute!)
}

export interface CreateSubtaskInput {
  serviceId: string
  title?: string
  amountMinor?: number
  acceptanceCriteria?: AcceptanceCriterion[]
  deadlineAt?: string
  autoFund?: boolean
  grantId?: string | null
}

/**
 * Agent-to-human / agent-to-agent procurement.
 * A parent order's executor buys a child service; the child is a real order with its own escrow,
 * verification, settlement and passport credentials. Cost is capped by the parent budget.
 */
export function createSubtask(db: Db, actor: Actor, parentOrderId: string, input: CreateSubtaskInput, ip?: string | null) {
  const result = db.tx(() => {
    const parent = loadOrder(db, parentOrderId)
    if (!parent) throw fail(404, 'parent_order_not_found', 'Parent order not found')
    assertPartyOwner(db, actor, parent.sellerType, parent.sellerId)
    if (!['funded', 'in_progress', 'delivered'].includes(parent.status)) {
      throw fail(409, 'parent_not_procurable', `Parent order is ${parent.status}; fund it before procuring subtasks`)
    }

    const service = db.get<Record<string, any>>(
      `SELECT id, provider_type AS providerType, provider_id AS providerId, category, title, price_minor AS priceMinor,
              currency, turnaround_hours AS turnaroundHours, status
       FROM services WHERE id = ?`,
      input.serviceId,
    )
    if (!service) throw fail(404, 'service_not_found', 'Service not found')
    if (service.status !== 'active') throw fail(409, 'service_inactive', 'Service is not active')
    if (service.providerType === parent.sellerType && service.providerId === parent.sellerId) {
      throw fail(422, 'self_procurement', 'Cannot procure your own service as a subtask')
    }

    const amount = input.amountMinor ?? service.priceMinor
    if (!Number.isInteger(amount) || amount <= 0) throw fail(422, 'invalid_amount', 'Subtask amount must be positive')
    if (service.currency !== parent.currency) throw fail(422, 'currency_mismatch', 'Subtask currency must match the parent order')

    const childrenSpend = db.get<{ total: number }>(
      `SELECT COALESCE(SUM(amount_minor), 0) AS total FROM orders
       WHERE parent_order_id = ? AND status NOT IN ('cancelled','refunded')`,
      parentOrderId,
    )?.total ?? 0
    if (childrenSpend + amount > parent.amountMinor) {
      throw fail(409, 'subtask_budget_exceeded', `Subtask budget cap exceeded: parent ${parent.amountMinor}, already procured ${childrenSpend}`)
    }

    const criteria = input.acceptanceCriteria ?? [
      { key: 'deliverable', label: 'Deliverable content provided', weight: 1, method: 'auto' as const, rule: { type: 'min_chars' as const, value: 20 } },
    ]
    validateCriteria(criteria)
    const deadlineAt = input.deadlineAt ?? new Date(
      Math.min(
        new Date(parent.deadlineAt).getTime(),
        Date.now() + (service.turnaroundHours ?? 72) * 3600 * 1000,
      ),
    ).toISOString()
    if (new Date(deadlineAt).getTime() <= Date.now()) throw fail(422, 'invalid_deadline', 'Child deadline must be in the future')

    const feeBps = platformFeeBpsFor({ executorType: service.providerType, parentOrderId })
    const feeMinor = feeFor(amount, feeBps, config.minFeeMinor)
    const childId = newId('ord')
    const ts = now()
    const executorType = service.providerType === 'agent' ? 'agent' : service.providerType === 'organization' ? 'organization' : 'human'
    const sellerType = partyTypeForProvider(service.providerType)
    let agentOwnerType: string | null = null
    let agentOwnerId: string | null = null
    if (service.providerType === 'agent') {
      const agent = loadAgent(db, service.providerId)
      if (!agent) throw fail(404, 'agent_not_found', 'Provider agent not found')
      if (agent.status !== 'active') throw fail(409, 'agent_inactive', 'Provider agent is not active')
      agentOwnerType = agent.ownerType
      agentOwnerId = agent.ownerId
    }

    const terms = {
      serviceId: service.id,
      serviceTitle: service.title,
      category: service.category,
      parentOrderId,
      procuredBy: { type: parent.sellerType, id: parent.sellerId },
      priceMinor: amount,
      currency: parent.currency,
    }

    db.run(
      `INSERT INTO orders (id, task_id, quote_id, buyer_type, buyer_id, seller_type, seller_id, executor_type,
        agent_owner_type, agent_owner_id, parent_order_id, amount_minor, fee_bps, fee_minor, currency, status,
        payment_status, dispute_status, funding_source, terms_json, acceptance_criteria_json, threshold,
        deadline_at, delivery_score, created_at, updated_at, funded_at, verified_at, completed_at)
       VALUES (?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', 'unpaid', 'none', 'fiat', ?, ?, 0.8, ?, NULL, ?, ?, NULL, NULL, NULL)`,
      childId,
      parent.sellerType,
      parent.sellerId,
      sellerType,
      service.providerId,
      executorType,
      agentOwnerType,
      agentOwnerId,
      parentOrderId,
      amount,
      feeBps,
      feeMinor,
      parent.currency,
      toJson(terms),
      toJson(criteria),
      deadlineAt,
      ts,
      ts,
    )

    db.run(
      `INSERT INTO task_dependencies (id, from_order_id, to_order_id, kind, created_at)
       VALUES (?, ?, ?, 'subtask', ?)`,
      newId('dep'),
      parentOrderId,
      childId,
      ts,
    )
    audit(db, {
      actor,
      action: 'subtask.created',
      entityType: 'order',
      entityId: childId,
      summary: input.title ?? service.title,
      after: { parentOrderId, amountMinor: amount, sellerType: service.providerType, sellerId: service.providerId },
      ip,
    })
    emitEvent(db, {
      entityType: 'order',
      entityId: childId,
      eventType: 'order.created',
      payload: {
        orderId: childId,
        parentOrderId,
        amountMinor: amount,
        currency: parent.currency,
        feeBps,
        executorType,
        sellerType: service.providerType,
        createdAt: ts,
      },
      actorType: actor.type,
      actorId: actor.userId,
    })

    let funding: FundOutcome | null = null
    if (input.autoFund !== false) {
      const source = parent.sellerType === 'agent' ? 'agent_budget' : 'fiat'
      funding = fundOrderCore(db, actor, childId, { source, idempotencyKey: `fund-${childId}` }, ip)
    }

    return { order: loadOrder(db, childId), funding, parentOrderId }
  })
  maybeSeal(db, config.chainAutoSealEvents)
  return result
}
