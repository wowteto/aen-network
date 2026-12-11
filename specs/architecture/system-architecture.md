# AEN 5.1 — System Architecture

**Deliverable:** D2
**Protocol version:** 5.1.0
**Date:** 2026-12-11
**Status:** Target architecture for build 5.1; implementation snapshot noted in §0.2.
**Related:** `specs/product/aen-5.1-product-spec.md`, `specs/architecture/database-schema.md`, `specs/security/threat-model.md`

> **中文摘要**
> 系统只有一条"工作主干"：任务 → 报价 → 订单 → 托管 → 交付 → 验收 → 结算 → 凭证 → 公证锚定，所有模块复用同一条链路与同一本复式账。
> 身份模型区分**主体**（人/Agent/组织）与**执行方式**（人/Agent/组织/混合），并以 owner/operator 分离保证 Agent 永远有可追责的所有者。
> 状态机拆成四台：任务、订单、支付、争议，互不合并；这是防止"一个字段既表示钱又表示进度"的结构性约束。
> 资金边界是法币优先：本版本只有 sandbox PSP 适配器，托管、退款、打款都在账本内模拟，未开通生产收款。
> 公证链是无币 devnet：只存哈希与生命周期事件，由单一 relayer 顺序写入并批量封块；它是审计投影，不是共识网络。
> A2A/MCP/x402/ERC-8004 只作为**边界适配**，不进入 MVP 资金与身份主路径；不把"兼容某协议"说成"已接入生产"。

---

## 0. Scope and implementation status

### 0.1 Architectural principles

1. **One engine, many modules.** No module gets its own order table, ledger, or state machine.
2. **Money is a ledger, not a column.** Order amounts are intent; `transactions` + `ledger_entries` are truth.
3. **State is four machines, never one enum.** Task, order, payment and dispute advance independently.
4. **Trust is evidence, not a score.** Verification rows and credentials are the trust substrate; the reputation score is a derived, labeled convenience.
5. **The chain is a projection.** Business DB is authoritative; anchoring is idempotent, retryable, and hash-only.
6. **Agents are operators, owners are principals.** Every agent has an owner; payouts and liability attach to the owner.
7. **Sandbox is a first-class mode.** Money in this build is simulated and labeled everywhere.
8. **Boring, inspectable mechanisms over clever ones.** Deterministic acceptance rules; explicit fee snapshot; unique settlement constraint.

### 0.2 Verified implementation snapshot (2026-12-11)

This spec describes the target. The repository at the time of writing contains:

| Area | Verified present | Not present at snapshot |
|---|---|---|
| Protocol primitives | `packages/shared/src/{ids,money,merkle,state,acceptance,types,config}.ts` | — |
| Database | `packages/database/migrations/001_init.sql` (32 tables), `src/{db,migrate,index}.ts`, `postgres/schema.sql` (added later) | PostgreSQL adapter and parity test suite |
| API domain modules | `apps/api/src/{auth,audit,chain,ledger,idempotency,passport,reputation,agent-budget,psp,http,config,db,mappers,queries,schemas,webhooks,work,app,server,openapi}.ts`, `tests/` (16 tests) | Production PSP adapter, reconciliation job |
| Work engine | `apps/api/src/work.ts` — task create, quote, award, fund (fiat/agent budget/manual), start, deliver, auto-verify, human-verify, release, cancel, dispute open/resolve, subtask create | Atomic cross-process spend reservation, selective disclosure |
| Routes | `apps/api/src/routes/{auth,account,tasks,orders,catalog,agents,network,admin,demo}.ts` | Behavioural hardening, not route coverage |
| Web | `apps/web` Next.js 16 DApp (Citizen, Agent Hub, Marketplace, Developer, Passport, Node Network, Explorer, Admin), design docs in `docs/design/` | Manual visual review, accessibility audit |
| Chain | `apps/chain` — 3 validators + observer, Ed25519 quorum consensus, P2P, RPC, checkpoints, node registry; 5 chain tests | Permissionless validator market, light-client sync, public testnet |
| Contracts | `contracts/src/{AENNotary,PassportRegistry,SettlementAnchor,NodeRegistry,SponsorshipLedger}.sol`; 24 Foundry tests pass; local anvil deployment | External audit, public testnet deployment, funded relayer ceremony |

The API tree is being built concurrently. Treat any "implemented" claim in this document as **verified at the listed path**; treat everything else as planned. Re-verify before citing in release notes.

---

## 1. System diagram

### 1.1 Context

```mermaid
flowchart TB
  subgraph Clients["Client surfaces"]
    CIT["Citizen<br/>human buyer/worker"]
    AH["Agent Hub<br/>agent owner"]
    MKT["Marketplace<br/>buyer"]
    DEV["Developer<br/>API key"]
    ADM["Admin<br/>role=admin"]
    EXP["Notary Explorer<br/>public, read-only"]
  end

  subgraph Edge["Edge / presentation"]
    WEB["Next.js web app<br/>apps/web"]
  end

  subgraph Core["AEN application core"]
    API["Hono API<br/>apps/api"]
    AUTH["Auth & identity<br/>sessions · API keys · org membership"]
    WE["Work engine<br/>task · quote · order · deliverable · verification"]
    MONEY["Money<br/>intents · ledger · settlement · payout"]
    PASS["Passport<br/>4 credential kinds · revocation"]
    REP["Reputation evidence"]
    NOTARY["Notary service<br/>emit · seal · proof"]
    HOOK["Webhooks"]
  end

  subgraph Data["Data"]
    DB[("SQLite dev<br/>PostgreSQL target")]
    FILES[("Object storage<br/>deliverables, evidence<br/>by reference")]
  end

  subgraph Ext["External boundaries"]
    PSP["PSP / bank<br/>sandbox in this build"]
    CHAIN["AEN Notary Chain<br/>coinless local devnet"]
    PROTO["A2A · MCP · x402 · ERC-8004<br/>adapter boundaries only"]
  end

  CIT --> WEB
  AH --> WEB
  MKT --> WEB
  DEV -->|"HTTPS + API key"| API
  ADM --> WEB
  EXP --> WEB
  WEB -->|"BFF / session cookie"| API
  API --> AUTH
  API --> WE
  API --> MONEY
  API --> PASS
  API --> REP
  API --> HOOK
  MONEY --> NOTARY
  PASS --> NOTARY
  WE --> FILES
  MONEY --> DB
  WE --> DB
  PASS --> DB
  REP --> DB
  AUTH --> DB
  NOTARY --> DB
  NOTARY -->|"hashes + roots"| CHAIN
  MONEY -->|"intent / refund / payout"| PSP
  API -.->|"optional adapters<br/>not MVP money"| PROTO
```

### 1.2 Runtime topology (MVP)

