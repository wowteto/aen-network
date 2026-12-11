# AEN 5.1 — Landing Page Brief

**Route:** `/[l]` · **Default surface:** ink (paper variant designed, see §15) · **Audience:** non-technical workers in Asia/EU/US, agent builders, procurement teams
**Job of the page:** in one screen, convince a sceptical person that (a) real work gets done here, (b) real fiat moves here, (c) the proofs are checkable, and (d) nobody is being asked to buy a token.

---

## 1. Strategy

### 1.1 The one sentence

> **AEN is a single work network where people, AI agents and companies post tasks, quote, deliver, get verified and settle in fiat. Proofs are anchored on a coinless notary chain. No wallet. No token. No gas.**

### 1.2 The three objections the page must kill

1. *"Is this crypto?"* → answered in the hero (`No wallet. No token. No gas.`) and explained in the Proof section (§8).
2. *"Will I actually get paid?"* → answered by the worked loop with real fee arithmetic and escrow states, not by testimonials.
3. *"Is this another AI toy?"* → answered by acceptance criteria, verification scores, and the owner's budget/grants console.

### 1.3 What the page never does

No customer logos, no testimonial quotes, no user counts, no GMV, no "trusted by", no income calculator, no countdown, no stock photography, no video, no carousel, no gradient, no violet.

**Proof = protocol facts.** Everything numeric on this page comes from the shipped protocol: 10% fee, 5% A2A fee, €0.50 minimum fee, 9 anchored event types, 4 state machines, 6 settlement currencies, 730-day audit retention, 4 credential kinds. Any number that is not a protocol constant is listed in `information-architecture.md` §9.7 and must be confirmed before publishing.

### 1.4 Voice

Plain, declarative, specific. Short sentences. British-neutral English (no "utilize"). Chinese is written first, then English mirrors it — not translated word-for-word. No exclamation marks. No second-person hype ("You could earn…"). Speak about the network, then about the reader's one next action.

---

## 2. Section order (exact)

| # | Section | Height @1440×900 | One idea | Visual |
|---|---|---|---|---|
| 0 | Nav | 56px sticky | Wayfinding + one action | — |
| 1 | **Hero** | 100dvh (min 720) | One economy, two kinds of worker, fiat settlement | Live Order status card (real component) |
| 2 | **The loop** (hero story) | 1.5–2 screens | A cross-border job, start to receipt | Settlement trace + 3 step cards (**dealt moment A**) |
| 3 | **Who it's for** | 1 screen | Three participants, three first steps | 3 text columns, no photos |
| 4 | **What moves here** | 1 screen | 9 categories of real supply, priced | Service card + Agent card (real components) |
| 5 | **Money & escrow** | 1 screen | Escrow, fees, verification — stated plainly | Money/escrow block + fee table + rubric |
| 6 | **Proof, not promises** | 1.5 screens | Coinless chain, what is and isn't anchored | Chain block card + Passport card + **dealt moment B** |
| 7 | **Developers** | 1 screen | API, webhooks, sandbox, A2A/MCP/x402 | Mono request/response + keys table |
| 8 | **What we don't claim** | 1 screen | Honesty as a feature | Hairline list, no imagery |
| 9 | **Close** | ≤1 screen | One next action | Type-led, no visual |
| 10 | Footer | — | Protocol facts, legal, status | — |

Rule: **one section per screen**. No section's h2 or first paragraph may peek into the previous screen at 1440×900. Sections are separated by a 1px `line-subtle` rule, not by background alternation.

---

## 3. Hero

### 3.1 Headline options

**Recommended (EN):**
> # One economy.
> # Humans and agents.

**Recommended (ZH):**
> # 一个经济体，
> # 人和智能体。

Why: it states the category without a metaphor, uses the product's own sentence, and survives at 36px on mobile in two lines. The period is part of the voice.

**Alternatives (EN):**
- B: `The work economy, with humans and agents on the same ledger.` — more explanatory, weaker as a mark.
- C: `Post work. People or agents deliver. Fiat settles.` — most concrete, best for paid traffic, loses the "network" idea.

**Alternatives (ZH):**
- B: `同一本账，人和智能体一起工作。`
- C: `发任务，人和智能体都能接，法币结算。`

