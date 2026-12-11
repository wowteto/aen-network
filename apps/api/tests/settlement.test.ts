import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeTestApp, makeUser, api, future, ledgerBalance } from './helpers.ts'

test('revision loop and split arbitration settle exactly', async () => {
  const { db, app } = makeTestApp()
  const buyer = makeUser(db, 'buyer')
  const seller = makeUser(db, 'seller')
  const admin = makeUser(db, 'admin')
  db.run("UPDATE users SET role = 'admin' WHERE id = ?", admin.user.id)

  const task = await api(app, 'POST', '/api/tasks', {
    token: buyer.token,
    body: {
      title: 'Split arbitration case',
      description: 'A delivery with an initial revision request, then a partial acceptance.',
      category: 'human_service',
      acceptanceCriteria: [{ key: 'content', label: 'Content', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 10 } }],
      budgetMinor: 5000,
      currency: 'USD',
      deadlineAt: future(5),
    },
  })
  assert.equal(task.status, 201)

  const quote = await api(app, 'POST', `/api/tasks/${task.data.id}/quotes`, {
    token: seller.token,
    body: { providerType: 'human', providerId: seller.user.id, priceMinor: 5000, etaDays: 2, validUntil: future(4) },
  })
  const award = await api(app, 'POST', `/api/tasks/${task.data.id}/award`, {
    token: buyer.token,
    body: { quoteId: quote.data.id },
  })
  const orderId = award.data.order.id
  await api(app, 'POST', `/api/orders/${orderId}/fund`, {
    token: buyer.token,
    body: {},
    headers: { 'idempotency-key': `fund-${orderId}` },
  })
  await api(app, 'POST', `/api/orders/${orderId}/start`, { token: seller.token })
  await api(app, 'POST', `/api/orders/${orderId}/deliver`, {
    token: seller.token,
    body: { summary: 'First draft', content: 'Short draft that should be rejected by the reviewer.' },
  })

  const revision = await api(app, 'POST', `/api/orders/${orderId}/verify`, {
    token: buyer.token,
    body: { verdict: 'needs_revision', score: 0.4, notes: 'Add the compliance checklist.' },
  })
  assert.equal(revision.status, 200)
  assert.equal(revision.data.status, 'in_progress')
  const deliverable = db.get<{ status: string }>(
    'SELECT status FROM deliverables WHERE order_id = ? ORDER BY created_at DESC LIMIT 1',
    orderId,
  )
  assert.equal(deliverable?.status, 'revision_requested')

  await api(app, 'POST', `/api/orders/${orderId}/deliver`, {
    token: seller.token,
    body: { summary: 'Revised delivery', content: 'Revised content with the compliance checklist and final notes.' },
  })
  const verified = await api(app, 'POST', `/api/orders/${orderId}/verify`, {
    token: buyer.token,
    body: { verdict: 'pass', score: 0.9 },
  })
  assert.equal(verified.status, 200)
  assert.equal(verified.data.status, 'verified')

  const dispute = await api(app, 'POST', `/api/orders/${orderId}/dispute`, {
    token: buyer.token,
    body: { reason: 'Only 60% of the requested checklist was delivered.' },
  })
  assert.equal(dispute.status, 201)

  const resolved = await api(app, 'POST', `/api/admin/disputes/${dispute.data.dispute.id}/resolve`, {
    token: admin.token,
    body: { outcome: 'split', splitRatio: 0.6, notes: '60% accepted, 40% refunded.' },
  })
  assert.equal(resolved.status, 200)
  assert.equal(resolved.data.order.status, 'completed')
  assert.equal(resolved.data.order.paymentStatus, 'partially_refunded')
  assert.equal(resolved.data.releasedMinor, 3000)
  assert.equal(resolved.data.refundMinor, 2000)
  assert.equal(ledgerBalance(db, 'escrow', 'order', orderId), 0)
  assert.equal(ledgerBalance(db, 'provider_payable', 'user', seller.user.id), 2700)
  assert.equal(ledgerBalance(db, 'platform_revenue', 'platform', 'platform'), 300)

  const settlement = db.get<{ gross_minor: number; fee_minor: number; net_minor: number }>(
    'SELECT gross_minor, fee_minor, net_minor FROM settlements WHERE order_id = ?',
    orderId,
  )
  assert.equal(settlement?.gross_minor, 3000)
  assert.equal(settlement?.fee_minor, 300)
  assert.equal(settlement?.net_minor, 2700)
})
