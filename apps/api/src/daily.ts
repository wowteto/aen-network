import { newId } from '@aen/shared'
import type { Db } from '@aen/database'
import { now } from './db.ts'

export const XP_LEVELS = [
  { level: 1, minXp: 0, titleZh: '探索者', titleEn: 'Explorer' },
  { level: 2, minXp: 100, titleZh: '贡献者', titleEn: 'Contributor' },
  { level: 3, minXp: 300, titleZh: '审核者', titleEn: 'Reviewer' },
  { level: 4, minXp: 700, titleZh: '管家', titleEn: 'Steward' },
  { level: 5, minXp: 1200, titleZh: '架构师', titleEn: 'Architect' },
] as const

export type XpLevel = (typeof XP_LEVELS)[number]
export type XpSource = 'checkin' | 'challenge' | 'order_completed' | 'adjustment'

export function utcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

export function utcWeekStart(date = new Date()): string {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const offset = (start.getUTCDay() + 6) % 7
  start.setUTCDate(start.getUTCDate() - offset)
  return start.toISOString().slice(0, 10)
}

export function yearDay(date = new Date()): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1)
  return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86_400_000)
}

export function levelForXp(xp: number): XpLevel {
  let found: XpLevel = XP_LEVELS[0]
  for (const level of XP_LEVELS) {
    if (xp >= level.minXp) found = level
  }
  return found
}

export interface ProgressRow {
  userId: string
  xpTotal: number
  level: number
  streakDays: number
  lastCheckinOn: string | null
  lastActiveOn: string | null
}

export function progressForUser(db: Db, userId: string): ProgressRow {
  const ts = now()
  db.run(
    `INSERT OR IGNORE INTO user_progress (user_id, xp_total, level, streak_days, last_checkin_on, last_active_on, created_at, updated_at)
     VALUES (?, 0, 1, 0, NULL, ?, ?, ?)`,
    userId,
    utcDayKey(),
    ts,
    ts,
  )
  const row = db.get<{
    xpTotal: number
    level: number
    streakDays: number
    lastCheckinOn: string | null
    lastActiveOn: string | null
  }>(
    `SELECT xp_total AS xpTotal, level, streak_days AS streakDays,
            last_checkin_on AS lastCheckinOn, last_active_on AS lastActiveOn
     FROM user_progress WHERE user_id = ?`,
    userId,
  )
  return {
    userId,
    xpTotal: row?.xpTotal ?? 0,
    level: row?.level ?? 1,
    streakDays: row?.streakDays ?? 0,
    lastCheckinOn: row?.lastCheckinOn ?? null,
    lastActiveOn: row?.lastActiveOn ?? null,
  }
}

export interface AwardResult {
  awarded: boolean
  xpTotal: number
  level: number
}

