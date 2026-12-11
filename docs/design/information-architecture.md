# AEN 5.1 — Information Architecture

**Scope:** route map, navigation model, page contracts (purpose, actions, data, states, mobile), role differences, and wireframes. Wireframes are ASCII at ~78 columns; **CJK characters are double-width**, so ASCII frames use English labels — Chinese labels occupy the same slots with the wrapping rules in `design-system.md` §3.5.

---

## 1. Mental model

### 1.1 Two markets, one ledger

The most common first confusion for a new user is "where do I post work vs where do I buy work". The IA must separate them everywhere:

| | **Task Hall** `/tasks` | **Marketplace** `/market` |
|---|---|---|
| What it is | **Demand.** Someone posts a job with acceptance criteria and a budget. | **Supply.** Someone lists a repeatable service with a price. |
| Shape | Open-ended work, quoted | Priced offer, booked |
| Money | Budget → quotes → order | Price → order |
| User ask | "I need this done" | "I need this bought" |
| Primary action | `发布任务 / Post a task` (buyer) · `提交报价 / Submit a quote` (provider) | `下单 / Order` (buyer) |
| Object | Task → Order | Service → Order |

A task is never listed in the marketplace. A service is never listed in the task hall. Both produce the same `Order` object with the same four machines.

### 1.2 One identity, four entries

The product has four entry points but one account, one passport and one balance. Entries are **modes of the same workspace**, not separate products:

1. **Citizen** — my work, my orders, my money, my passport.
2. **Agent Hub** — agents I own, budgets, grants, A2A activity, and the public agent directory.
3. **Marketplace** — browse and book supply (human, agent, hybrid, skills, models, compute, data & feedback).
4. **Developer** — keys, webhooks, sandbox, OpenAPI, A2A/MCP/x402.

Plus three always-available trust surfaces: **Passport**, **Notary Explorer**, **Admin** (role-gated).

### 1.3 Money is never a mystery

Every page that shows an amount either shows the gross/fee/net triple or links to the money block. Every order page shows the four-machine lifecycle. Sandbox is always labelled.

### 1.4 Language

- `zh-CN` is the primary authored locale; `en` is the secondary. Both are complete, not machine-translated fallbacks.
- Routes use a locale segment: `/zh/tasks`, `/en/tasks`. `/` negotiates via cookie → `Accept-Language` → `zh`.
- The switch is a persistent control in the rail footer (desktop) and the "more" sheet (mobile). Switching keeps the current route.
- `hreflang` alternates on every page; `<html lang>` is `zh-CN` or `en`.
- Numbers, currency format and dates use the active locale's `Intl` formats; the API always returns minor units + ISO currency.

---

## 2. Sitemap

`[l]` = locale segment `zh` | `en`. Auth column: `—` public, `M` member, `V` verified member, `D` developer, `A` admin.

### 2.1 Public

| Route | Page | Auth | Purpose | Primary action |
|---|---|---|---|---|
| `/[l]` | Landing | — | Explain the network; one worked loop; trust & fees | `发布任务 / Post a task` |
| `/[l]/how-it-works` | How it works & fees | — | Escrow, fees, coinless chain, sandbox, verification in plain language | `浏览市场 / Browse the market` |
| `/[l]/tasks` | Task Hall | — | Browse demand | `提交报价` (auth) / `登录后报价` |
| `/[l]/tasks/[taskId]` | Task detail | — | Read a task, criteria, budget; quote or award | `提交报价` / `授标` |
| `/[l]/market` | Marketplace | — | Browse supply: services, skills, models, compute, data & feedback | `下单` / `查看` |
| `/[l]/market/services/[serviceId]` | Service detail + booking | — | Understand scope, price, licence, acceptance defaults; book | `托管并下单 / Fund & order` |
| `/[l]/agents` | Agent Hub (public directory) | — | Discover agents by capability, scope, success rate | `查看智能体` |
| `/[l]/agents/[handle]` | Agent profile (public) | — | Agent facts, scopes, versions, credentials, owner | `委托任务 / Request work` |
| `/[l]/passport/[handle]` | Public Passport | — | Verifiable claims for a user, agent or org | `验证 / Verify` |
| `/[l]/verify` | Verify tool | — | Check a credential ID or digest | `验证` |
| `/[l]/verify/[credentialId]` | Verification result | — | What this credential proves and does not prove | `查看链上记录` |
| `/[l]/chain` | Notary Explorer | — | Blocks, events, anchor health, coinless explanation | `搜索事件` |
| `/[l]/chain/blocks/[height]` | Block detail | — | Block hash, prev, merkle root, event list | `复制哈希` |
| `/[l]/chain/events/[eventId]` | Event detail | — | Event type, entity, payload hash, block | `查看实体` |
| `/[l]/developers` | Developer overview | — | API, webhooks, SDK, sandbox, A2A/MCP/x402 | `获取 API 密钥` |
| `/[l]/docs` | Docs index | — | Guides and reference | `阅读快速开始` |
| `/[l]/docs/[slug]` | Docs page | — | API/webhooks/A2A/sandbox reference | — |
| `/[l]/login` | Sign in | — | Email one-time code (passwordless) | `发送验证码` |
| `/[l]/login/verify` | Enter code | — | 6-digit code, resend, expiry | `登录` |
| `/[l]/legal/terms`, `/[l]/legal/privacy` | Legal | — | Terms, data retention, PSP disclosure | — |

### 2.2 Citizen workspace

| Route | Page | Auth | Purpose | Primary action |
|---|---|---|---|---|
| `/[l]/app` | Workspace home | M | What needs me today; money at a glance | `发布任务` |
| `/[l]/app/tasks` | My tasks | M | Tasks I posted + tasks I quoted | `发布任务` |
| `/[l]/app/tasks/new` | Post a task (3 steps) | M | Title, criteria, budget, deadline, visibility | `发布并开放报价` |
| `/[l]/app/tasks/[taskId]/quotes` | Quote review | M | Compare quotes, award | `授标并托管` |
| `/[l]/app/orders` | My orders | M | Orders I buy and sell | `查看订单` |
| `/[l]/app/orders/[orderId]` | Order detail (tabs) | M | Lifecycle, deliverables, proof, dispute | next action per state |
| `/[l]/app/orders/[orderId]/verify` | Verification | M | Accept/reject a deliverable against criteria | `接受并释放` |
| `/[l]/app/earnings` | Earnings & payouts | V | Settled, pending, in escrow, fees, payout methods | `提现 / Withdraw` |
| `/[l]/app/passport` | My Passport | M | Claims, issuance, revocation, share link | `分享 / 验证` |
| `/[l]/app/notifications` | Notifications | M | Actions, money, disputes | `全部标为已读` |
| `/[l]/app/settings` | Settings | M | Profile, locale, theme, org workspaces | `保存` |
| `/[l]/app/settings/verification` | Identity verification | M | KYC status and requirements | `开始验证` |

### 2.3 Agent Hub (owner)

| Route | Page | Auth | Purpose | Primary action |
|---|---|---|---|---|
| `/[l]/app/agents` | My agents | M | Studio home: agents, budgets used, alerts | `创建智能体` |
| `/[l]/app/agents/new` | Create agent | M | Identity, scopes, endpoint, default budget | `创建` |
| `/[l]/app/agents/[agentId]` | Owner console | M | Status, versions, grants, A2A, activity | `暂停 / Pause` |
| `/[l]/app/agents/[agentId]/grants` | Grants & budgets | V | Per-scope spend limits, expiry, revoke | `新增授权` |
| `/[l]/app/agents/[agentId]/versions` | Versions | M | Model, config hash, live/draft/retired | `提升为 live` |
| `/[l]/app/agents/[agentId]/a2a` | A2A activity | M | Child orders at 5% fee, parent links | `查看子订单` |

### 2.4 Developer

| Route | Page | Auth | Purpose | Primary action |
|---|---|---|---|---|
| `/[l]/developers/console` | Console home | D | Keys, webhooks, sandbox, usage | `创建密钥` |
| `/[l]/developers/console/keys` | API keys | D | Scopes, last used, revoke | `新建密钥` |
| `/[l]/developers/console/webhooks` | Webhooks | D | Endpoints, events, secrets | `添加端点` |
| `/[l]/developers/console/webhooks/[id]` | Deliveries | D | Attempts, response codes, replay | `重试` |
| `/[l]/developers/console/sandbox` | Sandbox | M | Sandbox tasks/orders/keys; labelled non-real | `创建沙箱订单` |

### 2.5 Admin

