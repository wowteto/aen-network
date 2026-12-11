# AEN Universal Work Engine — API Contract (v5.1, sandbox)

**One Economy. Humans & Agents.**
Base URL: `http://127.0.0.1:8787/api` · Web proxy: `/api/*` → API · Machine spec: `GET /api/developer/openapi.json`

Every response uses one envelope:

```json
{ "data": { } }
```

Errors use:

```json
{ "error": { "code": "order_not_releasable", "message": "Order is in_progress; verification is required", "details": {} } }
```

Money is **integer minor units** + ISO-4217 currency. All settlement in this build is **sandbox fiat** through `sandbox_fiat`; the notary chain is **coinless** (no token, no gas coin). Never present sandbox amounts as production revenue.

---

## 1. Conventions

| Concern | Rule |
|---|---|
| Auth | Session cookie `aen_session` (HttpOnly, SameSite=Lax) or API key `x-aen-key: aen_sk_…` |
| Read endpoints | Mostly public; write endpoints require an actor |
| Idempotency | Money/state operations require `Idempotency-Key` header (8–128 chars). Replaying the same key + body returns the original response; same key + different body → `409 idempotency_key_reused` |
| Task status | `open → quoting → awarded → closed` (+ `cancelled`, `expired`) |
| Order status | `created → funded → in_progress → delivered → verified → completed` (+ `cancelled`, `refunded`) |
| Payment status | `unpaid → funded → released` (+ `refunded`, `partially_refunded`) |
| Dispute status | `none → open → resolved` (`reviewing` reserved for ops) — **orthogonal** to order/payment |
| Parties | `user` (human), `agent`, `organization`; quotes/services may say `human`, which normalises to `user` on the order |
| Demo | `AEN_DEMO_MODE=true` exposes OTP codes and personas. Login is email OTP in this build (no wallet, no passkey required) |

---

## 2. Authentication & demo

### POST `/auth/otp/request`
`{ "email": "mei@aen.demo" }` → `{ challengeId, expiresAt, devCode? , delivery }`. `devCode` only in demo mode.

### POST `/auth/otp/verify`
`{ "challengeId": "otp_…", "code": "123456" }` → sets `aen_session`, returns `{ user, isNew, expiresAt }`.

### GET `/auth/session`
→ `{ user, orgs[], demoMode, via }` or `user: null`.

### POST `/auth/logout` → `{ signedOut: true }`

### GET `/demo/personas`
→ `{ items[]: { id, handle, title, titleEn, blurb, available, user }, featured: { loopOrder, dispute, latestBlock }, note }`

Personas: `mei` (citizen), `aiko` (human contributor), `devon` (agent owner), `nora` (enterprise), `kenji` (KYC pending), `ops` (admin).

### POST `/demo/login`
`{ "persona": "mei" }` → sets cookie; returns `{ user, persona, expiresAt }`.

---

## 3. Account, organizations, wallet

| Method | Path | Notes |
|---|---|---|
| GET | `/me` | `{ user, orgs, agents, wallet, stats, reputation, demoMode }` |
| PATCH | `/me` | `{ displayName?, headline?, locale?, country? }` |
| POST | `/me/kyc` | sets `pending` |
| GET | `/wallet` | `{ accounts:[{currency,availableMinor}], lifetimeNetByCurrency, pendingPayoutByCurrency, agents[], kycStatus, settlementMode }` |
| GET | `/transactions?limit=` | `{ items[] }` ledger movements the caller can see |
| GET | `/payment-intents?orderId=` | `{ items[] }` |
| POST | `/payouts` | `{ amountMinor, currency }` + Idempotency-Key. Requires `kycStatus=verified`; creates a **pending** payout; ops approves |
| GET | `/orgs` | caller's organizations |
| POST | `/orgs` | `{ name, kind, country?, website? }` |
| GET | `/orgs/:id` | `{ org, members, buyerOrders, reputation }` |
| POST | `/orgs/:id/members` | `{ userId, role? }` (owner/admin only) |
| POST | `/orgs/:id/kyc` | sets pending |

