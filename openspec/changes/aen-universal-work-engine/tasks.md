# Tasks — AEN Universal Work Engine

> Status legend: unchecked = not done. Do not check a task without the named verification.
> Order: Phase 0 → 3. Tasks marked **[BLOCKER]** must land before Phase 3 exit.

> **Implementation snapshot (2026-12-11):** the MVP through Phase 3 is implemented in this repo and 21 automated tests pass (16 API/domain, 5 chain) plus 24 Foundry contract tests. This checklist also tracks production hardening (environment separation, KYC provider, dual control, privacy tests, Postgres parity, load/pen tests), so many boxes remain intentionally unchecked. Unchecked hardening items are not missing MVP features, and this change must not be archived until the BLOCKERs are closed.


## 1. Foundation and correctness preconditions (Phase 0)

- [x] 1.1 Add a test harness matching `apps/api/package.json`: `tests/core.test.ts`, `tests/workflow.test.ts`, `tests/guards.test.ts`, in-memory SQLite, no network, non-zero exit on failure.
- [ ] 1.2 Add `tests/ledger.test.ts`, `tests/chain.test.ts`, `tests/privacy.test.ts`, `tests/metrics.test.ts`.
- [ ] 1.3 **[BLOCKER]** Make `withIdempotency` atomic: `INSERT ... ON CONFLICT DO NOTHING` + row-count check; wrap effect + completion in one transaction; include actor id in the request hash; add `expires_at` and a purge job; map PK races to 409.
- [ ] 1.4 **[BLOCKER]** Wire `Idempotency-Key` into every money route (fund, release, refund, payout, manual confirm); return the stored response on replay.
- [ ] 1.5 **[BLOCKER]** Serialize `chain_events.seq` allocation (transaction or counter table) and add a concurrent-emit test.
- [ ] 1.6 Add `002_*` migration: `environment` on orders/transactions/settlements; `passport_credentials.order_id`; `settlements` CHECK `gross = fee + net`; `orders` CHECK `fee_minor <= amount_minor`; `settlements(seller_type,seller_id)` index; partial unique open-dispute-per-order; `idempotency_keys.expires_at`.
- [ ] 1.7 Backfill existing rows to `environment='sandbox'`; make new rows default to `sandbox`.
- [ ] 1.8 Add missing ID prefixes (`dep`, `evd`, `led`) to `packages/shared/src/ids.ts`; stop reusing `acc` for ledger entries.
- [ ] 1.9 Add `MIN_ORDER_MINOR` policy constants (card 1500, budget 600, absolute floor 100) and validate at task/order creation.
- [ ] 1.10 Add `apps/api/src/server.ts` app assembly: mount routes, `ApiError` mapping, 404/500 envelope, health endpoint, CORS/CSRF baseline.
- [x] 1.11 Add `apps/api/scripts/seed.ts` and `reset.ts`: deterministic sandbox personas (human, agent, org), listings, one completed order; idempotent seed; reset to a clean DB.
- [ ] 1.12 Add structured logging with correlation id; never log tokens, OTPs outside demo, KYC data or claim bodies.

## 2. Work engine (Phase 1)

- [x] 2.1 Add order routes: `GET /api/orders/:id`, `POST /api/orders/:id/fund`, `/start`, `/deliver`, `/verify`, `/auto-verify`, `/release`, `/cancel`, `/dispute`.
- [ ] 2.2 Ensure task criteria are snapshotted onto the order and cannot be loosened after funding; add a test.
- [x] 2.3 Enforce quote validity, one pending quote per provider, price/ETA bounds, and self-quote rejection; add guard tests.
- [ ] 2.4 Enforce fee snapshot at acceptance; add a test that changing fee config does not reprice an existing order.
- [x] 2.5 Add a "effective fee" preview to task/order responses: `fee_bps`, `fee_minor`, `net_minor`, effective rate; surface the min-fee case.
- [x] 2.6 Add `POST /api/orders/:id/release` authorization: buyer or admin only, `status='verified'`, no open dispute, funded escrow.
- [x] 2.7 Add `tests/workflow.test.ts` for H→H and H→A end-to-end: create → quote → award → fund → deliver → auto-verify → release; assert ledger balance, one settlement, four credentials, anchor events.
- [x] 2.8 Add human verification test: pass, fail, needs_revision; assert order transitions and deliverable statuses.
- [ ] 2.9 Add reconciliation query: for each order, assert `Σledger = gross`, `settlement = gross/fee/net`, order/payment status agree; fail on mismatch.
- [ ] 2.10 Add public sandbox labeling to all money responses (`provider`, `sandbox: true`).

