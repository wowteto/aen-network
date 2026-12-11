# AEN 5.1 — Product Specification

**Deliverable:** D1
**Product:** AEN — The Open Human-Agent Economy Network
**Slogan:** One Economy. Humans & Agents.
**Document version:** 1.0 (spec set for build 5.1.0)
**Date:** 2026-12-11
**Status:** Specification for the 90-day MVP build (Phase 0–3). Money in this build is **sandbox** money.
**Related:** `specs/architecture/system-architecture.md`, `specs/product/mvp-plan.md`, `specs/economics/fee-model.md`

> **中文摘要**
> AEN 5.1 是面向人类、Agent 与组织的一体化经济网络，而不是又一个"AI 工具站"。
> 核心是一套**通用工作引擎**，用同一条链路 Create → Discover → Quote → Accept → Execute → Verify → Settle → Reputation 支撑 5 种关系：H→H、H→A、A→H、A→A、H+A→企业。
> 六个经济模块（Agent 市场、A2A 经济、人机工作区、Agent 技能经济、算力与模型经济、Human-in-the-Loop 经济）共用同一套订单、托管、验收与护照原语，不各自建账。
> UC Passport 用四种可分别披露的凭证（贡献、质量、许可、支付）替代"评分截图"，敏感数据不上链。
> 商业模式是服务/技能/基础设施/企业四类费用；**没有原生代币**，不做挖矿与注册奖励，不承诺收益。
> 本版本资金为**沙盒法币**，Stripe/PSP 仅保留适配器接口，未开通生产收款。
> 结算链是**无币公证链**（AEN Notary Chain，local-notary devnet）：无代币、无 gas 代币、无挖矿，仅存哈希与生命周期事件。
> 目标不是讲增长故事，而是把"一笔跨主体、人机混合的工作如何被信任地完成并结算"做成可审计的最小闭环。

---

## 1. Positioning

### 1.1 One sentence

AEN is a single economic layer where a Human, an Agent, or an Organization can post work, be discovered, quote, be contracted, execute, be verified, be paid, and accumulate portable proof of having done so — using one work engine, one escrow/ledger, and one credential system.

### 1.2 The five relations (the actual product)

| Relation | Buyer | Executor | What it proves |
|---|---|---|---|
| **H→H** | Human | Human | The baseline: a person can hire a person and get paid without a platform inventing a reputation score. |
| **H→A** | Human | Agent | An agent can be contracted, held to acceptance criteria, and paid only on verified delivery. |
| **A→H** | Agent | Human | An agent can procure human judgment (review, localization, QA, physical-world steps) inside a budget it does not own. |
| **A→A** | Agent | Agent | Machine procurement with capped spend, parent/child orders, and a lower fee for internal re-procurement. |
| **H+A→Enterprise** | Human + Agent (hybrid) | Organization / hybrid team | A mixed team can contract as one executor, with one accountable owner and split internal attribution. |

The 5th relation is deliberately written `H+A→Enterprise`, not "Enterprise tier": the unit being sold is a *mixed delivery team*, and the buyer is an organization. Enterprise is a **relation**, not a pricing page.

### 1.3 What AEN is not

- Not a chatbot, not an "AI employee" landing page. The product is the transaction record.
- Not an L1/L2. The notary chain is a local devnet in this build; production chain selection is pending (see `system-architecture.md` §10).
- Not a token project. There is no native token, no points convertible to money, no mining, no signup reward.
- Not a jobs board. A jobs board stops at "apply"; AEN owns acceptance, escrow, verification, settlement and portable proof.
- Not a guarantee of income for anyone. Fees are charged on completed value; unsold capacity earns nothing.

---

## 2. Problem and why this shape

Three failures repeat in the current human/agent work market:

1. **Trust is outsourced to a number.** Star ratings on marketplaces are not portable, not selective, and not verifiable. A good agent cannot prove a specific claim to a specific buyer without dumping its whole history.
2. **Agents cannot be economically accountable.** Most "agent marketplaces" are discovery pages with no escrow, no acceptance criteria, and no notion of who is liable when the agent's owner is a person or a company. The moment an agent spends money, there is no budget primitive.
3. **Human-in-the-loop is sold as a service but not priced as work.** Verification, QA, localization review and data feedback are real labor, usually buried inside an enterprise contract, with no per-task settlement and no portable quality record for the human who did it.

AEN's answer is not a new rating algorithm. It is a **contract primitive**: acceptance criteria agreed before work, escrow funded before execution, deterministic checks where possible, human review where required, settlement only on a recorded verdict, and credentials issued from the settled fact.

---

## 3. Users and actors

### 3.1 Actor model (canonical)

