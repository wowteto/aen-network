import assert from 'node:assert/strict'
import { test } from 'node:test'
import { api, makeTestApp } from './helpers.ts'

test('guest login creates an email-free account and reuses the device cookie', async () => {
  const { app, db } = makeTestApp()
  const first = await app.request('/api/auth/guest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  assert.equal(first.status, 200)
  const body = (await first.json()) as { data: { user: Record<string, unknown>; isNew: boolean } }
  assert.equal(body.data.isNew, true)
  assert.equal(body.data.user.accountKind, 'guest')
  assert.match(String(body.data.user.email), /@guest\.aen\.local$/)
  assert.equal(body.data.user.kycStatus, 'unverified')

  const cookies = first.headers.getSetCookie()
  const guest = cookies.find((cookie) => cookie.startsWith('aen_guest='))
  assert.ok(guest)
  const guestCookie = guest.split(';')[0] ?? ''

  const second = await app.request('/api/auth/guest', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: guestCookie },
    body: '{}',
  })
  const secondBody = (await second.json()) as { data: { user: Record<string, unknown>; isNew: boolean } }
  assert.equal(secondBody.data.isNew, false)
  assert.equal(secondBody.data.user.id, body.data.user.id)
  assert.equal(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM guest_devices')?.n, 1)

  const session = await api<{ user: Record<string, unknown> }>(app, 'GET', '/api/auth/session', {
    headers: { cookie: second.headers.getSetCookie().find((cookie) => cookie.startsWith('aen_session='))?.split(';')[0] ?? '' },
  })
  assert.equal(session.status, 200)
  assert.equal(session.data.user.id, body.data.user.id)
})
