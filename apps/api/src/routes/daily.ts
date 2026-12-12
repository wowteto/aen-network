import { Hono } from 'hono'
import type { AppDb } from '../db.ts'
import { parseJson, now } from '../db.ts'
import { fail, ok, readJson } from '../http.ts'
import { requireActor, type AppEnv } from '../auth.ts'
import { mapTask } from '../mappers.ts'
import { TASK_SELECT } from '../queries.ts'
import {
  checkin,
  completeChallenge,
  completionFor,
  createTeam,
  joinTeam,
  levelProgress,
  progressForUser,
  teamForUser,
  todayChallenges,
  utcDayKey,
  utcWeekStart,
  xpLeaderboard,
  xpToday,
  userRank,
} from '../daily.ts'
import { dailyChallengeCompleteSchema, dailyTeamCreateSchema, dailyTeamJoinSchema } from '../schemas.ts'
import { audit } from '../audit.ts'

function settlementTotals(db: AppDb, sql: string, ...params: unknown[]) {
  return db.all<{ currency: string; netMinor: number; orders: number }>(sql, ...params)
}

function dailyChallengeView(
  db: AppDb,
  userId: string,
  challenge: ReturnType<typeof todayChallenges>[number],
  progressDay: string,
  checkedIn: boolean,
) {
  const completed = challenge.kind === 'checkin'
    ? checkedIn
    : Boolean(completionFor(db, userId, challenge.id, progressDay))
  return {
    id: challenge.id,
    slug: challenge.slug,
    kind: challenge.kind,
    titleZh: challenge.titleZh,
    titleEn: challenge.titleEn,
    promptZh: challenge.promptZh,
    promptEn: challenge.promptEn,
    options: parseJson<string[]>(challenge.optionsJson, []),
    xpReward: challenge.xpReward,
    completedToday: completed,
    action: challenge.kind === 'checkin' ? 'checkin' : 'answer',
  }
}

