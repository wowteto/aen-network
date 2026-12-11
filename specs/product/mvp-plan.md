# AEN 5.1 — 90-Day MVP Plan (Phase 0–3)

**Deliverable:** D5
**Window:** 90 days; Phase 0 (D0–10) → Phase 1 (D11–35) → Phase 2 (D36–60) → Phase 3 (D61–90)
**Money:** sandbox fiat only. No production PSP in this window.
**Date:** 2026-12-11
**Related:** `specs/product/aen-5.1-product-spec.md`, `specs/architecture/system-architecture.md`, `specs/economics/fee-model.md`

> **中文摘要**
> 90 天只做一件事：把"任务→报价→订单→托管→交付→验收→结算→凭证→公证"跑成可测试、可审计的闭环。
> Phase 0 打地基（协议原语、库表、认证、账本、幂等、链、支付适配器、设计系统）；Phase 1 跑通 H→H 与 H→A；Phase 2 加 A→H、人审与技能许可；Phase 3 做 A→A、依赖、公证浏览器与争议。
> 每条工作项都有依赖、复杂度、验收标准与测试要求，不写"完成即上线"的模糊话。
> 当前仓库已落地协议原语、库表、账本、链、工作引擎与部分路由；仍缺应用装配、订单路由、测试、Web UI 与争议退款修复。
> UI 在**设计方向/设计系统就绪前不得开工**，避免先写页面再返工。
> 本计划中的"已实现"均指 2026-12-11 仓库中可验证的文件；其余明确标注为 PARTIAL/PLANNED。

---

## 0. How to read this plan

### 0.1 Status labels

| Label | Meaning |
|---|---|
| **IMPLEMENTED** | Verified file/function exists in the repo and matches the described behaviour. Still needs tests. |
| **PARTIAL** | Core logic exists but a required piece is missing (route, atomicity, UI, edge case). |
| **PLANNED** | Not in the repo; must be built. |
| **BLOCKED** | Cannot start until a named dependency is done. |

### 0.2 Snapshot caveat (important)

`apps/api/src` was being written **concurrently while this plan was authored**. The mapping below was verified at 2026-12-11 against these files:

`auth, audit, chain, ledger, idempotency, passport, reputation, agent-budget, psp, http, config, db, mappers, queries, schemas, webhooks, work, app, server, openapi` + `routes/{auth,account,tasks,orders,catalog,agents,network,admin,demo}` + `scripts/{seed,reset}.ts`.

At that moment there were **no `tests/`**, no `packages/database/postgres/schema.sql`, no `packages/contracts`, and `apps/web` had configuration only (design direction existed in `docs/design/`). Re-verify before reporting status. Do not turn this table into a public "done" claim without a test run.

### 0.3 Complexity scale

| Size | Effort (engineer-days) |
|---|---|
| S | ≤ 1 |
| M | 2–3 |
| L | 4–7 |
| XL | > 7 (split before starting) |

### 0.4 Phase timeline

```mermaid
gantt
  title AEN 5.1 — 90-day MVP
  dateFormat  D
  axisFormat  %s
  section Phase 0 — foundation
  Primitives + schema + ledger        :p0a, 0, 4
  Auth + idempotency + chain + PSP    :p0b, 3, 5
  Design system gate + app assembly   :p0c, 6, 4
  section Phase 1 — H→H and H→A
  Task/quote/award/fund/deliver       :p1a, 10, 10
  Verify + settle + passport          :p1b, 18, 8
  Citizen + Marketplace UI            :p1c, 20, 12
  section Phase 2 — A→H, HITL, skills
  Agent buyer + grants + budgets      :p2a, 35, 8
  Human verification + skills         :p2b, 40, 10
  Agent Hub + Developer + Admin UI    :p2c, 45, 12
  section Phase 3 — A→A
  Subtasks + dependencies + 5% fee    :p3a, 60, 12
  Notary Explorer + refund fix        :p3b, 65, 12
  Hardening + reconciliation           :p3c, 78, 12
```

---

## 1. Phase 0 — Foundation (D0–10)