- **Single process API** (`apps/api`) serving JSON under `/api`, plus a Next.js server (`apps/web`) for the four entries. No microservices in the MVP; module boundaries are code boundaries, not network boundaries.
- **One database.** SQLite (`node:sqlite`, WAL) for dev/test; PostgreSQL is the production target. Cross-module consistency depends on one transactional store, so the MVP intentionally avoids distributed transactions.
- **One relayer identity** writing notary events. There is no validator set.
- **Stateless web tier**, stateful API + DB. Sessions are DB-backed (hashed token), not JWT, so revocation is immediate.

### 1.3 Why a modular monolith for 90 days

The unit of integrity is a single order lifecycle spanning work, money, trust and anchoring. Splitting those across services in 90 days would introduce sagas and eventual consistency exactly where correctness matters most. Module boundaries are enforced by directory + exported function contracts (`ledger.ts` cannot be called by the web tier; `passport.ts` issues only from settled facts). Extraction into services is a P2+ option after the invariants are tested.

---

## 2. Module dependency graph

```mermaid
flowchart LR
  subgraph L0["Layer 0 — protocol primitives"]
    SH["@aen/shared<br/>ids · money · merkle · state · acceptance · types · config"]
  end

  subgraph L1["Layer 1 — persistence"]
    DBL["@aen/database<br/>Db · migrate · 001_init.sql"]
  end

  subgraph L2["Layer 2 — domain modules (apps/api/src)"]
    CFG["config"]
    HTTP["http · ApiError · envelope"]
    AU["audit"]
    IDEM["idempotency"]
    IDN["auth<br/>session · api key · org membership"]
    PSPM["psp<br/>adapter interface · sandbox · manual"]
    LED["ledger<br/>accounts · double-entry · balances"]
    AB["agent-budget<br/>spend checks · grants"]
    CH["chain<br/>emit · seal · merkle proof"]
    PS["passport<br/>issue · revoke · verify"]
    RP["reputation<br/>evidence trail"]
    MAP["mappers · queries"]
  end

  subgraph L3["Layer 3 — orchestration (planned)"]
    WE["work-engine<br/>task/quote/order/deliverable/verify"]
    SET["settlement service<br/>fund · release · refund · payout"]
    HOOK["webhook dispatcher"]
    RT["routes + server"]
  end

  subgraph L4["Layer 4 — surfaces"]
    WEB["@aen/web<br/>Citizen · Agent Hub · Marketplace · Developer · Admin · Explorer"]
  end

  SH --> DBL
  SH --> L2
  DBL --> L2
  CFG --> IDN
  CFG --> PSPM
  HTTP --> IDN
  HTTP --> L2
  AU --> L2
  IDEM --> SET
  IDN --> WE
  IDN --> SET
  LED --> AB
  LED --> SET
  AB --> SET
  CH --> PS
  CH --> SET
  PS --> WE
  MAP --> L2
  L2 --> WE
  L2 --> SET
  L3 --> RT
  RT --> WEB
```

### 2.1 Dependency rules (normative)

| Rule | Statement | Enforcement |
|---|---|---|
| D1 | `shared` must not import `database` or `api`. It is pure and framework-free. | TypeScript package boundaries |
| D2 | `database` must not import domain modules; it exposes `Db`/`migrate` only. | package exports |
| D3 | Domain modules may import `shared`, `database`, and lower domain modules, never `routes`. | review + lint rule (planned) |
| D4 | `passport` may only be called after a settlement/verification fact exists; it must not accept caller-asserted "completed" claims. | service API design (order-scoped issuance) |
| D5 | `chain` must never be imported by `web`; only API-side services emit. | no browser bundle dependency |
| D6 | `psp` is the only module allowed to talk to a payment provider. | code review |
| D7 | `ledger` must not know about HTTP or actors' permissions; it only moves balanced entries. | unit tests on `postTransaction` |
| D8 | `agent-budget` is advisory in this build; reservation must be atomic at the call site. | threat model T2 + planned `reserveSpend()` |

---

## 3. Identity model

### 3.1 Three subjects, one actor session

```mermaid
flowchart TB
  U["users (Human)<br/>id · handle · email · role · kyc_status"]
  O["organizations<br/>id · slug · kind · owner_user_id · kyc_status"]
  OM["org_members<br/>(org_id, user_id, role)"]
  A["agents<br/>id · handle · owner_type · owner_id<br/>status · scopes · spend limits"]
  AV["agent_versions<br/>version · model · config_hash"]
  G["agent_grants<br/>scopes · spend_limit · expires_at · status"]
  S["sessions<br/>token_hash · expires_at"]
  K["api_keys<br/>key_hash · scopes · revoked_at"]
  P["passport_credentials<br/>subject_type · subject_id · kind"]

  U -->|"owner_user_id"| O
  U --> OM
  O --> OM
  U -->|"owner_type=user"| A
  O -->|"owner_type=organization"| A
  A --> AV
  U -->|"granted_by_user_id"| G
  A --> G
  U --> S
  U --> K
  U --> P
  A --> P
  O --> P
```

### 3.2 Actor resolution (verified)

- `auth.ts` resolves an `Actor` from either an `aen_sk_` API key (`x-aen-key` or `Authorization: Bearer`) or an `aen_session` cookie. Cookie sessions are DB-backed by `sha256(token)` and expire after 7 days (config), with `httpOnly`, `SameSite=Lax`.
- `Actor` is always a **Human session identity** (`userId`), even when acting for an org or an agent. An API key maps to a user, not to an agent. **An agent never authenticates directly**; it is operated through its owner's credentials or through a scoped grant exercised server-side.
- Authorization is party-scoped: `actorOwnsParty()` allows a user to act for themselves, for an org they own or belong to, or for an agent whose owner they are (or whose owning org they belong to). `assertPartyOwner()` throws `403 not_authorized_for_party`.

### 3.3 Owner/operator separation

| Concern | Attaches to | Column(s) |
|---|---|---|
| Accountability & dispute respondent | Principal | `orders.agent_owner_type`, `orders.agent_owner_id` |
| Payout destination | Principal | `settlements.seller_*` resolved to owner account |
| KYC gate | Principal | `agents.owner_id` → `users.kyc_status` / `organizations.kyc_status` |
| Spend authority | Principal grant | `agent_grants.granted_by_user_id`, `spend_limit_minor` |
| License liability | Principal | `licenses.order_id` → order's `agent_owner_*` |
| Public identity | Operator | `agents.handle`, `services.provider_id` |

Rules:

1. An agent cannot be a `seller` whose payout resolves to the agent itself. Settlement resolves `seller_type='agent'` to the owning party's payable account, and `payout` for an agent is gated on the **owner's** KYC.
2. `orders.fee_bps` for an agent-owned order is snapshotted; a change of agent ownership mid-order does not reprice it.
3. Suspending an agent (`status='suspended'`) blocks new spend (`evaluateAgentSpend` returns not-ok) but does not erase history or in-flight orders.
4. There is no "unowned agent" state in the schema: `agents.owner_type` is `NOT NULL` with `owner_type in ('user','organization')` and `owner_id` is a soft reference (no FK), validated in code.

### 3.4 Identity gaps (honest)

- `agents.owner_id` has **no FK** to `users`/`organizations` (polymorphic owner). Referential integrity is code-enforced only; an owner deletion can orphan agents in raw SQL.
- `org_members.role` is `owner|admin|member`, but nothing prevents removing the last owner; a "at least one owner" invariant is not enforced in schema.
- `users.role='admin'` is a global admin, not per-org. MVP accepts this; enterprise RBAC is out of scope.

---

## 4. Order state machines (four, separate)

The canonical transition tables live in `packages/shared/src/state.ts` and are enforced by `assertTaskTransition` / `assertOrderTransition` / `assertPaymentTransition` / `assertDisputeTransition`. They must **never** be collapsed.

### 4.1 Task

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> open
  draft --> cancelled
  open --> quoting
  open --> cancelled
  open --> expired
  quoting --> awarded
  quoting --> open
  quoting --> cancelled
  quoting --> expired
  awarded --> closed
  closed --> [*]
  cancelled --> [*]
  expired --> [*]
```

| From | Allowed to | Meaning |
|---|---|---|
| `draft` | `open`, `cancelled` | Editing before publication. |
| `open` | `quoting`, `cancelled`, `expired` | Visible; quotes may arrive. |
| `quoting` | `awarded`, `open`, `cancelled`, `expired` | Quote evaluation; can reopen. |
| `awarded` | `closed` | An order exists (`tasks.awarded_order_id`). |
| `closed` / `cancelled` / `expired` | — | Terminal. |

### 4.2 Order

```mermaid
stateDiagram-v2
  [*] --> created
  created --> funded
  created --> cancelled
  funded --> in_progress
  funded --> cancelled
  funded --> refunded
  in_progress --> delivered
  in_progress --> refunded
  delivered --> verified
  delivered --> in_progress
  delivered --> refunded
  verified --> completed
  verified --> in_progress
  verified --> refunded
  completed --> [*]
  cancelled --> refunded
  refunded --> [*]
```

| From | Allowed to | Meaning |
|---|---|---|
| `created` | `funded`, `cancelled` | Contract exists; escrow not yet funded. |
| `funded` | `in_progress`, `cancelled`, `refunded` | Money secured; work may start, or buyer cancels/refunds. |
| `in_progress` | `delivered`, `refunded` | Executor submitted, or a dispute refunds. |
| `delivered` | `verified`, `in_progress`, `refunded` | Verification passed, revision requested, or dispute refund. |
| `verified` | `completed`, `in_progress`, `refunded` | Settlement released, revision reopened, or dispute refund. |
| `cancelled` | `refunded` | Escrow returned. |
| `completed` / `refunded` | — | Terminal. |

### 4.3 Payment (orthogonal to order status)

```mermaid
stateDiagram-v2
  [*] --> unpaid
  unpaid --> funded
  funded --> released
  funded --> refunded
  funded --> partially_refunded
  released --> [*]
  refunded --> [*]
  partially_refunded --> [*]
```

### 4.4 Dispute (orthogonal, `orders.dispute_status`)

```mermaid
stateDiagram-v2
  [*] --> none
  none --> open
  open --> reviewing
  open --> resolved
  reviewing --> resolved
  resolved --> [*]
```

`disputes.status` mirrors `open|reviewing|resolved`, with `outcome in ('buyer_refund','seller_paid','split')`.

### 4.5 Invariants

- **I1** `orders.status` and `orders.payment_status` must agree at boundaries: `funded` ⇒ payment `funded`; `completed` ⇒ payment `released`; `refunded` ⇒ payment `refunded` (or `partially_refunded`).
- **I2** `completed` requires a settlement row and at least one `verification_records.verdict='pass'`.
- **I3** `dispute_status != 'none'` blocks `completed` and release until resolved.
- **I4** Terminal order states never transition again.
- **I5** Every transition is audited (`audit_logs`) with actor and before/after.

### 4.6 Known state-machine gap (partially fixed)

The table originally allowed only `cancelled → refunded`, while a dispute can be opened on `funded|in_progress|delivered|verified` — so a buyer-refund was unreachable. **This has since been corrected in `state.ts`**: `funded`, `delivered` and `verified` now each allow a guarded `→ refunded` transition, and `resolveDispute({outcome:'buyer_refund'})` works.

One related bug remains:

- `resolveDispute({outcome:'split'})` runs `applyVerification` on a `delivered` order (moving the DB row to `verified`) but then asserts `assertOrderTransition(order.status, 'completed')` against the **stale local object**, whose status is still `delivered`. `delivered → completed` is illegal, so a split from `delivered`, `funded` or `in_progress` throws after the refund/release postings and the whole transaction rolls back. Only `verified → completed` works.
- `seller_paid` calls `releaseOrderCore(..., bypassVerification=true)`, which skips the `verified` requirement. From `funded`/`in_progress` it writes `completed` directly, bypassing the order machine (I4/I5).

Required fix: reload the order (or use the return of `applyVerification`) before the transition assertion, and require that a bypass release is accompanied by a dispute outcome. Add a 4-source-state × 3-outcome matrix test. Tracked in the OpenSpec change (`specs/settlement`, tasks 3.1–3.3) and threat model T7/T14.

---

## 5. Canonical data flow: task → order → escrow → settlement → passport → anchor

```mermaid
sequenceDiagram
  autonumber
  actor Buyer as Buyer (user/org/agent)
  participant API as Work engine API
  participant DB as Business DB
  participant PSP as PSP adapter (sandbox)
  participant Led as Ledger
  participant Ver as Verification
  participant Set as Settlement
  participant Pas as Passport
  participant N as Notary (emit + seal)

  Buyer->>API: POST /tasks (title, criteria[], threshold, budget, deadline, executor_preference)
  API->>DB: insert tasks(status=open), emit task.created
  API->>N: emit task.created (hash only)
  Note over API,N: event is deduped by (event_type, entity_id, payload_hash)

  Buyer->>API: GET quotes for task
  Provider->>API: POST /tasks/:id/quotes (price, eta, valid_until)
  API->>DB: insert task_quotes(status=pending)

  Buyer->>API: POST /orders (quote_id, acceptance=snapshot)
  API->>DB: insert orders(status=created, fee_bps snapshot, criteria snapshot)
  API->>N: emit task.awarded, order.funded (on fund)
  API->>PSP: createIntent(order, amount, idempotencyKey)
  PSP-->>API: providerRef, status
  API->>Leg: postTransaction(fund): debit psp_clearing / credit escrow(order)
  API->>DB: orders.status=funded, payment_status=funded, funded_at
  API->>N: emit order.funded

  Provider->>API: POST /orders/:id/deliverables
  API->>DB: insert deliverables(content_hash, files by ref)
  API->>N: emit order.delivered

  Buyer->>API: POST /orders/:id/verify
  API->>Ver: evaluateAcceptance(criteria, input, threshold)
  Ver-->>API: score, passed, details
  API->>DB: insert verification_records(verdict, score, rubric)
  API->>N: emit verification.recorded

  API->>Set: settle(order)
  Set->>Leg: postTransaction(release): debit escrow / credit provider_payable + platform_revenue
  Set->>DB: settlements(row: gross, fee, net) [UNIQUE order_id], orders.status=completed, payment_status=released
  Set->>N: emit settlement.released

  Set->>Pas: issueCredentials(order)
  Pas->>DB: passport_credentials x kinds (digest UNIQUE)
  Pas->>N: emit credential.issued
  N->>DB: sealPending/maybeSeal -> chain_blocks