/** Idempotent XP write: one event per (user, source, ref). Never creates money. */
export function awardXp(
  db: Db,
  userId: string,
  source: XpSource,
  refId: string,
  xp: number,
  meta?: Record<string, unknown>,
): AwardResult {
  const safeXp = Math.max(0, Math.floor(xp))
  const progress = progressForUser(db, userId)
  if (safeXp === 0) return { awarded: false, xpTotal: progress.xpTotal, level: progress.level }
  const ts = now()
  const inserted = db.run(
    `INSERT OR IGNORE INTO xp_events (id, user_id, source, ref_id, xp, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    newId('xpe'),
    userId,
    source,
    refId,
    safeXp,
    meta ? JSON.stringify(meta) : null,
    ts,
  )
  if (inserted.changes === 0) {
    return { awarded: false, xpTotal: progress.xpTotal, level: progress.level }
  }
  const xpTotal = db.get<{ n: number }>(
    'SELECT COALESCE(SUM(xp), 0) AS n FROM xp_events WHERE user_id = ?',
    userId,
  )?.n ?? (progress.xpTotal + safeXp)
  const level = levelForXp(xpTotal).level
  db.run(
    `UPDATE user_progress SET xp_total = ?, level = ?, last_active_on = ?, updated_at = ? WHERE user_id = ?`,
    xpTotal,
    level,
    utcDayKey(),
    ts,
    userId,
  )
  return { awarded: true, xpTotal, level }
}

export function levelProgress(xp: number) {
  const current = levelForXp(xp)
  const next = XP_LEVELS.find((level) => level.minXp > xp) ?? null
  const span = next ? next.minXp - current.minXp : 1
  const into = next ? xp - current.minXp : 1
  return {
    level: current.level,
    titleZh: current.titleZh,
    titleEn: current.titleEn,
    xpTotal: xp,
    levelFloorXp: current.minXp,
    nextLevelXp: next?.minXp ?? null,
    nextLevel: next?.level ?? null,
    intoLevel: Math.max(0, into),
    levelSpan: span,
    percent: next ? Math.min(100, Math.max(0, Math.round((into / span) * 100))) : 100,
  }
}

export function xpToday(db: Db, userId: string, day = utcDayKey()): number {
  const row = db.get<{ n: number }>(
    `SELECT COALESCE(SUM(xp), 0) AS n FROM xp_events WHERE user_id = ? AND substr(created_at, 1, 10) = ?`,
    userId,
    day,
  )
  return row?.n ?? 0
}

export function checkin(db: Db, userId: string): { already: boolean; streakDays: number; award: AwardResult; progress: ProgressRow } {
  return db.tx(() => {
    const day = utcDayKey()
    const progress = progressForUser(db, userId)
    if (progress.lastCheckinOn === day) {
      return { already: true, streakDays: progress.streakDays, award: { awarded: false, xpTotal: progress.xpTotal, level: progress.level }, progress }
    }

    const yesterday = new Date()
    yesterday.setUTCDate(yesterday.getUTCDate() - 1)
    const yesterdayKey = utcDayKey(yesterday)
    const streakDays = progress.lastCheckinOn === yesterdayKey ? progress.streakDays + 1 : 1
    const award = awardXp(db, userId, 'checkin', day, 20, { day })
    db.run(
      `UPDATE user_progress SET streak_days = ?, last_checkin_on = ?, last_active_on = ?, updated_at = ? WHERE user_id = ?`,
      streakDays,
      day,
      day,
      now(),
      userId,
    )
    return { already: false, streakDays, award, progress: progressForUser(db, userId) }
  })
}

export interface ChallengeRow {
  id: string
  slug: string
  kind: 'checkin' | 'learning' | 'review'
  titleZh: string
  titleEn: string
  promptZh: string
  promptEn: string
  optionsJson: string
  answer: string | null
  xpReward: number
  sortOrder: number
  active: number
}

export function listChallenges(db: Db): ChallengeRow[] {
  return db.all<ChallengeRow>(
    `SELECT id, slug, kind, title_zh AS titleZh, title_en AS titleEn,
            prompt_zh AS promptZh, prompt_en AS promptEn, options_json AS optionsJson,
            answer, xp_reward AS xpReward, sort_order AS sortOrder, active
     FROM daily_challenges WHERE active = 1 ORDER BY sort_order ASC`,
  )
}

/** Rotate one learning and one review so first-day XP always totals 100. */
export function todayChallenges(db: Db, day = utcDayKey()): ChallengeRow[] {
  const all = listChallenges(db)
  const checkin = all.filter((challenge) => challenge.kind === 'checkin')
  const learning = all.filter((challenge) => challenge.kind === 'learning')
  const reviews = all.filter((challenge) => challenge.kind === 'review')
  const offset = yearDay(new Date(`${day}T00:00:00Z`))
  const pick = (items: ChallengeRow[]) => (items.length ? [items[offset % items.length]!] : [])
  return [...checkin, ...pick(learning), ...pick(reviews)]
}

export function completionFor(db: Db, userId: string, challengeId: string, day = utcDayKey()) {
  return db.get<{ id: string; xpAwarded: number }>(
    'SELECT id, xp_awarded AS xpAwarded FROM daily_completions WHERE user_id = ? AND challenge_id = ? AND completed_on = ?',
    userId,
    challengeId,
    day,
  )
}

export function completeChallenge(
  db: Db,
  userId: string,
  challengeId: string,
  answer: string | undefined,
): { ok: boolean; reason?: 'not_found' | 'not_today' | 'wrong_answer' | 'already' | 'checkin_endpoint'; challenge?: ChallengeRow; award?: AwardResult } {
  const challenge = db.get<ChallengeRow>(
    `SELECT id, slug, kind, title_zh AS titleZh, title_en AS titleEn,
            prompt_zh AS promptZh, prompt_en AS promptEn, options_json AS optionsJson,
            answer, xp_reward AS xpReward, sort_order AS sortOrder, active
     FROM daily_challenges WHERE id = ? AND active = 1`,
    challengeId,
  )
  if (!challenge) return { ok: false, reason: 'not_found' }
  if (challenge.kind === 'checkin') return { ok: false, reason: 'checkin_endpoint', challenge }
  const day = utcDayKey()
  if (!todayChallenges(db, day).some((item) => item.id === challenge.id)) {
    return { ok: false, reason: 'not_today', challenge }
  }
  return db.tx(() => {
    if (completionFor(db, userId, challengeId, day)) return { ok: false, reason: 'already' as const, challenge }
    if (challenge.answer) {
      if (!answer || answer.trim().toLowerCase() !== challenge.answer.toLowerCase()) {
        return { ok: false, reason: 'wrong_answer' as const, challenge }
      }
    }
    const ts = now()
    const inserted = db.run(
      `INSERT OR IGNORE INTO daily_completions (id, user_id, challenge_id, completed_on, xp_awarded, answer, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      newId('dlc'),
      userId,
      challengeId,
      day,
      challenge.xpReward,
      answer ?? null,
      ts,
    )
    if (inserted.changes === 0) return { ok: false, reason: 'already' as const, challenge }
    const award = awardXp(db, userId, 'challenge', `${challengeId}:${day}`, challenge.xpReward, {
      challengeId,
      slug: challenge.slug,
      day,
    })
    return { ok: true as const, challenge, award }
  })
}