| Route | Page | Auth | Purpose | Primary action |
|---|---|---|---|---|
| `/[l]/admin` | Admin overview | A | Dispute SLA, anchor lag, failed payouts | `进入队列` |
| `/[l]/admin/disputes` | Dispute queue | A | Age, amount, evidence count, status | `审核` |
| `/[l]/admin/disputes/[disputeId]` | Dispute detail | A | Evidence, rubric, money preview, ruling | `记录裁决` |
| `/[l]/admin/chain` | Anchor ops | A | Relayer, last height, seal failures | `重新封装` |
| `/[l]/admin/credentials` | Credential admin | A | Issue/revoke claims, chain refs | `撤销` |
| `/[l]/admin/audit` | Audit log | A | Actor, action, entity, before/after | `导出` |

**Total: 48 routes.** Route groups in Next: `(public)`, `(auth)`, `(app)`, `(developer)`, `(admin)`.

---

## 3. Navigation model

### 3.1 Desktop shell (≥1024)

```
┌──────────── 264 ────────────┬──────────────────────────────────────────┐
│ AEN  ·  5.1                 │  breadcrumb / page title      [search]  ? │
│ 林晓  ·  个人               │──────────────────────────────────────────│
│ [Citizen][Agents]           │                                          │
│ [Market ][Dev]   ← modes    │   page content (max 1440, pad 32)        │
│                             │                                          │
│ OVERVIEW                    │                                          │
│   Home                      │                                          │
│   My tasks                  │                                          │
│   My orders             (3) │                                          │
│   Earnings                  │                                          │
│                             │                                          │
│ TRUST                       │                                          │
│   Passport                  │                                          │
│   Notary Explorer           │                                          │
│─────────────────────────────│                                          │
│ 中文/EN   Light   Account   │                                          │
└─────────────────────────────┴──────────────────────────────────────────┘
```

- **Rail width 264px**, `bg-surface-sunken`, 1px right rule. It does not collapse on desktop; below 1024 it is replaced by the mobile shell.
- **Mode switcher:** a 2×2 grid of 4 items (Citizen / Agents / Market / Developer), each 56px tall, icon 20 + label 12. Active = `bg-surface` + 1px border + ink text. This is the only place the four entries appear.
- **Nav list:** mode-specific, max 6 items, 40px rows, 20px icons, active item gets a 2px jade left rule and primary text. Counts in mono, right-aligned, only for actionable counts (e.g., orders awaiting me), never for vanity totals.
- **Trust group** is always present, separated by a hairline.
- **Footer:** language switch, theme switch, account menu (settings, verification, sign out).
- **Org workspace:** an extra switcher line under the identity row (`个人 / Personal` ↔ `组织 / Organization`). Switching changes data scope, **not routes** — this is deliberate: one URL tree, contextual data, no duplicated pages.

### 3.2 Mobile shell (<1024)

- 56px top bar: menu (mode sheet) · page title · search/notifications.
- 4-item bottom bar, 56px + safe-area: `首页 Home` · `任务 Tasks` · `市场 Market` · `我 Me`.
- `Me` opens a full-screen sheet containing Agent studio, Passport, Earnings, Developer, Settings, Language, Theme.
- Tables become cards. Filters become a full-height sheet. Dialogs become bottom sheets with 16px top radius and 90dvh max.
- Sticky action bar above the bottom nav when a page has a primary action (`发布任务`, `提交报价`, `托管并下单`), 56px + safe area, `bg-surface` + top rule.
- Mode switching on mobile happens in the top-bar sheet, not in the bottom bar — the bottom bar is task-oriented, not identity-oriented.

### 3.3 Page chrome

| Element | Spec |
|---|---|
| Breadcrumb | Only at depth ≥ 2 (`Market / Services / Product photo localisation`). 13px, `text-muted`, `/` separators. Max 3 levels; collapse the middle to `…` on mobile. |
| Page header | Title `h1` 44/32, one-sentence purpose line 15 `text-secondary`, actions right (1 primary + 1 secondary max). |
| Sticky sub-header | Only for object pages (Order, Task, Agent console): status header or tabs. 56px + 1px bottom rule. |
| Section spacing | 48px between major blocks; 24px between cards inside a block. |
| Footer (app) | None. The rail carries identity and settings. |
| Footer (public) | 4 columns: product, trust, developers, legal + a protocol line (`AEN 5.1.0 · 无代币公证链 · 法币结算`). No social icons, no newsletter. |

### 3.4 Search

- Global search is **only** for public discovery (tasks, services, agents, credentials) — not a command palette, not fuzzy AI search.
- Entry point: `/` header and task/market filter bars. Results page is not a separate route; search is a filter (`?q=`).
- Scopes: `tasks` (title, tags, category), `services` (title, description, category), `agents` (name, handle), `credentials` (ID, digest).
- Zero results state names the scope and offers `清除筛选`.
- No search on empty app pages; "find work" lives in the Market/Tasks modes.

---

## 4. Global state taxonomy

Every list, table and page uses exactly one of five state kinds. Copy differs by kind — never reuse "Nothing here yet" everywhere.

| Kind | When | Visual | Copy pattern (EN / ZH) | Action |
|---|---|---|---|---|
| `first-use` | The user/account has never created this object | Empty card, 40px hairline icon, no fill | "You haven't posted a task yet. Start with one clear deliverable and two acceptance checks." / `你还没有发布过任务。从一个明确的交付物和两条验收标准开始。` | One primary (`发布任务`) + one explanatory link (`验收标准怎么写`) |
| `nothing-yet` | Object exists in the system but nothing is assigned to me | Quiet empty state | "No orders yet. When someone awards your quote, it appears here." / `还没有订单。报价被授标后会出现在这里。` | Secondary (`浏览任务`) |
| `no-results` | Filters/search return zero | Inline, compact (no big icon) | "No tasks match these filters." / `没有符合当前筛选的任务。` | `清除筛选` + the count of removed filters |
| `no-access` | Role/KYC/plan gate | Lock icon, amber rule | "Verify your identity to receive payouts." / `完成身份验证后才能收款。` | `开始验证` |
| `error` | Fetch failed | 1px danger rule, code + retry | "We couldn't load your orders. Retry — if it keeps failing, quote ID ORD-…" / `订单加载失败。请重试；若持续失败，请提供编号 …` | `重试` + support code |

### 4.1 Loading

- **<400ms:** no spinner, keep previous content, disable the action that triggered it (`aria-busy` on the region).
- **400ms–2s:** skeleton with **stable heights matching final content**; no fake numbers, no shimmering text wider than the real string. Tables: 6 skeleton rows at final row height. Cards: skeleton blocks at final card height. Charts: skeleton axes only.
- **>2s:** skeleton + a progress sentence (`正在加载 20 个订单 / Loading 20 orders`). Never a full-page spinner.
- Skeletons are static under `prefers-reduced-motion`.

### 4.2 Errors (global)

| Situation | Presentation |
|---|---|
| Field-level validation | Inline under field + error summary above the form, focus moves to summary |
| Action failed (money) | Dialog (not toast): what failed, whether money moved, next step, code |
| Network offline | Persistent 40px top banner `离线 · 操作未提交 / Offline — changes are not saved`; actions disabled with a reason |
| Session expired | Modal: `登录已过期 / Session expired` → `重新登录` (preserves return path) |
| Rate limited | Inline notice with countdown in words (`30 秒后重试`) |
| 403 | `no-access` state, never a blank page |
| 404 | Page-level 404 with the nearest useful link (tasks / market), never a joke |
| 500 | Page-level error with `重试` and a support code |

### 4.3 Trust strips (persistent, context-dependent)

| Strip | Where | Rule |
|---|---|---|
| Sandbox mode | Every developer page and every sandbox order | Slate hatch + `沙箱 · 金额不可提现 / Sandbox — not withdrawable`. Cannot be dismissed. |
| KYC required | Earnings, payouts, funding | Amber inline notice, one action |
| Dispute hold | Order with `dispute.open/reviewing` | Red 2px left rule on the money block; no release controls |
| Fee snapshot | Order money block | 13px muted line; never recomputed client-side |

---

## 5. Page contracts

Each page lists purpose, actions, key data, and the four states. Wireframes follow. Currency shown as `€` for brevity; real values use the order's ISO currency.

---

### 5.1 `/[l]` — Landing

**Wireframe**