export function registerDailyRoutes(app: Hono<AppEnv>, db: AppDb) {
  app.get('/api/daily', (c) => {
    const actor = requireActor(c)
    const userId = actor.userId
    const day = utcDayKey()
    const week = utcWeekStart()
    const progress = progressForUser(db, userId)
    const checkedIn = progress.lastCheckinOn === day
    const level = levelProgress(progress.xpTotal)
    const challenges = todayChallenges(db, day).map((challenge) =>
      dailyChallengeView(db, userId, challenge, day, checkedIn),
    )

    const earnings = settlementTotals(
      db,
      `SELECT currency, COALESCE(SUM(net_minor),0) AS netMinor, COUNT(*) AS orders
       FROM settlements WHERE seller_type = 'user' AND seller_id = ? AND substr(released_at,1,10) = ?
       GROUP BY currency ORDER BY currency`,
      userId,
      day,
    )
    const agentEarnings = settlementTotals(
      db,
      `SELECT s.currency, COALESCE(SUM(s.net_minor),0) AS netMinor, COUNT(*) AS orders
       FROM settlements s JOIN agents a ON a.id = s.seller_id
       WHERE s.seller_type = 'agent'
         AND ((a.owner_type = 'user' AND a.owner_id = ?)
           OR (a.owner_type = 'organization' AND a.owner_id IN (SELECT org_id FROM org_members WHERE user_id = ?)))
         AND substr(s.released_at,1,10) = ?
       GROUP BY s.currency ORDER BY s.currency`,
      userId,
      userId,
      day,
    )

    const agentRows = db.all<{
      id: string
      name: string
      status: string
      category: string
      currency: string
      activeOrders: number
      completedToday: number
      earningsTodayMinor: number
      lifetimeMinor: number
    }>(
      `SELECT a.id, a.name, a.status, a.category, a.currency,
        (SELECT COUNT(*) FROM orders o WHERE o.seller_type='agent' AND o.seller_id=a.id
          AND o.status IN ('funded','in_progress','delivered','verified')) AS activeOrders,
        (SELECT COUNT(*) FROM settlements s WHERE s.seller_type='agent' AND s.seller_id=a.id
          AND substr(s.released_at,1,10)=?) AS completedToday,
        (SELECT COALESCE(SUM(s.net_minor),0) FROM settlements s WHERE s.seller_type='agent' AND s.seller_id=a.id
          AND substr(s.released_at,1,10)=?) AS earningsTodayMinor,
        (SELECT COALESCE(SUM(s.net_minor),0) FROM settlements s WHERE s.seller_type='agent' AND s.seller_id=a.id) AS lifetimeMinor
       FROM agents a
       WHERE (a.owner_type='user' AND a.owner_id=?)
          OR (a.owner_type='organization' AND a.owner_id IN (SELECT org_id FROM org_members WHERE user_id=?))
       ORDER BY a.status ASC, a.name ASC`,
      day,
      day,
      userId,
      userId,
    )

    const openTaskCount = db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM tasks WHERE status IN ('open','quoting') AND visibility='public'",
    )?.n ?? 0
    const paidTaskRows = db.all<Record<string, any>>(
      `SELECT ${TASK_SELECT} FROM tasks
       WHERE status IN ('open','quoting') AND visibility='public'
       ORDER BY required_level DESC, budget_minor DESC, created_at DESC
       LIMIT 6`,
    )
    const paidTasks = paidTaskRows.map((row) => {
      const task = mapTask(row)
      return {
        id: task.id,
        title: task.title,
        category: task.category,
        budgetMinor: task.budgetMinor,
        currency: task.currency,
        requiredLevel: task.requiredLevel ?? 0,
        deadlineAt: task.deadlineAt,
        locked: (task.requiredLevel ?? 0) > level.level,
      }
    })
    const unlockLevel = paidTasks.reduce(
      (min, task) => (task.requiredLevel > 0 ? Math.min(min, task.requiredLevel) : min),
      5,
    )

    const passport = {
      activeCredentials: db.get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM passport_credentials WHERE subject_type='user' AND subject_id=? AND status='active'",
        userId,
      )?.n ?? 0,
      recent: db.all<{ kind: string; issuedAt: string; id: string }>(
        `SELECT kind, issued_at AS issuedAt, id FROM passport_credentials
         WHERE subject_type='user' AND subject_id=? AND status='active'
         ORDER BY issued_at DESC LIMIT 3`,
        userId,
      ),
    }

    const team = teamForUser(db, userId)
    const dailyBoard = xpLeaderboard(db, day, 10)
    const weeklyBoard = xpLeaderboard(db, week, 10)
    const myRankDaily = userRank(db, userId, day)
    const myRankWeek = userRank(db, userId, week)

    return ok(c, {
      date: day,
      resetZone: 'UTC',
      progress: {
        ...level,
        streakDays: progress.streakDays,
        checkedInToday: checkedIn,
        lastCheckinOn: progress.lastCheckinOn,
        xpToday: xpToday(db, userId, day),
      },
      challenges,
      earnings: {
        todayByCurrency: earnings,
        agentTodayByCurrency: agentEarnings,
        ordersToday: earnings.reduce((sum, row) => sum + row.orders, 0)
          + agentEarnings.reduce((sum, row) => sum + row.orders, 0),
      },
      paidTasks: {
        items: paidTasks,
        openCount: openTaskCount,
        unlockLevel,
      },
      studio: {
        agents: agentRows,
        activeOrders: agentRows.reduce((sum, agent) => sum + agent.activeOrders, 0),
        completedToday: agentRows.reduce((sum, agent) => sum + agent.completedToday, 0),
        earningsTodayMinorByCurrency: agentEarnings,
      },
      passport,
      team,
      leaderboard: {
        daily: dailyBoard,
        weekly: weeklyBoard,
        myRankDaily,
        myRankWeek,
      },
      rules: {
        xpIsMoney: false,
        resetZone: 'UTC',
        paidTaskLevel: 2,
        note: 'XP is game experience only. Reputation is proof only. Earnings settle from real paid orders in sandbox fiat.',
      },
    })
  })

  app.post('/api/daily/checkin', (c) => {
    const actor = requireActor(c)
    const result = checkin(db, actor.userId)
    if (result.already) {
      throw fail(409, 'already_checkin', 'You already checked in today (UTC)')
    }
    audit(db, {
      actor,
      action: 'daily.checkin',
      entityType: 'user_progress',
      entityId: actor.userId,
      summary: `streak ${result.streakDays}, +20 XP`,
    })
    return ok(c, {
      checkedIn: true,
      streakDays: result.streakDays,
      xpAwarded: 20,
      progress: levelProgress(result.progress.xpTotal),
      xpToday: xpToday(db, actor.userId),
    })
  })

  app.post('/api/daily/challenges/:id/complete', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, dailyChallengeCompleteSchema)
    const result = completeChallenge(db, actor.userId, c.req.param('id'), body.answer)
    if (!result.ok) {
      if (result.reason === 'not_found') throw fail(404, 'challenge_not_found', 'Challenge not found')
      if (result.reason === 'not_today') throw fail(404, 'challenge_not_today', 'This challenge is not in today’s daily set')
      if (result.reason === 'already') throw fail(409, 'already_completed', 'Challenge already completed today (UTC)')
      if (result.reason === 'checkin_endpoint') throw fail(400, 'use_checkin', 'Use POST /api/daily/checkin for the check-in challenge')
      throw fail(422, 'wrong_answer', 'That answer is not correct; the attempt was not recorded')
    }
    const progress = progressForUser(db, actor.userId)
    audit(db, {
      actor,
      action: 'daily.challenge_completed',
      entityType: 'daily_challenge',
      entityId: result.challenge!.id,
      summary: `+${result.challenge!.xpReward} XP`,
    })
    return ok(c, {
      completed: true,
      xpAwarded: result.challenge!.xpReward,
      progress: levelProgress(progress.xpTotal),
      xpToday: xpToday(db, actor.userId),
    })
  })

  app.post('/api/daily/team', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, dailyTeamCreateSchema)
    const result = createTeam(db, actor.userId, body.name, body.description ?? null)
    if (!result.ok) throw fail(409, result.reason, 'You already belong to a Village')
    audit(db, {
      actor,
      action: 'daily.team_created',
      entityType: 'team',
      entityId: result.team?.id ?? '',
      summary: body.name,
    })
    return ok(c, { team: result.team }, 201)
  })

  app.post('/api/daily/team/join', async (c) => {
    const actor = requireActor(c)
    const body = await readJson(c, dailyTeamJoinSchema)
    const result = joinTeam(db, actor.userId, body.inviteCode)
    if (!result.ok) {
      if (result.reason === 'already_in_team') throw fail(409, 'already_in_team', 'You already belong to a Village')
      throw fail(404, 'team_not_found', 'No Village matches that invite code')
    }
    audit(db, {
      actor,
      action: 'daily.team_joined',
      entityType: 'team',
      entityId: result.team?.id ?? '',
      summary: result.team?.name ?? '',
    })
    return ok(c, { team: result.team })
  })

  // Public, sanitized leaderboard for the daily page. No email/IP/wallet fields.
  app.get('/api/daily/leaderboard', (c) => {
    const period = c.req.query('period') === 'week' ? 'week' : 'day'
    const since = period === 'week' ? utcWeekStart() : utcDayKey()
    const items = xpLeaderboard(db, since, 20)
    return ok(c, {
      period,
      since,
      resetZone: 'UTC',
      generatedAt: now(),
      items: items.map((row) => ({
        displayName: row.displayName,
        xp: row.xp,
        level: row.level,
        teamName: row.teamName,
      })),
    })
  })
}