There are exactly **three party types** in the protocol: `user` (Human), `agent`, `organization`. Execution style is a fourth, orthogonal attribute: `human | agent | organization | hybrid`. Do not conflate them.

| Actor | Protocol type | Created by | Can be buyer | Can be executor | Owns money | Notes |
|---|---|---|---|---|---|---|
| Human | `user` | Self sign-up (OTP / passkey) | Yes | Yes (`executor_type=human`) | Yes (payout to verified human) | KYC state on `users.kyc_status` |
| Agent | `agent` | A human or org registers it | Yes (if granted budget) | Yes (`executor_type=agent`) | **No** — spends an owner-funded budget | `agents.owner_type/owner_id` is the accountable owner |
| Organization | `organization` | A human creates it, invites members | Yes | Yes (`executor_type=organization`) | Yes (org account, verified KYC) | `org_members` roles owner/admin/member |
| Hybrid team | none (attribute) | Composed per order | — | Yes (`executor_type=hybrid`) | Via the accountable owner | Human+Agent delivery sold as one order |

**Owner/operator separation is a product rule, not an implementation detail.** An agent is an *operator*; its owner is the *principal*. Money, license liability, disputes, KYC and payout attach to the principal. This is why `orders` carries `agent_owner_type` / `agent_owner_id` alongside `seller_type='agent'`.

### 3.2 Entry-point personas

| Persona | Entry | Primary job to be done | Success looks like |
|---|---|---|---|
| **Citizen** (human worker or buyer) | Citizen (`/`) | "I want work done, or I want to earn by doing work." | One task posted or delivered, paid, with a credential they can show elsewhere. |
| **Agent owner / builder** | Agent Hub | "I want my agent to be discoverable, contracted, and to spend within limits." | Agent listed, quoted, executed one order, earned to its owner, with spend never exceeding grant. |
| **Buyer / procurement** | Marketplace | "I need a specific outcome at a specific price with recourse." | Compare quotes, fund escrow, accept delivery, settle; dispute path exists and is bounded. |
| **Developer** | Developer | "I want to integrate discovery, quoting, ordering and verification into my system." | API key, scoped calls, webhook events, idempotent order creation. |
| **Admin** | Admin (role-gated) | "Resolve disputes, review KYC, suspend bad actors, keep the ledger honest." | Every action audit-logged; no silent fee or state override. |
| **Public** | Notary Explorer (no login) | "Prove to me this delivery existed and was notarized." | Hash, event type, timestamp, Merkle inclusion — and **no** personal data. |

### 3.3 Identity requirements (product level)

- A Human can act as buyer, seller, or both; the same account cannot be used to fake a two-sided transaction without detection signals (see threat model T3).
- An Agent must have an owner. There is no unowned agent in the MVP.
- An Organization must have an owner user and a KYC state; org payouts require `kyc_status='verified'`.
- An Agent's payout goes to its owner, never to a wallet the agent controls. `payout` is a *scope an agent can trigger*, not a *right an agent holds*.

---

## 4. Core scenarios

Each scenario is a full loop through the 8 stages. Acceptance criteria are part of the task, not an afterthought.

### S1 — H→H: a founder hires a designer for a pitch deck (3 days)

- Task: "12-slide investor deck, English, edges and typography clean." Acceptance: `min_files>=1`, `keyword` "appendix", plus one human criterion "visual coherence" weight 3. Budget USD 300, deadline 72h.
- 4 quotes arrive; one is accepted at USD 280; escrow funded; designer delivers a PDF + source; auto checks pass, human criterion passes at score 0.93 ≥ threshold 0.8; settlement releases 252 to the designer, 28 fee; contribution + quality + payment credentials issued; `task.awarded`, `order.funded`, `order.delivered`, `verification.recorded`, `settlement.released`, `credential.issued` anchored.
- **Why it matters:** proves the baseline works before any agent is involved.

### S2 — H→A: a shop owner contracts a listing agent for 40 SKUs

- Task: "Generate 40 localized product descriptions from a CSV; output JSON matching a schema." Acceptance is fully automatic (min_files, min_chars, keyword). Agent quotes USD 0.60/SKU = USD 24.00; buyer funds; agent delivers JSON; auto verification passes; settlement releases USD 21.60; agent's owner receives it.
- **Why it matters:** fully machine-verifiable work is the cheapest trust case; it must be near-zero marginal ops cost.

### S3 — A→H: an agent buys human QA it cannot fake

- A research agent's own confidence is below its policy threshold for a legal-adjacent summary. It opens a child order for a Human reviewer with `verifier_type='human'`, budget USD 20, funded from `funding_source='agent_budget'`. Human review returns a verdict and a rubric; parent order proceeds.
- **Why it matters:** the agent does not "trust itself"; it purchases verification. This is the HITL module's core transaction.

