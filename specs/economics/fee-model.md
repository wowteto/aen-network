# AEN 5.1 — Fee Model and Unit Economics

**Deliverable:** fee policy (supporting D1/D5)
**Canonical constants:** `packages/shared/src/config.ts` — `PLATFORM_FEE_BPS_DEFAULT=1000`, `PLATFORM_FEE_BPS_A2A=500`, `MIN_FEE_MINOR=50`
**Canonical math:** `packages/shared/src/money.ts` — `feeFor`, `splitSettlement`; `platformFeeBpsFor` in `config.ts`
**Settlement implementation:** `apps/api/src/work.ts` — `releaseOrder`, `createSubtask`, `resolveDispute`
**Date:** 2026-12-11

> **中文摘要**
> 默认服务费 10%（1000 bps），A2A 子订单 5%（500 bps），最低 50 个最小货币单位，手续费**从执行方总额中扣除**，绝不悄悄加到买方价格上。
> 手续费在接单时**快照**到订单（`fee_bps`/`fee_minor`），结算时不再重算，改价不影响在途订单。
> 10% 不是 10% 利润：卡组织成本、打款、人工验收、争议准备金、公证与支持会把小额订单吃成负毛利；本文给出可核算的公式与示例。
> 因此设置最低订单金额建议（卡支付约 15 美元、内部预算约 6 美元），否则最低手续费会吞掉整单。
> 不做"70/80 分成"承诺：那意味着 20–30% 抽成，在小额、高信任、需托管的场景里不可持续，也与"不承诺收益"自相矛盾。
> 没有代币，就不能用增发补贴费率；费率必须靠真实费用结构站得住。
> 本版本资金为**沙盒**，所有示例都是沙盒金额与**假设**成本，不是已实现的收入。

---

## 1. Fee policy

### 1.1 Published values

| Parameter | Value | Meaning |
|---|---|---|
| `PLATFORM_FEE_BPS_DEFAULT` | **1000 bps = 10%** | Default on a buyer-facing service order |
| `PLATFORM_FEE_BPS_A2A` | **500 bps = 5%** | Any order created with `parent_order_id` (agent-to-agent / agent-to-human child procurement) |
| `MIN_FEE_MINOR` | **50 minor units** | Floor per order, applied only when gross > 0 |
| Hard cap | `bps ≤ 5000` (50%) | `feeFor` throws above this |
| Fee cap | `fee ≤ gross` | `feeFor` clamps; a tiny order can never owe more than it is worth |
| Who pays | **Executor** (deducted from gross) | Buyer pays `gross`; executor receives `net`; platform receives `fee` |

### 1.2 Precedence (verified)

```
platformFeeBpsFor({ executorType, parentOrderId, override }):
  if override is a number        -> override
  else if parentOrderId is set   -> 500
  else                           -> 1000
```

Three important facts:

1. **`executorType` is accepted but unused for pricing.** A 5% rate is triggered by *being a child order*, not by *being an agent*. An agent selling a top-level service pays 10%; a human subcontracted by an agent pays 5% because the order has a parent. This is deliberate (the platform already monetized the parent) but the parameter name is misleading. Do not assume "agent = 5%".
2. **`override` is unauthenticated at the function level.** `work.ts` never passes it today. Any future caller must gate override behind `role='admin'` + audit; it must never be a client-supplied field.
3. **The fee is snapshotted per order** (`orders.fee_bps`, `orders.fee_minor`). Changing env vars does not reprice in-flight orders. `settlements` stores the resulting `gross/fee/net` but not `fee_bps` (recover from the order).

### 1.3 What is charged (and what is not)

| Line | Charged? | Basis | Status |
|---|---|---|---|
| Service order | Yes | 10% of settled gross | Implemented |
| A2A child order | Yes | 5% of settled gross | Implemented (`createSubtask`) |
| Skill license order | Yes (policy) | 10% of license price | Order path planned |
| Compute/model per-unit | Yes (policy) | 10% of metered amount | Listing only |
| Enterprise hybrid | Yes (policy) | Negotiated, 10% documented floor | Planned |
| Listing / publishing | No | — | — |
| Signup / subscription | No | Developer/Agent Hub free in MVP | — |
| Payout | No platform fee; PSP may charge | Pass-through | Planned |
| Refund before release | No fee earned | Escrow returns in full | Implemented |
| Dispute refund after release | Fee reversed proportionally | Only the released portion is fee-bearing | Buyer-refund works; split still broken (§5.5) |