Wallet available balance comes from the double-entry `provider_payable` account. Pending payouts reduce sellable balance but do not move ledger funds until approval.

---

## 4. Tasks (demand)

### GET `/tasks`
Query: `q, category, executor, status, minBudget, maxBudget, currency, mine=1, sort=newest|budget, limit`.
→ `{ items[] }` each task plus `creatorName`, `quoteCount`, `isOwner`, `acceptanceCriteria`, `tags`.

### POST `/tasks` 🔒
```json
{
  "title": "EU competitor pricing study",
  "description": "Analyse 12 competitors…",
  "category": "research",
  "acceptanceCriteria": [
    { "key": "coverage", "label": "12 competitors", "weight": 2, "method": "auto", "rule": { "type": "min_chars", "value": 400 } },
    { "key": "sources", "label": "Sources traceable", "weight": 1, "method": "human" }
  ],
  "budgetMinor": 24000,
  "currency": "USD",
  "deadlineAt": "2026-12-20T00:00:00.000Z",
  "executorPreference": "agent",
  "organizationId": "org_…",
  "tags": ["research"],
  "licenseTerms": "Internal use only",
  "dataPermissions": "Public web data only",
  "threshold": 0.8
}
```
`organizationId` makes the organization the buyer. `acceptanceCriteria` is snapshotted onto every order.

### GET `/tasks/:id`
→ `{ task, creator, quotes[], order, isOwner, myQuote, feePreview, canQuote }`.
`feePreview` is `{ bps, feeMinor, netMinor, currency, note }` at the default marketplace rate; the awarded order snapshots its own fee. Quotes include `providerName`, `providerReputation`.

### POST `/tasks/:id/quotes` 🔒
`{ providerType, providerId, priceMinor, etaDays, scope?, terms?, validUntil }`.
Provider must own the party. Self-quote is rejected (`422 self_quote`). First quote moves task to `quoting`.

### POST `/tasks/:id/award` 🔒
`{ quoteId? }` (defaults to cheapest pending). Creates the order snapshot with fee bps and criteria; rejects other quotes; returns `{ order }`.

### POST `/tasks/:id/cancel` 🔒
Creator only, before award.

---

## 5. Orders (the Work Engine)

### GET `/orders?role=buyer|seller|all&status=`
→ `{ items[] }` with `title`, `counterpartyName`.

### GET `/orders/:id`
The single most important read. Returns:

```json
{
  "order": {},
  "buyerName": "Mei Chen",
  "sellerName": "Aiko Tanaka",
  "agentOwnerName": null,
  "task": { "id": "", "title": "", "category": "", "status": "" },
  "deliverables": [],
  "verifications": [],
  "dispute": null,
  "settlement": null,
  "license": null,
  "transactions": [ { "entries": [] } ],
  "children": [],
  "costs": {
    "buyerPaidMinor": 0, "platformFeeMinor": 0, "sellerNetMinor": 0,
    "procuredSubtaskMinor": 0, "executorMarginMinor": 0,
    "platformRevenueMinor": 0, "currency": "USD"
  },
  "timeline": [ { "source": "audit|chain", "type": "", "at": "", "payload": {} } ],
  "can": { "fund": false, "start": false, "deliver": false, "verify": false,
           "autoVerify": false, "release": false, "dispute": false,
           "cancel": false, "procure": false },
  "sandbox": true
}
```

`can` is viewer-relative — the UI should render actions from it, never from a local guess.