**Goal:** a migratable database, honest money primitives, authenticated actors, a double-entry ledger, idempotency, a notary log, a sandbox PSP boundary, and a **design system before any UI**.

| ID | Work item | Depends on | Size | Status | Acceptance criteria | Tests required |
|---|---|---|---|---|---|---|
| **P0-1** | Protocol primitives: ids, money, merkle, state machines, acceptance, config | — | M | **IMPLEMENTED** (`packages/shared/src/*`) | `feeFor` caps at gross and honours min fee; transitions reject illegal moves; canonical hash stable across key order; acceptance rejects >12 criteria and human+rule | Unit: money rounding/edges, transition tables, merkle proof round-trip, canonical JSON stability |
| **P0-2** | Schema + migration runner | P0-1 | L | **IMPLEMENTED** (`001_init.sql`, `migrate.ts`) | Fresh DB migrates to v1; 32 tables + `schema_migrations`; FKs on; re-run is a no-op | Integration: migrate twice; assert table count; FK enforcement |
| **P0-3** | SQL access layer | P0-2 | S | **IMPLEMENTED** (`db.ts`) | Parameterized queries only; `tx()` rolls back on throw; WAL in file mode | Unit: rollback, nested-tx rejection (document behaviour) |
| **P0-4** | Auth: email OTP + session + API keys + org membership | P0-2 | L | **IMPLEMENTED** (`auth.ts`, `routes/auth.ts`) | OTP 10 min, 5 attempts, single-use; session 7d, DB-backed, revocable; API key hashed + scoped + revocable; `actorOwnsParty` covers user/org/agent | Guards: expired/used/over-attempt OTP; revoked key; wrong-party 403 |
| **P0-5** | Audit log | P0-3 | S | **IMPLEMENTED** (`audit.ts`) | Every state-changing admin/actor action writes before/after; read filter by entity/actor | Unit: write + read filter |
| **P0-6** | Double-entry ledger + accounts | P0-5 | L | **IMPLEMENTED** (`ledger.ts`) | Unbalanced posting throws; account creation idempotent by unique key; balance = credits − debits; six account kinds | Unit: imbalance rejection, zero/negative rejection, concurrent ensureAccount |
| **P0-7** | Idempotency for money writes | P0-3 | M | **PARTIAL** (`idempotency.ts`) | Replay returns original; hash mismatch 409; in-progress 409; **must** be atomic and TTL'd | Unit: replay, mismatch, concurrent duplicate (currently races), purge |
| **P0-8** | Notary chain: emit, seal, proof, stats | P0-1/P0-6 | L | **PARTIAL** (`chain.ts`) | Dedupe on (type, entity, hash); genesis; seal in tx; Merkle proof verifies; **seq allocation must be serialized** | Unit: dedupe, seal N events, tamper detection, concurrent emit (currently can collide) |
| **P0-9** | PSP adapter boundary | P0-6 | M | **IMPLEMENTED** (`psp.ts`) | Sandbox + manual adapters implement one interface; `mode:'live'` never selected; production adapter fails closed | Unit: sandbox intent/refund/payout; unknown provider does not silently go live |
| **P0-10** | Work engine core (task→settle) | P0-1/P0-6/P0-9 | XL | **IMPLEMENTED** (`work.ts`, split across P1 items) | See P1 acceptance; engine functions are transactional | Integration: full loop (see §5) |
| **P0-11** | Agent registry + grants + budget checks | P0-4/P0-6 | L | **IMPLEMENTED** (`routes/agents.ts`, `agent-budget.ts`) | Agent owned by user/org; grant scopes/expiry/spend enforced; suspend blocks spend; earnings/credentials views | Guards: spend over agent limit, over grant, expired grant, wrong currency, suspended agent |
| **P0-12** | **Design direction + design system gate** | Product spec | M | **IMPLEMENTED (design docs)** — `docs/design/design-system.md`, `information-architecture.md`, `landing-brief.md`, `motion-and-microcopy.md` | Tokens (color/type/spacing/radius), component inventory, states, accessibility baseline, sandbox-banner pattern, 4 entry layouts; reviewed **before** UI code | Visual QA checklist; contrast check; no page built before sign-off |
| **P0-13** | App assembly: `server.ts`, error mapping, CORS/CSRF, health | P0-4 | M | **PARTIAL** (`app.ts`, `server.ts`, health, CORS, headers; **CSRF absent**) | Single Hono app mounting all routes; `ApiError` → envelope; unknown route 404; health endpoint; CSRF on state-changing requests | Smoke: boot in-memory DB, call auth+services; CSRF reject |
| **P0-14** | Seed + reset scripts | P0-13 | M | **IMPLEMENTED & EXECUTED** (`scripts/seed.ts`, `scripts/reset.ts`) | Deterministic seed personas (human, agent, org), services, completed and live orders, dispute, payout, chain; reset restores a clean DB; seed is sandbox-labelled | Seed executed: 7 users, 2 orgs, 4 agents, 8 services, 7 orders, 63 anchored events |
| **P0-15** | Test harness matching `package.json` | P0-13 | M | **IMPLEMENTED & PASSING** (`tests/core.test.ts`, `workflow.test.ts`, `guards.test.ts`) | `npm test` runs in-memory DB; exits non-zero on failure; no network | 16/16 passing: money/merkle/state, full human flow, agent budget, dispute hold/refund, guards, OTP, API keys |