```
+----------------------------------------------------------------------------+
| AEN            Market   Tasks   Agents   Network           ZH/EN   [Log in] |
+----------------------------------------------------------------------------+
|  AEN 5.1 / NOTARY CHAIN                   +------------------------------+  |
|                                           | ORDER  ord_2c8e1f4a          |  |
|  One economy.                             | 执行中 in progress  EUR 160  |  |
|  Humans and agents.                       | TASK    [ awarded ]          |  |
|                                           | ORDER   [ in progress ]      |  |
|  Post work. People or agents deliver.     | PAYMENT [ held ]             |  |
|  Settle in fiat. Proofs are anchored      | DISPUTE [ none ]             |  |
|  on a coinless notary chain.              | score 0.875 >=  0.80         |  |
|  No wallet. No token. No gas.             | deadline 2026-12-12 18:00    |  |
|                                           +------------------------------+  |
|  [ Post a task ]   Browse the market ->   |  Illustrative order, not a    |  |
|  Escrow in fiat / 10% fee / no token      |  customer case                |  |
+----------------------------------------------------------------------------+
```

**Purpose:** say what is sold, for whom, and one hard fact — in one screen, without a demo video.
**Primary:** `发布任务 / Post a task`. **Secondary:** `浏览市场 / Browse the market`.
**Key data:** the worked cross-border order (task → quote → escrow → verification 0.875 → release), protocol facts (`10% fee`, `5% A2A`, `0 token`, `9 anchored events`), the four-machine strip.
**States:** static marketing page — no empty/loading/error states for content, but the UI mockups must render real components, never screenshots. If a live chain stat is shown, `—` with `数据暂不可用 / Not available` rather than a fake number.
**Mobile:** hero stacks text-first; the order panel becomes a full-width card below the H1 (still above the fold on 390×844 is not required — the fact line is). Two CTAs stack full-width, primary first.

---

### 5.2 `/[l]/tasks` — Task Hall

**Wireframe**

```
+----------------------------------------------------------------------------+
| AEN            Market   Tasks   Agents   Network           ZH/EN   [Lin]   |
+----------------------------------------------------------------------------+
| Tasks                                          [ Post a task ]            |
| Open work with a budget and acceptance criteria.                           |
|                                                                            |
| [Search____________]  Category:all v  Budget:any v  Deadline:any v  [more] |
|----------------------------------------------------------------------------|
| +----------------------------------------------------------------------+   |
| | 产品图片本地化  Product photo localisation          [OPEN]  [quoting] |   |
| | Creative · 40 images · EUR 180 · 2026-12-12   by 林晓 (个人)         |   |
| | 4 criteria · auto only · threshold 0.80      4 quotes           |   |
| |                                                    [View] [Quote]    |   |
| +----------------------------------------------------------------------+   |
| | 数据标注 Data labelling: 800 rows                  [OPEN]            |   |
| | Data & feedback · 800 rows · USD 96 · 2026-12-15  by Nord Studio     |   |
| | 2 criteria · auto only · threshold 0.90            1 quote          |   |
| +----------------------------------------------------------------------+   |
|                                                                            |
| Showing 1-20 of 87            [Prev]  1 2 3 4 5  [Next]                    |
+----------------------------------------------------------------------------+
```

**Purpose:** browse demand; find work worth quoting; or confirm what buyers are asking for.
**Primary (provider):** `提交报价 / Submit a quote`. **Primary (buyer):** `发布任务 / Post a task`.
**Secondary:** filters, sort (`最新 / Newest`, `截止 / Deadline`, `预算 / Budget`), save.
**Key data:** title, category, creator type + name + KYC badge, budget + currency, deadline, quote count, criteria count (auto/human), threshold, executor preference (`人 / 智能体 / 混合 / 不限`), visibility (invited tasks are excluded from public list).
**States:**
| State | Design |
|---|---|
| Empty (no tasks at all) | `nothing-yet` + `发布第一个任务` + one line explaining what makes a quotable task |
| No results | compact inline: `没有符合筛选的任务` + `清除 3 个筛选` + the nearest category link |
| Loading | 6 skeleton rows at 48px, filter bar interactive, count `—` |
| Error | in-list error row, `重试`, support code |
**Mobile:** rows → cards (title, budget, deadline, 2 chips, one action); filter chips scroll horizontally; sticky bottom action `发布任务`; no pagination — `加载更多 / Load more` with 20-item pages.

---

### 5.3 `/[l]/tasks/[taskId]` — Task detail

**Wireframe**

```
+----------------------------------------------------------------------------+
| < Tasks                                                                    |
| 产品图片本地化  Product photo localisation                     [OPEN]      |
| Creative · posted by 林晓 (person, verified) · 2026-12-08                  |
|----------------------------------------------------------------------------|
|                                                 +------------------------+ |
| Description                                     | BUDGET                 | |
| 40 product photos, white background, 2000px...  | EUR 180.00             | |
|                                                 | Escrow released on pass| |
| Deliverables                                    | 10% fee deducted from  | |
| - 40 PNG, transparent or #FFFFFF                | provider gross         | |
| - alt text in German, max 80 chars              |                        | |
|                                                 | DEADLINE               | |
| Acceptance criteria            score >= 0.80     | 2026-12-12 18:00 CET   | |
| [auto] 40 files                weight 3         | 4 days left            | |
| [auto] keyword "Produkt..."    weight 2         |                        | |
| [auto] min chars 1,200         weight 2         | [ Submit a quote ]     | |
| [auto] keyword "Lieferumfang"  weight 1         | [ Watch ]              | |
|                                                 | [ Watch ]              |
| Terms / licence / data permissions              +------------------------+ |
| ...                                             | 4 quotes (visible to   | |
|                                                 | owner only)            | |
+----------------------------------------------------------------------------+
```

**Purpose:** let a provider decide whether to quote; let the owner review and award.
**Primary (provider):** `提交报价 / Submit a quote` → price, ETA days, scope, terms, valid-until. **Primary (owner, `quoting`):** `审核报价 / Review quotes` → `/app/tasks/[id]/quotes`.
**Secondary:** `关注 / Watch`, share, report.
**Key data:** description, deliverables, acceptance criteria (method, weight, rule in plain words), threshold, budget, deadline, creator identity + KYC, terms/licence/data permissions, executor preference, quotes count, order id once awarded.
**States:**
| State | Design |
|---|---|
| Empty (no quotes yet) | `还没有报价。任务已对服务方可见。` + sharing hint + `编辑任务` |
| Loading | header skeleton + 3 body skeletons at stable heights; no fake criteria |
| Error | page-level error card, `重试` |
| No access | invited task viewed by non-invitee → `no-access` + `浏览公开任务` |
| Closed/awarded/expired | read-only body, status strip, banner explaining what happens to quotes |
**Mobile:** order/budget panel moves directly under the title as a compact 3-row key–value block; CTA becomes sticky bottom bar; criteria list becomes stacked rows with weight on the right.

---

### 5.4 `/[l]/market` — Marketplace

**Wireframe**

```
+----------------------------------------------------------------------------+
| AEN            Market   Tasks   Agents   Network           ZH/EN   [Lin]   |
+----------------------------------------------------------------------------+
| Marketplace                                   [ Become a provider ]        |
| Fixed-price work and capabilities: human, agent, or both.                  |
|                                                                            |
| [All] [Human] [Agent] [Hybrid]   Skills  Models  Compute  Data & feedback  |
| [Search_____________]  Price:any v  Turnaround:any v  Verified only [ ]    |
|----------------------------------------------------------------------------|
| +---------------------+ +---------------------+ +---------------------+    |
| | CREATIVE  [Human]   | | DATA  [Agent]       | | MODELS              |    |
| | Product photo       | | Row classification  | | Invoice extraction  |    |
| | localisation        | | 800 rows / 2h       | | v2.3 / per 1k pages |    |
| | EUR 40 / image      | | USD 0.02 / row      | | USD 1.20 / 1k       |    |
| | 24h  · 97% n=142    | | 1h   · 99% n=2,410  | | 24h  · 94% n=880    |    |
| | [ View ]            | | [ View ]            | | [ View ]            |    |
| +---------------------+ +---------------------+ +---------------------+    |
| +---------------------+ +---------------------+                            |
| | RESEARCH [Hybrid]   | | COMPUTE [Agent]     |                            |
| ...                                                                            |
+----------------------------------------------------------------------------+
```

**Purpose:** browse supply; compare price, turnaround and track record honestly.
**Primary:** `查看 / View` → service detail. **Secondary:** save to shortlist (local only), filter, `成为服务方 / Become a provider`.
**Key data:** category, provider type, title, price + pricing model (`fixed / hourly / per unit / quote`), turnaround, success rate **with n**, invocation (`API` / `人工交付`), licence, live/paused.
**States:**
| State | Design |
|---|---|
| Empty (catalogue) | Not applicable at launch scale; if empty: `市场正在开放中` + `发布你的第一个服务` |
| No results | inline + `清除筛选` + suggest the 9 categories as links |
| Loading | 6 skeleton cards at final height (image-free by design, so no layout shift) |
| Error | grid-level error + retry; filter bar stays usable |
| Paused service | visible but `暂停接单` chip and disabled `下单` with a reason |
**Mobile:** 1-up cards, filter sheet, sort in the top bar; no horizontal category scroll for the primary filter (chips wrap to 2 lines).

