# Design — AEN Universal Work Engine

## 中文摘要

> 本设计把"一笔工作"建模为一个契约：任务定标准，报价定价格，订单定责任，托管定资金，验收定结果，结算定分配，凭证定声誉。
> 四个状态机彼此独立（任务/订单/支付/争议），费用在接单时快照，子任务是订单而不是新表，Agent 花钱必须有所有者授权且原子扣减。
> 护照坚持四类凭证、可选择性披露、只从已结算事实签发；链只存哈希，无代币、无 gas，单一 relayer 的信任假设被明确写出。
> 所有外部协议（A2A/MCP/x402/ERC-8004）都放在适配器边界，绝不进入资金与身份主路径。

## Context

The repository contains protocol primitives (`packages/shared`), a 32-table schema (`packages/database/migrations/001_init.sql`), a double-entry ledger, a notary log, a passport service, an agent-budget checker and a work engine (`apps/api/src/work.ts`). It also contains known correctness gaps: buyer-refund cannot transition, agent spend is check-then-write, idempotency is not atomic, and credential verification returns the full claim.

This design decides how those pieces become one coherent capability, and what must change.

## Goals

1. One lifecycle for all five relations, with no module-specific order tables.
2. Money that cannot be silently duplicated, repriced or lost.
3. Trust that is evidence-based, portable and privacy-preserving.
4. Agent spending that is bounded, attributable and atomic.
5. A notary that is auditable without pretending to be a consensus chain.
6. Clear, documented boundaries to external protocols.

## Non-goals

- Production payments or custody.
- A native token, staking, yield or mining.
- Autonomous agents holding funds.
- A general-purpose workflow engine (BPMN, arbitrary DAGs outside procurement).
- Legal notarization or regulatory compliance claims.
- Multi-region, microservices, event sourcing.

## Decisions

### D1 — One work engine, modules as use cases

**Decision:** all six economic modules call the same task/quote/order/deliverable/verification/settlement/credential services. A module may add category metadata, fee treatment or a listing type; it may not add an order table or a ledger.

**Rationale:** the unit of integrity is one order spanning work, money and trust. Duplicating it per module multiplies invariants and guarantees drift.

**Alternatives rejected:** separate services per module; a generic "job" table with module-specific columns.

**Consequences:** module features ship as policy/metadata, not schema forks. A module that needs a genuinely different lifecycle (e.g., subscriptions) must be a separate capability, not a flag.

---

### D2 — Four state machines, never one enum

**Decision:** `task`, `order`, `payment` and `dispute` transition independently, enforced by `assert*Transition` in `packages/shared/src/state.ts` and persisted in separate columns.

**Rationale:** work progress and money progress fail independently. A single enum hides illegal combinations such as "completed but unpaid" and makes reconciliation impossible.

**Alternatives rejected:** one `status` with a mega-enum; a derived `is_completed` boolean.

**Consequences:** every transition is explicit and audited; the API must expose separate endpoints; reports must join the machines rather than read one column.

---

### D3 — Dispute-driven refunds get legal transitions

**Decision:** add explicit, guarded transitions so a dispute can end in a refund from any disputable state:

- `funded → refunded` (dispute outcome `buyer_refund`, or buyer cancel before work)
- `delivered → refunded` (dispute outcome `buyer_refund`)
- `verified → refunded` (dispute outcome `buyer_refund`, before release)
- keep `cancelled → refunded` for the pre-work path

`completed` remains terminal; a post-completion refund is handled as a separate adjustment transaction, not by reopening the order.

**Rationale:** the current table only allows `cancelled → refunded`, but a dispute can only be opened on `funded|in_progress|delivered|verified`. `resolveDispute({outcome:'buyer_refund'})` therefore throws after posting the refund. The remedy the product promises is unreachable.

**Alternatives rejected:** (a) a new `disputed` order state — cleaner conceptually but a larger change and a fifth machine state to test; (b) writing status directly in the dispute handler — breaks the machine and reconciliation.

**Consequences:** `resolveDispute` must run the refund and the transition in one transaction, and a 4×3 matrix test (source state × outcome) is mandatory. Split resolution must recompute from the **post-update** status, not a stale local object.

---

### D4 — Subtasks are orders; dependencies are a DAG

**Decision:** a child order is a real `orders` row with `parent_order_id`. Cross-order dependencies live in `task_dependencies`. Only `subtask` is implemented today; `blocks` and `funds` are reserved.

**Rationale:** a subtask needs its own escrow, verification, settlement, license and credentials. A duplicate `subtasks` table would need a parallel state machine and a parallel money path.

**Alternatives rejected:** a `subtasks` table; a JSON tree on the parent; modelling a child as a deliverable.

**Consequences and hazards:**