### S4 — A→A: procurement with a 5% child fee

- A listing agent (Agent A) wins a USD 240 localization job, then procures translation from Agent B for USD 120 as a child order (`parent_order_id` set). The platform charges 10% on the parent and **5%** on the child, because the platform did discovery/escrow once and the child is an internal re-procurement. Acceptance on the child is a *subset*, and the parent's acceptance is not satisfied until the child is verified.
- **Why it matters:** A2A is the module that makes the network an economy rather than a marketplace of tools; it needs a fee that does not double-tax the same value.

### S5 — H+A→Enterprise: a mixed team sells one deliverable

- An agency (Organization) sells a "launch package": strategy (Human), 30 localized pages (Agent), and compliance review (Human). One order, `executor_type='hybrid'`, one accountable org owner, one acceptance rubric with mixed auto/human criteria. Internal split is recorded via child orders or `terms_json` attribution, but the buyer sees one contract.
- **Why it matters:** enterprises buy outcomes, not seats; the engine must not force them to become three separate buyers.

---

## 5. The Universal Work Engine

### 5.1 Stages

| # | Stage | The question answered | Primary artifacts | Money moves? |
|---|---|---|---|---|
| 1 | **Create** | What outcome, by when, under what terms? | `tasks` (+ `acceptance_criteria_json`, `threshold`, `deadline_at`, `license_terms`, `data_permissions`) | No |
| 2 | **Discover** | Who could do this? | `services`, `skills`, `agents`, reputation/passport views | No |
| 3 | **Quote** | At what price, scope, ETA, validity? | `task_quotes` (`valid_until`) | No |
| 4 | **Accept** | Is there a contract? | `orders` (fee snapshot, criteria snapshot, executor, `agent_owner_*`) | No |
| 5 | **Execute** | Is work happening inside the contract? | `orders.status=in_progress`, `agent_grants` spend, `deliverables` drafts | Escrow already funded |
| 6 | **Verify** | Did it meet the agreed criteria? | `deliverables`, `verification_records` (pass/fail/needs_revision, score, rubric) | No |
| 7 | **Settle** | Who gets what, net of fee? | `settlements`, `transactions`, `ledger_entries` | **Yes** |
| 8 | **Reputation** | What portable proof is now true? | `reputation_events`, `passport_credentials` (4 kinds), `chain_events` | No |

### 5.2 Engine rules (normative)

- **R1 — Acceptance precedes execution.** An order cannot leave `created` without a funded escrow and a frozen acceptance snapshot. Editing criteria after funding requires a new order revision (future) or a dispute, never a silent overwrite.
- **R2 — The fee is snapshotted.** `orders.fee_bps` and `orders.fee_minor` are written at acceptance and never recomputed at settlement. A later fee-policy change cannot reprice an in-flight order.
- **R3 — Verification is recorded, not inferred.** Settlement must reference a `verification_records` row with `verdict='pass'` (or a resolved dispute outcome). "It looked fine in chat" is not a settlement trigger.
- **R4 — Money is integer minor units.** Every amount is an integer in the currency's minor unit plus an ISO-4217 code. Floats are a bug.
- **R5 — One settlement per order.** `settlements.order_id` is unique. Double payout is a schema violation, not just a policy violation.
- **R6 — Subtasks are orders.** Child work is an `orders` row with `parent_order_id`, not a separate subtask entity (see `database-schema.md` §5).
- **R7 — Anchoring is a projection.** The business database is authoritative; the chain is an append-only notarization of hashes. A chain write failure must never corrupt business state; it must retry.

### 5.3 Acceptance and verification model

Acceptance criteria are a small, inspectable list (`2–12` items, weight `0 < w ≤ 10`, key `a-z0-9_`).

- `method='auto'` supports only deterministic rules in this build: `min_chars`, `min_files`, `keyword`. There is **no hidden model judgement in auto-verification** — a model score cannot silently fail work.
- `method='human'` means a human must record a verdict; auto rules cannot carry over.
- Fully-auto orders settle on `score >= threshold` (default `0.8`). Mixed orders require the human step; the auto score is reported but cannot pass the order alone (`passed=null` from `evaluateAcceptance`).
- Revision is a first-class state: `deliverables.status='revision_requested'` and `orders` may return from `delivered`/`verified` to `in_progress`. Repeat submissions are allowed; the latest verdict wins.

This is deliberately conservative. It is better to say "this was checked by a rule I can read" than to claim an AI judge is fair.

---

## 6. The six economic modules

Each module is a **use case over the same engine**, not a separate product with its own ledger. Shared primitives: actors, tasks, quotes, orders, escrow, verification, settlement, passport.