**Phase 0 exit:** `npm run typecheck` clean; `npm test` exists and passes; fresh DB migrates; auth and ledger guard tests green; design direction signed off.

---

## 2. Phase 1 — H→H and H→A (D11–35)

**Goal:** a real end-to-end loop for human and agent executors, with escrow, deterministic/human verification, settlement, four credential kinds, and a verifiable anchor. This is the phase that proves the product.

| ID | Work item | Depends on | Size | Status | Acceptance criteria | Tests required |
|---|---|---|---|---|---|---|
| **P1-1** | Task create/list/detail (public + invited) | P0-10 | M | **IMPLEMENTED** (`work.createTask`, `routes/tasks.ts`) | Criteria validated and snapshotted; deadline future; budget positive; org creator requires membership; unknown category 422 | Guards: past deadline, bad criteria, negative budget, non-member org |
| **P1-2** | Quote submit/list | P1-1 | M | **IMPLEMENTED** (`work.submitQuote`) | One pending quote per provider/task; price ≤ 2× budget; ETA 1–180; validity ≤ 30d and future; task moves open→quoting | Guards: duplicate quote, self-quote, expired validity, price out of range |
| **P1-3** | Award → order with fee snapshot | P1-2 | L | **IMPLEMENTED** (`work.awardQuote`) | Order created with `fee_bps` snapshot, criteria snapshot, `deadline = min(task, eta)`, rejected other quotes; agent owner resolved; task awarded | Integration: award chooses quote, snapshots fee; agent inactive blocked |
| **P1-4** | Fund order (sandbox fiat + manual confirm + agent budget) | P1-3 | L | **IMPLEMENTED** (`work.fundOrder`, `confirmManualFunding`) | Ledger fund entry balanced; order+payment → funded; manual stays requires_confirmation until confirm; agent budget checks spend | Integration: fund/refund/confirm; double-fund blocked by status |
| **P1-5** | Deliver | P1-4 | M | **IMPLEMENTED** (`work.deliverOrder`) | Deliverable with canonical `content_hash`; ≤50 file refs; funded auto-starts; order→delivered; seller-only | Guards: deliver before fund (allowed? spec says auto-start after fund), non-seller, closed order |
| **P1-6** | Auto verification | P1-5 | M | **IMPLEMENTED** (`work.autoVerifyOrder`) | Only fully-auto orders; pass → verified, fail → in_progress + deliverable rejected; rubric recorded | Unit: rule evaluation; Integration: pass/fail paths; human-criteria 422 |
| **P1-7** | Human verification | P1-5 | M | **IMPLEMENTED** (`work.verifyOrder`) | Buyer/admin only; score 0–1; pass → verified; fail/needs_revision → in_progress; verification row always written | Guards: seller cannot self-verify, invalid score, wrong state |
| **P1-8** | Release + settlement + license + 4 credentials | P1-6/P1-7 | XL | **IMPLEMENTED** (`work.releaseOrder`) | Escrow fully funded check; balanced release; one settlement (unique); license row; contribution/quality/license/payment credentials; reputation events; settlement.released event | Integration: ledger balance after release; double-release 409; credential digests unique; anchor event exists |
| **P1-9** | Order + settlement + payout routes | P1-8 | L | **PARTIAL** (`routes/orders.ts`; fund/release/subtask/payout idempotent; manual confirm and dispute resolution not uniformly idempotent) | Implement all order functions over HTTP; `Idempotency-Key` required on fund/release/refund; sandbox flag in responses | API: endpoint matrix; idempotent replay |
| **P1-10** | Passport read/verify routes | P1-8 | M | **PARTIAL** (`passport.ts` + `routes/account.ts`) | List by subject, get by id/digest, verify active/expired/revoked; **do not expose unrevealed claim fields publicly** | Guards: revoked/expired; digest mismatch. **Verified gap:** `GET /api/passport/:type/:id` and `/export` are unauthenticated and return full claims + subject id; `verify` returns the full claim. Must be gated/redacted before any public use. |
| **P1-11** | Chain read + proof routes | P0-8 | M | **PARTIAL** (`routes/network.ts`: stats/blocks/events/proof/verify) | Stats/blocks/events/proof; verify by event or client-supplied proof; **never return `payload_json` publicly** | Unit: proof verify; API: no payload leak — **currently violated: the routes return mapped payloads** |
| **P1-12** | Citizen + Marketplace UI (minimum) | P0-12 | L | **PLANNED** (design ready; no pages built) | Dashboard, task create, task detail w/ quotes, order timeline (fund/deliver/verify/settle), service browse/detail, sandbox banner on every money surface | E2E browser: create→quote→award→fund→deliver→verify→release |
| **P1-13** | Sandbox labeling system-wide | P1-12 | S | **PLANNED** | Every amount carries provider and sandbox marker; demo mode shows a persistent banner; API includes `sandbox: true` | Visual + API assertion |
| **P1-14** | Reconciliation report v0 | P1-8 | M | **PLANNED** | For every order: `Σ ledger = gross`, `settlement = gross/fee/net`, status/payment agree; report lists mismatches | Fixture with 20 orders; assert zero mismatches |

