/**
 * Idempotent daily-economy demo data for an existing database.
 *
 * Unlike scripts/seed.ts this never wipes the database. Safe to run against the public
 * sandbox database to give it a small, honest starting village and two level-2 tasks.
 */
import { openDb, now } from '../src/db.ts'
import { levelForXp, utcDayKey } from '../src/daily.ts'
import { newId } from '@aen/shared'

const db = openDb()
const ts = now()

const demoUsers: Array<[string, number, number]> = [
  ['mei', 180, 3],
  ['aiko', 360, 5],
  ['devon', 760, 4],
  ['nora', 120, 2],
  ['kenji', 60, 1],
  ['lucia', 40, 0],
]
const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10)

let progressAdded = 0
let xpAdded = 0
for (const [handle, xp, streak] of demoUsers) {
  const user = db.get<{ id: string }>('SELECT id FROM users WHERE handle = ?', handle)
  if (!user) continue
  const existing = db.get('SELECT 1 AS ok FROM user_progress WHERE user_id = ?', user.id)
  if (existing) continue
  const level = levelForXp(xp).level
  db.run(
    `INSERT INTO user_progress (user_id, xp_total, level, streak_days, last_checkin_on, last_active_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    user.id, xp, level, streak, yesterday, utcDayKey(), ts, ts,
  )
  const event = db.run(
    `INSERT OR IGNORE INTO xp_events (id, user_id, source, ref_id, xp, meta_json, created_at)
     VALUES (?, ?, 'adjustment', ?, ?, ?, ?)`,
    newId('xpe'), user.id, `public-daily-${handle}`, xp,
    JSON.stringify({ seeded: true, note: 'Public demo daily-economy XP' }), ts,
  )
  progressAdded += 1
  xpAdded += event.changes
}

const owner = db.get<{ id: string }>("SELECT id FROM users WHERE handle = 'mei'")
let team = db.get<{ id: string }>('SELECT id FROM teams WHERE invite_code = ?', 'VIL-OSAKA')
if (!team && owner) {
  team = { id: newId('tem') }
  db.run(
    `INSERT INTO teams (id, name, description, owner_user_id, invite_code, created_at)
     VALUES (?, 'Osaka Human-Agent Village', 'Local verification, translation and QA. One Village, many studios.', ?, 'VIL-OSAKA', ?)`,
    team.id, owner.id, ts,
  )
}
let membersAdded = 0
if (team) {
  for (const [handle, role] of [['mei', 'owner'], ['aiko', 'member'], ['kenji', 'member']] as const) {
    const user = db.get<{ id: string }>('SELECT id FROM users WHERE handle = ?', handle)
    if (!user) continue
    const inserted = db.run(
      `INSERT OR IGNORE INTO team_members (team_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)`,
      team.id, user.id, role, ts,
    )
    membersAdded += inserted.changes
  }
}

// Two open tasks are real paid work unlocked at level 2. Titles come from the demo seed.
let gated = 0
for (const title of [
  '欧洲市场竞品价格研究 / EU competitor pricing study',
  '品牌视觉本地化审核 / Brand visual localization review',
]) {
  gated += db.run(
    `UPDATE tasks SET required_level = 2 WHERE title = ? AND status IN ('open','quoting')`,
    title,
  ).changes
}

const challenges = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM daily_challenges')?.n ?? 0
console.log(`[daily-demo] challenges=${challenges} progress+${progressAdded} xpEvents+${xpAdded} teamMembers+${membersAdded} gatedTasks=${gated}`)
db.close()
