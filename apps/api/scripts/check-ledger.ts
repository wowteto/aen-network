import { hashObject } from '@aen/shared'
import { openDb } from '../src/db.ts'
import { config } from '../src/config.ts'

const db = openDb()
console.log(`[reconcile] ${config.dbPath}`)

const errors: string[] = []

// 1. Every ledger transaction must balance.
const unbalanced = db.all<{ id: string; debit: number; credit: number }>(
  `SELECT t.id,
     COALESCE(SUM(CASE WHEN le.direction = 'debit' THEN le.amount_minor ELSE 0 END), 0) AS debit,
     COALESCE(SUM(CASE WHEN le.direction = 'credit' THEN le.amount_minor ELSE 0 END), 0) AS credit
   FROM transactions t JOIN ledger_entries le ON le.txn_id = t.id
   GROUP BY t.id HAVING debit <> credit`,
)
for (const row of unbalanced) errors.push(`unbalanced transaction ${row.id}: debit=${row.debit} credit=${row.credit}`)

// 2. Settlements must equal gross = fee + net and match the order.
const badSettlements = db.all<{ id: string }>(
  `SELECT s.id FROM settlements s JOIN orders o ON o.id = s.order_id
   WHERE s.gross_minor <> s.fee_minor + s.net_minor
      OR s.gross_minor <> o.amount_minor
      OR s.fee_minor <> o.fee_minor
      OR s.seller_type <> o.seller_type
      OR s.seller_id <> o.seller_id`,
)
for (const row of badSettlements) errors.push(`settlement mismatch ${row.id}`)

// 3. Completed/released orders must have exactly one settlement.
const missingSettlements = db.all<{ id: string; status: string; payment_status: string; n: number }>(
  `SELECT o.id, o.status, o.payment_status, COUNT(s.id) AS n
   FROM orders o LEFT JOIN settlements s ON s.order_id = o.id
   WHERE o.status = 'completed' OR o.payment_status = 'released'
   GROUP BY o.id HAVING n <> 1`,
)
for (const row of missingSettlements) {
  errors.push(`order ${row.id} (${row.status}/${row.payment_status}) has ${row.n} settlements`)
}

// 4. Escrow accounts must never go negative.
const negativeEscrow = db.all<{ owner_id: string; balance: number }>(
  `SELECT a.owner_id,
     COALESCE(SUM(CASE WHEN le.direction = 'credit' THEN le.amount_minor ELSE -le.amount_minor END), 0) AS balance
   FROM accounts a JOIN ledger_entries le ON le.account_id = a.id
   WHERE a.kind = 'escrow' GROUP BY a.id HAVING balance < 0`,
)
for (const row of negativeEscrow) errors.push(`escrow ${row.owner_id} negative: ${row.balance}`)

// 5. The coinless notary chain must be hash-linked and internally consistent.
const blocks = db.all<{ height: number; hash: string; prevHash: string; merkleRoot: string; eventCount: number; createdAt: string; sealedBy: string }>(
  `SELECT height, hash, prev_hash AS prevHash, merkle_root AS merkleRoot, event_count AS eventCount,
          created_at AS createdAt, sealed_by AS sealedBy FROM chain_blocks ORDER BY height ASC`,
)
let previous: (typeof blocks)[number] | null = null
for (const block of blocks) {
  const expected = hashObject({
    height: block.height,
    prevHash: block.prevHash,
    merkleRoot: block.merkleRoot,
    eventCount: block.eventCount,
    createdAt: block.createdAt,
  })
  if (block.height > 0 && expected !== block.hash) errors.push(`block ${block.height} hash mismatch`)
  if (previous && block.prevHash !== previous.hash) errors.push(`block ${block.height} prevHash mismatch`)
  previous = block
}
const anchoredCount = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM chain_events WHERE block_height IS NOT NULL')?.n ?? 0
const sealedCount = db.get<{ n: number }>('SELECT COALESCE(SUM(event_count), 0) AS n FROM chain_blocks')?.n ?? 0
if (anchoredCount !== sealedCount) errors.push(`anchored events ${anchoredCount} != sealed count ${sealedCount}`)

// 6. Orders cannot be completed without a released payment.
const badCompleted = db.all<{ id: string }>(
  `SELECT id FROM orders WHERE status = 'completed' AND payment_status <> 'released' AND payment_status <> 'partially_refunded'`,
)
for (const row of badCompleted) errors.push(`completed order ${row.id} has inconsistent payment status`)

console.log(`[reconcile] transactions=${db.get<{ n: number }>('SELECT COUNT(*) AS n FROM transactions')?.n ?? 0} settlements=${db.get<{ n: number }>('SELECT COUNT(*) AS n FROM settlements')?.n ?? 0} blocks=${blocks.length}`)
if (errors.length > 0) {
  for (const error of errors) console.error(`  ✗ ${error}`)
  console.error(`\n[reconcile] FAILED with ${errors.length} issue(s)`)
  db.close()
  process.exit(1)
}
console.log('[reconcile] OK — ledger balanced, settlements consistent, chain hash-linked')
db.close()