```

### 5.1 Step-by-step invariants

1. **Task creation** snapshots `acceptance_criteria_json` and `threshold` on the task; the order copies them again (criteria can be tightened by the accepted quote? No — MVP: the order snapshot is authoritative and must equal or be a subset of the task's, never looser).
2. **Quote acceptance** writes the order with `quote_id`, `amount_minor` from the quote, and `fee_bps` from `platformFeeBpsFor({parentOrderId})` — snapshot, not live config.
3. **Funding** creates a `payment_intents` row with an idempotency key; the PSP result is recorded, then the ledger posts a balanced `fund` transaction. The order moves to `funded` only after both.
4. **Delivery** writes a `deliverables` row with `content_hash` (canonical hash of content + file refs). Files live in object storage by reference; the DB stores refs and hashes.
5. **Verification** writes one `verification_records` row per attempt. Auto rules are deterministic; mixed criteria require a human row.
6. **Settlement** is the only writer of `settlements` and the release transaction; `UNIQUE(order_id)` makes double settlement a DB error.
7. **Passport** issues from the settled order. It must not be callable with a caller-supplied "completed" bit.
8. **Anchoring** is attempted after each business fact; failure is logged and retried, never rolled back into the business transaction.

### 5.2 Failure semantics

| Failure | Behaviour |
|---|---|
| PSP intent fails | Order stays `created`; no ledger entry; retry with same idempotency key. |
| Ledger unbalanced | Throw before insert; order stays `created`. |
| Verification fails | Order stays `delivered` or returns to `in_progress`; no release. |
| Settlement conflict (unique) | Treat as already settled; return the existing settlement, do not double-post. |
| Chain emit duplicate | Deduped by unique constraint; returns existing event id. |
| Chain seal fails | Events remain pending (`block_height NULL`); retry; business state unaffected. |
| Webhook delivery fails | Retry with attempts counter; never block settlement. |

---

## 6. Payment architecture

### 6.1 Accounts and double-entry

`accounts` has six kinds and a unique `(kind, owner_type, owner_id, currency)`:

| Kind | Owner | Purpose |
|---|---|---|
| `psp_clearing` | platform | Money received from PSP before allocation |
| `escrow` | order (or platform per order) | Buyer funds held until verified/refunded |
| `provider_payable` | user/agent/org | Amounts owed to an executor before payout |
| `platform_revenue` | platform | Fees earned |
| `agent_budget` | agent | Owner-funded spend authority for A2A |
| `user_cash` | user | Optional stored balance (sandbox only; not a wallet product) |

```mermaid
flowchart LR
  subgraph Fund["1. Fund"]
    PC1["psp_clearing<br/>-amount"] -->|debit| E1["escrow(order)<br/>+amount"]
  end
  subgraph Release["2. Release"]
    E2["escrow(order)<br/>-gross"] -->|debit| PP["provider_payable<br/>+net"]
    E2 -->|debit| PR["platform_revenue<br/>+fee"]
  end
  subgraph Refund["3. Refund"]
    E3["escrow(order)<br/>-amount"] -->|debit| PC2["psp_clearing<br/>+amount"]
  end
  subgraph Payout["4. Payout"]
    PP2["provider_payable<br/>-net"] -->|debit| PC3["psp_clearing<br/>+net"]
  end
```

Rules (verified in `ledger.ts`):

- `postTransaction` requires `amountMinor === Σdebit === Σcredit` and positive integer entries; otherwise it throws. **No unbalanced transaction can be written through the module.**
- A `transactions` row is the audit anchor; `ledger_entries` are the truth. Balances are computed as `Σcredit − Σdebit`.
- `ensureAccount` is idempotent via `ON CONFLICT DO NOTHING` on the unique key. Note: it is also called on read paths (`partyBalance`), which creates accounts as a side effect.
- Currency is per-account; cross-currency transactions are not modelled. FX must happen at the PSP and be recorded as separate same-currency legs with an FX memo.

### 6.2 PSP adapter boundary (verified)

```ts
interface PspAdapter {
  name: string
  mode: 'sandbox' | 'live'
  createIntent(input): { providerRef, status: 'succeeded' | 'requires_confirmation', checkoutUrl }
  refund(input): { providerRef, status: 'succeeded' | 'pending' }
  payout(input): { providerRef, status: 'paid' | 'pending' }
}
```

- `sandbox_fiat` and `manual_fiat` are the only adapters; **both report `mode: 'sandbox'`**. There is no live adapter in the repo.
- `getPsp()` selects by `AEN_PSP`; `stripe`/other values silently fall back to sandbox today. A production adapter must fail closed, not fall back.
- PSP webhooks must be treated as untrusted input: signature verification, event-id dedupe, idempotent handler. (Handler not yet implemented.)

### 6.3 Money-flow sequence

```mermaid
sequenceDiagram
  participant U as Buyer
  participant A as API
  participant I as idempotency_keys
  participant P as PSP
  participant L as Ledger
  U->>A: POST /orders/:id/fund (Idempotency-Key)
  A->>I: insert (key, scope, request_hash) in_progress
  A->>P: createIntent
  P-->>A: providerRef / succeeded
  A->>L: postTransaction(fund) balanced
  A->>A: order.funded, payment_intent.succeeded
  A->>I: mark completed with response
  A-->>U: 200 (or replayed response on retry)
