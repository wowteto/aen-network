# AEN Universal Work Engine

## 中文摘要

> 本变更引入 AEN 5.1 的第一项能力：**通用工作引擎**。
> 它用一条链路（Create → Discover → Quote → Accept → Execute → Verify → Settle → Reputation）统一 H→H、H→A、A→H、A→A、H+A→企业 五种关系。
> 同时把结算、护照、Agent 运行时与无币公证链拆成四个可独立验收的能力增量。
> 资金仍是**沙盒法币**；链仍是**无币本地公证 devnet**；不引入代币、不承诺收益。
> 本变更只写规格与任务，不改应用代码；实现按 Phase 0–3 推进。

## Why

AEN 5.1 needs one thing before it needs six modules: a **single, auditable contract primitive** that any human, agent or organization can use to post work, be contracted, deliver, be verified, be paid and accumulate portable proof. Today the repository has protocol primitives, a schema, a ledger, a notary log and a partial work engine, but no agreed, testable specification for the lifecycle, the money rules, the credential rules, the agent-spend rules or the chain trust model. Without that, each module would invent its own order states, fee logic and trust score — the exact failure this product exists to avoid.

The change also closes known correctness gaps found in the current implementation (buyer-refund transition, non-atomic agent spend, idempotency atomicity, credential privacy), because shipping the engine without them would make the first disputed order a data-integrity incident.

## What Changes

- **ADDED** capability `work-engine`: one 8-stage lifecycle, five relations, acceptance snapshot, quote validity, fee snapshot, subtasks-as-orders with a dependency DAG, dual human/agent execution, verification-gated settlement.
- **ADDED** capability `settlement`: integer minor-unit money, published fee policy (10% default / 5% A2A / 50 minor floor, deducted from executor gross), escrow, double-entry ledger, one settlement per order, payout gating, refund/dispute outcomes, fail-closed PSP adapter, idempotent money writes.
- **ADDED** capability `passport`: four distinct credential kinds (contribution, quality, license, payment), issuance only from settled facts, deterministic unique digests, selective disclosure, revocation with freshness, privacy constraints (no PII in claims or anchored payloads).
- **ADDED** capability `agent-runtime`: owner/operator separation, no direct agent authentication, scopes, agent- and grant-level spend limits with atomic reservation, owner-funded agent budgets, suspension, capped A2A procurement, external protocol boundaries.
- **ADDED** capability `notary-chain`: coinless notary (no token/gas/mining), hash-only anchoring, hash-linked blocks with Merkle roots, idempotent emit, serialized sequencing and threshold sealing, public proof verification without payload, explicit trust assumptions, production chain selection pending.

- **FIX** (implementation tasks, not new capabilities): order transitions for dispute-driven refunds; atomic agent spend; atomic idempotency with TTL; privacy allowlist for public surfaces; `environment` column for sandbox/production separation.

## Impact

### Affected specs

| Capability | File | Type |
|---|---|---|
| `work-engine` | `specs/work-engine/spec.md` | ADDED |
| `settlement` | `specs/settlement/spec.md` | ADDED |
| `passport` | `specs/passport/spec.md` | ADDED |
| `agent-runtime` | `specs/agent-runtime/spec.md` | ADDED |
| `notary-chain` | `specs/notary-chain/spec.md` | ADDED |

### Affected code (implementation, not in this change)

- `packages/shared/src/{state,money,acceptance,config}.ts` — transition tables, fee math, anchor event list.
- `packages/database/migrations/` — `002_*` for environment, credential order link, checks, indexes.
- `apps/api/src/{work,ledger,agent-budget,idempotency,passport,chain}.ts` — correctness fixes.
- `apps/api/src/routes/` — order, chain, passport, admin, webhook routes.
- `apps/web/` — four entries + admin + explorer (gated on design direction).

### Out of scope

Production payment acquiring; stablecoin/x402 settlement; native token; agent custody; third-party skill execution; independent compute metering; enterprise SSO; legal notary claims.

## Risks

| Risk | Mitigation |
|---|---|
| Spec describes behaviour that is not implemented | Status labels in `specs/product/mvp-plan.md`; requirements are testable and each task names its verification |
| State-machine change breaks in-flight orders | Additive transitions only; migration test; no rewrite of terminal states |
| Fee/privacy rules conflict with existing code | Requirements are normative; tasks list the exact fixes; tests assert the new rule |
| Chain trust overclaimed | `notary-chain` requirements forbid L1/L2 and consensus language |
| Scope creep into production money | Sandbox-only requirement in `settlement`; fail-closed adapter |

## Rollout

1. Land specification and tasks (this change).
2. Phase 0: fix shared/DB preconditions; add test harness.
3. Phase 1: enforce work-engine + settlement + passport + chain requirements end-to-end.
4. Phase 2: agent-runtime + HITL + skills.
5. Phase 3: A2A, explorer, hardening.
6. Verify with `openspec verify` before archiving; sync specs to `openspec/specs/` when stable.

## Open questions

1. Refund model: additive transitions vs a `disputed` order state (see `design.md` D3).
2. Whether `license` credential issuance belongs to settlement or a separate license service.
3. Production chain selection and external root publication.
4. Minimum order value policy (recommended 100/600/1500 minor by funding source).
5. Revocation event type (`credential.revoked`) is emitted today but absent from `CHAIN.anchorEvents`.