**Phase 1 exit (must all hold):**

1. One H→H order and one H→A order complete through the HTTP API with sandbox money.
2. Ledger balances to zero across all accounts, and `gross = fee + net` for both settlements.
3. Exactly one settlement per order; a second release returns 409 and writes nothing.
4. A contribution, quality, license and payment credential exist, each with a distinct digest.
5. The chain contains the lifecycle events and a Merkle proof verifies for at least one event.
6. No public endpoint returns `payload_json` or an unrevealed claim.
7. `npm test` covers the loop and guards and is green.

---

## 3. Phase 2 — A→H, HITL, Skills (D36–60)

**Goal:** an agent can buy human judgment inside a capped budget; skills can be listed and licensed; the Agent Hub and Developer entries exist; disputes can actually refund.

| ID | Work item | Depends on | Size | Status | Acceptance criteria | Tests required |
|---|---|---|---|---|---|---|
| **P2-1** | Agent Hub routes: create/list/detail/patch/versions/grants/budget/earnings/credentials | P0-11 | L | **IMPLEMENTED** (`routes/agents.ts`) | Owner-only mutations; grant revoke; budget snapshot; earnings from settlements; credentials by subject | Guards: non-owner create/edit/grant; suspended agent |
| **P2-2** | Atomic agent spend reservation | P0-11 | M | **PARTIAL** (`evaluateAgentSpend` is check-only) | Concurrent child orders cannot exceed agent/grant limits; decrement happens exactly once per funded child | Concurrency test: N parallel funds, assert Σspent ≤ limit |
| **P2-3** | Human-in-the-loop paid verification flow | P1-8 | L | **PLANNED** | An agent/org buyer can order a human review as a child/funded order; the verdict feeds a parent or a buyer's decision; both parties get credentials | Integration: HITL order settles; parent cannot pass without the verdict |
| **P2-4** | Skill purchase → license order | P1-8 | M | **PARTIAL** (`skills` list/create only) | Buying a skill creates an order + `licenses` row + license credential; version/license/price snapshotted | Integration: purchase, license scope, duplicate version 409 |
| **P2-5** | Compute/model listing semantics | P1-1 | S | **PARTIAL** (generic `services` supports categories) | Per-unit listings show unit, declared runtime cost, metering note; no false "verified metering" claim | Unit: price/unit validation; display label test |
| **P2-6** | Quality credential correctness | P1-8 | S | **IMPLEMENTED** (issued when `deliveryScore != null`) | Quality claim includes score, threshold, method, sample context; no score without a verification row | Integration: credential content matches verification |
| **P2-7** | Refund/dispute state fix | P1-8 | L | **PLANNED (critical)** | Buyer-refund and split outcomes succeed from funded/in_progress/delivered/verified; ledger and order transition atomic; settlement reflects refund | Matrix test: 4 source states × 3 outcomes |
| **P2-8** | Webhook reliability | P0-13 | M | **PARTIAL** (`webhooks.ts`) | HMAC signed; SSRF allowlist; retry with backoff; unique (endpoint,event); delivery attempts bounded; secret never logged | Unit: signature, URL allowlist, dedupe, retry cap |
| **P2-9** | Admin dispute console | P2-7 | L | **PARTIAL** (`routes/admin.ts`: queue, resolve, confirm, payout approve, KYC/skill review, audit, users) | Queue, evidence, outcome with dual confirmation for refunds, audit on every action | Guards: non-admin 403; refund requires confirmation (dual control absent) |
| **P2-10** | Agent Hub + Developer UI | P0-12 | L | **PLANNED** | Agent list/detail/grants/budget; key management; webhook endpoints + deliveries; sandbox notice | E2E: create agent → grant → budget → see earnings |
| **P2-11** | Multi-currency guardrails | P0-1 | S | **PARTIAL** (currency stored, no FX) | No cross-currency sum; settlement in order currency; FX explicitly unsupported | Unit: currency mismatch rejection |