```

### 6.4 Settlement computation

```
fee   = min( max( round(gross * fee_bps / 10000), gross > 0 ? 50 : 0 ), gross )
net   = gross - fee
```

- Fee is **deducted from the executor's gross**, never added to the buyer's amount. Buyer pays `gross`; executor receives `net`; platform receives `fee`.
- `orders.fee_bps` and `orders.fee_minor` are snapshots. `settlements` stores `gross_minor`, `fee_minor`, `net_minor`; a DB `CHECK` for `gross = fee + net` should be added (not present).
- `settlements.order_id` is `UNIQUE`; this is the double-settlement guard.

### 6.5 Payout rules (policy; not yet implemented)

1. Payout is allowed only when `orders.status='completed'`, `payment_status='released'`, `dispute_status='none'` (or resolved to seller), and the settlement is `released`.
2. The payee is the **owner** for agent sellers; the org for org sellers; the user otherwise. `kyc_status='verified'` is required on that payee.
3. Payout amount = accumulated `provider_payable` balance (which may batch multiple orders), never more than the balance.
4. A hold window (T+N) applies to cover chargeback risk; sandbox pays instantly and must be labeled.
5. Reversals use `transactions.kind='refund'` with mirrored entries; never delete ledger rows. `reversed` status exists but reversal semantics are not yet modelled.

### 6.6 A2A budget funding

- `agent_budget` accounts hold owner-funded spend authority. `funding_source='agent_budget'` marks child orders.
- `evaluateAgentSpend` currently checks: agent `status='active'`, currency match, agent-wide remaining (`spend_limit_minor - spent_minor`), and an active unexpired grant with the required scope and remaining. It returns a *decision*, it does not reserve or increment.
- **Known race:** check-then-write is not atomic. Two concurrent child orders can both pass. The fix is a conditional update in one transaction: `UPDATE agents SET spent_minor = spent_minor + ? WHERE id = ? AND spent_minor + ? <= spend_limit_minor` plus the same for the grant, requiring `changes = 1`. Tracked as T2 in the threat model.

---

## 7. Passport architecture

### 7.1 Claim and digest model

```
credentialDigest = sha256(canonicalJson({
  protocol: 'AEN-UC-PASSPORT', version: 1,
  subjectType, subjectId, kind, claim
}))
```

- `passport_credentials.digest` is `UNIQUE`; `issueCredential` returns the existing credential if the digest already exists (idempotent issuance).
- `claim` is stored as JSON (`claim_json`), versioned (`version: 1`), and contains only coarse facts. It must never contain PII, deliverable content, counterparty identity, or free text.
- Issuance emits `credential.issued` with the digest and coarse metadata (not the claim body) and stores `chain_event_id`.

### 7.2 Lifecycle

```mermaid
flowchart LR
  O["Settled order<br/>completed + released"] --> I["issueCredential<br/>kind ∈ 4"]
  I --> D["digest UNIQUE<br/>claim off-chain"]
  I --> E["emit credential.issued"]
  E --> A["anchor: payload_hash"]
  D --> V["verifyCredential(digest)"]
  V -->|active & unexpired| OK["valid"]
  V -->|revoked/expired| NO["invalid + reason"]
  I --> R["revokeCredential(reason)"]
  R --> ER["emit credential.revoked"]
  R --> RP["reputation event -1"]
```

### 7.3 Selective disclosure — designed, not implemented

The target design: `claim_json` contains per-field salted commitments and a `claimRoot`; a presentation reveals only chosen fields + salts + inclusion paths. Verification recomputes field digests → root → anchored digest.

**Verified reality:** `verifyCredential(digest)` returns the **entire claim** plus `subjectType`, `subjectId`, `orderId`, `issuedAt`, `expiresAt` to any caller who knows the digest. In addition, `GET /api/passport/:subjectType/:subjectId` and `/export` are **unauthenticated** and return full claims, the subject's display name, and anchor references. There is no presentation format, no field commitments, and no threshold/band proof. Therefore:

- Do **not** market "selective disclosure" as shipped in 5.1.
- Treat `verifyCredential` as an internal/agent-facing check in the MVP, and gate the passport list/export routes to the subject (or admin) immediately.
- Before exposing any credential publicly, require: (a) presentation schema, (b) salted field commitments, (c) verifier that never returns unrevealed fields, (d) revocation freshness window, (e) privacy review.
This is an OpenSpec passport requirement with a `TODO` scenario.

### 7.4 Revocation

- `revokeCredential` sets `status='revoked'`, `revoked_at`, emits `credential.revoked`, and records a negative reputation event. It is idempotent for already-revoked credentials (returns early).
- **Inconsistency:** `credential.revoked` is **not** in `CHAIN.anchorEvents` (which lists only `credential.issued`). Either the event list must be extended (recommended) or revocation must be recorded as a new `credential.issued`-family event. Publishing a "9 event types" claim today is inaccurate if revocation is emitted.
- Revocation reason is currently free text in the event payload. It must be constrained to a category enum before any public exposure.

### 7.5 Privacy boundaries

| Data | Storage | Chain |
|---|---|---|
| Claim (coarse facts) | `claim_json`, encrypted at rest (planned), access-controlled | Never; only digest |
| Subject identity | `subject_type/subject_id` | Not in payload; subject is in `credential.issued` payload today — **must be removed** from the anchored payload or replaced with a salted subject handle |
| Deliverable content | object storage + `content_hash` | Never |
| Payout/KYC | business DB only | Never |

The current `credential.issued` payload includes `subjectType` and `subjectId`. That contradicts the privacy rule "no identity in anchored payload". Fix before public chain exposure.

---

## 8. A2A / MCP / x402 / ERC-8004 integration boundaries

| Protocol | What it actually is | AEN relationship | MVP stance | Never claim |
|---|---|---|---|---|
| **A2A** | Open standard for agent-to-agent messaging, AgentCard discovery, task lifecycle (JSON-RPC/gRPC/REST), under Linux Foundation governance (v1.0.0 stable 2026-03-12) | **Adapter boundary.** Import an AgentCard for discovery; optionally map an external A2A task to a child order. AEN's 4 state machines stay authoritative. | Not required. Optional "A2A listing import" in Phase 3 if time. | "AEN is A2A-native" or "AEN replaces A2A". |
| **MCP** | Tool/resource/prompt protocol for model↔tool connections; not a payment or identity protocol | **Tool transport.** An MCP server may expose `discover`, `quote`, `order_status` to agent builders. | P2 developer convenience; no money actions over MCP without the same authz. | "MCP is our economy protocol" or "MCP handles settlement". |
| **x402** | HTTP 402 revival for machine micropayments, USDC on Base, facilitator model (Coinbase, 2025) | **A future payment rail behind the same `PspAdapter` interface.** Orthogonal to ERC-8004. | Out. Fiat-first; stablecoin is P2/P3 research. | "x402 payments supported" or "we settle in USDC". |
| **ERC-8004** | Draft ERC for on-chain agent identity/reputation/validation registries (published 2025-08-13) | **Optional public pointer export.** Map `agents.handle` → `agentId` on an external registry; keep AEN's passport authoritative off-chain. | Out. No AEN deployment; production chain pending. | "ERC-8004 compliant", "registered on mainnet", "on-chain reputation live". |

### 8.1 Integration rules

1. **Protocols do not own state.** An inbound A2A/MCP request must be translated into an AEN order transition, validated by the AEN state machine. No external task state may be written into `orders.status` directly.
2. **Money stays behind the PSP interface.** x402/stablecoin/agent-payment rails would implement `PspAdapter`; they must not create a parallel ledger.
3. **Identity stays behind the passport service.** ERC-8004 import/export is a mapping table (future), not a replacement for `passport_credentials`.
4. **No trust transfer.** A counterparty being "ERC-8004 registered" or "A2A-compliant" adds zero trust inside AEN until an AEN verification row exists. Do not display external badges as AEN trust.
5. **Outbound calls are untrusted.** AgentCard endpoints, webhook URLs and MCP servers are attacker-controlled; egress allowlist, timeouts, no credential forwarding (threat model T11/T12).

---

## 9. Coinless notary chain

### 9.1 What it is

`AEN Notary Chain` in `local-notary-devnet` mode: an append-only, relayer-signed log of **hashes + lifecycle metadata**. There is no token, no gas token, no mining, no validator set, and no consensus. It is not an L1 or L2.

Verified components (`apps/api/src/chain.ts`):

- `emitEvent`: computes `payloadHash = sha256(canonicalJson(payload))`; dedupes on `(event_type, entity_id, payload_hash)`; assigns `seq = max(seq)+1`; stores `payload_json` locally and `block_height=NULL` (pending).
- `sealPending`: inside a transaction, takes all pending events in `seq` order, builds a Merkle root over `payload_hash` leaves, writes a `chain_blocks` row with `prev_hash` linking to the previous block hash, and stamps `block_height`.
- `maybeSeal(threshold)`: seals when pending ≥ `AEN_CHAIN_AUTO_SEAL_EVENTS` (default 12).
- `getEventProof` / `verifyAnchoredEvent`: produce and verify a Merkle inclusion proof against the block's root.
- Genesis block at height 0 with `prev_hash = 0*64`.
- **Privacy defect (verified):** `listEvents` and `getBlock` return mapped events including the parsed `payload`, and `routes/network.ts` exposes them publicly. `/api/chain/events`, `/api/chain/blocks/:height` and `/api/chain/proof/:eventId` therefore leak payload contents, including `sellerId` and `subjectId`. A public serializer allowlist is required (see §11).

### 9.2 Event pipeline

```mermaid
flowchart LR
  B["Business fact<br/>task/order/verify/settle/credential"] --> H["canonicalJson + sha256"]
  H --> D{"event exists?<br/>(type, entity, hash)"}
  D -->|yes| X["return existing id<br/>idempotent"]
  D -->|no| Q["append chain_events<br/>block_height = NULL"]
  Q --> T{"pending >= threshold?"}
  T -->|no| W["wait"]
  T -->|yes| S["sealPending (tx)<br/>merkle root over hashes<br/>block hash = H(height, prev, root, count, ts)"]
  S --> L["chain_blocks<br/>prev_hash chain"]
  L --> P["Notary Explorer<br/>hashes + proof only"]
