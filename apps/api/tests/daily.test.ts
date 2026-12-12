import assert from 'node:assert/strict'
import { test } from 'node:test'
import { awardXp, grantOrderXp, utcDayKey } from '../src/daily.ts'
import { api, makeTestApp, makeUser } from './helpers.ts'

const answers: Record<string, string> = {
  'learning-acceptance': 'b',
  'learning-coinless': 'a',
  'learning-payment': 'c',
  'review-translation': 'a',
  'review-image-qa': 'b',
}

function pickChallenges(daily: any) {
  const learning = daily.challenges.find((challenge: any) => challenge.kind === 'learning')
  const review = daily.challenges.find((challenge: any) => challenge.kind === 'review')
  assert.ok(learning)
  assert.ok(review)
  return { learning, review }
}

test('daily loop: checkin, challenges, XP and level are idempotent', async () => {
  const { db, app } = makeTestApp()
  const { user, token } = makeUser(db, 'dailyme')

  const before = await api(app, 'GET', '/api/daily', { token })
  assert.equal(before.status, 200)
  assert.equal(before.data.progress.xpTotal, 0)
  assert.equal(before.data.challenges.length, 3)
  assert.equal(before.data.rules.xpIsMoney, false)
  const { learning, review } = pickChallenges(before.data)
  assert.equal(
    before.data.challenges.reduce((sum: number, challenge: any) => sum + challenge.xpReward, 0),
    100,
  )

  const walletBefore = await api(app, 'GET', '/api/wallet', { token })
  const allChallenges = db.all<{ id: string; slug: string }>('SELECT id, slug FROM daily_challenges WHERE active = 1')
  const notToday = allChallenges.find((item) => !before.data.challenges.some((challenge: any) => challenge.id === item.id))
  if (notToday) {
    const offRotation = await api(app, 'POST', `/api/daily/challenges/${notToday.id}/complete`, {
      token,
      body: { answer: answers[notToday.slug] ?? 'a' },
    })
    assert.equal(offRotation.status, 404)
    assert.equal(offRotation.error?.code, 'challenge_not_today')
  }

  const checkin = await api(app, 'POST', '/api/daily/checkin', { token, body: {} })
  assert.equal(checkin.status, 200)
  assert.equal(checkin.data.xpAwarded, 20)
  assert.equal(checkin.data.streakDays, 1)

  const again = await api(app, 'POST', '/api/daily/checkin', { token, body: {} })
  assert.equal(again.status, 409)
  assert.equal(again.error?.code, 'already_checkin')

  const wrong = await api(app, 'POST', `/api/daily/challenges/${learning.id}/complete`, {
    token,
    body: { answer: 'zzz' },
  })
  assert.equal(wrong.status, 422)
  assert.equal(wrong.error?.code, 'wrong_answer')

  const learningResult = await api(app, 'POST', `/api/daily/challenges/${learning.id}/complete`, {
    token,
    body: { answer: answers[learning.slug] },
  })
  assert.equal(learningResult.status, 200)
  assert.equal(learningResult.data.xpAwarded, learning.xpReward)

  const duplicate = await api(app, 'POST', `/api/daily/challenges/${learning.id}/complete`, {
    token,
    body: { answer: answers[learning.slug] },
  })
  assert.equal(duplicate.status, 409)

  const reviewResult = await api(app, 'POST', `/api/daily/challenges/${review.id}/complete`, {
    token,
    body: { answer: answers[review.slug] },
  })
  assert.equal(reviewResult.status, 200)
  assert.equal(reviewResult.data.progress.level, 2)
  assert.equal(reviewResult.data.progress.xpTotal, 20 + learning.xpReward + review.xpReward)

  const walletAfter = await api(app, 'GET', '/api/wallet', { token })
  assert.deepEqual(walletAfter.data, walletBefore.data)
  assert.equal(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM xp_events WHERE user_id = ?', user.id)?.n, 3)
  assert.equal(
    db.get<{ n: number }>('SELECT COUNT(*) AS n FROM daily_completions WHERE user_id = ?', user.id)?.n,
    2,
  )
})

test('level gate blocks level 1 quotes and opens at level 2', async () => {
  const { db, app } = makeTestApp()
  const low = makeUser(db, 'levelone')
  const blocked = makeUser(db, 'levelonequote')
  const high = makeUser(db, 'leveltwo')
  awardXp(db, high.user.id, 'adjustment', 'test-level-2', 100)

  const task = await api(app, 'POST', '/api/tasks', {
    token: low.token,
    body: {
      title: 'Gated paid research task',
      description: 'A real paid task that requires a trustworthy contributor level.',
      category: 'research',
      acceptanceCriteria: [
        { key: 'content', label: 'Report', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 20 } },
      ],
      budgetMinor: 10000,
      currency: 'USD',
      deadlineAt: new Date(Date.now() + 3 * 86400000).toISOString(),
    },
  })
  assert.equal(task.status, 201)
  const taskId = task.data.id
  db.run('UPDATE tasks SET required_level = 2 WHERE id = ?', taskId)

  const quote = {
    providerType: 'human',
    providerId: blocked.user.id,
    priceMinor: 9000,
    etaDays: 2,
    validUntil: new Date(Date.now() + 2 * 86400000).toISOString(),
  }
  const blockedQuote = await api(app, 'POST', `/api/tasks/${taskId}/quotes`, { token: blocked.token, body: quote })
  assert.equal(blockedQuote.status, 403)
  assert.equal(blockedQuote.error?.code, 'level_required')

  const allowed = await api(app, 'POST', `/api/tasks/${taskId}/quotes`, {
    token: high.token,
    body: { ...quote, providerId: high.user.id },
  })
  assert.equal(allowed.status, 201)
})