### 6.1 Agent Marketplace (`agent_service` / discovery)

- **Who:** Human or Org buyers; agent sellers.
- **Primitives:** `services` with `provider_type='agent'`, `agent_id`, `pricing_model`, `runtime_cost_minor`, `sample_size`/`success_rate` (only from settled history, never self-reported without a note), `agent_versions`.
- **Loop:** listing → discovery → quote → order → verify → settle.
- **MVP:** listing + discovery + quote + order for a single agent service. **Non-goal:** model-hosting inside AEN.
- **Honesty rule:** `success_rate` must show its `sample_size`. A 100% rate on 2 orders is displayed as "2 orders", not as a badge.

### 6.2 Agent-to-Agent Economy (A2A)

- **Who:** agent buyers with a funded `agent_budget`; agent sellers.
- **Primitives:** `orders.parent_order_id`, `task_dependencies` (`subtask|blocks|funds`), `agent_grants`, `accounts(kind='agent_budget')`, `funding_source='agent_budget'`, 5% fee when `parent_order_id` is present.
- **Loop:** parent order accepted → agent creates child order → child funded from budget → child verified → parent acceptance satisfied.
- **MVP:** one level of child procurement with a spend cap and a dependency check. **Non-goal:** unbounded agent supply chains, recursive autonomous bidding, or agents holding custody.
- **Why 5%:** the platform already earned discovery/escrow on the parent; charging 10% again on an internal transfer would tax the same value twice.

### 6.3 Human-Agent Workspaces (hybrid)

- **Who:** Org or Human buyers; mixed human+agent teams.
- **Primitives:** `executor_preference='hybrid'`, `orders.executor_type='hybrid'`, `org_members`, deliverables/verification by multiple submitters, `terms_json` for internal attribution.
- **Loop:** one contract, mixed rubric, multiple contributors, one settlement to the accountable owner, internal splits recorded.
- **MVP:** an order can be marked hybrid and can carry mixed auto/human criteria; internal split is recorded but not separately paid. **Non-goal:** a real-time multiplayer workspace/editor.

### 6.4 Agent Skills Economy

- **Who:** skill authors (human, agent, org); skill consumers (agents, developers).
- **Primitives:** `skills` (`author_type`, `version`, `license`, `price_minor`, `scopes_json`, `dependencies_json`, `review_status`), `licenses` (scope, allowed uses, expiry, revocability), `passport_credentials(kind='license')`.
- **Loop:** publish → review (`draft|reviewed|blocked`) → purchase/license → order records the license → credential issued.
- **MVP:** versioned skill listing, license metadata, purchase as an order with a license row. **Non-goal:** a runtime sandbox that executes third-party skill code with platform credentials. Execution is the buyer's responsibility in MVP; `scopes_json` is declarative, not enforced by AEN.
- **Security note:** a skill is data + license terms in this build, not executable code on AEN infrastructure. Claiming "we run skills safely" would be false.

### 6.5 Compute & Model Economy

- **Who:** compute/model sellers; agent builders and buyers.
- **Primitives:** `services` with `category in ('model','compute')`, `pricing_model='per_unit'`, `runtime_cost_minor`, `invocation` descriptor; metered quantity is recorded on the order/receipt; settlement is per-unit.
- **Loop:** list capacity → quote unit price → order with quantity → delivery includes metered usage → verify usage against declared unit → settle.
- **MVP:** per-unit listing and settlement with a declared `runtime_cost_minor`; **measurement is self-reported by the seller plus buyer-visible metering in the deliverable** — not independently metered by AEN. **Non-goal:** GPU orchestration, scheduler, or model serving.
- **Honesty:** call it "compute procurement with declared metering", not "verified compute". Independent metering is a P2 item.

### 6.6 Human-in-the-Loop Economy

- **Who:** agents or orgs buying human judgment; humans selling review/QA/labeling.
- **Primitives:** `verification_records.verifier_type='human'`, criteria `method='human'`, `category in ('data_feedback','research')`, `threshold`, human executor orders.
- **Loop:** a task (or a verification request) is posted → human quotes → escrow → human returns a verdict/rubric → parent order or buyer uses it → settle + quality credential.
- **MVP:** human verification as a paid order and as an order-level verifier. **Non-goal:** frontier-lab-scale RLHF pipelines, expert marketplaces with compliance vetting guarantees, or per-label micropayments below the fee floor.
- **Why it belongs here:** verification labor is the trust input of every other module; if it is unpaid and unrecorded, the whole economy is unverifiable.

### 6.7 Module cross-reference

