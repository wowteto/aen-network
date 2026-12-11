import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeTestApp, makeUser, api, future, ledgerBalance, countRows } from './helpers.ts'

test('human order: create → quote → award → escrow → deliver → verify → settle → passport → anchor', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const seller = makeUser(db, 'seller')
  const admin = makeUser(db, 'admin')
  db.run("UPDATE users SET role = 'admin' WHERE id = ?", admin.user.id)

  const service = await api(app, 'POST', '/api/services', {
    token: seller.token,
    body: {
      providerType: 'human',
      providerId: seller.user.id,
      category: 'human_service',
      title: 'Translation review',
      description: 'Review machine translation for tone, terminology and compliance wording.',
      pricingModel: 'fixed',
      priceMinor: 6000,
      currency: 'USD',
      turnaroundHours: 24,
    },
  })
  assert.equal(service.status, 201)

  const task = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Review 40 product page strings',
      description: 'Review the German translation of 40 product page strings before publishing.',
      category: 'human_service',
      acceptanceCriteria: [
        { key: 'content', label: 'Review notes', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 10 } },
      ],
      budgetMinor: 6000,
      currency: 'USD',
      deadlineAt: future(5),
      executorPreference: 'human',
    },
  })
  assert.equal(task.status, 201)
  const taskId = task.data.id

  const quote = await api(app, 'POST', `/api/tasks/${taskId}/quotes`, {
    token: seller.token,
    body: {
      providerType: 'human',
      providerId: seller.user.id,
      priceMinor: 6000,
      etaDays: 1,
      scope: '40 strings with notes',
      validUntil: future(4),
    },
  })
  assert.equal(quote.status, 201)

  const awarded = await api(app, 'POST', `/api/tasks/${taskId}/award`, {
    token: buyer.token,
    body: { quoteId: quote.data.id },
  })
  assert.equal(awarded.status, 201)
  const orderId = awarded.data.order.id
  assert.equal(awarded.data.order.status, 'created')
  assert.equal(awarded.data.order.feeMinor, 600)

  const idem = `fund-${orderId}`
  const funded = await api(app, 'POST', `/api/orders/${orderId}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': idem },
  })
  assert.equal(funded.status, 201)
  assert.equal(funded.data.order.paymentStatus, 'funded')

  const replay = await api(app, 'POST', `/api/orders/${orderId}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': idem },
  })
  assert.equal(replay.status, 200)
  assert.equal(replay.data.order.status, 'funded')
  assert.equal(countRows(db, 'transactions', 'order_id = ? AND kind = ?', orderId, 'fund'), 1)

  assert.equal((await api(app, 'POST', `/api/orders/${orderId}/start`, { token: seller.token })).status, 200)

  const delivered = await api(app, 'POST', `/api/orders/${orderId}/deliver`, {
    token: seller.token,
    body: {
      summary: 'Reviewed 40 strings with terminology notes.',
      content: 'Terminology consistency fixed; three regulated claims softened; 40 reviewed strings attached.',
      files: ['aen://test/review-notes.md'],
    },
  })
  assert.equal(delivered.status, 201)

  const verified = await api(app, 'POST', `/api/orders/${orderId}/verify`, {
    token: buyer.token,
    body: { verdict: 'pass', score: 1, notes: 'Matches the rubric.' },
  })
  assert.equal(verified.status, 200)

  const released = await api(app, 'POST', `/api/orders/${orderId}/release`, {
    token: buyer.token,
    headers: { 'idempotency-key': `release-${orderId}` },
  })
  assert.equal(released.status, 200)
  assert.equal(released.data.order.status, 'completed')
  assert.equal(released.data.settlement.grossMinor, 6000)
  assert.equal(released.data.settlement.feeMinor, 600)
  assert.equal(released.data.settlement.netMinor, 5400)

  assert.equal(ledgerBalance(db, 'escrow', 'order', orderId), 0)
  assert.equal(ledgerBalance(db, 'provider_payable', 'user', seller.user.id), 5400)
  assert.equal(ledgerBalance(db, 'platform_revenue', 'platform', 'platform'), 600)

  const wallet = await api(app, 'GET', '/api/wallet', { token: seller.token })
  assert.equal(wallet.data.accounts.find((a: any) => a.currency === 'USD').availableMinor, 5400)

  const sellerPassport = await api(app, 'GET', `/api/passport/user/${seller.user.id}`)
  const kinds = sellerPassport.data.credentials.map((c: any) => c.kind)
  assert.deepEqual(new Set(kinds), new Set(['contribution', 'quality', 'license']))
  const buyerPassport = await api(app, 'GET', `/api/passport/user/${buyer.user.id}`)
  assert.equal(buyerPassport.data.credentials.some((c: any) => c.kind === 'payment'), true)

  const sealed = await api(app, 'POST', '/api/admin/chain/seal', { token: admin.token })
  assert.equal(sealed.status, 200)
  const events = await api(app, 'GET', '/api/chain/events?limit=100')
  const settlementEvent = events.data.items.find((e: any) => e.eventType === 'settlement.released')
  assert.ok(settlementEvent)
  const proof = await api(app, 'GET', `/api/chain/proof/${settlementEvent.id}`)
  assert.equal(proof.data.valid, true)
  assert.equal(proof.data.root, proof.data.root)
})

