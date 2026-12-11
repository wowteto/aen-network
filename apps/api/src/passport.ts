import { hashObject, newId, sha256Hex } from '@aen/shared'
import type { Db } from '@aen/database'
import { now, parseJson, toJson } from './db.ts'
import { CREDENTIAL_SELECT } from './queries.ts'
import { mapCredential } from './mappers.ts'
import { emitEvent } from './chain.ts'
import type { Actor } from './auth.ts'
import { recordReputation } from './reputation.ts'

export type CredentialKind = 'contribution' | 'quality' | 'license' | 'payment'
export type SubjectType = 'user' | 'agent' | 'organization'

export interface IssueCredentialInput {
  subjectType: SubjectType
  subjectId: string
  kind: CredentialKind
  claim: Record<string, unknown>
  orderId?: string | null
  expiresAt?: string | null
  actor?: Actor | null
}

/**
 * Four proof types are never merged:
 *  contribution = something happened, quality = it was verified, license = rights granted,
 *  payment = money moved. A contribution proof is not a copyright registration.
 */
export function issueCredential(db: Db, input: IssueCredentialInput) {
  const claim = { version: 1, ...input.claim }
  const digest = hashObject({
    protocol: 'AEN-UC-PASSPORT',
    version: 1,
    subjectType: input.subjectType,
    subjectId: input.subjectId,
    kind: input.kind,
    claim,
  })

  const existing = db.get<{ id: string }>('SELECT id FROM passport_credentials WHERE digest = ?', digest)
  if (existing) {
    return { credential: getCredential(db, existing.id)!, created: false }
  }

  const id = newId('cred')
  const issuedAt = now()
  const chainEvent = emitEvent(db, {
    entityType: 'passport_credential',
    entityId: id,
    eventType: 'credential.issued',
    payload: {
      credentialId: id,
      digest,
      kind: input.kind,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      orderId: input.orderId ?? null,
      issuedAt,
      expiresAt: input.expiresAt ?? null,
    },
    actorType: input.actor?.type ?? 'system',
    actorId: input.actor?.userId ?? null,
  })

  db.run(
    `INSERT INTO passport_credentials (id, subject_type, subject_id, kind, claim_json, digest, status, issued_at, expires_at, revoked_at, chain_event_id)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, NULL, ?)`,
    id,
    input.subjectType,
    input.subjectId,
    input.kind,
    toJson(claim),
    digest,
    issuedAt,
    input.expiresAt ?? null,
    chainEvent.id,
  )

  return { credential: getCredential(db, id)!, created: true }
}

export function getCredential(db: Db, id: string) {
  const row = db.get<Record<string, any>>(`SELECT ${CREDENTIAL_SELECT} FROM passport_credentials WHERE id = ?`, id)
  return row ? mapCredential(row) : null
}

export function getCredentialByDigest(db: Db, digest: string) {
  const row = db.get<Record<string, any>>(`SELECT ${CREDENTIAL_SELECT} FROM passport_credentials WHERE digest = ?`, digest)
  return row ? mapCredential(row) : null
}

export function listCredentials(db: Db, subjectType: SubjectType, subjectId: string) {
  return db
    .all<Record<string, any>>(
      `SELECT ${CREDENTIAL_SELECT} FROM passport_credentials
       WHERE subject_type = ? AND subject_id = ? ORDER BY issued_at DESC`,
      subjectType,
      subjectId,
    )
    .map(mapCredential)
}

export function revokeCredential(db: Db, actor: Actor | null, credentialId: string, reason: string) {
  const credential = getCredential(db, credentialId)
  if (!credential) return null
  if (credential.status !== 'active') return credential
  db.run(
    `UPDATE passport_credentials SET status = 'revoked', revoked_at = ? WHERE id = ?`,
    now(),
    credentialId,
  )
  emitEvent(db, {
    entityType: 'passport_credential',
    entityId: credentialId,
    eventType: 'credential.revoked',
    payload: {
      credentialId,
      digest: credential.digest,
      subjectType: credential.subjectType,
      subjectId: credential.subjectId,
      reason,
      revokedAt: now(),
    },
    actorType: actor?.type ?? 'system',
    actorId: actor?.userId ?? null,
  })
  recordReputation(db, {
    subjectType: credential.subjectType as SubjectType,
    subjectId: credential.subjectId,
    kind: 'credential_revoked',
    weight: -1,
    meta: { credentialId, reason },
  })
  return getCredential(db, credentialId)
}

export function verifyCredential(
  db: Db,
  digest: string,
): {
  valid: boolean
  reason: string
  credential: ReturnType<typeof getCredential> | null
  disclosure: Record<string, unknown> | null
} {
  const credential = getCredentialByDigest(db, digest)
  if (!credential) return { valid: false, reason: 'Unknown credential digest', credential: null, disclosure: null }
  if (credential.status === 'revoked') return { valid: false, reason: 'Credential was revoked', credential, disclosure: null }
  if (credential.status === 'expired') return { valid: false, reason: 'Credential expired', credential, disclosure: null }
  if (credential.expiresAt && new Date(credential.expiresAt).getTime() < Date.now()) {
    return { valid: false, reason: 'Credential expired', credential, disclosure: null }
  }

  const claim = parseJson<Record<string, unknown>>(credential.claim, {})
  return {
    valid: true,
    reason: 'Active credential, digest matches stored claim',
    credential,
    disclosure: {
      subjectType: credential.subjectType,
      subjectId: credential.subjectId,
      kind: credential.kind,
      stalk: sha256Hex(`${credential.subjectType}:${credential.subjectId}`).slice(0, 12),
      orderId: claim.orderId ?? null,
      issuedAt: credential.issuedAt,
      expiresAt: credential.expiresAt,
      claim,
    },
  }
}

export function credentialStats(db: Db, subjectType: SubjectType, subjectId: string) {
  const rows = db.all<{ kind: string; n: number }>(
    `SELECT kind, COUNT(*) AS n FROM passport_credentials
     WHERE subject_type = ? AND subject_id = ? AND status = 'active' GROUP BY kind`,
    subjectType,
    subjectId,
  )
  const out: Record<string, number> = { contribution: 0, quality: 0, license: 0, payment: 0 }
  for (const row of rows) out[row.kind] = row.n
  return out
}