## 3. Settlement and ledger (Phase 1–2)

- [x] 3.1 Confirm and complete refund transitions in `state.ts`: `funded/delivered/verified → refunded` exist; verify they are dispute-guarded and keep `cancelled → refunded`.
- [x] 3.2 **[BLOCKER]** Fix the split branch of `resolveDispute`: reload the order (or use the post-verification status) before asserting `→ completed`; require a dispute outcome for any bypass release.
- [ ] 3.3 Add the 4×3 dispute matrix test (source state × outcome) and a "no double payout" test.
- [ ] 3.4 Store and use the original `payment_intents.provider_ref` for refunds instead of `order:<id>`.
- [ ] 3.5 Add payout service: balance check, owner payee resolution, KYC gate, idempotency, ledger entries, hold window; add a `payouts` read model or use `transactions.kind='payout'`.
- [ ] 3.6 Add fee-reversal policy and test for a post-release full refund (proportional fee reverse).
- [ ] 3.7 Add DB-level money checks and a test that raw SQL cannot create an invalid settlement.
- [ ] 3.8 Add PostgreSQL parity DDL and run the same integration suite on both engines (no `rowid`, no `PRAGMA`, no SQLite-only SQL).
- [ ] 3.9 Add reconciliation job/report with per-currency totals and a zero-imbalance assertion.

## 4. Passport (Phase 1–3)

- [x] 4.1 Add passport routes: list by subject, get by id, get by digest, revoke (issue/admin), verify.
- [ ] 4.2 Issue credentials only from a settled order (guard at the service boundary, not only at the caller).
- [ ] 4.3 Add `kind`-specific claim builders: contribution (category, count, value band), quality (score, threshold, method, sample), license (scope, uses, expiry, revocable), payment (amount band, currency, on-time).
- [ ] 4.4 Replace exact `amountMinor` in payment claims with a disclosed band; remove order ids from public presentations.
- [ ] 4.5 Implement per-field salted commitments + `claimRoot`; store them in `claim_json`.
- [ ] 4.6 Implement presentation verification: revealed fields + salts + inclusion path → `claimRoot` → anchored digest; never return unrevealed fields.
- [ ] 4.7 Implement revocation with category-only reasons, `credential.revoked` event, revocation list + cache freshness; add tests.
- [ ] 4.8 Add privacy test: public verify/list responses contain no `subjectId`, no order id, no exact amount, no unrevealed claim field.
- [ ] 4.9 Add `credential.revoked` to `CHAIN.anchorEvents` (or document an alternative) and de-identify `credential.issued` payloads.
- [ ] 4.10 **[BLOCKER]** Gate or redact `GET /api/passport/:type/:id` and `/export`: they are currently unauthenticated and return full claims plus subject identity.

## 5. Agent runtime (Phase 2–3)

- [ ] 5.1 **[BLOCKER]** Replace `evaluateAgentSpend` check-then-write with atomic reservation in the funding transaction (conditional `UPDATE ... WHERE remaining >= ?`, require `changes=1`), for agent and grant.
- [ ] 5.2 Add a concurrency test: N parallel child funds against one budget; assert `Σspent <= limit` and no negative balance.
- [ ] 5.3 Require `expires_at` for new grants; add a test that an expired grant cannot spend.
- [ ] 5.4 Enforce agent status (`active`) inside the funding transaction, not only at read time.
- [ ] 5.5 Add `max_children` per parent and a per-order cap; add guards.
- [ ] 5.6 Resolve agent payouts to the owner and gate on owner KYC; test an org-owned agent.
- [ ] 5.7 Block self-procurement and self-booking (service owner == buyer owner); add tests.
- [ ] 5.8 Add spend-denial and suspension audit events; add a "overspend incidents = 0" assertion.
- [x] 5.9 Implement A2A child funding from `agent_budget` with currency match and parent budget cap.
- [ ] 5.10 Add dependency gating: parent cannot verify while a `blocks` predecessor is unfinished; reject cycles/self-edges.

## 6. Notary chain (Phase 1–3)

- [x] 6.1 Add chain routes: stats, blocks, block by height, events, event by id, proof, verify (public, unauthenticated).
- [ ] 6.2 Add a public serializer allowlist: no `payload_json`, no party ids, no amounts beyond a band; the current `/api/chain/events`, `/blocks/:height` and `/proof/:eventId` return parsed payloads, so this is a live leak. Add a leak test.
- [ ] 6.3 Reconcile `CHAIN.anchorEvents` with emitted types (`order.started`, `order.cancelled`, `credential.revoked`, `order.completed` decision).
- [ ] 6.4 De-identify anchored payloads (`sellerId`, `subjectId` → salted handle or omit).
- [ ] 6.5 Verify the full `prev_hash` chain client-side in the explorer; show block hash, root, Merkle path, anchor lag.
- [ ] 6.6 Add pending-backlog and anchor-lag alerts; expose them in stats.
- [ ] 6.7 Document and display trust assumptions: single relayer, no consensus, not an L1/L2, production chain pending.
- [ ] 6.8 Publish roots externally (plan + implementation stub) before any production trust claim.
- [ ] 6.9 Protect the relayer key (no committed secrets; HSM/KMS plan).

