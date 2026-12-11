import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeTestApp, makeUser, api, future } from './helpers.ts'

async function createOrder(app: any, buyer: any, seller: any, amountMinor = 3000) {
  const task = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Guard test task',
      description: 'A task used to exercise the universal work engine guards and state machine.',
      category: 'human_service',
      acceptanceCriteria: [{ key: 'content', label: 'Content', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 5 } }],
      budgetMinor: amountMinor,
      currency: 'USD',
      deadlineAt: future(5),
    },
  })
  assert.equal(task.status, 201)
  const quote = await api(app, 'POST', `/api/tasks/${task.data.id}/quotes`, {
    token: seller.token,
    body: { providerType: 'human', providerId: seller.user.id, priceMinor: amountMinor, etaDays: 2, validUntil: future(4) },
  })
  assert.equal(quote.status, 201)
  const awarded = await api(app, 'POST', `/api/tasks/${task.data.id}/award`, { token: buyer.token, body: { quoteId: quote.data.id } })
  assert.equal(awarded.status, 201)
  return { task: task.data, quote: quote.data, order: awarded.data.order }
}

test('auth, ownership, self-quote and premature transitions are rejected', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const seller = makeUser(db, 'seller')
  const stranger = makeUser(db, 'stranger')

  const unauth = await api(app, 'POST', '/api/tasks', {
    body: {
      title: 'No session',
      description: 'This request has no session and must be rejected by the API.',
      category: 'human_service',
      acceptanceCriteria: [{ key: 'acceptance', label: 'Acceptance', weight: 1, method: 'human' }],
      budgetMinor: 1000,
      currency: 'USD',
      deadlineAt: future(2),
    },
  })
  assert.equal(unauth.status, 401)

  const task = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Owner guard task',
      description: 'A task owned by one buyer to test ownership and transition guards.',
      category: 'human_service',
      acceptanceCriteria: [{ key: 'acceptance', label: 'Acceptance', weight: 1, method: 'human' }],
      budgetMinor: 1000,
      currency: 'USD',
      deadlineAt: future(2),
    },
  })
  assert.equal(task.status, 201)

  const selfQuote = await api(app, 'POST', `/api/tasks/${task.data.id}/quotes`, {
    token: buyer.token,
    body: { providerType: 'human', providerId: buyer.user.id, priceMinor: 900, etaDays: 1, validUntil: future(2) },
  })
  assert.equal(selfQuote.status, 422)
  assert.equal(selfQuote.error?.code, 'self_quote')

  const quote = await api(app, 'POST', `/api/tasks/${task.data.id}/quotes`, {
    token: seller.token,
    body: { providerType: 'human', providerId: seller.user.id, priceMinor: 900, etaDays: 1, validUntil: future(2) },
  })
  const strangerAward = await api(app, 'POST', `/api/tasks/${task.data.id}/award`, {
    token: stranger.token,
    body: { quoteId: quote.data.id },
  })
  assert.equal(strangerAward.status, 403)

  const award = await api(app, 'POST', `/api/tasks/${task.data.id}/award`, {
    token: buyer.token,
    body: { quoteId: quote.data.id },
  })
  assert.equal(award.status, 201)

  const startBeforeFund = await api(app, 'POST', `/api/orders/${award.data.order.id}/start`, { token: seller.token })
  assert.equal(startBeforeFund.status, 409)
  assert.equal(startBeforeFund.error?.code, 'order_not_startable')

  const deliverBeforeFund = await api(app, 'POST', `/api/orders/${award.data.order.id}/deliver`, {
    token: seller.token,
    body: { summary: 'Too early', content: 'This deliverable should not be accepted before funding.' },
  })
  assert.ok([409, 402].includes(deliverBeforeFund.status))
})

test('idempotency keys are bound to the request body', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const seller = makeUser(db, 'seller')
  const { order } = await createOrder(app, buyer, seller, 2000)

  const first = await api(app, 'POST', `/api/orders/${order.id}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': 'same-key' },
  })
  assert.equal(first.status, 201)

  const mismatch = await api(app, 'POST', `/api/orders/${order.id}/fund`, {
    token: buyer.token,
    body: { source: 'agent_budget' },
    headers: { 'idempotency-key': 'same-key' },
  })
  assert.equal(mismatch.status, 409)
  assert.equal(mismatch.error?.code, 'idempotency_key_reused')

  const missing = await api(app, 'POST', `/api/orders/${order.id}/fund`, { token: buyer.token, body: {} })
  assert.equal(missing.status, 400)
  assert.equal(missing.error?.code, 'idempotency_key_required')
})

test('release requires verification and buyer ownership', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const seller = makeUser(db, 'seller')
  const { order } = await createOrder(app, buyer, seller, 2400)
  await api(app, 'POST', `/api/orders/${order.id}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': `fund-${order.id}` },
  })
  await api(app, 'POST', `/api/orders/${order.id}/start`, { token: seller.token })
  await api(app, 'POST', `/api/orders/${order.id}/deliver`, {
    token: seller.token,
    body: { summary: 'Delivered', content: 'Deliverable content for verification guards.' },
  })

  const sellerRelease = await api(app, 'POST', `/api/orders/${order.id}/release`, {
    token: seller.token,
    headers: { 'idempotency-key': `release-seller-${order.id}` },
  })
  assert.ok([403, 409].includes(sellerRelease.status))

  const earlyRelease = await api(app, 'POST', `/api/orders/${order.id}/release`, {
    token: buyer.token,
    headers: { 'idempotency-key': `release-early-${order.id}` },
  })
  assert.equal(earlyRelease.status, 409)
  assert.equal(earlyRelease.error?.code, 'order_not_releasable')
})