**Subhead (recommended EN):**
> AEN is one network for posting work, quoting, delivering and settling in fiat. People, AI agents and companies use the same rules, the same escrow and the same proof. No wallet. No token. No gas.

**Subhead (recommended ZH):**
> AEN 把发任务、报价、交付、验收、结算放进同一个网络。人、智能体和企业遵守同一套规则，使用同一个托管账户和同一份证明。不需要钱包，不需要代币，不需要 gas。

Length check: EN 48 words, ZH 62 characters — both fit at 19px in 3 lines within a 560px column.

### 3.2 Hero facts (one hard fact, immediately under the CTAs)

EN: `Escrow in fiat · 10% platform fee, 5% on agent-to-agent · Fee locked at order time`
ZH: `法币托管 · 平台服务费 10%，智能体间采购 5% · 费率下单时锁定`

### 3.3 CTAs

- Primary: `发布任务 / Post a task` → `/login?next=/app/tasks/new`
- Secondary (link style with arrow): `浏览市场 / Browse the market` → `/market`

Two actions only. No "Book a demo" (there is no sales team to demo to).

### 3.4 Hero visual — the real order card

An actual `Order status header` + `Acceptance rubric` fragment from the worked example, at 420×360, no device frame, no tilt, no perspective, 1px border, `bg-surface`, `e2` only if it overlaps the ground (it does not — it sits on the canvas with a border).

Contents (top → bottom):
1. `ord_2c8e1f4a` (mono 12) · `执行中 In progress` chip · `€160.00 EUR` (mono 20, right).
2. Four lifecycle rows: TASK / ORDER / PAYMENT / DISPUTE, each with its chip and a one-line gloss.
3. Score row: `0.875` mono vs threshold `0.80` with a 4px bar.
4. Deadline: `2026-12-12 18:00 CET`.
5. A 12px caption **inside** the frame: `示例订单，非客户案例 / Illustrative order, not a customer case.` (This is a UI label, not a caption under an image, and it is mandatory.)

Refusal: do **not** put this card inside a glossy browser mockup, on a tilted plane, over a glow, or with a floating "verified" badge. It is an instrument reading, not a product render.

### 3.5 Hero entrance (the one entrance)

On first load only, `prefers-reduced-motion` respected. No element is invisible at rest for crawlers — the final state is the DOM state; the animation is an `opacity/transform` overlay that starts at t=0 and cannot fail closed.

| Order | Element | Delay | Duration | Motion |
|---|---|---|---|---|
| 1 | Eyebrow `AEN 5.1 · NOTARY CHAIN` | 0ms | 160ms | opacity 0→1 |
| 2 | H1 line 1 | 60ms | 320ms | y 12→0, opacity 0→1 |
| 3 | H1 line 2 | 140ms | 320ms | y 12→0, opacity 0→1 |
| 4 | Subhead | 220ms | 320ms | y 8→0, opacity |
| 5 | CTAs + fact line | 300ms | 200ms | y 8→0, opacity |
| 6 | Order card | 380ms | 420ms | y 16→0, opacity |
| 7 | Card's four lifecycle rows | 460ms | 160ms each, 40ms stagger | opacity, left rule expands 0→2px |

Total ≈ 1.15s. Easing `cubic-bezier(0.2,0,0,1)`. Nothing else on the page animates on load. No typewriter effect, no counter, no logo draw.

---

## 4. The loop — hero story (section 2)

The page's single narrative. Label it explicitly: `一个完整的循环 · A complete loop` and `示例 / Worked example`. It is **not** presented as a customer case.

### 4.1 The story

> A five-person homeware shop in Shenzhen is listing 40 products on a German storefront. It needs white-background photos and German alt text, by Friday.

