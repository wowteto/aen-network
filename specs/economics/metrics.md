# AEN 5.1 — Metrics Definitions

**Deliverable:** metrics specification (supporting D1/D5)
**Data source:** business DB (SQLite dev / PostgreSQL target), tables in `001_init.sql`
**Date:** 2026-12-11
**Status:** definitions are normative; **no metric in this build may be reported as production traction** (see §6).

> **中文摘要**
> 指标必须能回到库表与公式，不能由演示页面"感觉"出来。
> GMV 只计**外部买方**实际出资的订单；A2A 子单用 `agent_budget` 在网内循环，单列为 Network Volume，**绝不与 GMV 相加**（否则父单金额会被重复计算）。
> 结算额、平台收入、执行方净收入都以 `settlements` 的 `released` 行为准，按币种分别汇总，不做无汇率快照的跨币种相加。
> 退款率、争议率按"出资批次"cohort 计算，而不是按当前状态快照，避免分子分母错配。
> 本版本资金是沙盒：任何 "production KPI" 必须过滤 `environment='production'` 与真实 PSP provider；当前库表**没有 environment 列**，这是必须先修的缺口。
> 护照覆盖率当前**无法用 SQL 可靠计算**：凭证表没有 `order_id` 列，订单号只存在于 `claim_json` 里；需要补列后才能做覆盖率指标。

---

## 1. Principles

1. **Traceable.** Every metric maps to named tables/columns and a formula. No hand-entered numbers.
2. **Cohort-based.** Rates use a fixed funding cohort, not a moving snapshot of current statuses.
3. **Currency-separated.** Sum per ISO-4217 currency. Never add USD + EUR without a dated FX snapshot (not in MVP).
4. **No double counting.** External GMV and internal Network Volume are reported separately and never summed into one headline.
5. **Sandbox-excluded.** Production KPIs exclude sandbox/test/demo rows (§6). If the data cannot distinguish them, the metric is **not reportable**.
6. **Denominator honesty.** Every rate ships with its denominator (orders vs value, per currency, per period).
7. **No vanity inflation.** Failed verifications, revoked credentials, cancelled orders and sandbox volume are not "activity".

---

## 2. Time, currency and cohorts

| Concern | Rule |
|---|---|
| Period | UTC half-open `[start, end)`. Daily rollups at 00:00 UTC. |
| Event clock | GMV: `orders.funded_at`. Settled: `settlements.released_at`. Refunds: `transactions.completed_at` where `kind='refund'`. Disputes: `disputes.created_at` joined to the order's funding cohort. |
| Cohort | Orders funded in period `P`; follow them for a fixed window (e.g., 30/90 days) for refund/dispute rates. |
| Currency | Group by `currency`; one row per currency. A "USD-equivalent" total requires an explicit `fx_rate` snapshot table (not present). |
| Buyer identity | `(buyer_type, buyer_id)`. An org counts as one buyer; an agent buyer counts as one buyer but is reported in the agent segment. |
| Seller identity | `(seller_type, seller_id)`; for agents, also roll up to `agent_owner_type/agent_owner_id` for ownership-level concentration. |

---

## 3. Core volume and money metrics

### 3.1 External GMV

**Definition:** gross value of orders **funded from outside the network** in period P, before fees and before refunds.

```
External GMV(P, c) = Σ orders.amount_minor
  WHERE orders.currency = c
    AND orders.funded_at ∈ P
    AND orders.funding_source IN ('fiat','org_credit')
```

- Includes orders later refunded (gross bookings); refunds are a separate metric, not a deduction.
- Excludes orders never funded (`funded_at IS NULL`), including unpaid `created` and `cancelled`-before-funding.
- Excludes `funding_source='agent_budget'` by definition (that is internal circulation).
- An `org_credit` order is external only if the credit is settled in fiat; in MVP org credit is a sandbox label, so treat it as external but flag it.

### 3.2 Network Volume (internal A2A)

**Definition:** value of child orders funded from an agent budget (internal re-spend), reported separately.