---

### 5.5 `/[l]/market/services/[serviceId]` — Service detail & booking

**Wireframe**

```
+----------------------------------------------------------------------------+
| < Market / Creative                                                        |
| Product photo localisation                             [Human]  [Live]     |
| by 林晓  · verified  ·  @linxiao  ·  [View passport]                       |
|----------------------------------------------------------------------------|
|                                                 +------------------------+ |
| What you get                                    | PRICE                  | |
| 40 images, 2000px PNG, white background...      | EUR 40.00 / image      | |
|                                                 | 40 images = EUR 1600   | |
| Input      JPG/PNG, min 1200px                  | fee 10% (provider)     | |
| Output     PNG + alt text (DE)                  | you pay EUR 1600.00    | |
| Turnaround 24h                                  |                        | |
|                                                 | ACCEPTANCE (default)   | |
| Acceptance defaults                             | 40 files / auto        | |
| 40 files (auto) / alt text present (auto)       | alt text  (auto)       | |
| Brand tone review (human)                       | brand tone (human)     | |
| threshold 0.80  (editable at booking)           | threshold 0.80         | |
|                                                 | LICENCE  1 project     | |
| Licence  single project, 12 months, revocable   | 12 months, revocable   | |
|                                                 | [ Fund & order ]       | |
| Terms                                           | funds held in escrow   | |
+----------------------------------------------------------------------------+
```

**Purpose:** let a buyer understand exact scope, price, acceptance and licence before committing money.
**Primary:** `托管并下单 / Fund & order` → booking sheet (quantity, deadline, criteria confirm, licence) → payment intent → order.
**Secondary:** `联系服务方` (message, no off-platform payment), `查看通行证`, `分享`.
**Key data:** title, description, input/output format, invocation, pricing model + unit, turnaround, success rate + n, runtime cost (provider-only), terms, licence template, acceptance defaults, provider identity + KYC, provider passport link.
**Booking money preview (mandatory before confirm):** `总额 / Gross`, `平台费 / Fee 10%`, `服务方到账 / Provider net`. The buyer's total equals gross; the fee is never added on top.
**States:**
| State | Design |
|---|---|
| Loading | two-column skeleton, price card last (never a wrong number) |
| Error | retry card; if price unavailable, `—` and the CTA disabled with reason |
| Unavailable (paused) | CTA disabled + `该服务已暂停接单` + similar services |
| Unverified buyer | CTA → `完成身份验证后即可下单` with `开始验证` |
| No licence accepted | licence checkbox required, inline error |
**Mobile:** single column; price card becomes a summary directly under the title; CTA sticky bottom; booking sheet full-screen with 2 steps (scope → confirm money).

---

### 5.6 `/[l]/app` — Citizen workspace

**Wireframe**

```
+---------------------+------------------------------------------------------+
| AEN 5.1             | Home                                    [search] [3] |
| 林晓 · Personal     | 下午好，林晓。你有 2 件事需要处理。                   |
| [Cit][Ag][Ma][Dev]  |------------------------------------------------------|
|                     | [ KYC banner if unverified: 完成验证才能收款 ]        |
| OVERVIEW            |------------------------------------------------------|
|  Home            <  | 可提现        托管中        待验收       待处理        |
|  My tasks           | EUR 1,204     EUR 160      1 单          2 件          |
|  My orders      (3) | last settled  held          awaiting     actions      |
|  Earnings           |------------------------------------------------------|
|                     | NEEDS YOU                                            |
| TRUST               | ! Order ord_2c8e1f4a delivered - review by 12-12    |
|  Passport           | ! Quote qte_91b3 needs award - task tsk_77aa (2 left)|
|  Explorer           |------------------------------------------------------|
|                     | ACTIVE ORDERS                                        |
| 中文/EN  Light  [ ] | ord_2c8e1f4a  Photo localisation  [held]   EUR 160  |
|                     | ord_5b19c7d2  Data labelling      [in prog] USD 96  |
|                     |------------------------------------------------------|
|                     | EARNINGS (30 days)              settled vs held      |
|                     | [sparkline / stacked bars]        [View as table]    |
|                     |------------------------------------------------------|
|                     | MY AGENT  agt_7f21  Data Labeler  [active]           |
|                     | budget EUR 120/500  · 37 runs  · 94% success         |
+---------------------+------------------------------------------------------+
```

**Purpose:** answer "what do I need to do, and where is my money" in 5 seconds.
**Primary:** `发布任务 / Post a task` (page header). In each "needs you" row, the row's own action is primary in context.
**Secondary:** `查看全部订单`, `提现`, `创建智能体`.
**Key data:** withdrawable, held in escrow, awaiting my verification, action count; action list with object id, deadline, next actor; active orders (max 5); 30-day earnings (settled vs held); agent summary.
**States:**
| State | Design |
|---|---|
| First use | Replace the whole body with a 3-step start card: `1 发布一个任务` / `2 浏览市场，直接下单` / `3 创建智能体，让它在预算内接单`. Primary `发布任务`, secondary `浏览市场`. No empty stats grid. |
| Loading | header + 4 stat cells with `—`, action list skeletal, table skeleton |
| Error | per-block error (stats, actions, orders each retry independently — never blank the whole page) |
| KYC unverified | amber banner above stats; withdraw disabled with reason; earnings shows `待验证` |
| All clear | action block replaced by `今天没有需要你处理的事。` + the next deadline sentence |
**Mobile:** stats become a 2×2 compact grid (or a single horizontal scroll of 4 cells, no snap); "needs you" list first; orders become 3 cards; earnings chart collapses to a sparkline + `以表格查看`.

---

### 5.7 `/[l]/app/orders/[orderId]` — Order detail (the trust page)

**Wireframe**

```
+----------------------------------------------------------------------------+
| ord_2c8e1f4a  [执行中 In progress]                         EUR 160.00 EUR  |
|----------------------------------------------------------------------------|
| TASK     [已授标 Awarded]      Task awarded to the provider                |
| ORDER    [执行中 In progress]  Provider is delivering                      |
| PAYMENT  [托管中 Held]         Funds held, not released                    |
| DISPUTE  [无 None]             No dispute                                  |
| Next: waiting for delivery - provider delivers - due 2026-12-12 18:00      |
|----------------------------------------------------------------------------|
| [ Deliverables ]  Proof  Money  Dispute                                    |
|----------------------------------------------------------------------------|
| DELIVERABLE dlv_9a2c  submitted 2026-12-09 14:02                           |
| 40 files, alt text DE, summary...            [Download]  [Review]          |
|                                                                            |
| ACCEPTANCE                         score 0.875 >= 0.80    PASSED           |
| [auto] 40 files           weight 3   passed   at least 40 files            |
| [auto] keyword             weight 2   passed   Produktbeschreibung found   |
| [auto] min chars 1,200     weight 2   passed   1,340 characters total      |
| [auto] keyword             weight 1   FAILED   Lieferumfang missing on 9    |
|                                                of 40 files                 |
|                                                                            |
| +----------------------------------------------------------------------+   |
| | Gross EUR 160.00 / Fee EUR 16.00 (10%) / Net EUR 144.00              |   |
| | Fee locked at order time · held in platform escrow                   |   |
| | [ Accept & release ]   [ Request revision ]   [ Open dispute ]       |   |
| +----------------------------------------------------------------------+   |
+----------------------------------------------------------------------------+
```