test('agent budget: A2A/HITL procurement, spend cap and owner grant', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const owner = makeUser(db, 'owner')
  const human = makeUser(db, 'human')

  const agent = await api(app, 'POST', '/api/agents', {
    token: owner.token,
    body: {
      handle: 'test-procure-agent',
      name: 'Test Procure Agent',
      description: 'Orchestrates research and local verification for product pages.',
      category: 'agent_service',
      scopes: ['discover', 'quote', 'procure', 'deliver'],
      currency: 'USD',
      spendLimitMinor: 2000,
      modelFamily: 'test-model',
    },
  })
  assert.equal(agent.status, 201)
  const agentId = agent.data.id
  assert.equal(agent.data.spentMinor, 0)

  const humanService = await api(app, 'POST', '/api/services', {
    token: human.token,
    body: {
      providerType: 'human',
      providerId: human.user.id,
      category: 'data_feedback',
      title: 'Local photo verification',
      description: 'Capture two street-level storefront photos and note time, place and privacy details.',
      pricingModel: 'fixed',
      priceMinor: 1200,
      currency: 'USD',
      turnaroundHours: 48,
    },
  })
  assert.equal(humanService.status, 201)

  const parentTask = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Cross-border page orchestration',
      description: 'Produce a product page with research and local photo verification.',
      category: 'hybrid_service',
      acceptanceCriteria: [{ key: 'page', label: 'Page content', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 20 } }],
      budgetMinor: 5000,
      currency: 'USD',
      deadlineAt: future(6),
      executorPreference: 'agent',
    },
  })
  assert.equal(parentTask.status, 201)

  const quote = await api(app, 'POST', `/api/tasks/${parentTask.data.id}/quotes`, {
    token: owner.token,
    body: { providerType: 'agent', providerId: agentId, priceMinor: 5000, etaDays: 3, validUntil: future(5) },
  })
  assert.equal(quote.status, 201)
  const awarded = await api(app, 'POST', `/api/tasks/${parentTask.data.id}/award`, {
    token: buyer.token,
    body: { quoteId: quote.data.id },
  })
  const parentOrderId = awarded.data.order.id
  await api(app, 'POST', `/api/orders/${parentOrderId}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': `fund-${parentOrderId}` },
  })
  await api(app, 'POST', `/api/orders/${parentOrderId}/start`, { token: owner.token })

  const child = await api(app, 'POST', `/api/orders/${parentOrderId}/subtasks`, {
    token: owner.token,
    body: { serviceId: humanService.data.id, amountMinor: 1200 },
  })
  assert.equal(child.status, 201)
  assert.equal(child.data.order.buyerType, 'agent')
  assert.equal(child.data.order.fundingSource, 'agent_budget')
  assert.equal(child.data.order.paymentStatus, 'funded')
  assert.equal(child.data.order.feeBps, 500)
  const childId = child.data.order.id

  assert.equal(ledgerBalance(db, 'agent_budget', 'agent', agentId), 800)
  assert.equal(ledgerBalance(db, 'escrow', 'order', childId), 1200)
  const spent = db.get<{ spent_minor: number }>('SELECT spent_minor FROM agents WHERE id = ?', agentId)!.spent_minor
  assert.equal(spent, 1200)

  const over = await api(app, 'POST', `/api/orders/${parentOrderId}/subtasks`, {
    token: owner.token,
    body: { serviceId: humanService.data.id, amountMinor: 1200 },
  })
  assert.equal(over.status, 402)
  assert.equal(over.error?.code, 'agent_budget_denied')

  await api(app, 'POST', `/api/orders/${childId}/start`, { token: human.token })
  await api(app, 'POST', `/api/orders/${childId}/deliver`, {
    token: human.token,
    body: { summary: 'Two verified storefront photos.', content: 'Two storefront photos with location, time and privacy notes; no faces.', files: ['aen://test/photo.jpg'] },
  })
  const auto = await api(app, 'POST', `/api/orders/${childId}/auto-verify`, { token: owner.token })
  assert.equal(auto.status, 200)
  assert.equal(auto.data.status, 'verified')
  const release = await api(app, 'POST', `/api/orders/${childId}/release`, {
    token: owner.token,
    headers: { 'idempotency-key': `release-${childId}` },
  })
  assert.equal(release.status, 200)
  assert.equal(release.data.settlement.netMinor, 1140)
  assert.equal(ledgerBalance(db, 'provider_payable', 'user', human.user.id), 1140)
  assert.equal(ledgerBalance(db, 'escrow', 'order', childId), 0)

  const parentEscrow = ledgerBalance(db, 'escrow', 'order', parentOrderId)
  assert.equal(parentEscrow, 5000)
  assert.equal(countRows(db, 'task_dependencies', 'from_order_id = ?', parentOrderId), 1)
})

test('dispute: funds are held, then arbitration can refund the buyer', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const seller = makeUser(db, 'seller')
  const admin = makeUser(db, 'admin')
  db.run("UPDATE users SET role = 'admin' WHERE id = ?", admin.user.id)

  const task = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Compliance review dispute case',
      description: 'Review 200 German support replies for consumer protection wording.',
      category: 'data_feedback',
      acceptanceCriteria: [{ key: 'review', label: 'Review notes', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 20 } }],
      budgetMinor: 3000,
      currency: 'USD',
      deadlineAt: future(5),
    },
  })
  const quote = await api(app, 'POST', `/api/tasks/${task.data.id}/quotes`, {
    token: seller.token,
    body: { providerType: 'human', providerId: seller.user.id, priceMinor: 3000, etaDays: 2, validUntil: future(4) },
  })
  const order = await api(app, 'POST', `/api/tasks/${task.data.id}/award`, {
    token: buyer.token,
    body: { quoteId: quote.data.id },
  })
  const orderId = order.data.order.id
  await api(app, 'POST', `/api/orders/${orderId}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': `fund-${orderId}` },
  })
  await api(app, 'POST', `/api/orders/${orderId}/start`, { token: seller.token })
  await api(app, 'POST', `/api/orders/${orderId}/deliver`, {
    token: seller.token,
    body: { summary: 'Review delivered', content: 'Reviewed 200 replies and flagged 26 wording issues with replacements.' },
  })

  const dispute = await api(app, 'POST', `/api/orders/${orderId}/dispute`, {
    token: buyer.token,
    body: { reason: 'Twelve replies were not annotated with the withdrawal-right checklist.', evidence: ['aen://test/sample.md'] },
  })
  assert.equal(dispute.status, 201)
  const blocked = await api(app, 'POST', `/api/orders/${orderId}/verify`, {
    token: buyer.token,
    body: { verdict: 'pass', score: 1 },
  })
  assert.equal(blocked.status, 200)
  const releaseBlocked = await api(app, 'POST', `/api/orders/${orderId}/release`, {
    token: buyer.token,
    headers: { 'idempotency-key': `release-${orderId}` },
  })
  assert.equal(releaseBlocked.status, 409)
  assert.equal(releaseBlocked.error?.code, 'dispute_hold')
  assert.equal(ledgerBalance(db, 'escrow', 'order', orderId), 3000)

  const resolved = await api(app, 'POST', `/api/admin/disputes/${dispute.data.dispute.id}/resolve`, {
    token: admin.token,
    body: { outcome: 'buyer_refund', notes: 'Buyer evidence accepted; refund the full amount.' },
  })
  assert.equal(resolved.status, 200)
  assert.equal(resolved.data.order.paymentStatus, 'refunded')
  assert.equal(ledgerBalance(db, 'escrow', 'order', orderId), 0)
})