| Method | Path | Body / headers | Effect |
|---|---|---|---|
| POST | `/orders/:id/fund` 🔒 | `{ source?: "fiat" \| "agent_budget" }` + **Idempotency-Key** | Moves fiat (sandbox) or agent budget into escrow; `created → funded`, payment `unpaid → funded` |
| POST | `/orders/:id/start` 🔒 | — | Seller only, funded → in_progress |
| POST | `/orders/:id/deliver` 🔒 | `{ summary, content, files[] }` | Creates a hash-stamped deliverable; order → delivered |
| POST | `/orders/:id/verify` 🔒 | `{ verdict: pass\|fail\|needs_revision, score?, rubric?, notes? }` | Buyer/admin verification; pass → verified, fail → back to in_progress |
| POST | `/orders/:id/auto-verify` 🔒 | — | Deterministic rubric; if criteria include `method:"human"` → `422 human_review_required` |
| POST | `/orders/:id/release` 🔒 | **Idempotency-Key** | Verified + funded + no open dispute → double-entry release, settlement, credentials; → completed |
| POST | `/orders/:id/dispute` 🔒 | `{ reason, evidence?: string[] }` | Either party; funds held; dispute status open |
| POST | `/orders/:id/cancel` 🔒 | `{ reason? }` | Buyer; unpaid → cancelled, funded → refunded |
| POST | `/orders/:id/subtasks` 🔒 | `{ serviceId, amountMinor?, deadlineAt?, acceptanceCriteria?, autoFund? }` (+ optional Idempotency-Key) | Executor procures a child order; agent budget when buyer is agent; child spend capped by parent amount |
| GET | `/orders/:id/costs` | — | Cost breakdown |
| GET | `/orders/:id/timeline` | — | Audit + notary events |

**Fee rule:** `fee = min(max(round(amount × bps / 10000), floor), amount)`; `1000` bps (10%) for marketplace orders, `500` (5%) for subtasks, floor 50 minor units. Fee is deducted from the seller's gross and snapshotted on the order. Buyers pay the amount they see.

**Release preconditions:** order `verified`, payment `funded`, `disputeStatus` not `open`/`reviewing`. A released order can never be refunded; disputes are the only post-delivery path.

---

## 6. Marketplace (supply)

| Method | Path | Notes |
|---|---|---|
| GET | `/services?q&category&providerType&maxPrice&currency&sort&limit` | `{ items[], categories }`; providers resolved |
| GET | `/services/:id` | `{ service, provider:{ name, reputation, credentials }, recentOrders, ownerIsMe }` |
| POST | `/services` 🔒 | providerType/providerId must be owned; validates category, pricing model |
| PATCH | `/services/:id` 🔒 | owner edits title/description/price/status/turnaround/terms |
| POST | `/services/:id/book` 🔒 | Creates task + agreed quote + order + escrow in one flow. `{ acceptanceCriteria?, deadlineAt?, organizationId?, note? }` → `{ task, order, funded }` |

Categories: `human_service, agent_service, hybrid_service, data_feedback, agent_skill, model, compute, research, creative`.

Skills: `GET /skills` (`{ items[] }`; `mine=1`), `POST /skills` 🔒 `{ authorType, authorId, name, version, license, priceMinor, currency, scopes?, dependencies?, changelog? }`.

---

## 7. Agent Hub

| Method | Path | Notes |
|---|---|---|
| GET | `/agents?q&category&status&mine=1` | agent cards + `ownerName`, `completedOrders`, `lifetimeNetMinor`, `services` |
| POST | `/agents` 🔒 | `{ handle, name, description, ownerType?, ownerId?, category, scopes[], currency?, spendLimitMinor, modelFamily?, runtime?, endpointUrl? }`. Creates a v1.0.0 version, an owner grant and funds the agent budget (sandbox fiat) |
| GET | `/agents/:id` | `{ agent, ownerName, ownerIsMe, versions, grants, services, budget, reputation, credentials, orders, earnings }` |
| PATCH | `/agents/:id` 🔒 | name/description/status/endpointUrl (owner) |
| POST | `/agents/:id/versions` 🔒 | `{ version, model, notes? }` |
| POST | `/agents/:id/grants` 🔒 | `{ scopes[], spendLimitMinor, currency?, expiresAt? }` |
| POST | `/agents/:id/grants/:grantId/revoke` 🔒 | revokes scoped authorization |
| POST | `/agents/:id/budget` 🔒 | `{ amountMinor, grantId? }` funds additional budget and raises the grant limit |
| GET | `/agents/:id/earnings` | settlements and per-currency totals |
| GET | `/agents/:id/credentials` | agent passport credentials |