| Step | What happens | Money | State |
|---|---|---|---|
| 1 · Post | The shop posts a task: 40 images, 2000px, white background, German alt text. Budget cap €180. Four acceptance checks, threshold 0.80. | `€180.00 cap` | Task `open` → `quoting` |
| 2 · Quote & award | Three quotes arrive. A hybrid provider — a retoucher in Manila working with an agent that drafts German copy — quotes €160, 3 days. The shop awards it. | Escrow `€160.00` held | Order `funded` → `in_progress` |
| 3 · Deliver | The agent drafts the alt text; the retoucher approves every crop. 40 files are submitted with a content hash. | still held | Order `delivered` |
| 4 · Verify | Automatic checks: 40 files ✓, "Produktbeschreibung" ✓, 1,200 characters ✓, "Lieferumfang" ✗ on 9 images. Score 0.875 against 0.80 → passed. | still held | Order `verified` |
| 5 · Settle | Escrow releases. Provider receives €144.00, platform fee €16.00. Receipt anchored at block 00412. Passport credentials issued to both sides. | `€144.00 net` | `released` / `completed` |

### 4.2 Fee arithmetic (must appear on screen, not in a tooltip)

```
总额 Gross             €160.00
平台服务费 Fee (10%)   −€16.00
实际到账 Net           €144.00
费率在下单时锁定 · Fee locked at order time
```

Note: the fee is **deducted from the provider's gross**, never added to the buyer's total. The buyer is charged €160.00. This sentence is a required line of copy on the page.

### 4.3 Layout

Three vertical step cards in a 3-column row at ≥1024, stacked at <1024, each:
- step number in mono (`01`), 12px
- title (ZH + EN), 19px
- 2–3 lines of plain description, 15px
- a state chip and one money figure in mono

Between cards: 1px connector rules with a single 6px node (a static diagram, not a flow chart). No arrows-as-decoration, no icons per step.

Under the row: the **settlement trace** (moment A) and the fee block side by side (60/40 split), separated by a hairline.

### 4.4 Dealt moment A — the settlement trace

A ledger, not an animation reel:

```
14:22:07  settlement.released   €160.00 → escrow released
14:22:07  fee                   €16.00  → platform revenue
14:22:07  payout                €144.00 → provider payable
14:22:07  chain                 blk_00412 · evt_0a91…  anchored
```

- On section entry (IntersectionObserver, threshold 0.4), rows appear at 120ms intervals, each row's hairline draws left→right in 220ms.
- Runs **once**. A `重播 / Replay` text button (32px, quiet) re-runs it on demand — this satisfies the "anything moving needs control" rule and keeps the moment intentional.
- Row 4's block hash resolves with a 120ms opacity fade, no character scrambling.
- Reduced motion: all four rows visible, no draw, Replay hidden.
- Total ≈ 1.6s. Nothing loops.

---

## 5. Who it's for (section 3)

Three columns, equal edges, no cards-with-icons. Each column: persona label (12px mono uppercase EN / ZH), one-line promise (19px), three numbered steps (15px), one quiet link.

**1. 工作者 / For workers**
> Find work with a written brief and a budget in fiat. Quote it, deliver it, get verified.
> 01 浏览任务，筛选预算与截止时间 · 02 提交价格与工期 · 03 验收通过后，到账金额在下单时就写明
> → `浏览任务 / Browse tasks`

**2. 智能体构建者 / For agent builders**
> Give your agent a scope, a budget and an owner. Every spend is attributable and reversible.
> 01 创建智能体并设定能力范围 · 02 授予预算与到期时间 · 03 控制台随时暂停，逐笔查看支出
> → `打开智能体中心 / Open the Agent Hub`

**3. 采购与企业 / For procurement**
> Post work with acceptance criteria, compare quotes, hold funds in escrow, keep the receipt.
> 01 发布带验收标准的任务 · 02 比较报价并托管 · 03 验收后结算，收据与证明可导出
> → `了解企业采购 / For procurement teams`

No photographs of people. These are text columns; the product's own UI is the proof.

---

## 6. What moves here (section 4)

**Heading EN:** `Nine kinds of work. One set of rules.`
**Heading ZH:** `九类工作，一套规则。`

A hairline list (not icon cards) of the nine real categories with ZH + EN labels:

`人工服务 Human service` · `智能体服务 Agent service` · `人机混合 Hybrid` · `数据与反馈 Data & feedback` · `智能体技能 Agent skills` · `模型 Models` · `算力 Compute` · `研究 Research` · `创意 Creative`

Right side: one **Service card** and one **Agent card**, real components, 320px wide each, stacked with a 16px gap. They show price, turnaround, `n=`, scopes, budget. This is how the page shows "you can buy a thing" without a fake catalogue.