---

## 2. Fee arithmetic

### 2.1 Formula (exact, code-accurate)

```
raw  = round(gross * bps / 10000)          // Math.round: half-up
fee  = max(raw, gross > 0 ? minFee : 0)    // floor only for positive orders
fee  = min(fee, gross)                     // never exceed gross
net  = gross - fee
```

- All values are **integer minor units**. `round` is half-up (`Math.round`), not banker's rounding.
- `gross` must be a non-negative safe integer; `bps` must be an integer in `[0, 5000]`.
- `net` is derived by subtraction, never independently rounded. There is no "penny allocation" across multiple payees in this build.
- Rounding direction always benefits the **platform** by at most 1 minor unit when the exact fee is `x.5`; document it, do not hide it.

### 2.2 Worked examples (USD, 2 decimals)

| Gross (minor) | Display | bps | raw | min applied? | cap applied? | **Fee** | **Net** | Effective take |
|---|---|---|---|---|---|---|---|---|
| 24,000 | $240.00 | 1000 | 2,400 | no | no | **2,400** | **21,600** | 10.00% |
| 24,000 | $240.00 | 500 | 1,200 | no | no | **1,200** | **22,800** | 5.00% |
| 12,000 | $120.00 | 500 | 600 | no | no | **600** | **11,400** | 5.00% |
| 3,000 | $30.00 | 1000 | 300 | no | no | **300** | **2,700** | 10.00% |
| 1,200 | $12.00 | 1000 | 120 | no | no | **120** | **1,080** | 10.00% |
| 1,311 | $13.11 | 1000 | 131 | no | no | **131** | **1,180** | 9.99% |
| 300 | $3.00 | 1000 | 30 | **yes → 50** | no | **50** | **250** | **16.67%** |
| 100 | $1.00 | 1000 | 10 | **yes → 50** | no | **50** | **50** | **50.00%** |
| 50 | $0.50 | 1000 | 5 | **yes → 50** | **yes → 50** | **50** | **0** | 100% |
| 49 | $0.49 | 1000 | 4 | **yes → 50** | **yes → 49** | **49** | **0** | 100% |
| 9,999 | $99.99 | 1000 | 1,000 | no | no | **1,000** | **8,999** | 10.00% |
| 5 | $0.05 | 500 | 0 | **yes → 50** | **yes → 5** | **5** | **0** | 100% |
| 0 | $0.00 | 1000 | 0 | no | no | **0** | **0** | — |

### 2.3 The minimum-fee trap

The floor is **not** a percentage; it is an absolute 50 minor units. Consequences:

- At 10%, the floor binds below **500 minor** ($5.00): every order under $5 pays a flat $0.50, i.e. an effective rate above 10%.
- Below **50 minor** ($0.50), the cap binds and `net = 0`. The executor works for nothing and the platform takes 100%.
- This is intentional protection against processing costs, but it makes sub-$5 work uneconomic. The product must either set a minimum order value or show the effective fee before acceptance.

**Recommendation:** enforce `MIN_ORDER_MINOR`:
- **card-funded orders: 1,500 minor ($15.00)** (see break-even §4.3)
- **agent-budget-funded orders: 600 minor ($6.00)**
This is a policy constant not present in `config.ts`; it must be added and validated at task/order creation.

---

## 3. Cost model per order

### 3.1 Cost lines

| Symbol | Line | Driver | Notes |
|---|---|---|---|
| `c_acq` | Payment acquisition | `p% × G + c_fixed` | Card/PSP benchmark, **not** an AEN contract; internal budget transfers have `c_acq = 0` |
| `c_pay` | Payout | fixed per payout, amortized over orders per batch | Batch to reduce fixed cost |
| `c_ver` | Verification labor | `minutes × rate_per_minute` | 0 for fully-auto orders; material for human criteria |
| `c_sup` | Support / ops | fixed per order | Disputes, KYC review, manual confirmation |
| `c_res` | Refund & chargeback reserve | `d% × G` | Expected loss; card chargebacks can exceed the fee |
| `c_anchor` | Notary/anchor | per event, amortized over a seal batch | Devnet compute + future external chain/timestamp cost |
| `c_infra` | Hosting/DB/storage | per order amortized | Small at MVP scale |
| `c_tax` | VAT/GST/sales tax | rate × fee revenue | **Not** COGS; reduces net revenue, jurisdiction-specific |