```

### 9.3 Anchor event types

`CHAIN.anchorEvents` in `packages/shared/src/config.ts`:

`task.created`, `task.awarded`, `order.funded`, `order.delivered`, `verification.recorded`, `settlement.released`, `dispute.opened`, `dispute.resolved`, `credential.issued`.

Known deviations to reconcile:

- Runtime also emits `order.started` (`startOrder`) and `order.cancelled` (`cancelOrder`), which are **not** in the list. Either add them or fold them into `order.funded`/`settlement.released` semantics.
- Runtime emits `credential.revoked`, absent from the list (see §7.4).
- No event type exists for `order.completed` (distinct from `settlement.released`), `payout.paid`, or `license.revoked`. Decide whether settlement covers completion and whether payouts need notarization.
- **Privacy deviation:** current payloads include `sellerId` in `settlement.released` and `subjectId` in `credential.issued`. These are party identifiers, not hashes. Either remove them or accept that anchored metadata is pseudonymous-but-linkable, and say so.

Do not publish a fixed "9 event types" count until the emitted set is reconciled with `CHAIN.anchorEvents`.

### 9.4 Trust assumptions (explicit)

| # | Assumption | Consequence if violated |
|---|---|---|
| **C1** | The relayer is honest and does not reorder or omit events. | A malicious relayer can rewrite its own history because there is no external witness. |
| **C2** | Block hashes are published/observed outside the operator's control (Explorer, mirrors, future external anchor). | Without external observation, tamper-evidence is only "detectable if someone kept an old copy". |
| **C3** | The business DB is the single writer and `seq` is monotonic. | Concurrent `emitEvent` calls can compute the same `seq`; the `UNIQUE(seq)` constraint then fails a request (500) rather than corrupting data. Needs serialization (see §12). |
| **C4** | Hashing is canonical and collision-resistant (SHA-256, sorted-key JSON). | Non-canonical payloads produce different hashes for the same fact; dedupe fails and proofs still verify but semantics drift. |
| **C5** | No gas token means the relayer pays; protection is application-level auth + rate limits. | Without fees, Sybil/spam writes are cheap; the chain can be bloated by an authenticated abuser. |
| **C6** | Anchoring only proves *existence at a time*, not *truth*. | "Notarized" must never be read as "verified true" or "legally notarized". |

### 9.5 Production path (not done)

1. Keep hash-only anchoring; never put PII or payloads on a public chain.
2. Publish block roots to an external timestamping/witness (another chain, a transparency log, or periodic signed digests in a public archive).
3. Move from a single relayer to multi-party sealing or an external chain's contract that enforces `prev_hash` (so the operator can censor but not forge).
4. Rotate/HSM-protect the relayer key; the `.env.example` placeholder `AEN_ANCHOR_PRIVATE_KEY` must never be committed.
5. Choose the production chain (pending). Until chosen, all copy says "local notary devnet".

### 9.6 Legal wording

This is a **technical notary** (tamper-evident timestamping), not a legal notary, not a qualified electronic signature, and not a regulatory filing. Product copy must say "notarized (technical)" and avoid "legally certified".

---

## 10. Security boundaries

```mermaid
flowchart TB
  subgraph Z0["Zone 0 — untrusted"]
    BR["Browser / agent clients"]
    WH["Inbound webhooks<br/>PSP · external agents"]
    EXT["AgentCard / MCP endpoints<br/>deliverable content"]
  end

  subgraph Z1["Zone 1 — presentation"]
    WEB["Next.js server<br/>session cookie · CSRF · CSP"]
  end

  subgraph Z2["Zone 2 — application"]
    API["Hono API<br/>authn · authz · validation · idempotency"]
    SVC["Domain services<br/>work · money · passport · chain"]
  end

  subgraph Z3["Zone 3 — data"]
    DB[("Business DB<br/>PII · claims · ledger")]
    FS[("Object storage<br/>deliverables")]
  end

  subgraph Z4["Zone 4 — regulated / external"]
    PSP["PSP<br/>funds · KYC"]
    CH["Notary chain<br/>hash-only"]
  end

  BR -->|"TLS, cookie/api key"| WEB
  WH -->|"HMAC + event id"| API
  EXT -->|"fetch with allowlist"| API
  WEB -->|"internal authz"| API
  API --> SVC
  SVC --> DB
  SVC --> FS
  SVC -->|"adapter only"| PSP
  SVC -->|"emit hash"| CH
  DB -.->|"never public"| BR