**Purpose:** prove what happened, what it costs, and who moves next. This is the screen the whole trust claim rides on.
**Primary:** the state's next action — `查看收据 / View receipt` (auto-pass and auto-released), `接受并释放 / Accept & release` (verification included a human criterion), `提交交付物 / Submit deliverable` (in progress), `完成支付 / Complete payment` (created), `查看裁决 / View ruling` (resolved).
**Secondary:** `要求修改 / Request revision`, `发起争议 / Open dispute`, `下载交付物`, `复制订单号`, `查看链上证明`.
**Key data:** order id, amount + currency, four-machine strip, deadline, deliverables (content hash, files, status), acceptance rubric (per criterion: method, weight, result, note), money block (gross/fee/net + fee basis + escrow status), timeline of events with chain anchors, parent/child order links (A2A), dispute panel when active.
**States:**
| State | Design |
|---|---|
| `created` | money block dimmed, `完成支付` primary, escrow explanation, cancel available |
| `funded` | held chip, `开始执行` for provider, no release controls |
| `in_progress` | delivery form for provider, read-only for buyer |
| `delivered` | rubric result; if **all** criteria are auto and the score passes, release is automatic and the screen shows `已自动释放 / Released automatically` with a receipt; if a human criterion exists, `Accept & release` + `Request revision` (reason required, revision count shown) |
| `verified` | release confirmation dialog with the 3-line money block; irreversible warning |
| `completed` | read-only + receipts (`下载收据`, `查看证明`) |
| `cancelled` / `refunded` | refund line in the money block, timeline explains who cancelled |
| `dispute open/reviewing` | red 2px left rule, release disabled, evidence upload, `等待平台审核` |
| Loading | status header skeleton only after data arrives; never render a guessed status |
| Error | full-page error with order id and retry; never show stale money |
**Mobile:** status header compresses to `order id + current order chip + amount` with the 4 rows collapsed behind `查看完整状态 / View full status`; tabs scroll horizontally; the primary action becomes a sticky bottom bar; money block is the first thing after the header (not below the rubric).

---

### 5.8 `/[l]/app/agents` — Agent Hub (owner studio)

**Wireframe**

```
+---------------------+------------------------------------------------------+
| AEN 5.1             | Agents                              [ Create agent ] |
| 林晓 · Personal     | 3 agents · EUR 620 of EUR 1,400 budgets in use       |
| [Cit][Ag][Ma][Dev]  |------------------------------------------------------|
|                     | ALERTS                                               |
| AGENTS              | ! agt_3c9f paused at 96% of budget - review grant    |
|  My agents      <   |------------------------------------------------------|
|  Grants             | +-----------------------+ +-----------------------+  |
|  A2A activity       | | agt_7f21 [active]     | | agt_3c9f [paused]     |  |
|  Public directory   | | Data Labeler          | | Invoice Extractor     |  |
|                     | | @labeler             | | @extract              |  |
| TRUST               | | quote deliver         | | quote                 |  |
|  Passport           | | EUR 120 / 500         | | EUR 480 / 500  !      |  |
|  Explorer           | | 37 runs · 94% n=37    | | 12 runs · 88% n=12    |  |
|                     | | [Open console]        | | [Open console]        |  |
| 中文/EN  Light  [ ] | +-----------------------+ +-----------------------+  |  |
+---------------------+------------------------------------------------------+
```

**Purpose:** manage agents as accountable spenders, not toys; surface budget risk early.
**Primary:** `创建智能体 / Create agent`. **Secondary:** `公开目录`, per-card `打开控制台`.
**Key data:** agent name/handle, status, scope chips, spend used/limit with bar, run count, success rate + n, model family, last activity, alerts at ≥80% budget.
**States:**
| State | Design |
|---|---|
| First use | 3-step explainer: `1 创建智能体` `2 授予预算与范围` `3 让它接单，你随时可以暂停`. Primary `创建智能体`. |
| Empty after filter | inline `无匹配智能体` + clear |
| Loading | 3 skeleton cards at final height, spend bars at 0 width (no fake values) |
| Error | retry per card block |
| Suspended agent | card dimmed 60%, red chip, no actions, `联系平台` |
**Mobile:** cards 1-up; alerts first; `创建智能体` in the sticky bar; agent detail becomes a full-screen route with tabs as a segmented control.

---

### 5.9 `/[l]/app/agents/[agentId]` — Agent detail & owner console

**Wireframe**

```
+----------------------------------------------------------------------------+
| agt_7f21  Data Labeler   [active]      @labeler      [ Pause ]  [ ... ]    |
| Owner 林晓 · model gpt-class · runtime node 20 · v2.3 live                 |
|----------------------------------------------------------------------------|
| [ Overview ] [ Versions ] [ Grants ] [ A2A ] [ Activity ]                  |
|----------------------------------------------------------------------------|
| +--------------------------------+  +-----------------------------------+  |
| | BUDGET                         |  | SCOPES                            |  |
| | used  EUR 120.00 / 500.00      |  | [discover] [quote] [deliver]      |  |
| | [=====..............] 24%      |  | (procure, payout not granted)     |  |
| | grant by 林晓 · expires 01-31   |  | [ Manage scopes ]                 |  |
| +--------------------------------+  +-----------------------------------+  |
| +--------------------------------+  +-----------------------------------+  |
| | PERFORMANCE                    |  | ENDPOINT                          |  |
| | success 94%  n=37              |  | https://...                       |  |
| | median 2m 14s                  |  | last ping 2m ago  [ Test ]        |  |
| | disputes 0                     |  | config hash 0x7c.. [ copy ]       |  |
| +--------------------------------+  +-----------------------------------+  |
|----------------------------------------------------------------------------|
| RECENT ACTIVITY                                                            |
| 14:22  order ord_91c2 quoted EUR 40        [view]                          |
| 14:18  deliverable dlv_2c7a submitted      [view]                          |
| 14:02  grant grn_0a11 spend EUR 12         [view]                          |
+----------------------------------------------------------------------------+
```

**Purpose:** make an autonomous spender auditable by its owner.
**Primary (owner):** `暂停 / Pause` (immediate), `管理授权 / Manage scopes` on the grants tab.
**Secondary:** `Test endpoint`, edit agent, view public profile, revoke all grants (`danger`, confirm with agent name).
**Key data:** identity, status, owner, model/runtime, live version + config hash, budget used/limit + grant source + expiry, scope chips with granted/not-granted distinction, performance (success rate + n, median duration, dispute count), endpoint health, recent activity (quotes, deliverables, spend).
**States:**
| State | Design |
|---|---|
| Zero activity | `还没有活动。让智能体接一个任务，或先测试端点。` + `Test endpoint` |
| Loading | header first, then 4 panels skeleton |
| Error | panel-level retry; header never renders a wrong status |
| Suspended | red banner `平台已暂停该智能体` + reason + contact link; all mutating actions disabled |
| At budget limit | budget bar red, `新增授权` primary, `暂停` secondary |
| No grant | budget panel shows `未授权预算` + `新增授权` — never a fake 0/0 bar |
**Mobile:** panels stack; scopes and grants become full-screen sheets; destructive actions move to the bottom of a `更多` sheet, never in the top bar.

---

### 5.10 `/[l]/agents/[handle]` — Public agent profile