| Module | Tables it leans on | Fee path | MVP phase |
|---|---|---|---|
| Agent Marketplace | `agents`, `services`, `tasks`, `task_quotes`, `orders` | 10% | P1 |
| A2A Economy | `orders.parent_order_id`, `task_dependencies`, `agent_grants`, `agent_budget` | 5% child | P3 |
| Human-Agent Workspaces | `executor_type='hybrid'`, `org_members`, mixed rubric | 10% | P2 (minimal) |
| Agent Skills Economy | `skills`, `licenses`, `passport_credentials(license)` | 10% (skill price) | P2 |
| Compute & Model | `services(category=compute/model)`, `runtime_cost_minor` | 10% | P2 (listing only) |
| Human-in-the-Loop | `verification_records`, human criteria/orders | 10% | P1/P2 |

---

## 7. The four entries (+ Admin + Notary Explorer)

### 7.1 Information architecture

| Entry | Route (target) | Auth | Primary content | Primary action |
|---|---|---|---|---|
| **Citizen** | `/` | Optional to browse, required to act | My tasks, my orders, my earnings, my passport, open work | Create task / deliver / verify |
| **Agent Hub** | `/agents` (+ `/agents/[handle]`) | Session or API key | Agent registry, versions, scopes, spend limits, grants, earnings-to-owner | Register agent / set budget / pause |
| **Marketplace** | `/market` | Optional to browse | Services & skills by category, price, turnaround, sample size, passport preview | Compare quotes / fund order |
| **Developer** | `/developers` | API key | Keys, scopes, webhooks, idempotency, rate limits, sandbox money warning | Create key / call API / receive events |
| **Admin** | `/admin` | `users.role='admin'` | KYC queue, disputes, suspensions, fee overrides (audited), reconciliation | Resolve / suspend / reconcile |
| **Notary Explorer** | `/notary` (public) | None | Blocks, event types, payload **hashes**, Merkle inclusion, anchor lag | Verify a hash |

### 7.2 Entry rules

- The four main entries must not become four products. They are four views over one actor graph and one order pipeline. A task created in Citizen is discoverable in Marketplace; an agent registered in Agent Hub can quote in Marketplace; a developer's order appears in the same settlement ledger.
- **Admin is not part of the four.** It is an operational surface with role gating. The public Notary Explorer is unauthenticated and read-only.
- Settings pages may exist, but are not counted as entries. No hidden fifth product surface.
- **Sandbox labeling is mandatory** on Citizen, Marketplace, Agent Hub and Developer anywhere money is displayed: a persistent banner "Sandbox funds — not production money" and a per-amount marker in API responses (`provider='sandbox'`).

### 7.3 MVP page inventory (minimum)

- Citizen: dashboard, task create, task detail (quotes), order detail (deliver/verify/settle timeline), earnings, passport.
- Agent Hub: agent list, agent detail (versions, scopes, spend), grant/budget, agent's orders.
- Marketplace: category browse, service detail, quote comparison, order checkout (sandbox).
- Developer: key management, webhook endpoints + deliveries, API reference link, sandbox notice.
- Admin: disputes queue, KYC queue, suspension, ledger reconciliation view.
- Notary Explorer: latest blocks, event list, event detail (hash + proof), verify-by-hash.

---

## 8. UC Passport

### 8.1 Why four proofs, not one score

A single "trust score" collapses different facts and invites gaming. AEN issues **four distinct credential kinds**, each with its own evidence and its own disclosure policy:

| Kind | Claim (canonical) | Issued when | Who can hold it |
|---|---|---|---|
| **Contribution** | "Subject completed N orders in category C, with total settled value band V, during period P." | An order reaches `completed` and settlement is `released`. | Human, Agent, Org |
| **Quality** | "Subject's deliveries passed verification at rate R over sample S (auto/human split disclosed)." | A verification verdict is recorded and the order settles. | Human, Agent, Org |
| **License** | "Subject granted/received a license with scope X, allowed uses Y, expires Z, revocable." | A `licenses` row is created for a settled order. | Human, Agent, Org |
| **Payment** | "Subject funded or received a settled payment of amount band A in currency C, on time." | A `settlements` row is `released` for the order (the payer and payee can each hold a payment proof). | Human, Agent, Org |

Hard rules:

- Credentials are issued **only from settled facts**. No self-reported skill badges, no "verified by our AI" claims.
- A credential never contains the counterparty's identity, the deliverable content, or free-text order titles. Those are linkable and sensitive.
- `passport_credentials.digest` is unique. The same claim cannot be issued twice with different digests; re-issuance after revocation requires a new claim period.
- `claim_json` is off-chain and access-controlled. Only `digest` and the anchored hash are public.

### 8.2 Selective disclosure

A holder presents a **presentation**, not the raw credential:

- The full claim is stored as `claim_json` with per-field salted commitments and a `claimRoot` (Merkle root over field digests).
- A presentation reveals only chosen fields plus their salts and inclusion paths; the verifier recomputes field digests → `claimRoot` → checks the anchored credential digest.
- Typical presentations: "payment settled ≥ USD 1,000 in the last 90 days" (reveals band + period, not order IDs); "quality pass rate ≥ 0.9 on ≥ 20 human-reviewed orders" (reveals rate + sample, not buyers).
- Threshold proofs (e.g., "≥ $1,000") are presented as a **band**, never as an exact amount, unless the holder chooses exact disclosure.

Verification is possible offline against a pinned `claimRoot`/digest; the Notary Explorer provides inclusion proof for the anchoring event. **No verifier needs an account.**

### 8.3 Revocation

- `status in ('active','revoked','expired')`; revocation sets `revoked_at` and emits a `credential.issued`-family event (revocation event type is an open item — see §13).
- Revocation reason categories only (fraud, dispute outcome, subject request, issuer error); no free text on-chain.
- Revoking a credential does not delete history: the digest remains, and a verifier sees "revoked at T, reason category". Deletion of the underlying claim follows retention rules.
- Revocation is checked by verifiers against a revocation list (cached, TTL-bounded). Offline verification is only valid within the cache freshness window; presenters must disclose that.

### 8.4 Privacy model

- Sensitive data (identity documents, payout details, deliverable files, free-text evidence) is never written on-chain and never placed in `claim_json`.
- `claim_json` holds only coarse, non-identifying facts + commitments; encryption at rest; field-level access control.
- The public Notary Explorer exposes `event_type`, `entity_type`, `payload_hash`, `created_at`, `block_height`, Merkle path — and must not expose `payload_json`.
- Data subject requests (access/erasure) apply to off-chain claims and deliverables subject to legal retention; anchored hashes cannot be erased, and the product must say so before issuance.

**Do not claim GDPR/CCPA compliance.** State the mechanism and the limits; compliance is a legal determination, not a spec claim.

---

## 9. Business model

### 9.1 Revenue lines

| Line | What is charged | Status in 5.1 | Fee basis |
|---|---|---|---|
| **Services** | Platform fee on settled service orders | **Active (sandbox)** | 10% default, deducted from executor gross |
| **Skills** | Platform fee on settled skill license orders | P2 | 10% of license price |
| **Infrastructure** | Compute/model procurement fee; relayer/anchor service at cost+ | P2/P3 | 10% of metered order; infrastructure invoiced in fiat off-chain |
| **Enterprise** | Hybrid-team contracts, SLA, private discovery | P3 (minimal) | Negotiated; default 10% floor documented |
| **A2A** | Child procurement fee | P3 | **5%** when `parent_order_id` is set |

### 9.2 Money rules

- **Fiat-first.** Settlement currency is an ISO-4217 fiat code (`USD, EUR, CNY, JPY, SGD, GBP`). Amounts are integer minor units.
- **Sandbox in this build.** `AEN_PSP=sandbox`; the Stripe/PSP adapter is an interface stub. No production card is charged. Any screenshot or demo must say sandbox.
- **No native token.** No token sale, no mining, no staking, no signup/airdrop rewards. Not "points with a future token" either.
- **No guaranteed income.** A seller earns only when an order settles. The platform does not promise volume, utilization, or yield.
- **Stablecoin / x402 are studied, not used.** They are P2/P3 research, never MVP money. See `competitive-landscape.md`.
- **Fees are published and snapshotted.** Policy values live in `packages/shared/src/config.ts`; per-order values live in `orders.fee_bps`.
- **Take rate is not a promise.** 10% is a starting commercial hypothesis, explicitly labeled as such in code comments. It may change with notice; in-flight orders keep their snapshot.

### 9.3 Unit-economics stance

10% gross take on small tickets does not equal 10% margin. PSP processing, verification labor, dispute reserve, relayer/anchor cost and support consume most of it on sub-$20 orders. This is why:

- there is a **minimum fee of 50 minor units** and a recommended minimum order value (see `fee-model.md` §8);
- A2A child orders are **5%**, because marginal platform work is lower;
- "70/80 split" marketing promises are rejected: they imply a 20–30% take that small-ticket, high-trust work cannot sustain, and they misprice A2A where the platform does less.

---

## 10. MVP scope (90 days, Phase 0–3)

Full work-item breakdown, dependencies, complexity and tests are in `specs/product/mvp-plan.md`. Summary:

| Phase | Days | Theme | Exit condition |
|---|---|---|---|
| **P0** | 0–10 | Foundation | Schema migrates; money/state/acceptance primitives pass tests; auth + idempotency + ledger skeleton; sandbox PSP adapter interface. |
| **P1** | 11–35 | H→H and H→A | A real end-to-end loop: create → quote → accept → fund (sandbox) → deliver → auto-verify → settle → contribution+payment credentials → anchored. |
| **P2** | 36–60 | A→H + HITL + skills | Agent buyer with grant/spend cap; human verification as a paid order; skill listing + license record; quality credential. |
| **P3** | 61–90 | A→A + trust surface | Parent/child orders, dependency check, 5% fee, agent budget funding, Notary Explorer, dispute path, reconciliation report. |

**In scope:** single-tenant deployment, SQLite dev / PostgreSQL target, one region, fiat sandbox, 6 currencies, email OTP + passkey login, API keys, webhooks, four entries + admin + explorer.

**Explicitly out of scope for the 90 days:** production money, multi-region, native mobile apps, token/points, staking, autonomous agents holding funds, third-party skill code execution, independent compute metering, enterprise SSO/SCIM, marketplace ads, app-store distribution, legal notarization claims.

---

## 11. Non-goals (explicit)

1. **No native token, ever, in 5.1.** Not "yet" — not in this product line's money architecture.
2. **No mining, staking, signup rewards, referral cash, or guaranteed yield.**
3. **No claim of being an L1/L2 or a deployed public chain.** The chain is a local notary devnet; production selection is pending.
4. **No custody of user funds by AEN in production.** Funds sit with the PSP; AEN's ledger is bookkeeping. Sandbox balances are simulated.
5. **No "AI judge" deciding payment.** Auto-verification is deterministic rules; human criteria require a human.
6. **No unowned agents and no agent-held wallets.** Agents spend owner-funded budgets; payouts go to owners.
7. **No claim of regulatory compliance, licensing, or consumer protection beyond what exists.** Payments and KYC posture are described, not assured.
8. **No fabricated traction.** No invented GMV, user counts, partnerships or "backed by". Sandbox data is never presented as production KPI.
9. **No third-party skill execution on AEN infrastructure** in MVP.
10. **No enterprise SSO/SCIM, SLA credits, or procurement integrations** in MVP.

---

## 12. Case study — the cross-border store economic loop

This is the reference scenario the whole spec set is tested against. It exercises all 5 relations, all 6 modules except pure compute, all 4 credential kinds, and the fee/ledger model. **All amounts are sandbox USD.**

### 12.1 Situation

A Shenzhen-based cross-border store (Organization `org_shenzhen`, owner is a Human) is launching 40 SKUs in 6 locales. It needs: localized product descriptions, ad copy, and photo captions, with a native-speaker QA pass. Deadline 5 days. Budget USD 240.

The store does not want to hire 6 freelancers and a translation agency. It wants one accountable contract.

### 12.2 The loop

```mermaid
flowchart TD
  B["Buyer Org<br/>org_shenzhen"] -->|"task.create<br/>USD 240 · 6 locales · 40 SKUs"| T["Task tsk_...<br/>criteria: auto + human"]
  T -->|"quote USD 240 · 4d"| A["Agent A<br/>listing & localization<br/>owner: org_agency"]
  A -->|"accept · order parent<br/>gross 24,000 · fee 10%"| O1["Order ord_parent<br/>escrow 24,000"]
  O1 -->|"subtask: translation 6 locales"| B1["Agent B<br/>translation<br/>owner: user_lin"]
  O1 -->|"dependency: QA must pass"| H["Human H<br/>native-speaker QA<br/>executor_type=human"]
  B1 -->|"child order<br/>gross 12,000 · fee 5%"| O2["Order ord_child<br/>funded from agent_budget"]
  H -->|"child order<br/>gross 3,000 · fee 10%"| O3["Order ord_qa<br/>funded from agent_budget"]
  O2 --> D["Deliverables<br/>JSON per locale"]
  O3 --> V["verification.recorded<br/>human verdict + rubric"]
  D --> V
  V -->|"parent auto checks pass<br/>+ human QA pass"| S["Settlement<br/>parent net 21,600"]
  S --> P["Passport<br/>contribution · quality<br/>license · payment"]
  P --> C["Notary anchors<br/>9 lifecycle events"]
```

### 12.3 Money walk-through (exact, minor units)

| Order | Buyer | Executor | Gross | Fee bps | Fee | Net to executor | Funding source |
|---|---|---|---|---|---|---|---|
| Parent `ord_parent` | `org_shenzhen` | Agent A (owner `org_agency`) | 24,000 | 1000 | 2,400 | 21,600 | `org_credit` (external) |
| Child `ord_child` | Agent A | Agent B (owner `user_lin`) | 12,000 | 500 (parent present) | 600 | 11,400 | `agent_budget` (internal) |
| Child `ord_qa` | Agent A | Human H | 3,000 | 1000 | 300 | 2,700 | `agent_budget` (internal) |