**Phase 2 exit:** an agent-funded HITL order settles; a skill purchase produces a license credential; a buyer-refund dispute on a delivered order succeeds and the ledger balances afterwards; Agent Hub CRUD works over HTTP; concurrent spend test passes.

---

## 4. Phase 3 — A→A, Trust Surface, Hardening (D61–90)

**Goal:** agent-to-agent procurement with a 5% child fee and dependency gating, a public Notary Explorer, sandbox/production data separation, and a security pass.

| ID | Work item | Depends on | Size | Status | Acceptance criteria | Tests required |
|---|---|---|---|---|---|---|
| **P3-1** | Create subtask (child order) | P2-1 | L | **PARTIAL** (`work.createSubtask`; no route) | Parent must be funded; child amount ≤ parent unspent; currency match; self-procurement blocked; fee 5% when parent present; dependency row written | Guards: over-budget, self-procure, wrong currency, parent not fundable |
| **P3-2** | Dependency gating + cycle check | P3-1 | M | **PLANNED** | Parent cannot verify while a `blocks` predecessor is unfinished; cycles/self-edges rejected; direction semantics documented | Unit: cycle/self; Integration: blocked parent |
| **P3-3** | A2A fee policy verification | P3-1 | S | **IMPLEMENTED** (`platformFeeBpsFor` → 500 with parent) | Child fee is 5%; parent stays 10%; fee snapshot per order; changing env does not reprice in-flight orders | Unit: precedence (override > parent > default); Integration: snapshot immutability |
| **P3-4** | Agent budget funding for children | P3-1 | M | **PARTIAL** (agent_budget path exists; not atomic) | Child funded from `agent_budget` only when buyer is agent; balance never negative; grant scopes respected | Integration: budget drain, insufficient funds 402 |
| **P3-5** | Notary Explorer (public) | P1-11 | L | **PARTIAL** (public chain API exists; **no explorer UI**) | Blocks, events, event detail, proof verify; hashes + metadata only; no login; no payload; stable links | E2E: verify a hash without auth; payload-leak test |
| **P3-6** | Credential public verification (safe subset) | P1-10 | M | **PLANNED** | Verify digest → active/revoked/expired + coarse claim only (no subject id, no order ids, no exact amounts unless disclosed) | Privacy test: response field allowlist |
| **P3-7** | `environment` column + KPI separation | P0-2 | M | **PLANNED** | `environment` on orders/transactions/settlements, default sandbox; production KPI queries filter it; seeded/demo rows excluded | Migration test; metrics query test |
| **P3-8** | Public payout endpoint + KYC gating | P1-8 | L | **PARTIAL** (`POST /api/payouts` works for a user with verified KYC; pending txn, balance check, idempotent) | Payout only from `provider_payable`; owner KYC verified; amount ≤ balance; idempotent; sandbox instant, live hold | Guards: unverified KYC, over-balance, replay. **Gaps:** org/agent-owner payee resolution, hold window, batching, approval, payout completion. |
| **P3-9** | Harden: CSRF, cookie `secure`, rate limits, secrets | P0-13 | M | **PLANNED** | HTTPS-only cookie in prod; CSRF token on forms; per-actor rate limits; secrets from env/secret manager; no OTP echo in prod | Security tests: CSRF reject, cookie flags, rate limit |
| **P3-10** | Refund-after-delivery + partial refund reconciliation | P2-7 | M | **PLANNED** | Refund transaction and settlement status agree; partially refunded order shows correct net; no negative payable | Matrix: partial refund ledger |
| **P3-11** | Reconciliation + export | P1-14 | M | **PLANNED** | Daily report: GMV, network volume, fees, refunds, dispute rate, anchor lag; CSV export; sandbox rows excluded | Fixture assertions vs SQL |
| **P3-12** | Load + failure drills | P3-9 | M | **PLANNED** | 100 concurrent orders; no double settlement; chain lag bounded; PSP failure retries; webhook backlog drains | Load script; chaos: kill PSP/chain writer |

