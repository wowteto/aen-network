import { newId } from '@aen/shared'
import type { Db } from '@aen/database'
import { now, toJson } from './db.ts'

export type SubjectType = 'user' | 'agent' | 'organization'

export interface ReputationInput {
  subjectType: SubjectType
  subjectId: string
  orderId?: string | null
  kind: string
  weight?: number
  meta?: Record<string, unknown> | null
}

/**
 * Reputation is an evidence trail, not a purchasable score.
 * The aggregate is deliberately labelled "evidence score" and always ships with sample size.
 */
export function recordReputation(db: Db, input: ReputationInput): string {
  const id = newId('rep')
  db.run(
    `INSERT INTO reputation_events (id, subject_type, subject_id, order_id, kind, weight, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.subjectType,
    input.subjectId,
    input.orderId ?? null,
    input.kind,
    input.weight ?? 1,
    input.meta ? toJson(input.meta) : null,
    now(),
  )
  return id
}

export interface ReputationSummary {
  subjectType: string
  subjectId: string
  completedOrders: number
  onTimeDeliveries: number
  lateDeliveries: number
  onTimeRate: number | null
  averageQuality: number | null
  qualitySamples: number
  disputesLost: number
  disputesWon: number
  paidVolumeByCurrency: Record<string, number>
  evidenceScore: number
  sampleSize: number
  policy: string
  recent: Array<{ id: string; kind: string; weight: number; orderId: string | null; createdAt: string; meta: Record<string, unknown> | null }>
}

export function reputationSummary(db: Db, subjectType: SubjectType, subjectId: string): ReputationSummary {
  const counts = db.get<{
    completed: number
    on_time: number
    late: number
    disputes_lost: number
    disputes_won: number
  }>(
    `SELECT
       SUM(CASE WHEN kind = 'order_completed' THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN kind = 'delivery_on_time' THEN 1 ELSE 0 END) AS on_time,
       SUM(CASE WHEN kind = 'delivery_late' THEN 1 ELSE 0 END) AS late,
       SUM(CASE WHEN kind = 'dispute_lost' THEN 1 ELSE 0 END) AS disputes_lost,
       SUM(CASE WHEN kind = 'dispute_won' THEN 1 ELSE 0 END) AS disputes_won
     FROM reputation_events WHERE subject_type = ? AND subject_id = ?`,
    subjectType,
    subjectId,
  )

  const quality = db.get<{ avg: number | null; n: number }>(
    `SELECT AVG(weight) AS avg, COUNT(*) AS n FROM reputation_events
     WHERE subject_type = ? AND subject_id = ? AND kind = 'quality_verified'`,
    subjectType,
    subjectId,
  )

  const awards = db.all<{ currency: string; total: number }>(
    `SELECT currency, SUM(net_minor) AS total FROM settlements
     WHERE seller_type = ? AND seller_id = ?
     GROUP BY currency`,
    subjectType,
    subjectId,
  )
  const paidVolumeByCurrency: Record<string, number> = {}
  for (const row of awards) paidVolumeByCurrency[row.currency] = row.total

  const onTime = counts?.on_time ?? 0
  const late = counts?.late ?? 0
  const completed = counts?.completed ?? 0
  const onTimeRate = onTime + late > 0 ? onTime / (onTime + late) : null
  const averageQuality = quality?.avg ?? null
  const disputesLost = counts?.disputes_lost ?? 0

  let score = 50
  score += Math.min(completed * 2, 20)
  if (onTimeRate !== null) score += onTimeRate * 20
  if (averageQuality !== null) score += averageQuality * 20
  if (Object.keys(paidVolumeByCurrency).length > 0) score += 5
  score -= Math.min(disputesLost * 8, 30)
  score = Math.max(0, Math.min(100, Math.round(score * 10) / 10))

  const recent = db.all<{
    id: string
    kind: string
    weight: number
    orderId: string | null
    createdAt: string
    metaJson: string | null
  }>(
    `SELECT id, kind, weight, order_id AS orderId, created_at AS createdAt, meta_json AS metaJson
     FROM reputation_events WHERE subject_type = ? AND subject_id = ?
     ORDER BY created_at DESC LIMIT 20`,
    subjectType,
    subjectId,
  )

  return {
    subjectType,
    subjectId,
    completedOrders: completed,
    onTimeDeliveries: onTime,
    lateDeliveries: late,
    onTimeRate: onTimeRate === null ? null : Math.round(onTimeRate * 1000) / 1000,
    averageQuality: averageQuality === null ? null : Math.round(averageQuality * 1000) / 1000,
    qualitySamples: quality?.n ?? 0,
    disputesLost,
    disputesWon: counts?.disputes_won ?? 0,
    paidVolumeByCurrency,
    evidenceScore: score,
    sampleSize: completed,
    policy:
      'Evidence score = 50 + min(completed*2,20) + on-time-rate*20 + avg-quality*20 + 5 if paid volume - 8 per lost dispute (capped 30). Always read with sample size; it is not a credit rating and cannot be bought.',
    recent: recent.map((r) => ({
      id: r.id,
      kind: r.kind,
      weight: r.weight,
      orderId: r.orderId,
      createdAt: r.createdAt,
      meta: r.metaJson ? (JSON.parse(r.metaJson) as Record<string, unknown>) : null,
    })),
  }
}