## 7. Entries and UX (Phase 1–3)

- [x] 7.1 **[BLOCKER — design gate]** Produce the design direction and design system: tokens, type scale, spacing, components, states, accessibility baseline, sandbox-banner pattern, layout per entry.
- [ ] 7.2 Citizen: dashboard, task create, task detail with quotes, order timeline, earnings, passport.
- [ ] 7.3 Marketplace: category browse, service detail, quote comparison, sandbox checkout.
- [ ] 7.4 Agent Hub: agent list/detail, versions, scopes, grants, budget, earnings, credentials.
- [ ] 7.5 Developer: API keys, webhook endpoints + deliveries, idempotency docs, sandbox notice.
- [ ] 7.6 Admin: dispute queue, KYC queue, suspension, reconciliation, audit view.
- [ ] 7.7 Notary Explorer: blocks, events, proof verification, no auth, no payload.
- [ ] 7.8 Persistent "Sandbox funds — not production money" banner on every money surface.
- [ ] 7.9 Accessibility pass: contrast, focus, keyboard, reduced motion; visual QA before phase exit.

## 8. Skills, HITL and webhooks (Phase 2)

- [ ] 8.1 Skill purchase: create an order, `licenses` row, license credential; snapshot version/license/price.
- [x] 8.2 HITL: an agent/org can order a human review as a funded order; the verdict feeds the parent or buyer decision.
- [ ] 8.3 Human verification as a paid order must settle and issue a quality credential.
- [ ] 8.4 Webhooks: durable queue/worker, exponential backoff, max attempts, DLQ, unique `(endpoint,event)`, encrypted secret + rotation, egress allowlist, documented signature timestamp window.
- [ ] 8.5 Compute/model listing: unit, declared runtime cost, metering disclaimer; no "verified metering" claim.
- [ ] 8.6 Multi-currency guardrails: no cross-currency sum; FX explicitly unsupported; tests.

## 9. Hardening and release gate (Phase 3)

- [ ] 9.1 **[BLOCKER]** OTP hardening: HMAC with server pepper (or Argon2id), constant-time compare, per-email/IP rate limits, no code in response/log outside demo.
- [ ] 9.2 **[BLOCKER]** Cookie `secure` by environment; `SameSite`; CSRF token on state-changing requests; strict CORS.
- [x] 9.3 **[BLOCKER]** Enforce API key scopes per route; default deny when scopes are absent.
- [ ] 9.4 **[BLOCKER]** Encryption at rest for claims/evidence; deliverable content to object storage with signed short-lived URLs; secret management + rotation.
- [ ] 9.5 **[BLOCKER]** Public privacy tests green; anchored payloads de-identified.
- [ ] 9.6 **[BLOCKER]** Production KPI queries filter `environment='production'`; metrics tests prove sandbox exclusion.
- [ ] 9.7 Load test: 100 concurrent orders, zero double settlements, zero ledger imbalances, bounded anchor lag.
- [ ] 9.8 Failure drills: PSP down, chain writer down, webhook backlog; retries and alerts behave.
- [ ] 9.9 Independent penetration test scoped and scheduled (result required before production).
- [ ] 9.10 Legal review of custody, KYC/AML, tax and notary wording (blocking for production).
- [ ] 9.11 `openspec verify` passes; delta specs synced; change archived only after Phase 3 exit.

## 10. Verification checklist (do not skip)

- [ ] 10.1 `npm run typecheck` clean across shared/database/api/web.
- [ ] 10.2 `npm test` green, including concurrency, privacy and metrics suites.
- [x] 10.3 Fresh DB migrate → seed → full loop → reset works.
- [ ] 10.4 No public response contains `payload_json`, `subjectId`, `sellerId` or an unrevealed claim.
- [ ] 10.5 Every money route requires an idempotency key and returns the same response on replay.
- [ ] 10.6 A buyer-refund dispute succeeds from all four disputable states and the ledger balances afterwards.
- [ ] 10.7 Overspend incidents = 0 under the concurrency test.
- [ ] 10.8 Documentation and status labels updated; no "implemented" claim without a passing test.