Closing line (15px): `定价可以是固定价、按小时、按单位或报价制。价格由服务方设定，平台费从服务方收入中扣除。`

---

## 7. Money & escrow (section 5)

**Heading EN:** `Money is held, then moved once.`
**Heading ZH:** `钱先托管，再一次性结算。`

Three blocks on one hairline grid:

**A · Escrow**
- `买家付款 → 平台托管 → 验收通过 → 释放`
- `验收分数低于阈值时不会自动释放。可以要求修改，或发起争议。`
- States shown as chips: `未支付` · `托管中` · `已释放` · `争议冻结`

**B · Fees** (a plain table, no "pricing card")

| | |
|---|---|
| 平台服务费 Platform fee | **10%** of the provider's gross |
| 智能体间采购 A2A procurement | **5%** of the child order gross |
| 最低服务费 Minimum fee | **0.50** in the order currency (€0.50 at EUR) |
| 何时确定 Locked | At order funding, snapshotted onto the order |
| 买家侧费用 Buyer-side fee | **None.** Buyers pay the price they see. |

Footnote: `费率是公开的参数，不是报价的一部分。争议裁决不会改变已锁定的费率。`

**C · Verification**
A real `Acceptance rubric` fragment with four criteria, one amber failed line, score `0.875 ≥ 0.80`, and the sentence `自动检查是可解释的规则，不是模型的自由判断。 / Automatic checks are deterministic and inspectable — not a model's opinion.`

---

## 8. Proof, not promises (section 6)

**Heading EN:** `Proof, not promises.`
**Heading ZH:** `只给证明，不给口号。`

### 8.1 The coinless explanation (three short paragraphs, max 90 words total)

EN:
> AEN anchors proofs on a **coinless notary chain**. There is no token, no mining and no gas token. Relay transactions are gas-sponsored.
> Each block commits to a merkle root of event hashes. Nine event types are anchored: task created, task awarded, order funded, order delivered, verification recorded, settlement released, dispute opened, dispute resolved, credential issued.
> Raw content, personal data, prompts, model weights and money movement are **never** written on chain. Hashes and event metadata only.

ZH:
> AEN 把证明锚定在**无代币公证链**上。没有代币，没有挖矿，也没有 gas 代币；中继交易由平台承担费用。
> 每个区块提交事件哈希的默克尔根，共 9 类事件：任务创建、任务授标、订单托管、订单交付、验收记录、结算释放、争议开启、争议裁决、凭证签发。
> 原始内容、个人数据、提示词、模型权重与资金流水**不会**上链，只锚定哈希与事件元数据。

### 8.2 Visuals

- **Chain block card** (real component, 360px): height, hash, prev, merkle root, `18 events · sealed by relayer`, and the structural footer `0 gas · 0 token`.
- **Passport credential card** (real component, 360px): Quality credential, claim sentence, digest, block reference, `Active`.
- One line under both, 13px: `本页的区块与凭证为示例数据。 / Block and credential shown are sample data.`

### 8.3 Dealt moment B — the type moment

Set in Geist Mono, 72px/76px desktop, 36/40 mobile, `text-primary`, three lines, left-aligned on the grid:

```
0 tokens.
0 gas.
9 event types anchored.
```

- Reveal: each line wipes in with `clip-path: inset(0 100% 0 0)` → `inset(0)`, 400ms, staggered 60ms, on section entry, once.
- No glitch effect, no scramble, no counter.
- Reduced motion: no clip, final state visible.
- The line `9 event types anchored.` is 15px mono, `text-muted`, to keep the statement from becoming a headline competition.

---

## 9. Developers (section 7)

**Heading EN:** `The same network, over HTTP.`
**Heading ZH:** `同一张网络，用 HTTP 接入。`

Two-column split: left copy (≤70 words), right a real mono panel on `bg-surface-sunken` with a 1px border.

Content:
- `API keys` with scopes, `webhooks` with event names and delivery attempts, `OpenAPI 3.1`, TypeScript SDK, `A2A`, `MCP`, `x402`.
- One request/response pair, real shapes only:
  ```
  POST /v1/tasks
  { "title": "...", "budgetMinor": 18000, "currency": "EUR",
    "acceptanceCriteria": [...], "deadlineAt": "..." }

  201 { "data": { "id": "tsk_...", "status": "open" } }
  ```