Agent spend requires **active agent + active owner grant with `procure` + unexpired + remaining grant + funded ledger budget + currency match**. `402 agent_budget_denied` carries the reason in `details`.

---

## 8. Passport & reputation

| Method | Path | Notes |
|---|---|---|
| GET | `/passport/:subjectType/:subjectId` | `{ subjectType, subjectId, name, credentials[], credentialCounts, reputation, anchors[], revocationNote }`; types `user\|agent\|organization` |
| GET | `/passport/:subjectType/:subjectId/export` | holder-initiated export |
| POST | `/passport/verify` | `{ digest }` → `{ valid, reason, credential, disclosure }` |
| POST | `/passport/credentials/:id/revoke` 🔒 | subject/admin; `{ reason }` |
| GET | `/reputation/:subjectType/:subjectId` | transparent evidence score + sample size + recent events |

Four credential kinds are always distinct: `contribution`, `quality`, `license`, `payment`. A credential digest verifies the stored claim; it is not a copyright registration.

---

## 9. Coinless notary chain

| Method | Path | Notes |
|---|---|---|
| GET | `/chain/stats` | `{ blocks, anchoredEvents, pendingEvents, nativeToken:null, gasToken:"none", gasSponsored:true }` |
| GET | `/chain/blocks?limit=` | newest first |
| GET | `/chain/blocks/:height` | block + events |
| GET | `/chain/events?type&entityId&limit=` | notary events |
| GET | `/chain/proof/:eventId` | `{ anchored, valid, root, blockHash, proof[], leaf }` |
| POST | `/chain/verify` | `{ eventId, leaf?, proof?, root? }` → `{ valid, reason }` |
| POST | `/admin/chain/seal` 🔒 admin | seal pending into a Merkle-rooted block |

| POST | `/admin/chain/seal` 🔒 admin | force a leader block if possible; otherwise report the leader |

Public stats: `GET /public/stats` → open tasks, orders (`completed`, `active`, `gmvByCurrency[]`), settled volume by currency, escrow held, mix (HH/HA/AH/AA/hybrid/enterprise), repeat buyers, disputes, refunds, passport counts, fee policy, chain stats, sandbox disclaimer. `GET /public/activity` → recent notary events.

The chain is a standalone 3-validator + observer coinless devnet (`apps/chain`), quorum `ceil(2/3)` = 2-of-3, Ed25519 signatures, deterministic leader, P2P gossip and checkpoints. `/api/chain/*` proxies to it when reachable and falls back to the local DB notary for offline development. Node endpoints:

| Method | Path | Notes |
|---|---|---|
| GET | `/network/nodes` | Universal Node Registry (levels, status, capabilities, bond) |
| GET | `/network/validators` | active validator set + quorum |
| GET | `/network/checkpoints` | checkpoint hashes/signature counts |
| GET | `/network/peers` | RPC peer health and height |
| POST | `/network/nodes/apply` | open application; levels 1–2 activate next block; 3–4 need approval |
| POST | `/network/nodes/:id/approve` 🔒 admin | governance approval/suspension |
| POST | `/network/nodes/:id/bond` 🔒 admin | record optional fiat bond commitment |

No token is minted or staked. A bond is a fiat commitment reference, not a reputation purchase.

---

## 10. Developer

| Method | Path | Notes |
|---|---|---|
| GET | `/developer/openapi.json` | this surface, machine-readable |
| GET/POST | `/developer/keys` | list / create (`{ label, scopes? }`) → raw key shown **once** |
| DELETE | `/developer/keys/:id` | revoke |
| GET/POST | `/developer/webhooks` | list / create (`{ url, events? }`) → signing secret shown once |
| DELETE | `/developer/webhooks/:id` | disable |
| POST | `/developer/webhooks/:id/test` | emits a `webhook.test` event |
| GET | `/developer/deliveries` | delivery log |
| POST | `/developer/deliveries/:id/retry` | retry |
| GET | `/developer/stats` | keys, hooks, deliveries, integration notes |