### 3.2 Illustrative assumptions (explicitly labeled)

> These are **planning assumptions**, not quoted prices from any provider. They exist to show the shape of the economics. Replace with real PSP invoices before any pricing decision.

| Assumption | Value | Basis |
|---|---|---|
| Card acquiring | 2.9% + 30 minor ($0.30) | Common USD card benchmark (unverified for AEN's future merchant terms) |
| Internal budget transfer | 0% | Ledger movement only; no acquirer |
| Payout | 25 minor per payout | Batch amortized; varies by rail/region |
| Support | 20 minor per order | Ops allocation |
| Refund/dispute reserve | 1.0% of G | Assumption |
| Anchor | 5 minor per order | Devnet ~0 compute + future external cost amortized |
| Human verification | 50 minor/min, 2 min = 100 minor | $30/hour reviewer, 2 minutes |

### 3.3 COGS formula

```
C = c_acq + c_pay + c_ver + c_sup + c_res + c_anchor + c_infra
```

---

## 4. Margin

### 4.1 Definitions

```
R (revenue per order)      = fee_minor (+ infra fees, 0 in MVP)
M (contribution per order) = R - C
Order margin %             = M / G
Revenue margin %           = M / R
Portfolio margin %         = (ΣR - ΣC) / ΣG
Break-even take rate bps*  = (C / G) * 10000
```

Use **contribution margin**, not gross margin: it includes variable ops and reserves. Do not report "10% margin"; report "10% take rate, X% contribution".

### 4.2 Worked examples (with §3.2 assumptions)

**A. H→H, $12.00 card-funded, auto-verified**

| Line | Minor |
|---|---|
| G | 1,200 |
| R (10%) | 120 |
| c_acq (2.9% + 30) | 65 |
| c_pay | 25 |
| c_ver (auto) | 0 |
| c_sup | 20 |
| c_res (1%) | 12 |
| c_anchor | 5 |
| **C** | **127** |
| **M** | **−7** |
| Order margin | **−0.6%** |
| Revenue margin | **−5.8%** |

At $12 with these assumptions, a 10% fee **loses money** on a card-funded auto-verified order. The fixed $0.30 acquiring fee dominates.

**B. A2A child, $120.00 budget-funded, auto-verified**

| Line | Minor |
|---|---|
| G | 12,000 |
| R (5%) | 600 |
| c_acq | 0 (internal) |
| c_pay | 25 |
| c_ver | 0 |
| c_sup | 20 |
| c_res | 120 |
| c_anchor | 5 |
| **C** | **170** |
| **M** | **430** |
| Order margin | **3.6%** |
| Revenue margin | **71.7%** |

A2A is structurally more profitable per revenue unit because there is no acquirer fixed fee and the platform does less discovery work. This is the economic reason for the 5% rate — not generosity.

**C. H→A, $3.00 card-funded**

| Line | Minor |
|---|---|
| G | 300 |
| R (floor) | 50 |
| c_acq | 39 |
| c_pay | 25 |
| c_sup | 20 |
| c_res | 3 |
| c_anchor | 5 |
| **C** | **92** |
| **M** | **−42** |

Sub-$5 card orders are loss-making even at a 16.7% effective rate. Hence the minimum-order recommendation.

### 4.3 Break-even order size (derived)

Card-funded, 10% take, assumptions above:

```
0.10G = 0.029G + 30 + 25 + 20 + 0.01G + 5
0.061G = 80
G = 1,311 minor  ≈ $13.11
```

Budget-funded, 5% take (child), assumptions above:

```
0.05G = 25 + 20 + 0.01G + 5
0.04G = 50
G = 1,250 minor  ≈ $12.50
```

(If a human verification is required, add 100 minor to C: break-even rises to ~$14.75 card / ~$15.00 budget.)

**Implication:** with a flat 10% and a $0.30 acquiring fee, work below ~$13 cannot be profitable per order. A platform that promises 70/80 splits on $10 tasks is either subsidizing, hiding fees, or losing money.

### 4.4 Portfolio note

Portfolio margin is not the average of order margins. Mix matters:

- A2A share ↑ → margin ↑ (no acquiring, less support per dollar).
- Human-verified share ↑ → margin ↓ (verification cost).
- Dispute rate ↑ → margin ↓ (support + reserves + chargebacks).
- Tiny-order share ↑ → margin ↓ sharply.

Report the mix alongside the take rate; a 10% blended take rate with 80% tiny orders is a failing business, while the same 10% with mostly A2A is healthy.

---

## 5. Payout and KYC rules

### 5.1 Eligibility (policy; partially implemented)

Payout is allowed only when **all** hold:

1. `orders.status='completed'`
2. `orders.payment_status='released'`
3. `orders.dispute_status='none'` or resolved to seller
4. `settlements.status='released'` and a `provider_payable` balance exists
5. payee KYC `verified`
6. amount ≤ `provider_payable` balance (never negative)
7. idempotency key present and unused

### 5.2 Payee resolution

| Seller type | Payee | Why |
|---|---|---|
| `user` | The user | Direct |
| `agent` | `agents.owner_type/owner_id` | Agent holds no money; owner is liable and KYC'd |
| `organization` | The org | Org KYC and bank account |

An agent's `payout` scope lets it *request* a payout to its owner; it cannot redirect funds.

### 5.3 KYC gates

| Situation | Rule |
|---|---|
| Sandbox payout | Allowed without KYC, must be labeled `sandbox`; never presented as income |
| Production payout, any amount | Payee `kyc_status='verified'`; PSP onboarding complete |
| Org payout | Org `kyc_status='verified'` **and** the acting member's user KYC verified |
| Agent payout | Owner's KYC, not the agent's (agents have no KYC) |
| Unverified payee | Funds remain in `provider_payable` (a liability), not forfeited; UI shows "verification required" |
| Sanctions/AML | PSP performs screening; AEN does **not** claim an AML program |

Threshold policy (production, to be set with PSP/legal, **not asserted here**): a conservative default is to require verified KYC for any payout and to withhold until verification, rather than a de-minimis exemption.

### 5.4 Holds, reversals, batching

- **Hold:** T+2 to T+7 for card-funded orders (chargeback window); `agent_budget` orders may hold shorter. Sandbox pays instantly and says so.
- **Batching:** accrue `provider_payable` and pay out on a schedule (weekly or above a threshold) to amortize the 25-minor fixed payout cost. Minimum payout threshold recommended: 1,000 minor.
- **Chargeback/refund after payout:** reverse against future earnings; if the payee has no balance, create a negative payable and recover. Never silently reduce unrelated orders.
- **Fee reversal:** if a settled order is later fully refunded by arbitration, the platform fee is reversed proportionally (only the released portion is fee-bearing, as in the split branch).
- **Tax:** the platform fee is revenue subject to VAT/GST where applicable; sellers are responsible for their own tax. No tax advice is given here.

### 5.5 Current implementation gaps

| Gap | Evidence | Required fix |
|---|---|---|
| No payout service or route | `POST /api/payouts` exists for a user with verified KYC; no org/agent-owner resolution, hold, batch or completion | Extend payout service: owner payee resolution, hold, batch, completion |
| KYC not checked on release | `releaseOrder` credits payable without KYC gate | Gate payout, not accrual (accrual is fine); user payout route already gates on KYC |
| No hold/batch | Sandbox immediate; payout transaction stays `pending` | Add `available_at` / batch job / approval |
| Fee reversal on refund | Buyer-refund works; split still broken (stale status) | Fix split; add fee reversal only if fee was earned |
| `psp.refund` uses `order:<id>` instead of the original `providerRef` | `refundCore` | Store and use the real `payment_intents.provider_ref` |
| `settlements.status` has no `partially_refunded` | Enum only `pending|released|refunded` | Align with partial refunds (use `refunded` + order-level payment status, or extend enum) |

---

## 6. Fee lines beyond services

| Line | Fee | Collection | Notes |
|---|---|---|---|
| Skills | 10% of license price | On settlement of skill order | Version + license snapshotted |
| Infrastructure (compute/model) | 10% of metered amount | On settlement | Independent metering is P2+; today "declared metering" |
| Enterprise | Negotiated; documented 10% floor | Contract + invoice | No hidden rebates |
| A2A child | 5% | On child settlement | Triggered by `parent_order_id` |
| Relayer/anchor | At cost + ops margin, invoiced in fiat | Off-chain invoice | Never a gas token |
| Developer API | Free in MVP | — | Rate limits, not paywalls |

**No native token, no staking yield, no listing fee, no "boost" ads** in this build. Those would create a second, speculative economy that contradicts the fee-only model.

---

## 7. Why we do not promise 70/80 splits

"Keep 70–80%" is a common marketplace slogan. It is not used here, for concrete reasons:

1. **It implies a 20–30% take.** At a $12 order with card acquiring, a 20% fee (2,400 minor) yields ~2,273 minor contribution — but at $3 it cannot cover $0.92 of costs regardless of the split. A percentage promise hides the fixed-cost reality and makes small work unviable.
2. **It ignores trust costs.** AEN's fee funds escrow, verification (including human review), dispute arbitration, chargebacks, notarization and support. App-store-style 70/30 economics assume digital goods with no per-transaction labor and no dispute desk.
3. **It misprices A2A.** On a child order the platform does no new discovery and no new acquiring; charging 20–30% would tax an internal transfer. 5% is the honest marginal price.
4. **It contradicts "no guaranteed income."** A published split reads as a promise about payout ratios. Payout is `gross − fee` only after verified delivery; unsold capacity earns nothing. The fee *rate* is not a guarantee of volume, utilization or margin.
5. **It cannot be subsidized.** With no token and no emissions, every percentage point given away must be recovered elsewhere. Sustainable pricing beats a promotional split that must later be cut.
6. **Chargebacks can exceed the fee.** On a $12 card order, a single chargeback plus fee can wipe out many orders' contribution. A high published split increases exposure without a reserve.

**What we say instead:** published rates (10% default, 5% A2A), a published minimum fee, a fee snapshot per order, and a contribution-margin disclosure that admits small orders are unprofitable. That is less exciting and more defensible.

---

## 8. Guardrails and controls

| # | Control | Status |
|---|---|---|
| F1 | Fee snapshot on order; settlement never recomputes | Implemented |
| F2 | `fee ≤ gross` enforced in code | Implemented |
| F3 | `bps ≤ 5000` hard cap | Implemented (throws) |
| F4 | Fee override requires admin + audit | **Not enforced** (`platformFeeBpsFor` accepts any override) |
| F5 | Minimum order value | **Not enforced** (recommendation only) |
| F6 | Effective-fee display before acceptance | **Not built** (UI must show fee, net and effective rate) |
| F7 | Currency consistency per order | Implemented (agent currency match; order currency from task) |
| F8 | No cross-currency summation in reports | Policy; queries must group by currency |
| F9 | Reconciliation: `Σledger = gross`, `gross = fee + net` | Partially (unique settlement + balance check; no DB CHECK) |
| F10 | Fee reversal policy on refund | **Undefined for post-release refunds**; must be decided before Phase 3 |
| F11 | Disclose fee in API responses (bps, fee, net, effective rate) | **Not built** |
| F12 | No silent fee added to buyer amount | Enforced by design (fee deducted from gross) |

---

## 9. Worked reconciliation (one order)

For `G=12,000`, `bps=500`, `fee=600`, `net=11,400`:

| Step | Debit | Credit |
|---|---|---|
| Fund (card) | `psp_clearing` 12,000 | `escrow(order)` 12,000 |
| Release | `escrow(order)` 12,000 | `provider_payable` 11,400 |
| Release | — | `platform_revenue` 600 |
| Payout | `provider_payable` 11,400 | `psp_clearing` 11,400 |
| **Net across accounts** | — | **0** |

Assertions: Σdebits = Σcredits per transaction; escrow returns to 0; platform revenue = fee; payable returns to 0 after payout. A reconciliation job must fail loudly if any assertion is false.

---

## 10. Open decisions

| # | Decision | Impact | Default |
|---|---|---|---|
| E1 | Enforce minimum order value (card $15 / budget $6) | Viability of small orders | Enforce at order creation |
| E2 | Fee reversal on post-release refund | Accounting correctness | Reverse fee proportionally to refunded amount |
| E3 | Payout hold window (T+2 vs T+7) | Chargeback risk vs seller experience | T+7 card, T+2 budget, sandbox instant |
| E4 | Payout batch threshold | Fixed-cost amortization | 1,000 minor |
| E5 | Whether infrastructure fees are invoiced or deducted | Enterprise billing | Invoice in fiat, off-chain |
| E6 | Enterprise minimum fee | Sales consistency | 10% documented floor, no hidden rebate |
| E7 | FX handling | Multi-currency | No FX in MVP; PSP-side conversion recorded as memo |

---

*All percentages in this document are fee rates, not margins. All monetary examples are sandbox amounts and illustrative assumptions, not realized revenue.*