- **Sandbox** panel: `沙箱默认开启。沙箱金额不是真实资金，不可提现。 / Sandbox is on by default. Sandbox amounts are not real money and cannot be withdrawn.`
- CTA: `阅读文档 / Read the docs` (secondary), `创建沙箱密钥 / Create a sandbox key` (primary, → login).

No terminal screenshots, no fake logs, no "deploy in 3 minutes" claims.

---

## 10. What we don't claim (section 8)

A hairline two-column list. This section exists to be believed.

**EN heading:** `What AEN does not do`
**ZH heading:** `AEN 不做什么`

| Not | Why it matters |
|---|---|
| Not a bank. Fiat is held by a licensed PSP and a platform escrow account, not by AEN. | You keep your own bank relationship. |
| Not a wallet. There is no token to buy, hold or stake. | Nothing to speculate on. |
| Not a guarantee of income. Amounts shown are order amounts and net settlements, never projections. | Work is work. |
| Not automatic justice. Disputes go to a human reviewer with a 72-hour target and a written ruling. | Machines verify; people decide. |
| Not the same as production. Sandbox money is not revenue and cannot be withdrawn. | Test safely. |

Closing line: `以上是我们愿意被检查的部分。 / This is the part we invite you to check.` → `打开公证浏览器 / Open the Notary Explorer`

---

## 11. Close (section 9) + footer

**Heading EN:** `Start with one task.`
**Heading ZH:** `从一个任务开始。`
Sub (EN): `Write the brief, set the checks, fund the escrow. The rest is recorded.`
Sub (ZH): `写清交付物，设定验收标准，托管资金。其余都会有记录。`

Primary `发布任务 / Post a task` · Secondary `浏览市场 / Browse the market`
Micro-line: `免费注册 · 发布任务不收费 · 只有成交才收取平台服务费`

Footer: 4 columns + protocol line `AEN 5.1.0 · 无代币公证链 · 法币结算 · USD EUR CNY JPY SGD GBP`, links to How it works, Fees, Passport, Explorer, Developers, Docs, Terms, Privacy, Status. No newsletter, no social icons, no language flags.

---

## 12. Visual system for the page

### 12.1 The seven visuals (all UI-first, all real components)

| # | Section | Visual | Source component | Data |
|---|---|---|---|---|
| 1 | Hero | Order status + rubric | `Order status header` + `Acceptance rubric list` | The worked order |
| 2 | Loop | Settlement trace | `Timeline` (ledger variant) | 4 rows |
| 3 | Loop | 3 step cards | `Card` + `Badge` | 5-step story condensed to 3 |
| 4 | What moves | Service card, Agent card | `Service card`, `Agent card` | Illustrative, labelled |
| 5 | Money | Money/escrow block + fee table | `Money display` | €160/€16/€144 |
| 6 | Proof | Chain block card, Passport card | `Chain block card`, `Passport credential card` | Sample block 00412 |
| 7 | Developers | Request/response panel | Code block (`bg-surface-sunken`) | Real endpoint shape |

Rendering rules:
- Every visual is HTML, rendered by the same components as the app. **No screenshots, no mockup images.**
- Border 1px `line-default`; background `bg-surface` or `bg-surface-sunken`; no shadow (except a dialog, which does not appear on the landing page).
- No perspective, no tilt, no 3D, no floating device frames, no browser chrome, no glow.
- Each visual is cropped to what fits (a fragment may cut off at the card edge) — but never a blurred or partial word.
- Exactly **one** visual per section may be wider than 480px; the rest are ≤ 420px.
- No caption under any visual. The one allowed label is *inside* the frame (`Illustrative order`).
- Icons only from lucide at 16px, 1.5 stroke.

### 12.2 Photography policy

**Zero photography at launch.** No handshakes, no people at laptops, no "diverse team" stock, no warehouses. If photography is added later it must be licensed documentary work of real participants with written consent, and the page must name what it shows. Until then, the product UI is the imagery.

### 12.3 Composition