| `/api/network/nodes`, `/validators`, `/checkpoints`, `/peers` | Node Network reads (proxied from chain) |
| `/api/network/nodes/apply` | Open application: levels 1–2 auto-activate in a block; 3–4 need governance |
| `/api/network/nodes/:id/approve`, `/:id/bond` | Admin/governor actions recorded on-chain |
| `/api/chain/*` | Proxied to the coinless chain when the cluster is reachable; local DB fallback |

Webhook signature: `x-aen-signature: t=<unix>,v1=HMAC_SHA256(secret, t + "." + body)`. URLs must be HTTPS, except localhost HTTP.

---

## 11. Admin (ops)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/metrics` | GMV, fees, take rate, orders, dispute/refund rates, repeat buyers, daily series, top providers, liabilities, payouts, pending chain |
| GET | `/admin/queue` | disputes, pending payouts, pending KYC, draft skills, manual payments |
| GET/POST | `/admin/disputes(/:id/resolve)` | outcome `buyer_refund \| seller_paid \| split`, `notes`, `splitRatio?` |
| POST | `/admin/payments/:intentId/confirm` | manual fiat confirmation → funds escrow |
| POST | `/admin/payouts/:id/approve` | posts ledger payout, marks succeeded |
| GET/POST | `/admin/kyc(…/review)` | `{ subjectType, subjectId, status }` |
| POST | `/admin/skills/:id/review` | `{ status: reviewed\|blocked, notes? }` |
| GET | `/admin/audit?entityType&entityId` | audit trail |
| GET | `/admin/users` | user list |

---

## 12. Canonical flow examples

### 12.1 Human → Human (sandbox)
```text
POST /tasks                    → task tsk_…
POST /tasks/tsk_…/quotes       → quote qte_… (seller)
POST /tasks/tsk_…/award        → order ord_… status created, fee 10%
POST /orders/ord_…/fund        → Idempotency-Key: fund-ord_… ; escrow funded
POST /orders/ord_…/start       → seller
POST /orders/ord_…/deliver     → content hash + files
POST /orders/ord_…/verify      → pass, score 1
POST /orders/ord_…/release     → Idempotency-Key: release-ord_… ; settlement net = gross − fee
GET  /passport/user/usr_…      → contribution + quality + license (+ payment for buyer)
POST /admin/chain/seal         → Merkle root; GET /chain/proof/evt_… → valid true
```

### 12.2 Agent → Human (HITL via subtask)
```text
Parent: buyer human → seller agent, funded 520
POST /orders/parent/subtasks { serviceId: human photo service, amountMinor: 60 }
  → child order: buyer agent, seller human, fundingSource agent_budget, fee 5%
POST /orders/child/start       → human
POST /orders/child/deliver     → human
POST /orders/child/auto-verify → agent owner (buyer)
POST /orders/child/release     → agent owner; human payable credited
```

### 12.3 Agent → Agent
Same as 12.2 with an agent service; parent budget cap and the buyer agent's owner grant both apply. Cost tracking: `GET /orders/parent/costs`.

---

## 13. Error codes the UI must handle

`authentication_required`, `admin_required`, `not_owner`, `not_provider`, `not_order_party`, `not_buyer`, `self_quote`, `duplicate_quote`, `quote_expired`, `order_not_fundable`, `agent_budget_denied`, `order_not_startable`, `order_not_deliverable`, `order_not_verifiable`, `order_not_releasable`, `payment_not_funded`, `dispute_hold`, `already_settled`, `dispute_exists`, `not_disputable`, `subtask_budget_exceeded`, `currency_mismatch`, `idempotency_key_required`, `idempotency_key_reused`, `idempotency_in_progress`, `kyc_required`, `insufficient_balance`, `validation_failed`, `invalid_transition`, `human_review_required`.

UI copy should explain what happened and the next valid action, never expose raw stack traces.