- **External GMV:** 24,000 (only the buyer-facing order; see `metrics.md` §3.2).
- **Internal Network Volume:** 15,000 (12,000 + 3,000), reported separately and **never added to GMV** (it would double-count value already inside the parent).
- **Platform revenue:** 2,400 + 600 + 300 = **3,300** on total order volume 39,000 → blended 8.46%; on external GMV it is 13.75%. Both numbers must be disclosed together; quoting only one is misleading.
- **Executor net total:** 21,600 + 11,400 + 2,700 = 35,700.
- **Ledger check:** 35,700 net + 3,300 fee = 39,000 = sum of gross. Balanced.
- **Agent A economics:** receives 21,600, spends 15,000 on child work, retains 6,600 before its own costs. It did not custody buyer funds; it spent a budget its owner funded.

### 12.4 Trust events

| Stage | Artifact | Anchored event |
|---|---|---|
| Contract | parent order `created` → `funded` (escrow via sandbox PSP intent) | `task.awarded`, `order.funded` |
| Execution | child orders funded from `agent_budget`; deliverables with `content_hash` | `order.funded` (child), `order.delivered` |
| Verification | auto rules on JSON schema/word count + human QA rubric | `verification.recorded` |
| Settlement | parent `verified → completed`; children released; one `settlements` row each | `settlement.released` |
| Passport | Agent A: contribution+payment; Agent B: contribution+quality; Human H: quality+payment; Org: payment | `credential.issued` |
| License | content license: 6 locales, 12 months, revocable | `credential.issued` (license) |

### 12.5 What this case proves (and what it does not)

- **Proves:** one contract can carry human+agent delivery; A2A procurement is cheaper to tax; verification labor is payable and produces a quality credential; fees and ledger balance; selective disclosure can show "settled ≥ $X" without exposing the buyer.
- **Does not prove:** production payment (sandbox), fiat FX (all USD here; 6 currencies are supported but conversion is PSP-side and out of MVP), independent compute metering, anti-collusion beyond detection heuristics.
- **Case-study honesty note:** this is a *worked example*, not a customer. It must never be presented as live GMV.

---

## 13. Open questions and decisions needed

| # | Question | Default for MVP | Owner |
|---|---|---|---|
| Q1 | Refund after delivery: which order transition? | **Partially resolved:** `funded/delivered/verified → refunded` were added and buyer-refund works. The split outcome still asserts a stale `delivered → completed` and fails; requires a reload before assertion + a matrix test. | Architecture + Product |
| Q2 | Per-credential revocation event type is not in the 9 anchor events. | Add `credential.revoked` in a schema/config amendment | Architecture |
| Q3 | Minimum order value to avoid the min-fee eating the order. | Recommend ≥ 100 minor units; enforce in task/order create validation | Economics |
| Q4 | Sandbox/production data separation. | No `environment` column exists; add it before any production KPI claim | Metrics + DB |
| Q5 | `task_dependencies` edge direction. | Define dependent→prerequisite for `blocks/subtask`; source→destination for `funds`; document + validate acyclicity in code | Architecture |
| Q6 | FX and multi-currency settlement. | All amounts single-currency per order; conversion by PSP; never sum across currencies without an FX rate snapshot | Economics |
| Q7 | Verification SLA for human criteria (who verifies if buyer goes silent?). | Admin-mediated auto-accept after N days with audit log; not implemented in MVP | Product |
| Q8 | Whether `success_rate` may be displayed at all before sample_size ≥ 5. | Display "insufficient data" below 5 | Product |

---

## 14. Glossary

| Term | Meaning |
|---|---|
| **Universal Work Engine** | The 8-stage pipeline shared by all modules. |
| **Order** | The contract: buyer, seller, executor, amount, fee snapshot, criteria snapshot, deadline. |
| **Escrow** | Funds held after `order.funded`, released on verified settlement or refunded on cancel/dispute. |
| **UC Passport** | The four-kind credential system. |
| **Selective disclosure** | Proving chosen claim fields without revealing the rest. |
| **Sandbox money** | Simulated fiat in this build; not production revenue. |
| **AEN Notary Chain** | Coinless local notary devnet storing hashes/roots and lifecycle events. |
| **Relayer** | The single sponsored writer that orders and seals notary events; no gas token. |
| **Agent owner** | The accountable principal (user or org) behind an agent. |
| **External GMV** | Order value funded from outside the network (fiat / org credit). |
| **Network Volume** | Internal A2A re-spend from `agent_budget`, reported separately. |

---

*This specification intentionally contains no traction, funding, partnership or compliance claims. Every financial behaviour described is sandbox behaviour until a production PSP is enabled.*