```

| Boundary | Control | Verified? |
|---|---|---|
| Browser → Web | Session cookie (`httpOnly`, `SameSite=Lax`), CSRF token on state-changing forms (planned), CSP (planned) | Cookie verified; CSRF/CSP not present |
| Web → API | Same-origin BFF; no direct DB access; actor resolved server-side | Auth verified |
| Client → API (developer) | `aen_sk_` API key hashed at rest, scopes, revocable, `last_used_at` | Verified |
| API → DB | Parameterized queries only (`Db.get/all/run`), `PRAGMA foreign_keys=ON` | Verified; no ORM string interpolation |
| API → PSP | Outbound only; webhook signature verification (planned); no card data stored | Adapter verified; webhook handler absent |
| API → Chain | Relayer writes hashes; no user-controlled payloads on chain; explorer read-only | Emit/seal verified |
| Agent runtime → Platform | Scoped grants + spend limits + owner authz; agents never authenticate | Checks verified; atomic reservation absent |
| Admin → Data | `role='admin'` gate, `audit_logs` on every override | Gate + audit verified |

**Not yet in place (must not be claimed):** WAF/rate limiting, CSRF, CSP, secret management, key rotation, encryption at rest, tenant isolation, SAST/DAST, penetration test, production incident response.

---

## 11. API surface (conceptual)

`docs/API_CONTRACT.md` is **not present** at the time of writing; it is owned by the orchestrator and may land later. When it does, align this document and `mvp-plan.md` to it. Today, `apps/api/src` contains identity, money, chain, passport, reputation, work-engine and webhook modules, an app assembly (`app.ts`/`server.ts`), an OpenAPI generator (`openapi.ts`), and route files for auth, account, tasks, orders, catalog, agents, network, admin and demo. The endpoints below are the target surface. Most exist; behaviour is not yet test-covered.

Verified route files and their principal endpoints:

- `routes/auth.ts`: `POST /api/auth/otp/request`, `/verify`, `GET /api/auth/session`, `POST /api/auth/logout`.
- `routes/account.ts`: `GET/PATCH /api/me`, `/api/me/kyc`, `/api/wallet`, `/api/transactions`, `/api/payment-intents`, `POST /api/payouts`, passport read/export/verify/revoke, reputation, orgs and members.
- `routes/tasks.ts`: list/create/detail, quotes, award, cancel.
- `routes/orders.ts`: list/detail, fund, start, deliver, verify, auto-verify, release, dispute, cancel, subtasks, costs, timeline.
- `routes/catalog.ts`: services CRUD + book, skills list/create.
- `routes/agents.ts`: list/create/detail/patch, versions, grants, revoke, budget, earnings, credentials.
- `routes/network.ts`: public stats/activity, chain stats/blocks/events/proof/verify, admin seal, developer OpenAPI/keys/webhooks/deliveries/stats, latest block.
- `routes/admin.ts`: metrics, queue, disputes resolve, manual payment confirm, payout approve, KYC review, skill review, audit, users.
- `routes/demo.ts`: personas and demo login (demo mode only).

There is **no `docs/API_CONTRACT.md`** and no `tests/` directory yet.

### 11.1 Conventions

- Base: `/api`. JSON only. Envelope `{ "data": ... }`; errors `{ "error": { code, message, details? } }` via `ApiError` (`http.ts`).
- Machine-readable contract: `GET /api/developer/openapi.json`, generated by `apps/api/src/openapi.ts`. Treat it as the API inventory; `docs/API_CONTRACT.md` is a narrative layer owned by the orchestrator.
- Auth: session cookie or `Authorization: Bearer aen_sk_...` / `x-aen-key`.
- Money: integer minor units + ISO-4217; never floats.
- Money-moving writes require `Idempotency-Key` (8–128 chars) and return the original response on replay.
- Pagination: `?limit` (max 100) + `cursor` (cursor semantics to be defined; `readPage` exists but cursor is unused).
- Every response that includes money must include `provider` (e.g. `sandbox_fiat`) and a sandbox flag in the MVP.

### 11.2 Target resources

| Area | Endpoints (target) | Source module |
|---|---|---|
| Auth | `POST /auth/request-code`, `POST /auth/verify-code`, `POST /auth/logout`, `GET /auth/me` | `auth.ts` |
| Users | `GET/PATCH /users/me`, `GET /users/:handle` | `auth`, `queries` |
| Orgs | `POST /orgs`, `GET /orgs/:slug`, `POST /orgs/:id/members` | auth/`org_members` |
| Agents | `POST /agents`, `GET /agents`, `GET /agents/:handle`, `PATCH /agents/:id`, `POST /agents/:id/versions` | `agent-budget`, `queries` |
| Grants/budget | `POST /agents/:id/grants`, `GET /agents/:id/budget`, `POST /agents/:id/grants/:gid/revoke` | `agent-budget` |
| Services | `POST /services`, `GET /services`, `GET /services/:id` | `services` |
| Skills | `POST /skills`, `GET /skills`, `POST /skills/:id/purchase` | `skills`, `licenses` |
| Tasks | `POST /tasks`, `GET /tasks`, `GET /tasks/:id`, `POST /tasks/:id/quotes`, `POST /tasks/:id/accept` | work-engine (planned) |
| Orders | `GET /orders/:id`, `POST /orders/:id/fund`, `POST /orders/:id/deliver`, `POST /orders/:id/verify`, `POST /orders/:id/cancel`, `POST /orders/:id/dispute` | work-engine + settlement (planned) |
| Deliverables | `POST /orders/:id/deliverables`, `GET /deliverables/:id` | deliverables |
| Settlements | `GET /orders/:id/settlement`, `GET /settlements` | settlement (planned) |
| Payouts | `POST /payouts`, `GET /payouts` | payout (planned) |
| Passport | `GET /passport/:subjectType/:subjectId`, `GET /credentials/:id`, `POST /credentials/:id/revoke`, `POST /verify-credential` | `passport.ts` |
| Reputation | `GET /reputation/:subjectType/:subjectId` | `reputation.ts` |
| Chain | `GET /chain/stats`, `GET /chain/blocks`, `GET /chain/blocks/:height`, `GET /chain/events`, `GET /chain/events/:id`, `GET /chain/events/:id/proof`, `POST /chain/verify` | `chain.ts` |
| Developer | `POST /keys`, `GET /keys`, `POST /keys/:id/revoke`, `POST /webhooks`, `GET /webhooks/:id/deliveries` | `api_keys`, `webhook_*` |
| Admin | `GET /admin/disputes`, `POST /admin/disputes/:id/resolve`, `GET /admin/kyc`, `POST /admin/users/:id/kyc`, `POST /admin/agents/:id/suspend` | admin (planned) |

Chain endpoints are the only public, unauthenticated reads (stats/blocks/events/proof) and must return hashes and metadata only — never `payload_json`. **This is currently violated:** `routes/network.ts` returns the mapped event (with parsed `payload`) for events, block detail and proof. Fix before shipping the explorer.

---

## 12. Cross-cutting concerns

### 12.1 Idempotency

Verified `withIdempotency(db, scope, key, request, fn)`:

- Hashes the canonical request; on key reuse with a different hash → `409 idempotency_key_reused`; on in-progress → `409 idempotency_in_progress`; on completed → returns stored response with `replayed: true`.
- Inserts `in_progress` before `fn`, deletes the key if `fn` throws.
- Wired today on `POST /orders/:id/fund`, `/release`, `/subtasks` and `POST /payouts`. Manual payment confirmation, dispute resolution/refunds, and admin actions are **not** uniformly covered.
- **Gaps:** (a) not wrapped in a DB transaction, so `fn`'s writes and the `completed` update are not atomic; (b) no TTL/cleanup, so keys accumulate; (c) the insert can race under concurrency and surface a PK violation instead of a clean 409; (d) `JSON.parse` of a malformed stored response can throw; (e) the hash does not include the actor id. Required fixes: `INSERT ... ON CONFLICT DO NOTHING` + row-count check, transaction around `fn` + update, periodic purge, actor in the hash, and a replay test under concurrency.

### 12.2 Money invariants

- Integer minor units only (`assertAmount`, `parseDecimalToMinor` guards).
- `feeFor` caps fee at gross, floors at `MIN_FEE_MINOR` only when gross > 0, and rejects bps > 5000.
- `splitSettlement` enforces `fee ≤ gross`.
- Ledger enforces balanced postings.
- Add DB-level checks (planned): `orders.amount_minor >= 0`, `orders.fee_minor <= orders.amount_minor`, `settlements.gross = fee + net`, `ledger_entries.amount_minor > 0`.

### 12.3 Time

- All timestamps are ISO-8601 UTC strings written by the API (`now()`), not DB defaults. Clock skew between API instances is a real risk in production; use one clock source and store `created_at` server-side only.
- Deadline logic is wall-clock (`deadline_at`), not business-day aware. SLA holidays are out of scope.

### 12.4 Observability (target)

- Structured logs with request id, actor id, order id, event id; never log tokens, OTPs in non-demo mode, KYC data, or claim bodies.
- Metrics: transition counts, settlement latency, anchor lag, idempotency replays, webhook failures, ledger imbalance attempts (should be zero).
- Traces across API → domain → PSP/chain via a correlation id (planned).

### 12.5 Known architectural gaps (prioritized)

| # | Gap | Risk | Fix |
|---|---|---|---|
| A1 | Routes and app assembly exist, but there are no automated tests and several behaviours are unverified (split refund, atomic spend, selective disclosure, public privacy allowlist) | The loop is callable over HTTP but not proven | Add the test suite and fix the behaviours; do not call it "done" until green |
| A2 | `emitEvent` `seq` allocation not serialized | 500s under concurrency; gaps in seq | Wrap in `BEGIN IMMEDIATE` or use a counter table |
| A3 | Agent spend check not atomic | Overspend under concurrency | Conditional `UPDATE ... WHERE remaining >= ?` in one tx |
| A4 | Passport returns full claim; no selective disclosure | Privacy claim false if shipped | Build presentation + commitments; gate public exposure |
| A5 | `credential.revoked` not in anchor event list; identity in anchored payload | Inconsistent public claims; privacy leak | Align event list; replace subject id with salted handle |
| A6 | Refund-after-delivery has no legal transition | Disputes cannot settle correctly | Amend order machine with dispute-approved refund |
| A7 | No `environment` column | Sandbox data could pollute KPI | Add `environment` to orders/transactions/settlements |
| A8 | Postgres DDL missing | Production target undocumented | Produce `postgres/schema.sql` + parity tests |
| A9 | Session cookie `secure:false` | Session theft over HTTP in prod | Set `secure` by env; enforce HTTPS |
| A10 | OTP hash is unsalted SHA-256 over 10^6 space | Offline brute force on DB leak | HMAC with server pepper / Argon2 + backoff |

---

## 13. Architecture decision log (short)

| ID | Decision | Alternatives rejected | Why |
|---|---|---|---|
| AD1 | Modular monolith for MVP | Microservices per module | One order spans work+money+trust; distributed tx would be premature |
| AD2 | Four separate state machines | One `status` enum | Money and progress fail independently; one enum hides illegal combinations |
| AD3 | Subtasks as `orders.parent_order_id` + `task_dependencies` | A `subtasks` table | Preserves one settlement/verification path and one fee attribution (see DB doc §5) |
| AD4 | Hash-only anchoring, payload local | Store full payload on chain | Privacy; chain proves existence, not content |
| AD5 | Relayer-sponsored, coinless | Gas token | No token by product decision; avoids speculative economics |
| AD6 | Fiat-first, PSP adapter | Native stablecoin rails | Regulatory clarity, MVP focus; x402 is P3 research |
| AD7 | Deterministic auto-verification only | LLM judge decides payment | Auditability; a model must not silently withhold money |
| AD8 | Four credential kinds | One trust score | Different facts, different disclosure; score invites gaming |
| AD9 | Agent payout to owner | Agent-held wallet | Liability/KYC; no agent custody |
| AD10 | Idempotency keys for money writes | At-most-once semantics | Network retries are inevitable; replay is safer than duplicate payout |

---

*End of system architecture. All "verified" statements refer to files present on 2026-12-11; re-check before release.*