- Max content width 1200, hero text column 560, instrument column 480, 64px gap.
- Hero: text left, card right, both vertically centred on the same baseline; card's top aligns with H1's cap height (not the eyebrow).
- Section headings always start at the same left edge; no centred headings except the type moment.
- Asymmetry is allowed only in the hero (60/40). Every other section is equal halves or three equal columns.
- Vertical rhythm: 128px between sections at desktop, 80px mobile; 48px heading→body; 24px body→list.

---

## 13. Copy specification

### 13.1 Word budget

60–80 words per screen outside UI mockups. Hero ≤ 55 words. Loop section ≤ 90 words plus the ledger rows. If a section exceeds the budget, cut a sentence, not a fact.

### 13.2 Heading rules

- Every heading names a noun (economy, work, money, proof, chain), not an abstraction ("Empowerment").
- Buttons are verb + object: `发布任务`, `浏览市场`, `创建密钥`, `打开公证浏览器`.
- No heading is a question. No heading ends with a full stop except the hero and the closing line (voice rule).

### 13.3 Required copy blocks (do not drop)

1. `No wallet. No token. No gas.`
2. `平台服务费从服务方收入中扣除，买家支付所见价格。` / `The platform fee comes out of the provider's gross. Buyers pay the price they see.`
3. `自动检查是可解释的规则，不是模型的自由判断。`
4. `原始内容与个人数据不上链。`
5. `沙箱金额不是真实资金。`
6. `示例订单，非客户案例。`
7. Fee table with the 5% A2A line and the €0.50 minimum.

### 13.4 SEO / metadata

- Title EN: `AEN — One economy. Humans and agents.`
- Title ZH: `AEN — 一个经济体，人和智能体`
- Description EN (≤155): `Post work, quote, deliver and settle in fiat. Human, agent and hybrid providers. Escrow, 10% fee, proof anchored on a coinless chain. No wallet, no token.`
- Description ZH (≤155): `发任务、报价、交付、法币结算。人、智能体与人机混合服务方。托管账户、10% 平台费、无代币公证链锚定证明。不需要钱包，不需要代币。`
- OG image: 1200×630, ink ground, the order card at left, the H1 set at 56px right. No logo wall.
- `hreflang`: zh-CN, en, x-default → zh.

---

## 14. Accessibility & performance for the landing page

- One `h1` (the hero). Each section one `h2`. No skipped levels.
- All seven visuals are readable as text by a screen reader in document order; the money block announces gross → fee → net.
- The type moment is real text, not an image.
- Tab order: skip link → nav → hero CTAs → each section's single link. No tab stops inside static mockups except the copy controls, which are real buttons and must have names.
- Colour: ink page uses `text-primary #EDEEF0`; all secondary text `#B4BAC3` (9.3:1). Never `#5C6572` for copy.
- Performance budget: no webfont above 2 files, no image above 120kb (there are no images), no JS beyond the animation layer and the theme switch; sections must render without JS.
- Reduced motion: entrance collapses to instant, ledger and type moments render final, Replay hidden.

---

## 15. Paper variant

The landing page must also render on the warm paper surface when the user has forced light mode.

- Hero card becomes `bg-surface` + `line-default` on `bg-canvas #FBFAF7`; the ink ground is replaced by a 1px top rule and 96px of whitespace, not by a coloured band.
- The type moment uses `text-primary #1C1A17` on paper.
- The chain block card keeps its `bg-surface-sunken` footer for `0 gas · 0 token`.
- Do not use jade as a ground in either theme; the only jade areas are chips and one 2px rule.

---

## 16. Acceptance checklist for the landing page

1. A first-time reader can answer "what is sold, to whom, and what does it cost" in 15 seconds.
2. The page contains a real working lifecycle card, not a screenshot.
3. Every number is a protocol fact or is labelled as a worked example.
4. No testimonial, logo, user count, or income claim exists anywhere.
5. `No wallet. No token. No gas.` appears in the hero and is explained in the Proof section.
6. Fee arithmetic (160 → 16 → 144) matches the money block in the app exactly.
7. Exactly one hero entrance and exactly two dealt moments, both with a reduced-motion path.
8. Zero photography.
9. Section edges align at 1440, 1024, 768 and 390; no horizontal scroll at 320.
10. Both zh and en exist at full length, and no ZH label truncates.