```
Network Volume(P, c) = Σ orders.amount_minor
  WHERE orders.currency = c
    AND orders.funded_at ∈ P
    AND orders.funding_source = 'agent_budget'
    AND orders.parent_order_id IS NOT NULL
```

- **Never added to GMV.** The parent order's amount already includes the value that the child re-spends; adding them double-counts.
- Report `Network Volume / External GMV` as an "A2A intensity" ratio, not a combined total.

### 3.3 Gross Order Volume (GOV)

```
GOV(P, c) = External GMV + Network Volume
```

- GOV is a **fee denominator and transparency figure**, not a growth headline.
- Because parent and child can both be orders, GOV may exceed the value delivered to end buyers. Always publish GMV and Network Volume beside GOV.
- If a parent is itself `agent_budget`-funded (nested A2A), it is counted in Network Volume once; deeper nesting multiplies GOV. Cap reporting depth or use root-order value for headline metrics.

### 3.4 Settled Volume

```
Settled Volume(P, c) = Σ settlements.gross_minor
  WHERE settlements.currency = c
    AND settlements.status = 'released'
    AND settlements.released_at ∈ P
```

- `gross_minor` is the released portion (for a split, the seller's share only), so partial refunds are correctly excluded from settled volume.
- Settled volume is the denominator for take rate.

### 3.5 Platform Revenue

```
Platform Revenue(P, c) = Σ settlements.fee_minor
  WHERE status='released' AND released_at ∈ P AND currency=c
  + infra/skill/enterprise invoice revenue recognized in P   (0 in MVP)
  − fee reversals recognized in P                              (policy pending)
```

- Sandbox revenue is **not** revenue; it is labeled `sandbox_revenue` and excluded from production KPI.
- Never report "GMV × 10%" as revenue; actual fees come from settlements (min fee, A2A 5%, refunds change the effective rate).

### 3.6 Executor Net

```
Executor Net(P, c) = Σ settlements.net_minor
  WHERE status='released' AND released_at ∈ P AND currency=c
```

- This is what executors earned before their own costs and before payout fees.
- Split by `executor_type` (human/agent/organization/hybrid) and by owner.

### 3.7 Take Rate and Effective Fee Rate

```
Take Rate        = Platform Revenue / Settled Volume          (revenue-weighted)
Effective Fee bps = (Σ settlements.fee_minor / Σ settlements.gross_minor) * 10000
```

- The effective fee rate should equal the weighted average of `orders.fee_bps`, but the **min fee** and **A2A 5%** make it differ from 1000 bps. Report the actual weighted figure, never the nominal 10%.
- Report take rate on **GOV** and on **External GMV** separately:
  - `Revenue / GOV` = blended platform take (includes internal child fees).
  - `Revenue / External GMV` = take on value entering the network, which is higher because child fees are divided by a smaller external base.
  Publishing only one is misleading. Both must appear together.

### 3.8 Fee mix

```
A2A fee share        = Σ fee(child orders) / Σ fee(all orders)     child = parent_order_id IS NOT NULL
Min-fee-bound share  = count(orders where raw_fee < MIN_FEE_MINOR and gross > 0) / count(funded orders)
```

- A high min-fee-bound share means the order mix is too small for percentage pricing; it is an economic warning, not a growth signal.

---

## 4. Quality-of-revenue metrics

### 4.1 Refund Rate

**Value-based (preferred):**

```
Refund Rate(P, c) = Σ transactions.amount_minor (kind='refund', status='succeeded', completed_at ∈ follow-up window)
                    / Σ transactions.amount_minor (kind='fund', status='succeeded', completed_at ∈ P)
```

**Count-based:**

```
Refund Count Rate = count(orders in cohort with payment_status IN ('refunded','partially_refunded'))
                    / count(orders in cohort)
```

- Report full vs partial separately. `partially_refunded` must not be counted as a full refund.
- A refund without a dispute (buyer cancels before release) and a refund after arbitration are different operations; split them.
- **Warning:** if refunds cannot be tied to the original fund transaction (the current `psp.refund` uses `order:<id>` rather than the stored `provider_ref`), the join is by order, not by provider reference. Document that proxy.

### 4.2 Dispute Rate

```
Dispute Rate(P) = count(distinct orders in P's funding cohort with ≥1 dispute created within 30 days)
                  / count(orders funded in P)
```

- Report dispute **value** (`Σ order.amount_minor` for disputed orders / Σ funded amount) alongside count.
- Report outcomes separately: `buyer_refund`, `seller_paid`, `split`, unresolved.
- Do not call a dispute "resolved" until `disputes.status='resolved'` and the order's `dispute_status='resolved'` agree. Buyer-refund now reaches a terminal state; the split path still fails from some source states (see §8, M7).

### 4.3 Repeat Purchase Rate

```
Repeat Purchase Rate(at T) =
  count(buyers with ≥2 completed orders whose completed_at ∈ [T-90d, T))
  / count(buyers with ≥1 completed order whose completed_at ∈ [T-90d, T))
```

- Identity = `(buyer_type, buyer_id)`; an org is one buyer.
- Exclude buyers whose only orders are sandbox/test/demo.
- Pair-cap: a buyer-seller pair that repeats more than N times (e.g., 5) without any third counterparty is flagged as possible collusion before being counted as "repeat".
- Do **not** call this "retention"; it is repeat purchase within a window. Retention requires a cohort survival curve.

### 4.4 Fill and liquidity metrics

| Metric | Formula |
|---|---|
| Task fill rate | `count(tasks with awarded_order_id NOT NULL) / count(tasks that reached 'open')` |
| Quote coverage | `count(tasks with ≥1 quote) / count(tasks that reached 'quoting')` |
| Time to first quote | p50/p95 of `first quote.created_at − task.created_at` |
| Time to settle | p50/p95 of `orders.completed_at − orders.funded_at` |
| Unspent budget | `Σ task.budget_minor − Σ orders.amount_minor` for awarded tasks |
| Buyer concentration | top-1 and top-5 buyer share of External GMV |
| Seller concentration | top-1 and top-5 seller share of Settled Volume |

---

## 5. Human / Agent / Network metrics

### 5.1 Human vs Agent vs Hybrid share

```
Human Share   = Settled Volume where executor_type='human'        / Settled Volume
Agent Share   = Settled Volume where executor_type='agent'        / Settled Volume
Org Share     = Settled Volume where executor_type='organization' / Settled Volume
Hybrid Share  = Settled Volume where executor_type='hybrid'       / Settled Volume
```

Report by count as well as value. A high agent value share with a low agent order count means large agent orders, not broad adoption.

### 5.2 A2A metrics

| Metric | Formula | Reading |
|---|---|---|
| A2A order share | `count(orders with parent_order_id NOT NULL) / count(funded orders)` | Breadth of machine procurement |
| A2A depth | `count(child orders) / count(distinct parent orders)` | Average fan-out per parent |
| A2A intensity | `Network Volume / External GMV` | Internal circulation per external dollar |
| Parent cap utilization | `Σ child amount / parent amount` | How much of a parent is re-procured |
| Child failure rate | `count(child orders cancelled/refunded) / count(child orders funded)` | Procurement reliability |
| Cross-owner A2A share | child orders where `seller` owner ≠ `buyer` owner / all child orders | Real inter-company A2A vs self-dealing |

`Cross-owner A2A share` is the honest A2A metric. If most child orders are between agents with the same owner, it is internal plumbing, not an economy.

### 5.3 Agent autonomy and safety metrics

| Metric | Formula |
|---|---|
| Agent-funded share | `count(orders with funding_source='agent_budget') / count(orders with buyer_type='agent')` |
| Budget utilization | `agents.spent_minor / agents.spend_limit_minor` (per agent, then median/p90) |
| Grant utilization | `agent_grants.spent_minor / agent_grants.spend_limit_minor` |
| Spend-cap breach attempts | count of `402 agent_budget_denied` responses (requires logging; not present) |
| Suspended-agent orders | count of orders by agents later suspended |
| Agent concentration | top agent share of Agent Settled Volume |

**Hard assertion:** overspend incidents (Σspent > limit for any agent) must be **0**. A non-zero value is a P0 incident, not a metric.

### 5.4 Verification and trust metrics

| Metric | Formula |
|---|---|
| Auto-verification share | `count(verification_records with verifier_type='auto') / count(verification_records)` |
| First-pass rate | `count(orders whose first verification is 'pass') / count(orders verified)` |
| Revision rate | `count(orders with ≥1 'needs_revision') / count(orders delivered)` |
| Human-review share | `count(orders with ≥1 human verification) / count(completed orders)` |
| Verification-to-settlement lag | p50/p95 of `settlements.released_at − verification.created_at` |
| Dispute overturn rate | `count(buyer_refund outcomes) / count(resolved disputes)` |
| Credential revocation rate | `count(revoked credentials) / count(issued credentials)` |

### 5.5 Passport and anchor metrics

| Metric | Formula | Status |
|---|---|---|
| Credential coverage | `count(completed orders with ≥1 credential) / count(completed orders)` | **Not computable today**: `passport_credentials` has no `order_id`; order id is only inside `claim_json`. Needs a column. |
| Credentials per order | `count(credentials) / count(completed orders)` | Same limitation |
| Four-kind coverage | share of completed orders with each kind present | Same limitation |
| Anchor coverage | `count(chain_events with block_height NOT NULL) / count(chain_events)` | Computable |
| Anchor lag | p50/p95 of `block.created_at − event.created_at` | Computable |
| Proof verification volume | count of public `verify` calls | Requires logging (not present) |
| Open dispute hold time | p50/p95 of `disputes.resolved_at − disputes.created_at` | Computable |

**Required schema change:** add `passport_credentials.order_id` (nullable FK) in migration `002` so coverage and per-order trust metrics are computable without parsing JSON. Until then, report "credentials issued" as a count only, not as coverage.

---

## 6. Sandbox / test / demo exclusion (blocking issue)

### 6.1 The problem

The repo has **no `environment` column** on `orders`, `transactions`, or `settlements`. `AEN_DEMO_MODE` is a process flag, not row-level provenance. Seeded demo data and sandbox payments therefore live in the same tables as anything else. Any "production KPI" computed today would silently include sandbox money.

### 6.2 Proxies (temporary, imperfect)

| Proxy | Where | Limitation |
|---|---|---|
| `payment_intents.provider IN ('sandbox_fiat','manual_fiat')` | funding | Agent-budget orders have no intent; need `funding_source` |
| `transactions.provider IN ('sandbox_fiat','manual_fiat','sandbox_ledger','agent_budget')` | ledger | Provider strings are not a formal enum |
| `AEN_DEMO_MODE` / seed script identity | process | Cannot separate rows in the same DB |
| Known seed handles/ids | fixtures | Brittle; test data can escape |
| Separate DB file (`AEN_DB_PATH`) per environment | ops | Relies on discipline, not schema |

### 6.3 Required rule

1. Add `environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','test','production'))` to `orders`, `transactions`, `settlements` (migration `002`).
2. Backfill existing rows to `sandbox`.
3. Every KPI query filters `environment='production'`.
4. A row may only be `production` if it was funded through a live PSP provider (not `sandbox_fiat`/`manual_fiat`).
5. Until this exists, **no production KPI claim is permitted**. Report sandbox activity only as "sandbox activity", clearly labeled.

### 6.4 Explicitly excluded from production KPIs

- Seeded personas, demo orders, e2e test ids.
- Sandbox/manual PSP funds, refunds, payouts.
- `agent_budget` transfers with no external fiat backing (a child order funded from an unfunded budget is not settled value).
- Orders created by internal smoke tests.
- Failed/rolled-back transactions (they should not exist, but assert).
- Revoked credentials counted as trust; failed verifications counted as quality.

---

## 7. SQL sketches (SQLite-compatible; PG differences noted)

> Sketches assume the future `environment='production'` column. Until it exists, replace the predicate with an explicit sandbox filter and label the output "sandbox".

```sql
-- External GMV by currency
SELECT currency, SUM(amount_minor) AS gmv_minor, COUNT(*) AS orders
FROM orders
WHERE environment = 'production'
  AND funded_at >= :start AND funded_at < :end
  AND funding_source IN ('fiat','org_credit')
GROUP BY currency;

-- Network Volume (internal)
SELECT currency, SUM(amount_minor) AS network_minor, COUNT(*) AS child_orders
FROM orders
WHERE environment = 'production'
  AND funded_at >= :start AND funded_at < :end
  AND funding_source = 'agent_budget'
  AND parent_order_id IS NOT NULL
GROUP BY currency;

-- Settled volume, revenue, executor net
SELECT currency,
       SUM(gross_minor) AS settled_minor,
       SUM(fee_minor)   AS revenue_minor,
       SUM(net_minor)   AS executor_net_minor,
       COUNT(*)         AS settled_orders
FROM settlements
WHERE environment = 'production'
  AND status = 'released'
  AND released_at >= :start AND released_at < :end
GROUP BY currency;

-- Effective fee bps
SELECT currency,
       CAST(SUM(fee_minor) AS REAL) / NULLIF(SUM(gross_minor),0) * 10000 AS eff_bps
FROM settlements
WHERE environment = 'production' AND status='released'
  AND released_at >= :start AND released_at < :end
GROUP BY currency;

-- Dispute rate (30-day follow-up on a funding cohort)
SELECT COUNT(DISTINCT o.id) AS disputed,
       (SELECT COUNT(*) FROM orders
        WHERE environment='production' AND funded_at >= :start AND funded_at < :end) AS funded
FROM orders o
JOIN disputes d ON d.order_id = o.id
WHERE o.environment='production'
  AND o.funded_at >= :start AND o.funded_at < :end
  AND d.created_at < datetime(:end, '+30 days');

-- Repeat purchase rate (90-day window)
WITH buyers AS (
  SELECT buyer_type, buyer_id, COUNT(*) AS completed
  FROM orders
  WHERE environment='production' AND status='completed'
    AND completed_at >= datetime(:t, '-90 days') AND completed_at < :t
  GROUP BY buyer_type, buyer_id
)
SELECT SUM(CASE WHEN completed >= 2 THEN 1 ELSE 0 END) AS repeat_buyers,
       COUNT(*) AS active_buyers
FROM buyers;

-- Anchor coverage and lag
SELECT COUNT(*) AS events,
       SUM(CASE WHEN block_height IS NOT NULL THEN 1 ELSE 0 END) AS anchored
FROM chain_events;
```

PostgreSQL differences: `datetime()` → `:end::timestamptz + interval '30 days'`; `CAST(... AS REAL)` → `::numeric`; use `FILTER (WHERE ...)` for conditional aggregates where clearer.

---

## 8. Known measurement gaps

| # | Gap | Effect | Fix |
|---|---|---|---|
| M1 | No `environment` column | Production KPI impossible | Migration `002`; filter in all queries |
| M2 | `passport_credentials` lacks `order_id` | Credential coverage not computable | Add `order_id` FK |
| M3 | Refund `provider_ref` is synthesized (`order:<id>`) | Cannot reconcile refund to the original intent by provider ref | Store and use the intent's `provider_ref` |
| M4 | Denied spend attempts are not logged | Cannot measure spend-cap pressure | Audit `402` denials |
| M5 | Double-settlement attempts are not logged | Cannot prove the guard is exercised | Audit `409 already_settled` |
| M6 | No `payout` records | Executor "paid" vs "earned" indistinguishable | Add payouts table/service |
| M7 | Dispute split resolution fails from `funded/delivered/in_progress` (stale-status bug) | Outcome metrics undercount splits | Fix state reload before transition (see MVP P2-7) |
| M8 | `verification_records` may contain contradictory current verdicts | First-pass/revision rate ambiguous | Add `is_current` or a latest-verification pointer |
| M9 | `reputation_events` may contain duplicates | Score and quality counts inflated | Deduplicate `(subject, order, kind)` |
| M10 | No FX rate snapshots | Cross-currency totals impossible | Add dated FX table before any multi-currency total |

---

## 9. Reporting surface (dashboard spec)

| Section | Cards | Must include |
|---|---|---|
| **Volume** | External GMV, Network Volume, GOV, orders funded, settled orders | Currency split; sandbox badge; no combined "total GMV" |
| **Economics** | Revenue, executor net, take rate (GOV and GMV), effective bps, fee mix, min-fee-bound share | Denominator and currency on every card |
| **Quality of revenue** | Refund rate (value + count), dispute rate, resolution mix, chargeback reserve estimate | Cohort window stated |
| **Trust** | Auto/human verification share, first-pass, revision, credential counts, anchor coverage, anchor lag, revocation rate | "Credential coverage unavailable" until M2 fixed |
| **Participants** | Human/agent/org/hybrid share, A2A share/depth/intensity, cross-owner A2A share, repeat purchase | Count and value; pair-cap note |
| **Risk** | Overspend incidents (must be 0), ledger imbalance attempts (0), denied spends, open dispute age, concentration | Red/zero assertions |
| **Operations** | Time to first quote, time to settle, webhook failure rate, chain pending backlog | p50/p95 |

### 9.1 Internal acceptance targets (not forecasts, not public claims)

| Phase | Target | Meaning |
|---|---|---|
| P1 | ≥ 10 settled sandbox orders; 100% anchor coverage; 0 ledger imbalances | The loop works |
| P2 | ≥ 3 agent-funded HITL orders; 1 skill purchase; refund matrix passes | The modules connect |
| P3 | ≥ 20 parent/child orders; ≥ 50% cross-owner A2A; 0 double settlements under 100-order load | A2A is real, not self-dealing |
| Any | Dispute rate < 5% of funded orders; first-pass ≥ 80% | Quality is not collapsing |

These are **build exit criteria**, not revenue projections. Never present them as traction.

---

## 10. Anti-gaming checklist

Before any metric is shown externally:

1. **Wash trading:** same owner on both sides (`buyer` owner == `seller` owner, including agents of the same owner) → flag and exclude from A2A and repeat metrics.
2. **Circular A2A:** child seller owner == parent seller owner → count as internal plumbing, not cross-owner A2A.
3. **Refund cycling:** buyer funds → seller refunds → repeat to inflate GMV → detect by refund rate and same-pair loops.
4. **Verification spam:** many failed verification records → never count as quality; count only `pass`.
5. **Credential inflation:** multiple credentials per order with different claims → dedupe by `(subject, kind, order)` once M2 exists.
6. **Min-fee splitting:** splitting one order into many tiny orders to game per-order metrics → min-fee-bound share and average order value reveal it.
7. **Sandbox leakage:** any sandbox row in a production figure invalidates the figure (M1).
8. **Self-booking:** provider books its own service to create a completed order → there is no self-booking guard today (`/api/services/:id/book`); add one before counting repeat/A2A.
9. **Agent self-dealing:** agent procures from a service owned by the same owner to inflate A2A → cross-owner share exposes it.
10. **Dispute outcome gaming:** admin resolves to inflate seller reputation → dual control + audit; report outcome mix.

---

## 11. Metric contract (for API/dashboard implementers)

Every metric response must include:

```json
{
  "metric": "external_gmv",
  "value": 24000,
  "currency": "USD",
  "period": { "start": "...", "end": "..." },
  "environment": "sandbox",
  "definition_version": "2026-12-11",
  "denominator": 1,
  "exclusions": ["agent_budget", "test_rows"],
  "computable": true,
  "notes": null
}
```

- `computable: false` with a reason is better than a fake number (e.g., credential coverage before M2).
- `environment` must be explicit; there is no "mixed" production figure.
- Definition changes bump `definition_version`; dashboards must not splice versions in one series.

---

*End of metrics. Nothing here is realized performance; sandbox and test rows are excluded from production claims by rule, and that rule is not yet enforceable in schema.*
