/**
 * Acceptance rules are agreed before execution and snapshotted onto the order.
 * Auto rules are deterministic, inspectable checks — no hidden model judgement.
 */
export type AutoRule =
  | { type: 'min_chars'; value: number }
  | { type: 'min_files'; value: number }
  | { type: 'keyword'; value: string }

export interface AcceptanceCriterion {
  key: string
  label: string
  weight: number
  method: 'auto' | 'human'
  rule?: AutoRule
}

export interface AcceptanceResult {
  fullyAuto: boolean
  checked: number
  totalWeight: number
  earnedWeight: number
  score: number | null
  passed: boolean | null
  details: Array<{
    key: string
    label: string
    method: 'auto' | 'human'
    earned: number | null
    weight: number
    note: string
  }>
}

export interface VerificationInput {
  content: string
  files: string[]
}

export function validateCriteria(criteria: AcceptanceCriterion[]): void {
  if (!Array.isArray(criteria) || criteria.length === 0) throw new Error('Acceptance criteria are required')
  if (criteria.length > 12) throw new Error('At most 12 acceptance criteria')
  for (const c of criteria) {
    if (!c.key || !/^[a-z0-9_]{2,40}$/.test(c.key)) throw new Error(`Invalid criterion key: ${c.key}`)
    if (!c.label) throw new Error(`Criterion ${c.key} needs a label`)
    if (!(c.weight > 0) || c.weight > 10) throw new Error(`Invalid weight for ${c.key}`)
    if (c.method === 'auto' && !c.rule) throw new Error(`Criterion ${c.key} is auto but has no rule`)
    if (c.method === 'auto' && c.rule) validateRule(c.rule)
    if (c.method === 'human' && c.rule) throw new Error(`Human criterion ${c.key} cannot carry an auto rule`)
    if (c.method !== 'auto' && c.method !== 'human') throw new Error(`Invalid method for ${c.key}`)
  }
}

function validateRule(rule: AutoRule): void {
  switch (rule.type) {
    case 'min_chars':
      if (!Number.isInteger(rule.value) || rule.value < 1 || rule.value > 2_000_000) throw new Error('min_chars out of range')
      return
    case 'min_files':
      if (!Number.isInteger(rule.value) || rule.value < 0 || rule.value > 100) throw new Error('min_files out of range')
      return
    case 'keyword':
      if (!rule.value || rule.value.length > 200) throw new Error('keyword invalid')
      return
    default:
      throw new Error('Unknown auto rule')
  }
}

export function evaluateAcceptance(
  criteria: AcceptanceCriterion[],
  input: VerificationInput,
  threshold = 0.8,
): AcceptanceResult {
  const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0)
  let earnedWeight = 0
  let hasHuman = false
  let checked = 0
  const details: AcceptanceResult['details'] = []

  for (const criterion of criteria) {
    if (criterion.method === 'human' || !criterion.rule) {
      hasHuman = true
      details.push({ key: criterion.key, label: criterion.label, method: 'human', earned: null, weight: criterion.weight, note: 'Requires human review' })
      continue
    }
    checked += 1
    const ok = checkRule(criterion.rule, input)
    if (ok) earnedWeight += criterion.weight
    details.push({
      key: criterion.key,
      label: criterion.label,
      method: 'auto',
      earned: ok ? criterion.weight : 0,
      weight: criterion.weight,
      note: ok ? 'Passed automatic check' : `Failed rule ${criterion.rule.type}`,
    })
  }

  if (hasHuman) {
    return {
      fullyAuto: false,
      checked,
      totalWeight,
      earnedWeight,
      score: checked > 0 ? round(earnedWeight / criterionWeight(criteria, 'auto')) : null,
      passed: null,
      details,
    }
  }

  const score = totalWeight > 0 ? round(earnedWeight / totalWeight) : 0
  return {
    fullyAuto: true,
    checked,
    totalWeight,
    earnedWeight,
    score,
    passed: score >= threshold,
    details,
  }
}

function criterionWeight(criteria: AcceptanceCriterion[], method: 'auto' | 'human'): number {
  const sum = criteria.filter((c) => c.method === method).reduce((s, c) => s + c.weight, 0)
  return sum || 1
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

function checkRule(rule: AutoRule, input: VerificationInput): boolean {
  switch (rule.type) {
    case 'min_chars':
      return input.content.trim().length >= rule.value
    case 'min_files':
      return input.files.length >= rule.value
    case 'keyword':
      return input.content.toLowerCase().includes(rule.value.toLowerCase())
  }
}