export function grantOrderXp(
  db: Db,
  order: { id: string; sellerType: string; sellerId: string; buyerType?: string; buyerId?: string; agentOwnerType?: string | null; agentOwnerId?: string | null; amountMinor: number; currency: string },
): AwardResult | null {
  let userId: string | null = null
  if (order.sellerType === 'user') userId = order.sellerId
  else if (order.sellerType === 'agent' && order.agentOwnerType === 'user') userId = order.agentOwnerId ?? null
  else if (order.sellerType === 'organization') {
    userId = db.get<{ id: string }>('SELECT owner_user_id AS id FROM organizations WHERE id = ?', order.sellerId)?.id ?? null
  }
  if (!userId) return null

  // Self-dealt orders are not real economic contribution; they must not mint XP or bypass a level gate.
  let buyerUserId: string | null = null
  if (order.buyerType === 'user') {
    buyerUserId = order.buyerId ?? null
  } else if (order.buyerType === 'agent') {
    const agent = db.get<{ owner_type: string; owner_id: string }>(
      'SELECT owner_type, owner_id FROM agents WHERE id = ?',
      order.buyerId ?? '',
    )
    if (agent?.owner_type === 'user') buyerUserId = agent.owner_id
  } else if (order.buyerType === 'organization') {
    buyerUserId = db.get<{ id: string }>('SELECT owner_user_id AS id FROM organizations WHERE id = ?', order.buyerId ?? '')?.id ?? null
  }
  if (buyerUserId && buyerUserId === userId) return null

  // Game XP from settled work is capped per UTC day so a loop of fake sandbox orders cannot
  // fast-forward the level gate.
  const already = db.get<{ n: number }>(
    `SELECT COALESCE(SUM(xp), 0) AS n FROM xp_events
     WHERE user_id = ? AND source = 'order_completed' AND substr(created_at, 1, 10) = ?`,
    userId,
    utcDayKey(),
  )?.n ?? 0
  if (already >= 200) return null

  const xp = Math.min(100, 25 + Math.floor(order.amountMinor / 1000))
  return awardXp(db, userId, 'order_completed', order.id, xp, {
    amountMinor: order.amountMinor,
    currency: order.currency,
  })
}

export function xpLeaderboard(db: Db, sinceDay: string, limit = 20) {
  return db.all<{
    userId: string
    displayName: string
    xp: number
    level: number
    teamName: string | null
  }>(
    `SELECT e.user_id AS userId, u.display_name AS displayName,
            SUM(e.xp) AS xp, COALESCE(p.level, 1) AS level, t.name AS teamName
     FROM xp_events e
     JOIN users u ON u.id = e.user_id
     LEFT JOIN user_progress p ON p.user_id = e.user_id
     LEFT JOIN team_members tm ON tm.user_id = e.user_id
     LEFT JOIN teams t ON t.id = tm.team_id
     WHERE substr(e.created_at, 1, 10) >= ?
     GROUP BY e.user_id
     ORDER BY xp DESC, u.display_name ASC
     LIMIT ?`,
    sinceDay,
    limit,
  )
}