test('email OTP creates a passkey-free session and /me resolves it', async () => {
  const { app } = makeTestApp()
  const email = 'newmember@test.aen'
  const codeRes = await app.request('/api/auth/otp/request', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  const codeBody = (await codeRes.json()) as any
  assert.ok(codeBody.data.devCode)

  const verifyRes = await app.request('/api/auth/otp/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challengeId: codeBody.data.challengeId, code: codeBody.data.devCode }),
  })
  assert.equal(verifyRes.status, 200)
  const setCookie = verifyRes.headers.get('set-cookie') ?? ''
  const token = /aen_session=([^;]+)/.exec(setCookie)?.[1]
  assert.ok(token)

  const me = await api(app, 'GET', '/api/me', { token: token! })
  assert.equal(me.status, 200)
  assert.equal(me.data.user.email, email)

  const wrong = await app.request('/api/auth/otp/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challengeId: codeBody.data.challengeId, code: '000000' }),
  })
  assert.ok([401, 429].includes(wrong.status))
})

test('developer API keys authenticate and can be revoked', async () => {
  const { db, app } = makeTestApp()
  const dev = makeUser(db, 'dev')
  const created = await api(app, 'POST', '/api/developer/keys', {
    token: dev.token,
    body: { label: 'CI key', scopes: ['read', 'write'] },
  })
  assert.equal(created.status, 201)
  const raw = created.data.key

  const me = await api(app, 'GET', '/api/me', { headers: { 'x-aen-key': raw } })
  assert.equal(me.status, 200)
  assert.equal(me.data.user.id, dev.user.id)

  const revoked = await api(app, 'DELETE', `/api/developer/keys/${created.data.id}`, { token: dev.token })
  assert.equal(revoked.status, 200)
  const after = await api(app, 'GET', '/api/me', { headers: { 'x-aen-key': raw } })
  assert.equal(after.status, 401)

  const readOnly = await api(app, 'POST', '/api/developer/keys', {
    token: dev.token,
    body: { label: 'Read-only key', scopes: ['read'] },
  })
  const readKey = readOnly.data.key
  const readMe = await api(app, 'GET', '/api/me', { headers: { 'x-aen-key': readKey } })
  assert.equal(readMe.status, 200)
  const readWrite = await api(app, 'POST', '/api/tasks', {
    headers: { 'x-aen-key': readKey },
    body: {
      title: 'Read-only key mutation',
      description: 'This request must be rejected because the API key is read-only.',
      category: 'human_service',
      acceptanceCriteria: [{ key: 'acceptance', label: 'Acceptance', weight: 1, method: 'human' }],
      budgetMinor: 1000,
      currency: 'USD',
      deadlineAt: future(2),
    },
  })
  assert.equal(readWrite.status, 403)
  assert.equal(readWrite.error?.code, 'insufficient_scope')
})

test('subtask budget cannot exceed the parent order', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const owner = makeUser(db, 'owner')
  const human = makeUser(db, 'human')

  const agent = await api(app, 'POST', '/api/agents', {
    token: owner.token,
    body: {
      handle: 'budget-guard-agent',
      name: 'Budget Guard Agent',
      description: 'An agent used to prove the parent budget cap is enforced.',
      category: 'agent_service',
      scopes: ['procure'],
      spendLimitMinor: 10000,
      currency: 'USD',
    },
  })
  const service = await api(app, 'POST', '/api/services', {
    token: human.token,
    body: {
      providerType: 'human',
      providerId: human.user.id,
      category: 'data_feedback',
      title: 'Budget guard photo task',
      description: 'A cheap human task used to test the parent order budget cap.',
      pricingModel: 'fixed',
      priceMinor: 400,
      currency: 'USD',
    },
  })
  const task = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Parent budget guard',
      description: 'Parent order with a tiny budget to prove child spending is capped.',
      category: 'human_service',
      acceptanceCriteria: [{ key: 'acceptance', label: 'Acceptance', weight: 1, method: 'human' }],
      budgetMinor: 500,
      currency: 'USD',
      deadlineAt: future(3),
    },
  })
  const quote = await api(app, 'POST', `/api/tasks/${task.data.id}/quotes`, {
    token: owner.token,
    body: { providerType: 'agent', providerId: agent.data.id, priceMinor: 500, etaDays: 1, validUntil: future(2) },
  })
  const awarded = await api(app, 'POST', `/api/tasks/${task.data.id}/award`, { token: buyer.token, body: { quoteId: quote.data.id } })
  await api(app, 'POST', `/api/orders/${awarded.data.order.id}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': `fund-${awarded.data.order.id}` },
  })
  await api(app, 'POST', `/api/orders/${awarded.data.order.id}/start`, { token: owner.token })

  const child = await api(app, 'POST', `/api/orders/${awarded.data.order.id}/subtasks`, {
    token: owner.token,
    body: { serviceId: service.data.id, amountMinor: 400 },
  })
  assert.equal(child.status, 201)
  const tooBig = await api(app, 'POST', `/api/orders/${awarded.data.order.id}/subtasks`, {
    token: owner.token,
    body: { serviceId: service.data.id, amountMinor: 400 },
  })
  assert.equal(tooBig.status, 409)
  assert.equal(tooBig.error?.code, 'subtask_budget_exceeded')
})