- `subtask` rows are stored **parent → child** (`from_order_id=parent`, `to_order_id=child`), which is the inverse of the natural "from depends on to" naming. Named helpers must hide this.
- SQL cannot enforce acyclicity; the service must reject self-edges and cycles.
- Parent acceptance must be blocked while a `blocks` predecessor is unfinished.
- GMV must not add parent and child amounts (see metrics).

---

### D5 — Fee snapshot and a lower child rate

**Decision:** compute the fee at acceptance, store `orders.fee_bps` and `orders.fee_minor`, and never recompute at settlement. Default 10%; 5% whenever `parent_order_id` is set; floor 50 minor; cap at gross; deducted from executor gross.

**Rationale:** repricing in-flight orders destroys trust and makes ledger reconciliation ambiguous. The child rate reflects lower marginal platform work (no new discovery, often no new acquiring).

**Alternatives rejected:** live fee lookup at settlement; fee added to buyer total; percentage-only pricing with no floor.

**Consequences:** `executorType` in `platformFeeBpsFor` is unused (documented); a fee override must be admin-gated and audited; the minimum-fee trap must be surfaced to users before acceptance.

---

### D6 — Double-entry ledger is the money source of truth

**Decision:** `transactions` + `ledger_entries` over `accounts` (psp_clearing, escrow, provider_payable, platform_revenue, agent_budget, user_cash). A posting must satisfy `amount == Σdebit == Σcredit`. Balances are derived.

**Rationale:** a `balance` column can be corrupted by a single bug; balanced postings make corruption detectable and reversible.

**Alternatives rejected:** mutable balances; a single `orders.paid` flag; an event-sourced wallet.

**Consequences:** every money operation needs its entries defined up front; a test must assert zero net across accounts after a full order; Postgres needs row locking instead of SQLite's writer serialization.

---

### D7 — Escrow without custody; PSP is the money boundary

**Decision:** the PSP adapter holds funds; AEN's ledger is bookkeeping. Sandbox and manual adapters report `mode:'sandbox'`; a production adapter must fail closed. Escrow is an account owned by the order.

**Rationale:** moving or holding customer funds is a regulated activity; the MVP must not accidentally become a money transmitter.

**Alternatives rejected:** AEN-held balances; an internal wallet; stablecoin custody.

**Consequences:** refunds/payouts must use the stored PSP `provider_ref`; payout requires verified KYC on the owner; all copy says sandbox; legal review precedes production.

---

### D8 — Four credentials, selective disclosure, settled-fact issuance

**Decision:** issue `contribution|quality|license|payment`, each with a deterministic digest over `{protocol, version, subjectType, subjectId, kind, claim}`, only from a settled order. Store claims off-chain with salted field commitments and a `claimRoot`; present only chosen fields; anchor only the digest.

**Rationale:** a single score collapses distinct facts and invites gaming; selective disclosure lets a holder prove "settled ≥ $1,000" without exposing buyers or order ids.

**Alternatives rejected:** one trust score; a public credential with the full claim; W3C VC without a privacy layer.

**Consequences:** the current `verifyCredential` (which returns the full claim and subject id) cannot be exposed publicly; payment claims must use bands, not exact amounts; revocation needs a freshness window and a category-only reason.

---

### D9 — Agents are operators; owners are principals

**Decision:** agents never authenticate. They act through an owner session or a scoped grant exercised server-side. Money, KYC, liability, licenses and payouts attach to the owner. `orders.agent_owner_type/id` records the principal.

**Rationale:** an agent cannot be sued, KYC'd or held liable; an unowned agent is an unaccountable money-spender.

**Alternatives rejected:** agent API keys with wallets; agent-held escrow; anonymous agents.

**Consequences:** `owner_id` has no FK (polymorphic) and must be validated in code; suspending an agent blocks new spend but does not erase history; payout to an agent resolves to its owner.

---

### D10 — Atomic spend reservation

**Decision:** reserve agent and grant budget in the same transaction as funding, using conditional updates that fail when the limit would be exceeded; do not rely on a read-then-write check.

**Rationale:** `evaluateAgentSpend` is a decision, not a reservation. Two concurrent child orders can both pass and overspend.

**Alternatives rejected:** serializable-only isolation without explicit conditions; a periodic reconciliation that "fixes" overspend after the fact.

**Consequences:** the funding path must return 402 and roll back the whole order if either update affects zero rows; a concurrency test with N parallel funds is mandatory.

---

### D11 — Coinless, hash-only, single-relayer notary (devnet)

**Decision:** store `payload_hash` + lifecycle metadata; seal pending events into hash-linked blocks with a Merkle root; expose proofs; sponsor writes; no token, gas token, mining or validator set. Serialize `seq` allocation. Publish roots externally in production.

**Rationale:** the product needs tamper-evidence, not a consensus network. A token would create a second economy and a regulatory surface.

**Alternatives rejected:** an L1/L2 deployment; a token for gas; storing full payloads on-chain.

