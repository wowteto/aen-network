import type { AcceptanceCriterion } from '@aen/shared'
import { parseJson, bool } from './db.ts'

type Raw = Record<string, any>

export function parseCriteria(row: Raw): AcceptanceCriterion[] {
  return parseJson<AcceptanceCriterion[]>(row.criteriaJson, [])
}

// Mappers intentionally widen to `any` at the boundary: they are projections of SQL rows.
export function mapTask(row: Raw): any {
  return {
    ...row,
    tags: parseJson<string[]>(row.tagsJson, []),
    acceptanceCriteria: parseCriteria(row),
    criteriaJson: undefined,
    tagsJson: undefined,
  }
}

export function mapOrder(row: Raw): any {
  return {
    ...row,
    acceptanceCriteria: parseCriteria(row),
    terms: parseJson<Record<string, unknown> | null>(row.termsJson, null),
    criteriaJson: undefined,
    termsJson: undefined,
  }
}

export function mapAgent(row: Raw): any {
  return { ...row, scopes: parseJson<string[]>(row.scopesJson, []), scopesJson: undefined }
}

export function mapGrant(row: Raw): any {
  return { ...row, scopes: parseJson<string[]>(row.scopesJson, []), scopesJson: undefined }
}

export function mapService(row: Raw): any {
  return { ...row }
}

export function mapDeliverable(row: Raw): any {
  return { ...row, files: parseJson<string[]>(row.filesJson, []), filesJson: undefined }
}

export function mapVerification(row: Raw): any {
  return { ...row, rubric: parseJson<unknown[]>(row.rubricJson, []), rubricJson: undefined }
}

export function mapCredential(row: Raw): any {
  return { ...row, claim: parseJson<Record<string, unknown>>(row.claimJson, {}), claimJson: undefined }
}

export function mapDispute(row: Raw): any {
  return { ...row, evidence: parseJson<unknown[]>(row.evidenceJson, []), evidenceJson: undefined }
}

export function mapLicense(row: Raw): any {
  return {
    ...row,
    allowedUses: parseJson<string[]>(row.allowedUsesJson, []),
    allowedUsesJson: undefined,
    revocable: bool(row.revocable),
  }
}

export function mapTxn(row: Raw): any {
  return { ...row, meta: parseJson<Record<string, unknown> | null>(row.metaJson, null), metaJson: undefined }
}

export function mapSettlement(row: Raw): any {
  return { ...row }
}

export function mapEvent(row: Raw): any {
  return { ...row, payload: parseJson<Record<string, unknown>>(row.payloadJson, {}), payloadJson: undefined }
}

export function mapSkill(row: Raw): any {
  return {
    ...row,
    scopes: parseJson<string[]>(row.scopesJson, []),
    dependencies: parseJson<string[]>(row.dependenciesJson, []),
    scopesJson: undefined,
    dependenciesJson: undefined,
  }
}
