import { newId } from '@aen/shared'
import type { Db } from '@aen/database'
import { now, toJson } from './db.ts'
import type { Actor } from './auth.ts'
import { TXN_SELECT } from './queries.ts'
import { mapTxn } from './mappers.ts'

export type AccountKind = 'psp_clearing' | 'escrow' | 'provider_payable' | 'platform_revenue' | 'agent_budget' | 'user_cash'
export type OwnerType = 'platform' | 'user' | 'agent' | 'organization' | 'order'

export interface LedgerEntryInput {
  accountId: string
  direction: 'debit' | 'credit'
  amountMinor: number
  memo?: string
}

export function ensureAccount(db: Db, kind: AccountKind, ownerType: OwnerType, ownerId: string, currency: string): string {
  const id = newId('acc')
  db.run(
    `INSERT INTO accounts (id, kind, owner_type, owner_id, currency, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(kind, owner_type, owner_id, currency) DO NOTHING`,
    id,
    kind,
    ownerType,
    ownerId,
    currency.toUpperCase(),
    now(),
  )
  const row = db.get<{ id: string }>(
    'SELECT id FROM accounts WHERE kind = ? AND owner_type = ? AND owner_id = ? AND currency = ?',
    kind,
    ownerType,
    ownerId,
    currency.toUpperCase(),
  )
  if (!row) throw new Error('Failed to create ledger account')
  return row.id
}

export function platformAccount(db: Db, kind: AccountKind, currency: string): string {
  return ensureAccount(db, kind, 'platform', 'platform', currency)
}

export function accountBalance(db: Db, accountId: string): number {
  const row = db.get<{ balance: number }>(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_minor ELSE -amount_minor END), 0) AS balance
     FROM ledger_entries WHERE account_id = ?`,
    accountId,
  )
  return row?.balance ?? 0
}

export interface PostTransactionInput {
  kind: 'fund' | 'release' | 'refund' | 'fee' | 'payout' | 'adjustment' | 'agent_spend'
  orderId?: string | null
  disputeId?: string | null
  actor?: Actor | null
  amountMinor: number
  currency: string
  entries: LedgerEntryInput[]
  provider?: string
  providerRef?: string | null
  idempotencyKey?: string | null
  meta?: Record<string, unknown> | null
  /** Post entries against an existing transaction (e.g. approving a pending payout). */
  transactionId?: string
}

/**
 * Double-entry posting. Sum of debits must equal sum of credits.
 * A transaction row is the receivable/payable audit anchor; entries are the accounting truth.
 */
export function postTransaction(db: Db, input: PostTransactionInput) {
  const debits = input.entries.filter((e) => e.direction === 'debit')
  const credits = input.entries.filter((e) => e.direction === 'credit')
  const totalDebit = debits.reduce((s, e) => s + e.amountMinor, 0)
  const totalCredit = credits.reduce((s, e) => s + e.amountMinor, 0)

  if (input.amountMinor !== totalDebit || totalDebit !== totalCredit) {
    throw new Error(`Unbalanced ledger transaction: debit=${totalDebit} credit=${totalCredit} amount=${input.amountMinor}`)
  }
  if (totalDebit <= 0) throw new Error('Ledger transaction must be positive')
  for (const entry of input.entries) {
    if (!Number.isInteger(entry.amountMinor) || entry.amountMinor <= 0) throw new Error('Invalid ledger entry amount')
  }

  const id = input.transactionId ?? newId('txn')
  const createdAt = now()
  if (input.transactionId) {
    db.run(
      `UPDATE transactions SET status = 'succeeded', provider = ?, provider_ref = ?, completed_at = ?, meta_json = ? WHERE id = ?`,
      input.provider ?? 'ledger',
      input.providerRef ?? null,
      createdAt,
      input.meta ? toJson(input.meta) : null,
      id,
    )
  } else {
    db.run(
      `INSERT INTO transactions (id, kind, order_id, dispute_id, actor_type, actor_id, amount_minor, currency,
        status, provider, provider_ref, idempotency_key, meta_json, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'succeeded', ?, ?, ?, ?, ?, ?)`,
      id,
      input.kind,
      input.orderId ?? null,
      input.disputeId ?? null,
      input.actor?.type ?? 'system',
      input.actor?.userId ?? null,
      input.amountMinor,
      input.currency.toUpperCase(),
      input.provider ?? 'ledger',
      input.providerRef ?? null,
      input.idempotencyKey ?? null,
      input.meta ? toJson(input.meta) : null,
      createdAt,
      createdAt,
    )
  }
  for (const entry of input.entries) {
    db.run(
      `INSERT INTO ledger_entries (id, txn_id, account_id, direction, amount_minor, memo, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      newId('led'),
      id,
      entry.accountId,
      entry.direction,
      entry.amountMinor,
      entry.memo ?? null,
      createdAt,
    )
  }
  return mapTxn(db.get<Record<string, any>>(`SELECT ${TXN_SELECT} FROM transactions WHERE id = ?`, id)!)
}

export function getTransaction(db: Db, id: string) {
  const row = db.get<Record<string, any>>(`SELECT ${TXN_SELECT} FROM transactions WHERE id = ?`, id)
  return row ? mapTxn(row) : null
}

export function transactionEntries(db: Db, txnId: string) {
  return db.all<{
    id: string
    accountId: string
    kind: string
    ownerType: string
    ownerId: string
    direction: string
    amountMinor: number
  }>(
    `SELECT le.id, le.account_id AS accountId, a.kind, a.owner_type AS ownerType, a.owner_id AS ownerId,
            le.direction, le.amount_minor AS amountMinor
     FROM ledger_entries le JOIN accounts a ON a.id = le.account_id
     WHERE le.txn_id = ? ORDER BY le.rowid ASC`,
    txnId,
  )
}

export function partyBalance(db: Db, partyType: string, partyId: string, currency: string): number {
  const ownerType = partyType === 'user' ? 'user' : partyType === 'agent' ? 'agent' : 'organization'
  const accountId = ensureAccount(db, 'provider_payable', ownerType, partyId, currency)
  return accountBalance(db, accountId)
}

export function platformRevenue(db: Db, currency: string): number {
  return accountBalance(db, platformAccount(db, 'platform_revenue', currency))
}