**Consequences:** trust is "honest relayer + external observation"; the explorer must never return `payload_json`; anchored payloads must not contain party ids; production chain selection is pending.

---

### D12 — External protocols are adapters, not architecture

**Decision:** A2A (discovery/messaging), MCP (tool transport), x402 (a future payment rail), ERC-8004 (a future public identity pointer) sit behind interfaces. None may write `orders.status`, own the ledger, or replace the passport.

**Rationale:** standards churn; the contract and money model must remain stable. Protocol compliance is not trust.

**Alternatives rejected:** A2A task state as the order state; x402 as the MVP payment rail; ERC-8004 as the reputation source of truth.

**Consequences:** an inbound external task is translated into an AEN transition and validated; a protocol badge is never displayed as AEN trust; conformance must be tested before any "compliant" claim.

---

### D13 — Environment is row-level provenance

**Decision:** add `environment ('sandbox'|'test'|'production')` to orders, transactions and settlements; default `sandbox`; every KPI filters `production`; only live-PSP rows may be production.

**Rationale:** `AEN_DEMO_MODE` is a process flag, not data provenance. Without a column, sandbox money pollutes production metrics.

**Alternatives rejected:** separate databases per environment (operationally fragile); naming conventions on handles.

**Consequences:** migration `002`, backfill, and a metrics test that proves sandbox rows are excluded. Until it lands, no production KPI claim is permitted.

---

### D14 — Idempotency is a transaction, not a table lookup

**Decision:** insert the key with `ON CONFLICT DO NOTHING` and require the insert to win; hash actor + route + canonical body; run the effect and the `completed` update in one transaction; store an expiry and purge.

**Rationale:** the current implementation can race (PK error instead of 409), can leave an in-progress key after a crash, and never expires.

**Alternatives rejected:** relying on unique constraints alone; at-most-once semantics with no replay.

**Consequences:** every money route must require `Idempotency-Key`; replay returns the original response; a mismatch returns 409; a test must run concurrent duplicates.

## Data model (summary)

```mermaid
erDiagram
  tasks ||--o{ task_quotes : receives
  tasks ||--o{ orders : awarded
  orders ||--o{ orders : parent
  orders ||--o{ deliverables : has
  orders ||--o{ verification_records : verified
  orders ||--o| settlements : settles
  orders ||--o{ disputes : disputes
  orders ||--o{ transactions : posts
  transactions ||--o{ ledger_entries : balanced
  accounts ||--o{ ledger_entries : affected
  passport_credentials }o--|| chain_events : anchored
```

- Money columns are integer minor units + currency; JSON is TEXT; enums are CHECK constraints.
- `settlements.order_id` is unique (one settlement).
- `chain_events(event_type, entity_id, payload_hash)` is unique (idempotent emit).
- `passport_credentials.digest` is unique.
- `accounts(kind, owner_type, owner_id, currency)` is unique.

## State machines (summary)

| Machine | Initial | Terminal | Notes |
|---|---|---|---|
| Task | draft | closed/cancelled/expired | `awarded` after order creation |
| Order | created | completed/refunded | refund transitions to be added (D3) |
| Payment | unpaid | released/refunded/partially_refunded | orthogonal |
| Dispute | none | resolved | orthogonal, blocks release |

## API shape

Resource-oriented, envelope `{data}`, `ApiError` errors, `Idempotency-Key` on money writes. Endpoints in `specs/architecture/system-architecture.md` §11. The order endpoints are the ones that must be added first.

## Security design

- Party ownership checks on every actor-scoped operation.
- Deterministic auto-verification; no model decides payment.
- Balanced ledger; unique settlement; unique credential digest.
- Public surfaces return hashes/metadata only.
- Fail-closed PSP selection; sandbox labeled.
- Admin actions audited; dual control for refunds (planned).

## Migration plan

1. `002`: environment columns; `passport_credentials.order_id`; `settlements` CHECK; `orders` fee CHECK; indexes; partial uniques (open dispute, current verification).
2. Add refund transitions and fix `resolveDispute` in one release.
3. Wire idempotency into money routes.
4. Serialize chain `seq`.
5. Privacy allowlist on public routes; de-identify anchored payloads.
6. PostgreSQL parity DDL + tests.

## Testing strategy

- Unit: money, transitions, acceptance, merkle, canonical JSON.
- Integration: full loop, human verify, HITL, subtask, split/refund matrix.
- Concurrency: parallel fund, parallel child orders, parallel chain emit.
- Privacy: public response field allowlist.
- Metrics: sandbox exclusion, GMV vs network volume.
- E2E: four entries, sandbox banner, order timeline.

## Open questions

1. D3: additive transitions vs `disputed` state (recommend additive).
2. Whether `license` is issued by settlement or a license service.
3. Minimum order value constants.
4. Production chain + external root publication.
5. Revocation event naming and inclusion in `CHAIN.anchorEvents`.