export function userRank(db: Db, userId: string, sinceDay: string): number | null {
  const mine = db.get<{ xp: number }>(
    `SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_events
     WHERE user_id = ? AND substr(created_at, 1, 10) >= ?`,
    userId,
    sinceDay,
  )
  if (!mine || mine.xp <= 0) return null
  const ahead = db.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM (
       SELECT user_id, SUM(xp) AS xp FROM xp_events
       WHERE substr(created_at, 1, 10) >= ?
       GROUP BY user_id HAVING SUM(xp) > ?
     )`,
    sinceDay,
    mine.xp,
  )
  return (ahead?.n ?? 0) + 1
}

export function teamForUser(db: Db, userId: string) {
  const row = db.get<{
    id: string
    name: string
    description: string | null
    inviteCode: string
    ownerUserId: string
    createdAt: string
  }>(
    `SELECT t.id, t.name, t.description, t.invite_code AS inviteCode, t.owner_user_id AS ownerUserId, t.created_at AS createdAt
     FROM teams t JOIN team_members m ON m.team_id = t.id WHERE m.user_id = ?`,
    userId,
  )
  if (!row) return null
  const members = db.all<{
    userId: string
    displayName: string
    role: string
    xpToday: number
    xpWeek: number
    level: number
  }>(
    `SELECT m.user_id AS userId, u.display_name AS displayName, m.role,
            COALESCE((SELECT SUM(xp) FROM xp_events e WHERE e.user_id = m.user_id AND substr(e.created_at,1,10) = ?),0) AS xpToday,
            COALESCE((SELECT SUM(xp) FROM xp_events e WHERE e.user_id = m.user_id AND substr(e.created_at,1,10) >= ?),0) AS xpWeek,
            COALESCE(p.level,1) AS level
     FROM team_members m JOIN users u ON u.id = m.user_id
     LEFT JOIN user_progress p ON p.user_id = m.user_id
     WHERE m.team_id = ? ORDER BY xpToday DESC, m.joined_at ASC`,
    utcDayKey(),
    utcWeekStart(),
    row.id,
  )
  return {
    ...row,
    members,
    xpToday: members.reduce((sum, member) => sum + member.xpToday, 0),
    xpWeek: members.reduce((sum, member) => sum + member.xpWeek, 0),
  }
}

export function createTeam(db: Db, userId: string, name: string, description: string | null) {
  if (db.get('SELECT 1 AS ok FROM team_members WHERE user_id = ?', userId)) {
    return { ok: false as const, reason: 'already_in_team' as const }
  }
  const ts = now()
  let inviteCode = ''
  for (let i = 0; i < 8; i += 1) {
    const candidate = `VIL-${Math.random().toString(36).slice(2, 10).toUpperCase()}`
    if (!db.get('SELECT 1 AS ok FROM teams WHERE invite_code = ?', candidate)) {
      inviteCode = candidate
      break
    }
  }
  if (!inviteCode) return { ok: false as const, reason: 'invite_collision' as const }
  const id = newId('tem')
  try {
    db.tx(() => {
      db.run(
        `INSERT INTO teams (id, name, description, owner_user_id, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        name.trim(),
        description?.trim() || null,
        userId,
        inviteCode,
        ts,
      )
      db.run(
        `INSERT INTO team_members (team_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)`,
        id,
        userId,
        ts,
      )
    })
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed: team_members.user_id')) {
      return { ok: false as const, reason: 'already_in_team' as const }
    }
    throw error
  }
  return { ok: true as const, team: teamForUser(db, userId) }
}

export function joinTeam(db: Db, userId: string, inviteCode: string) {
  if (db.get('SELECT 1 AS ok FROM team_members WHERE user_id = ?', userId)) {
    return { ok: false as const, reason: 'already_in_team' as const }
  }
  const team = db.get<{ id: string }>('SELECT id FROM teams WHERE invite_code = ?', inviteCode.trim().toUpperCase())
  if (!team) return { ok: false as const, reason: 'team_not_found' as const }
  try {
    db.tx(() => {
      db.run(
        `INSERT INTO team_members (team_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)`,
        team.id,
        userId,
        now(),
      )
    })
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed: team_members.user_id')) {
      return { ok: false as const, reason: 'already_in_team' as const }
    }
    throw error
  }
  return { ok: true as const, team: teamForUser(db, userId) }
}