test('teams: one per user, invite join, sanitized leaderboard', async () => {
  const { db, app } = makeTestApp()
  const a = makeUser(db, 'villagea')
  const b = makeUser(db, 'villageb')
  const c = makeUser(db, 'villagec')
  awardXp(db, a.user.id, 'adjustment', 'seed-a', 80)
  awardXp(db, b.user.id, 'adjustment', 'seed-b', 30)

  const created = await api(app, 'POST', '/api/daily/team', {
    token: a.token,
    body: { name: 'Test Village', description: 'A small test studio' },
  })
  assert.equal(created.status, 201)
  const invite = created.data.team.inviteCode
  assert.match(invite, /^VIL-/)

  const joined = await api(app, 'POST', '/api/daily/team/join', { token: b.token, body: { inviteCode: invite } })
  assert.equal(joined.status, 200)
  assert.equal(joined.data.team.members.length, 2)

  const again = await api(app, 'POST', '/api/daily/team/join', { token: c.token, body: { inviteCode: invite } })
  assert.equal(again.status, 200)
  const secondTeam = await api(app, 'POST', '/api/daily/team', {
    token: c.token,
    body: { name: 'Second Village' },
  })
  assert.equal(secondTeam.status, 409)

  const board = await api(app, 'GET', '/api/daily/leaderboard?period=day')
  assert.equal(board.status, 200)
  assert.ok(board.data.items.length >= 2)
  assert.equal('email' in board.data.items[0], false)
  assert.equal('ip' in board.data.items[0], false)
})

test('order completion XP is awarded once and never creates money', async () => {
  const { db } = makeTestApp()
  const { user } = makeUser(db, 'worker')
  const order = {
    id: 'ord_workxp_1',
    sellerType: 'user',
    sellerId: user.id,
    amountMinor: 10000,
    currency: 'USD',
  }
  const first = grantOrderXp(db, order)
  const second = grantOrderXp(db, order)
  const selfDealt = grantOrderXp(db, {
    id: 'ord_workxp_self',
    sellerType: 'user',
    sellerId: user.id,
    buyerType: 'user',
    buyerId: user.id,
    amountMinor: 50000,
    currency: 'USD',
  })
  assert.equal(first?.awarded, true)
  assert.equal(second?.awarded, false)
  assert.equal(selfDealt, null)
  assert.equal(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM xp_events WHERE user_id = ?', user.id)?.n, 1)
  assert.equal(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM accounts')?.n, 0)
  assert.equal(utcDayKey().length, 10)
})