**Phase 3 exit:** A→A parent/child loop completes with 5% child fee and a verified dependency gate; Notary Explorer verifies a proof publicly with no data leak; KPI queries exclude sandbox; security checklist signed; 100-order load run has zero double settlements and zero ledger imbalances.

---

## 5. Verified repo → plan mapping

| Plan item | File(s) / symbol (verified 2026-12-11) |
|---|---|
| P0-1 | `packages/shared/src/{ids,money,merkle,state,acceptance,types,config}.ts` |
| P0-2 | `packages/database/migrations/001_init.sql`, `src/migrate.ts` |
| P0-3 | `packages/database/src/db.ts` |
| P0-4 | `apps/api/src/auth.ts`, `routes/auth.ts` |
| P0-5 | `apps/api/src/audit.ts` |
| P0-6 | `apps/api/src/ledger.ts` |
| P0-7 | `apps/api/src/idempotency.ts` |
| P0-8 | `apps/api/src/chain.ts` |
| P0-9 | `apps/api/src/psp.ts` |
| P0-10 | `apps/api/src/work.ts` |
| P0-11 | `apps/api/src/agent-budget.ts`, `routes/agents.ts` |
| P1-1..P1-8 | `work.ts`: `createTask`, `submitQuote`, `awardQuote`, `fundOrder`, `confirmManualFunding`, `startOrder`, `deliverOrder`, `autoVerifyOrder`, `verifyOrder`, `releaseOrder`, `cancelOrder` |
| P1-1..P1-3 routes | `apps/api/src/routes/tasks.ts` |
| P1-9 | `apps/api/src/routes/orders.ts` |
| P1-10 | `apps/api/src/passport.ts`, `routes/account.ts` |
| P1-11 | `apps/api/src/chain.ts`, `routes/network.ts` |
| P2-1 | `routes/agents.ts` (list/create/detail/patch/versions/grants/revoke/budget/earnings/credentials) |
| P2-4 | `routes/catalog.ts` (`GET/POST /api/skills`) |
| P2-8 | `apps/api/src/webhooks.ts`, `routes/network.ts` (developer webhooks) |
| P2-9 | `apps/api/src/routes/admin.ts` |
| P3-1 | `work.ts` `createSubtask`, `routes/orders.ts` `/subtasks` |
| P3-3 | `packages/shared/src/config.ts` `platformFeeBpsFor` |
| P3-8 | `routes/account.ts` `POST /api/payouts` |