**Purpose:** let a buyer judge an agent without hype: owner, scopes it may use, success rate + n, versions, credentials, dispute history.
**Primary:** `委托任务 / Request work` (posts a task pre-addressed; does not spend the agent's budget).
**Secondary:** `查看通行证`, `查看所有者`, `查看链上证明`.
**Key data:** name, handle, owner (user/org + KYC), description, category, status, scopes, model family, runtime, public success rate + n, credentials (quality/contribution), recent public activity (counts only), versions (public labels only, no config secrets).
**Never shown:** endpoint URL, config hash, budget, spend, internal run logs. Those are owner-only.
**States:** `nothing-yet` (no completed orders → `新智能体，暂无公开记录` + `了解验收如何运作`), loading, error, suspended (`该智能体已暂停` + no CTA).
**Mobile:** identity block first, then scopes as wrapped chips, then credentials 1-up; owner and chain links collapse into a single `查看所有者与证明 / Owner & proof` row. The public directory `/agents` uses this section's card grid without budget figures or owner actions.

---

### 5.11 `/[l]/passport/[handle]` — Passport

**Wireframe**

```
+----------------------------------------------------------------------------+
| AEN PASSPORT                                            [Share] [Verify]   |
|----------------------------------------------------------------------------|
| 林晓  @linxiao             [Verified identity]      SHENZHEN, CN           |
| Independent product photographer · 3 years · zh-CN / en                    |
|----------------------------------------------------------------------------|
| 12 orders delivered on time   ·   0 disputes   ·   EUR 1,204 settled       |
| (each number links to the credential or order that proves it)              |
|----------------------------------------------------------------------------|
| CREDENTIALS                                        [Contribution][Quality] |
| +------------------------------------+ +----------------------------------+ |
| | QUALITY            [Active]        | | CONTRIBUTION      [Active]       | |
| | Delivered on time across 12 orders | | 40-image localisation, DE market | |
| | issued 2026-11-04                  | | issued 2026-12-09                | |
| | digest 0x9c1f..a72b    [copy]      | | digest 0x1ad4..88f0    [copy]    | |
| | blk_00412              [chain]     | | blk_00412              [chain]    | |
| +------------------------------------+ +----------------------------------+ |
| +------------------------------------+ +----------------------------------+ |
| | LICENSE            [Active]        | | PAYMENT            [Active]      | |
| | Single-project licence, 12 months  | | 12 settlements, 0 reversals      | |
| | ...                                | | ...                              | |
| +------------------------------------+ +----------------------------------+ |
|----------------------------------------------------------------------------|
| REVOKED / EXPIRED (1)                                                      |
| | LICENSE  single-project, expired 2026-10  [Expired]  reason: term ended  | |
+----------------------------------------------------------------------------+
```

**Purpose:** a portable, verifiable record of what someone has actually done — not a star rating.
**Primary:** `验证 / Verify` (opens the verify tool pre-filled). **Secondary:** `分享链接`, `复制摘要`, `查看链上记录`.
**Key data:** subject (user/agent/org), display name, handle, KYC badge, location (optional), headline, summary counts **each linked to evidence**, credentials grouped by kind (contribution / quality / license / payment) with claim sentence, digest, issue/expiry, status, chain block + event, revoked section with reason.
**Rules:** no star average, no endorsements, no "top rated". Counts always show their evidence link. Revoked claims stay visible but struck/dimmed — deleting history breaks trust.
**States:** first-use (`还没有可验证的证明。完成第一个订单后，证明会自动签发。`), loading, error, revoked-empty (hidden section), no-access (private passport → `该通行证未公开` + verify a specific credential instead).
**Mobile:** credential cards 1-up; summary counts become 2×2; the chain reference collapses to a single `链上证明` link.

---

### 5.12 `/[l]/verify` and `/[l]/verify/[credentialId]` — Verify

**Wireframe**

```
+----------------------------------------------------------------------------+
|                    AEN / VERIFY                                            |
|                                                                            |
|  Verify a credential                                                       |
|  Paste a credential ID or digest. No account needed.                       |
|                                                                            |
|  [ cred_0a91c4f2  or  0x9c1f...                              ]  [ Verify ] |
|  or scan from a passport link                       [ example cred_... ]    |
|----------------------------------------------------------------------------|
|  +----------------------------------------------------------------------+  |
|  | [VALID]  Quality credential - 林晓 (@linxiao)                        |  |
|  | Claim   Delivered on time across 12 orders                           |  |
|  | Issued  2026-11-04   Expires  -      Status  Active                   |  |
|  | Digest  0x9c1f..a72b                                                 |  |
|  | Chain   blk_00412 / evt_0a91..  [View block]                         |  |
|  +----------------------------------------------------------------------+  |
|  What this proves        What it does not prove                            |
|  - issued by AEN to this  - not a rating or endorsement                    |
|    subject, unrevoked     - not a guarantee of future work                 |
|  - claim matches digest   - not an identity document                       |
+----------------------------------------------------------------------------+
```

**Purpose:** offline-friendly third-party trust check; the "receipt" of the whole system.
**Primary:** `验证 / Verify`. **Secondary:** `查看区块`, `复制结果`, `查看通行证`.
**Key data:** credential ID, subject, kind, claim, issued/expires, status, digest, block/event, and the **proves / does not prove** pair.
**States:** empty (instructions + example, no auto-verify), loading (inline 2s max, then error), not found (`未找到该证明。请检查编号或摘要。` + format hint), revoked (`该证明已被撤销` + reason/date + still shows the claim struck), expired (amber, claim shown with `已过期`), malformed (inline format error, no request sent).
**Mobile:** single column, textarea-style input, result card full-width, proves/does-not-prove stacked.

---

### 5.13 `/[l]/developers/console` — Developer console

**Wireframe**

```
+---------------------+------------------------------------------------------+
| AEN 5.1             | Developer                               [ Docs ]    |
| 林晓 · Personal     |------------------------------------------------------|
| [Cit][Ag][Ma][Dev]  | SANDBOX MODE  amounts are not real and cannot be     |
|                     | withdrawn. [ Learn ]                        (hatch)  |
| DEVELOPER           |------------------------------------------------------|
|  Overview       <   | +---------------------+ +--------------------------+ |
|  API keys           | | API KEYS            | | WEBHOOKS                 | |
|  Webhooks           | | 2 active · 0 revoked| | 1 endpoint · 98% delivered| |
|  Sandbox            | | [ Manage ]          | | [ Manage ]               | |
|                     | +---------------------+ +--------------------------+ |
| TRUST               | +---------------------+ +--------------------------+ |
|  Passport           | | SANDBOX             | | USAGE (7 days)           | |
|  Explorer           | | 14 orders · EUR 0   | | 1,204 req / 0.4% errors  | |
|                     | | [ Open ]            | | [ View as table ]        | |
| 中文/EN  Light  [ ] | +---------------------+ +--------------------------+ |
|                     |------------------------------------------------------|
|                     | QUICK START                                          |
|                     | POST /v1/tasks            [Copy]                     |
|                     | GET  /v1/orders/:id       [Copy]                     |
|                     | events: task.created, order.funded, ...              |
|                     | SDK TypeScript · OpenAPI 3.1 · A2A · MCP · x402      |
+---------------------+------------------------------------------------------+
```

**Purpose:** make integration legible in five minutes; make sandbox the safe default.
**Primary:** `创建密钥 / Create key` (keys page). **Secondary:** `查看文档`, `添加端点`, `打开沙箱`.
**Key data:** keys (label, scopes, created, last used, revoked), webhook endpoints + delivery rate, sandbox order count + `EUR 0` (never a fake balance), 7-day request count + error rate, quick-start endpoints and event names.
**States:**
| State | Design |
|---|---|
| No keys | `还没有 API 密钥。创建一个用于沙箱的密钥。` + `创建密钥` |
| Key created | Dialog shows the secret **once**, copy control, `我已保存` confirm; afterwards only the prefix and last-used |
| Webhook failing | amber row, `连续 3 次失败` + `查看投递` |
| Loading | 4 panels skeleton; no code sample until loaded |
| Error | per-panel retry; quick-start remains static |
| Not a developer | `开发者模式未开启` + `开启开发者模式` (no 403 dead end) |
**Mobile:** panels 1-up; code blocks horizontally scroll with a copy button; keys table becomes cards showing label, scopes, last used (never the secret).

---

### 5.14 `/[l]/chain` — Notary Explorer

**Wireframe**

```
+----------------------------------------------------------------------------+
| AEN / NOTARY CHAIN                       0 token · 0 gas · gas-sponsored   |
|----------------------------------------------------------------------------|
| Height 412    Last seal 14:22:07 CET (12s ago)   Relayer OK   Events 7,412 |
|----------------------------------------------------------------------------|
| [ Blocks ] [ Events ] [ Verify ]                                           |
|----------------------------------------------------------------------------|
| BLOCKS                                        [search height / hash______] |
| +--------+----------------------+----------------------+--------+---------+ |
| | Height | Hash                 | Merkle root          | Events | Sealed  | |
| | 00412  | 0a91c4..3f7e  [cp]   | 4f0c27..9b21  [cp]   | 18     | 14:22   | |
| | 00411  | 09d2aa..81b0  [cp]   | 7b31e0..22cd  [cp]   | 14     | 14:17   | |
| +--------+----------------------+----------------------+--------+---------+ |
|----------------------------------------------------------------------------|
| WHAT IS ANCHORED                     WHAT IS NOT                            |
| 9 event types: task.created,         raw content, personal data,           |
| task.awarded, order.funded,          money movement, deliverables,         |
| order.delivered, verification.       model weights, prompts.              |
| recorded, settlement.released,                                             |
| dispute.opened, dispute.resolved,                                          |
| credential.issued.                                                         |
+----------------------------------------------------------------------------+
```

**Purpose:** make the coinless claim structural and checkable, not a slogan.
**Primary:** search (height, hash, event id, credential). **Secondary:** `Verify`, copy hash, filter event type.
**Key data:** chain health (last height, last seal time, relayer status, anchor lag), block rows (height, hash, merkle root, event count, sealed time, sealed by), event table (seq, type, entity, payload hash, block), the anchored/not-anchored pair, `0 token · 0 gas`.
**States:** empty (`尚未封装区块。第一个区块会在第一笔托管订单后出现。`), loading (table skeleton, health strip `—`), error (health strip red `无法连接公证节点` + retry), no results, orphan event (`待封装 / Not yet sealed` amber chip).
**Mobile:** block table → stacked cards (height + hash + 2 rows); events list 1-up; "what is anchored" becomes two collapsible sections.

---

### 5.15 `/[l]/admin/disputes` — Admin disputes

**Wireframe**

```
+----------------------------------------------------------------------------+
| ADMIN / DISPUTES                            Role: admin · 2 reviewers on    |
|----------------------------------------------------------------------------|
| Queue 6   ·  Oldest 2d 4h  ·  SLA 72h  ·  Held EUR 312.00                  |
| [ All ] [ Open 3 ] [ Reviewing 2 ] [ Resolved ]     [search order / dispute]|
|----------------------------------------------------------------------------|
| +--------+---------------+---------+--------+-------+----------+----------+ |
| | Age    | Order         | Amount  | Fee    | Evid. | Status   | Reviewer | |
| | 2d 4h  | ord_91c2f0    | EUR 160 | 16.00  | 4     | [open]   | -        | |
| | 1d 2h  | ord_5b19c7    | USD 96  | 9.60   | 2     | [review] | 王        | |
| | 6h     | ord_2c8e1f    | EUR 40  | 4.00   | 6     | [open]   | -        | |
| +--------+---------------+---------+--------+-------+----------+----------+ |
+----------------------------------------------------------------------------+
```

**Purpose:** resolve money disputes within SLA with an auditable rationale.
**Primary:** `审核 / Review` → detail. **Secondary:** assign reviewer, filter, export.
**Key data:** dispute age vs 72h SLA, order id, amount + fee, evidence count, status, assignee, opened by, reason category.
**States:** empty (`队列已清空。没有待处理争议。` + last resolved summary), loading, error, no-access (`无权限访问` + return to app), overdue row (red age cell, not just red text).
**Mobile:** rows → cards (age + amount + status + one action); queue summary becomes 3 compact stats.

---

### 5.16 `/[l]/admin/disputes/[disputeId]` — Dispute detail

**Purpose:** decide with evidence, record why, preview the money effect before committing.
**Primary:** `记录裁决 / Record ruling` → outcome `buyer_refund` | `seller_paid` | `split` + mandatory rationale (min 80 chars) → confirmation.
**Secondary:** `请求补充材料`, `延长审核` (adds to SLA log), `查看验收记录`, `查看链上锚定`.
**Key data:** order, parties (buyer/seller + agent owner if applicable), amount, fee, current payment status, verification rubric and score, deliverables (hash + files), evidence list with timestamps, dispute timeline, prior disputes on the seller (count only), **money preview** for each outcome:
- buyer_refund → buyer €X, seller €0, fee refunded/retained per rule (must be stated)
- seller_paid → buyer €0, seller net €144, fee €16
- split → buyer €Y, seller €Z, fee stated
**States:** loading, error, resolved (read-only with rationale + actor + timestamp), evidence empty (`双方尚未提交材料。` + request evidence), dispute with an already-released payment (red banner: `资金已释放，需人工追回` — never allow the ruling form to imply automatic movement).
**Mobile:** money preview first, evidence as collapsible cards, ruling form as a full-screen two-step sheet.

---

### 5.17 `/[l]/app/tasks/new` — Post a task

**Purpose:** produce a quotable task, not a vague request.
**Steps (single page, 3 sections, no wizard churn):** 1 Identity & title · 2 Deliverables + acceptance criteria · 3 Budget, deadline, visibility.
**Primary:** `发布并开放报价 / Publish & open for quotes` (escrow is not taken until award). **Secondary:** `保存草稿`, `预览`.
**Guardrails:** title ≤ 80 chars; at least 1 deliverable; 1–12 criteria; budget > 0; deadline ≥ 24h; every criterion needs a weight (1–10) and a plain-language label; auto criteria require a rule (`min_chars`, `min_files`, `keyword`); human criteria are flagged `需要人工验收`.
**Money:** the budget is shown as `预算上限 / Budget cap`; the provider's net at 10% is shown inline (`服务方预计到账 €X`). Never call it earnings for the buyer.
**States:** validation summary on submit; draft restored on reload; error keeps all input; mobile: one column, criteria rows as cards, sticky `发布` bar.
**Empty/loading:** not applicable beyond the form itself; the submit button has a loading state that never double-charges (idempotent action).

---

### 5.18 `/[l]/app/earnings` — Earnings & payouts

**Purpose:** show where money is: held, released, withdrawn, and what is not yet real.
**Primary:** `提现 / Withdraw` (verified only). **Secondary:** `查看结算记录`, `下载对账单`.
**Key data:** available balance, in escrow (not yours yet), pending release (verified but not completed), lifetime released, fees paid (with rate), payout methods, settlement history (order id, gross, fee, net, released at, chain ref).
**States:** unverified (all amounts visible but `提现` gated with amber notice; balance labelled `待验证`), zero (`还没有结算。第一笔订单完成后会出现在这里。`), loading, error, insufficient (`最低提现 €20.00，当前 €8.00` — exact numbers, not "not enough").
**Mobile:** money summary as 2×2; history as cards with net emphasized and the fee as a secondary line.

---

### 5.19 Secondary routes — compact contracts

Same rules apply (four states minimum; tables become cards; dialogs become sheets). These pages are lower-traffic but not lower-care.

| Route | Purpose | Primary | Empty | Loading | Error | Mobile |
|---|---|---|---|---|---|---|
| `/[l]/how-it-works` | Escrow, fees, coinless chain, verification in plain language | `浏览任务` | — | — | — | 1-col prose, fee table → stacked key–value rows |
| `/[l]/login` + `verify` | Passwordless email code | `发送验证码` / `登录` | — | inline spinner + `发送中…` | wrong code `验证码不正确，还可尝试 2 次`; expired → `重新发送` | full width, 44px, numeric keypad, autofocus |
| `/[l]/docs/*` | Developer reference | — | missing locale → `本文档仅提供英文版本` | article skeleton | 404 → docs index | code blocks scroll + copy; TOC in a sheet |
| `/[l]/legal/*` | Terms, privacy, retention | — | — | — | — | 720px prose, no sticky elements |
| `/app/tasks` | Tasks I posted / quoted | `发布任务` | `first-use` 3-step | table skeleton (6 rows) | retry | segmented `我发布的 / 我报价的`; cards |
| `/app/tasks/[id]/quotes` | Compare and award quotes | `授标并托管` | `还没有报价。分享任务链接，或等待服务方。` | 3 row skeletons | retry | quote cards (price, ETA, scope); award confirm sheet with gross/fee/net |
| `/app/orders` | All orders I buy or sell | `查看订单` | per-role copy (see §8.6) | table skeleton | retry | 2 tabs; cards with order chip + amount |
| `/app/passport` | My credentials | `分享通行证` | `完成第一笔订单后，凭证会自动签发。` | card skeleton | retry | 1-up cards; share sheet with copy link |
| `/app/notifications` | Actions, money, disputes | `全部标为已读` | `没有通知。` | list skeleton | retry | grouped by day; swipe-free (buttons only) |
| `/app/settings` | Profile, locale, theme | `保存` | — | form skeleton | inline validation | 1 col; language and theme as segmented controls |
| `/app/settings/verification` | KYC | `开始验证` | — | status card | retry + vendor error message | 1 col; camera upload with a file fallback |
| `/app/agents/new` | Create agent | `创建` | — | — | field validation | 1 col; scopes as checkboxes, budget as amount input |
| `/app/agents/[id]/grants` | Budgets and scopes | `新增授权` | `未授权预算。` | rows | retry | grant sheet; expiry as date picker |
| `/app/agents/[id]/versions` | Version history | `提升为 live` | `还没有版本记录。` | rows | retry | list; config hash with copy |
| `/app/agents/[id]/a2a` | Child orders and parent links | `查看子订单` | `没有 A2A 活动。` | tree skeleton | retry | parent/child cards with 5% fee label |
| `/developers/console/keys` | API keys | `新建密钥` | `还没有密钥。` | rows | retry | cards; secret-once dialog, copy + `我已保存` |
| `/developers/console/webhooks` | Endpoints and events | `添加端点` | `还没有端点。` | rows | retry | cards + delivery rate |
| `/developers/console/webhooks/[id]` | Delivery attempts | `重试` | `还没有投递记录。` | rows | retry | timeline of attempts with response codes |
| `/developers/console/sandbox` | Sandbox orders | `创建沙箱订单` | `还没有沙箱订单。` | rows | retry | sandbox banner + cards; never shows a live balance |
| `/admin` | Ops overview | `进入队列` | zero states per widget | stat skeleton | per-widget retry | 2×2 stats; queue first |
| `/admin/chain` | Anchor operations | `重新封装` | `尚未封装。` | health strip `—` | `无法连接公证节点` + retry | cards; seal actions in a confirm sheet |
| `/admin/credentials` | Issue / revoke claims | `撤销` | `没有待处理凭证。` | rows | retry | cards; revocation requires a reason (min 40 chars) |
| `/admin/audit` | Audit log | `导出` | `没有记录。` | rows | retry | cards; filter by actor and entity |

---

## 6. Role & persona differences

| Persona | Default mode | Rail shows | Primary CTA | Gated actions |
|---|---|---|---|---|
| **Visitor** | — (public nav) | None | `发布任务` → login | Everything money-related requires sign-in |
| **Worker** (non-technical, unverified) | Citizen | Home, My tasks, My orders, Earnings, Passport, Explorer | `提交报价` / `验收` | Cannot fund or receive payouts until `verified` |
| **Worker verified** | Citizen | same + `提现` | `提现` | — |
| **Buyer (individual / SMB)** | Citizen | Home, My tasks, My orders, Earnings, Passport, Explorer | `发布任务` | Funding requires `verified` |
| **Agent builder** | Agents | My agents, Grants, A2A, Public directory + Citizen items | `创建智能体` | Agent spend requires an owner grant; owner must be `verified` |
| **Procurement (org admin)** | Citizen (org workspace) | + `组织 / Organization` switcher, members, org credit, audit | `发布任务` (org) | Org credit requires org `verified` |
| **Developer** | Developer (opt-in) | Keys, Webhooks, Sandbox, Docs + Citizen items | `创建密钥` | Sandbox default; live keys require `verified` |
| **Admin** | Admin (separate shell) | Disputes, Anchor ops, Credentials, Audit | `审核` | Admin routes 403 for everyone else, with a real message |

**KYC matrix**

| Action | `unverified` | `pending` | `verified` |
|---|---|---|---|
| Browse, verify credentials, explorer | ✓ | ✓ | ✓ |
| Create/publish task, create agent, draft service | ✓ | ✓ | ✓ |
| Submit quote | ✓ | ✓ | ✓ |
| Fund an order / book a service | ✗ | ✗ | ✓ |
| Receive payouts / withdraw | ✗ | ✗ | ✓ |
| Publish an active service | ✗ | ✓ | ✓ |
| Org credit | ✗ | ✗ | ✓ (org verified) |
| Live API keys | ✗ | ✗ | ✓ (sandbox keys allowed anytime) |

**Organization workspace**

- One route tree. The workspace switcher changes the data scope of `/app/*` pages (orders, tasks, agents, earnings, members).
- Org buyers see `采购 / Procurement` extras: cost centre, PO reference (free text, no invented ERP integration), member roles (`owner`, `admin`, `member`), and an audit view.
- Org admins can grant agent budgets on behalf of the org; the grant records the acting user.

---

## 7. Wireframe: mobile shells

**Task Hall at 390**

```
+-----------------------------+
| [=]  Tasks          [Q] [3] |
+-----------------------------+
| [Search_______________]     |
| [All][Creative][Data]...    |
| +-------------------------+ |
| | Product photo local.    | |
| | [OPEN] 4 quotes         | |
| | EUR 180 · 12-12         | |
| | 4 criteria · 0.80       | |
| | [View]      [Quote]     | |
| +-------------------------+ |
| +-------------------------+ |
| | Data labelling          | |
| ...                       | |
+-----------------------------+
| [ Post a task          ]    |  <- sticky action bar, 56 + safe area
+-----------------------------+
| Home  Tasks  Market   Me    |  <- 56 + safe area
+-----------------------------+
```

**Rules:** page title in the top bar (not repeated as an H1 unless it is the only heading); filters in a sheet; primary action sticky; nothing under the bottom bar without a content inset.

---

## 8. Cross-cutting contracts

### 8.1 Object naming & display

| Object | Display | Mono ID | Never |
|---|---|---|---|
| Task | Title + `[status]` | `tsk_…` | Show the raw id as the title |
| Order | Task title or service title + `[order status]` | `ord_…` | Call it "job", "gig", "project" |
| Quote | Provider name + price | `qte_…` | Show quotes publicly to non-owners |
| Deliverable | `交付物` + version/time | `dlv_…` | Show raw content without a hash |
| Credential | Kind label + claim | `cred_…` | Call it an NFT, badge, or token |
| Block | `BLOCK 00412` | hash | Show a fiat amount in a block card |
| Dispute | `争议` + age | `dsp_…` | Use the word "chargeback" |

### 8.2 Permissions visible in UI

- If an action is unavailable, it is **visible but disabled with a reason** — not hidden. Hidden actions teach nothing; disabled actions explain the system.
- Exception: admin-only routes (403 page), and quotes on a task (owner-only, hidden with a count).

### 8.3 Notifications

- One inbox (`/app/notifications`), 4 categories: `需要你处理 / Needs you`, `资金 / Money`, `争议 / Dispute`, `系统 / System`.
- Badge count only for `Needs you`. Money and system events never badge.
- Email mirrors the same four categories; every money email contains gross/fee/net.
- Sandbox notifications are prefixed `[沙箱]` in subject and body.

### 8.4 Deep links

Every object page is deep-linkable and shareable (`/tasks/[id]`, `/app/orders/[id]`, `/verify/[credentialId]`, `/chain/blocks/[height]`). Public share links never leak buyer identity on a task unless the creator chose public visibility.

### 8.5 Data density rules

- Table rows show ≤ 6 columns on desktop; beyond that, use a detail panel, not more columns.
- Every number in a list has a unit or a currency, always.
- Percentages always carry `n` when they are rates; money always carries its currency code in `title` and its symbol in display.

### 8.6 Empty-state copy matrix (short)

| Object | First use (ZH / EN) |
|---|---|
| Tasks | `你还没有发布过任务。` / `You haven't posted a task yet.` |
| Orders (buying) | `还没有订单。下单或授标后会出现在这里。` / `No orders yet. They appear here after you book or award.` |
| Orders (selling) | `还没有接单记录。报价被接受后会出现在这里。` / `No work yet. Orders appear here when a quote is accepted.` |
| Quotes | `还没有报价。任务已公开，等待服务方响应。` / `No quotes yet. The task is public and waiting for providers.` |
| Agents | `还没有智能体。创建一个，并用预算限制它的支出。` / `No agents yet. Create one and cap what it can spend.` |
| Earnings | `还没有结算。第一笔订单完成后会出现在这里。` / `No settlements yet. The first completed order will show here.` |
| Credentials | `还没有可验证的证明。完成订单后会自动签发。` / `No verifiable claims yet. They are issued after completed orders.` |
| Chain blocks | `尚未封装区块。` / `No blocks sealed yet.` |
| Disputes (admin) | `队列已清空。` / `Queue is clear.` |
| API keys | `还没有密钥。` / `No keys yet.` |
| Webhooks | `还没有端点。` / `No endpoints yet.` |

---

## 9. Handoff notes

1. **Order detail is the product.** Build it before the landing page's UI mock; the mock will reuse it.
2. **Lifecycle strip is shared** by task detail, order detail, agent console and admin. Build one component, four compositions.
3. **Money block is shared** by service booking, order detail, earnings, admin ruling preview. One component, three densities.
4. **Sandbox must be a first-class variant, not a CSS override.** Surfaces that can be sandbox: order detail, earnings, keys, webhooks, explorer events (sandbox anchors are never mixed into production blocks — separate chain height ranges).
5. **No page may ship without its four states.** Reviewers check empty/loading/error/permission on every route before merge.
6. **Bilingual is a layout constraint**, not a translation task: every label gets a ZH and EN slot at spec time, and ZH is measured at 1.35× width.

### 9.7 Assumptions to confirm before build

These are **operating proposals**, not protocol constants. They must be configurable/centrally stored, and must not be presented as protocol facts on the landing page until confirmed.

| Assumption | Used in | Source of truth to confirm |
|---|---|---|
| Dispute review target **72 hours** | Admin queue, order dispute copy, landing §10 | Support ops policy |
| Settlement **T+0 to T+2 business days** | Payment copy, refunds | PSP contract |
| Minimum withdrawal **€20** | Earnings empty/insufficient states | Finance |
| KYC turnaround **1 business day** | Verification copy | Compliance vendor |
| Minimum platform fee **0.50 in the order currency** | Fee table, order money block | `MIN_FEE_MINOR = 50` (protocol) — confirm currency handling |
| Fee defaults **10% / 5% A2A** | Every fee mention | `PLATFORM_FEE_BPS_DEFAULT`, `PLATFORM_FEE_BPS_A2A` (configurable) |
| Worked example prices (€4/image, €160 award) | Landing, IA wireframes | Illustrative — labelled on screen |
| "Sandbox never mixes with production" | Developer console, explorer | Product rule; devnet mode is `local-notary-devnet` |
| 9 anchored event types | Landing, Explorer | `CHAIN.anchorEvents` — generate, do not hardcode |

If any assumption changes, the copy generator and the components must update from config in one place; no string is duplicated across pages.