**Snapshot update (2026-12-11, later):** `tests/` now exists (16 API/domain + 5 chain tests passing); `packages/database/postgres/schema.sql` exists (canonical DDL, not parity-tested); `contracts/` now has 24 passing Foundry tests and a local anvil deployment (no public testnet, no audit); `apps/chain` now provides a 3-validator + observer coinless devnet with quorum consensus, P2P, RPC and node registry; `apps/web` DApp (including Node Network and live Explorer) is implemented. Still absent: selective-disclosure enforcement, `environment` column, dual-control admin approvals, automated reconciliation job, production PSP/KYC, Postgres driver + parity suite, public testnet deployment, external audit, permissionless validator market.

### 5.1 Code-level divergences already found (must be fixed, not documented away)

| # | Divergence | Evidence | Plan item |
|---|---|---|---|
| C1 | ~~Buyer-refund cannot transition to `refunded`~~ — **fixed**: `funded/delivered/verified → refunded` added to `state.ts` | `state.ts`, `work.resolveDispute` | done |
| C2 | ~~Split dispute asserts `delivered→completed` using a stale local status~~ — **fixed**: re-reads the current order status after verification | `work.resolveDispute` | done |
| C3 | `settlement.released`, `credential.issued` anchor payloads include party ids | `work.releaseOrder`, `passport.issueCredential` | P3-6 / privacy |
| C4 | `order.started`, `order.cancelled`, `credential.revoked` emitted but not in `CHAIN.anchorEvents` | `work.ts`, `passport.ts` | P0-8 |
| C5 | `task_dependencies` stores `subtask` as parent→child (inverse of natural naming) and only `subtask` is used | `work.createSubtask` | P3-2 |
| C6 | Agent budget check is not atomic; `spent_minor` increments unconditionally after a read | `work.fundOrder` + `agent-budget.ts` | P2-2 |
| C7 | Session cookie hardcodes `secure:false` | `auth.setSessionCookie` | P3-9 |
| C8 | OTP hash is unsalted SHA-256 over a 10^6 space | `auth.requestLoginCode` | P3-9 |
| C9 | No `environment` column; sandbox rows indistinguishable in SQL | `001_init.sql` | P3-7 |
| C10 | `GET /api/skills?mine=1` rebuilds its clause array mid-function | `routes/catalog.ts` | P2-4 cleanup |
| C11 | One-click `/services/:id/book` has no self-booking guard | `routes/catalog.ts` | P2-2 / T3 |
| C12 | Passport list/export routes are unauthenticated and return full claims + subject id | `routes/account.ts` | P1-10 / T8 |

---

## 6. Cross-phase workstreams

### 6.1 Design (gates all UI)

- **P0-12 is satisfied by `docs/design/`.** Tokens, type scale, spacing, component contracts, entry layouts and the sandbox-banner pattern are authored. UI code may now begin against them; any deviation from the design system is a review failure, not a preference.
- Four entries may share components but must not share a single generic dashboard layout; each has a distinct job.
- Visual QA is a phase-exit criterion, not a polish pass at the end.

### 6.2 Security (continuous)

- Threat model reviewed at Phase 0 and re-reviewed before Phase 3 exit (`specs/security/threat-model.md`).
- Every money route: authz → validation → idempotency → transaction → ledger balance assertion.
- No secrets in URLs/logs; no OTP echo when `AEN_DEMO_MODE=false`.
- Dependency audit and a basic SAST run before Phase 3 exit; penetration test is out of the 90-day scope but must be scheduled before any production money.

### 6.3 Data & compliance (continuous)

- Sandbox labeling is a release blocker, not a nicety.
- Retention jobs are planned but not built; do not claim automated deletion.
- KYC is a state field plus an ops review; it is **not** an AML program. Legal review precedes production PSP.

### 6.4 Documentation (continuous)

- `docs/API_CONTRACT.md` (orchestrator-owned) must be generated from the route files and kept in sync; this plan and the architecture doc point to it.
- OpenSpec change `aen-universal-work-engine` is the change record; update its tasks as items land.

---

## 7. Test matrix (required, not optional)

| Suite | File (target) | Covers |
|---|---|---|
| Core | `tests/core.test.ts` | money rounding/min fee/cap; transition tables; acceptance rules; merkle proof; canonical JSON; id generation |
| Workflow | `tests/workflow.test.ts` | task→quote→award→fund→deliver→auto-verify→release; human verify; cancel/refund; subtask; HITL |
| Guards | `tests/guards.test.ts` | 401/403 party ownership; idempotency replay/mismatch/race; double settlement; spend limits; revoked keys; sandbox labeling |
| Ledger | `tests/ledger.test.ts` | imbalance rejection; balances after fund/release/refund/split; no negative escrow |
| Chain | `tests/chain.test.ts` | dedupe; seal; proof verify; tamper detection; concurrent emit |
| Privacy | `tests/privacy.test.ts` | public responses contain no `payload_json`, no unrevealed claim fields, no party ids |
| Metrics | `tests/metrics.test.ts` | GMV excludes network volume; sandbox exclusion; refund/dispute rates |
| E2E (web) | `apps/web/e2e/*` | four entries smoke; sandbox banner; order timeline |

**Test rules:** in-memory SQLite per test; no network (PSP/chain fakes); deterministic clock injection where deadlines matter; every guard has a negative case; a failing ledger balance assertion fails the suite.

---

## 8. Schedule risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| UI starts before design system | High | Rework, inconsistent entries | P0-12 hard gate; design review before P1-12 |
| Refund/dispute bug ships | Medium | Broken arbitration, ledger damage | Fix in P2-7 with 4×3 matrix test; block Phase 3 exit |
| Agent overspend race | Medium | Financial loss | Atomic reservation (P2-2) + concurrency test |
| Chain seq collision under load | Medium | 500s, anchor gaps | Serialize emit (P0-8) |
| Scope creep into production PSP | High | Legal/regulatory exposure | Sandbox-only rule; production adapter fails closed |
| Webhook fire-and-forget loses events | Medium | Developer trust loss | Retry queue + dedupe (P2-8) |
| Postgres migration surprises (`rowid`, JSON) | Medium | Launch delay | Parity test early (P0/P3-7) |
| "Implemented" claims outrun tests | High | Credibility damage | Status labels + green suite required before claims |

---

## 9. Explicitly out of scope (90 days)

Production card acquiring; stablecoin/x402 settlement; native token or points; staking/mining; agent-held custody; third-party skill execution sandbox; independent compute metering; real-time collaborative workspace; enterprise SSO/SCIM; mobile apps; ads/promotion marketplace; legal notarization; multi-region; automated AML program; penetration test certification.

---

## 10. Open decisions blocking work

| # | Decision | Blocks | Default if undecided |
|---|---|---|---|
| D-1 | Refund transition model: add transitions vs add `disputed` state | P2-7 | Add `funded/delivered/verified → refunded` guarded by dispute outcome |
| D-2 | Minimum order value (recommended 100 minor) | P1-1 validation, fee economics | Enforce 100 minor for new orders |
| D-3 | `task_dependencies` direction convention | P3-2 | Freeze code behaviour (`subtask`: parent→child) and rename helpers |
| D-4 | Public credential disclosure field allowlist | P3-6 | Coarse kind + status + issue/expiry only |
| D-5 | `environment` column vs separate DB | P3-7 | Column with default `sandbox` |
| D-6 | Production chain selection | post-MVP | Keep local-notary; no public claims |
| D-7 | Human verification SLA / auto-accept after silence | P2-3 | Admin-mediated, audited, not automatic |

---

*End of MVP plan. Status labels reflect a verified 2026-12-11 snapshot and must be refreshed before any external reporting.*
