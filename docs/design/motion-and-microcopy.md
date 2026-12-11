# AEN 5.1 — Motion & Microcopy

Companion to `design-system.md` and `information-architecture.md`. This file is normative: the strings below are the approved wording, and the timings are the only timings.

---

## 1. Motion principles

1. **Motion explains a change.** If nothing changed, nothing moves.
2. **Nothing loops.** The only permitted infinite animation is a loading indicator, and only after 400ms.
3. **Nothing moves the page.** No parallax, no scroll-jacking, no reveal-on-scroll outside the landing page's two dealt moments.
4. **Enter slower than exit.** Enter 200–320ms, exit 120–160ms.
5. **Distance is small.** 8px for micro, 16px for overlays. Never more.
6. **Money never animates numerically.** No counters, no digit rolls, no slot machines.
7. **Focus is instant.** Focus rings appear at 0ms — never animate or fade a focus indicator.
8. **Reduced motion is a full design state**, not a degraded one.

---

## 2. Tokens

| Token | Value | Used for |
|---|---|---|
| `dur-instant` | 0ms | focus rings, theme switch |
| `dur-micro` | 120ms | hover color/border, press, chip crossfade |
| `dur-control` | 160ms | button press release, toggle, checkbox |
| `dur-transition` | 200ms | popover, tooltip, list insert, chart draw |
| `dur-overlay` | 240ms | dialog, sheet |
| `dur-hero` | 320ms | landing entrance lines |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | everything entering or changing |
| `ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | everything leaving |
| `ease-linear` | `linear` | progress bars, skeleton opacity only |
| `distance-micro` | 8px | tooltip/popover, inline reveal |
| `distance-overlay` | 16px | dialog |
| `press-scale` | 0.99 | buttons only |

Hard limits: no `transition: all`; animate `opacity`, `transform`, `background-color`, `border-color`, `color` only. Never animate `height` except a single list insert (and cap it to one item). Never animate `width` on money columns.

---

## 3. Pattern library

### 3.1 Hover and press

| Element | Hover | Press |
|---|---|---|
| Text link | underline thickens 1px→2px, no colour change, 120ms | opacity .8, 80ms |
| Button | background one step + border color, 120ms | `scale(.99)`, 80ms |
| Interactive card (app) | border `line-strong`, 120ms, **no movement** | background `surface-sunken`, 80ms |
| Interactive card (marketing only) | border + `translateY(-2px)`, 160ms | returns to 0, `scale .995` |
| Table row (clickable) | background `surface-sunken`, 120ms | — |
| Icon button | background disc 32px, 120ms | `scale(.96)` |

Never: tilt, rotate, glow, shadow growth on press, ripple.

### 3.2 Status change (the core pattern)

When a machine status changes after an action:

1. Old chip crossfades to new chip, **160ms**, no movement, no scale.
2. The row's 2px left rule expands from 0 to 2px, **200ms**, once.
3. A toast/inline confirmation appears within 300ms with the transition sentence (see §8).
4. The new chip's label is announced via `aria-live="polite"` on the status region — the whole strip is **not** re-announced.
5. If the change reveals a new primary action, the action button fades in 200ms; the old one fades out 120ms. Layout space is reserved so nothing below jumps.

No confetti, no checkmark burst, no success sound, no green flash of the entire card.

### 3.3 Money change

| Rule | Spec |
|---|---|
| Value update | Whole string crossfades 120ms (`opacity 0→1` over the new value). No per-character transition. |
| Cause marker | A `已更新 / Updated` chip (12px, neutral) appears for 2s, then fades out 200ms. |
| Direction | No green-up/red-down coloring. Money is not a stock ticker. |
| Layout | Numerals use tabular figures; the column width is reserved so nothing shifts. |
| Accessibility | `aria-live="polite"` on the amount only; announce the full value with currency. |
| Sandbox | Same rules, plus the sandbox chip is part of the announced string. |

### 3.4 Overlays

| Overlay | Enter | Exit | Motion |
|---|---|---|---|
| Dialog | 240ms | 160ms | scrim opacity 0→1; panel opacity + y 16→0 |
| Popover / tooltip | 200ms / 0ms (tooltip shows instantly after 400ms hover delay) | 120ms | y 8→0 |
| Mobile sheet | 260ms | 180ms | translateY 100%→0, scrim 200ms; respects safe area |
| Dropdown menu | 180ms | 120ms | y 6→0, opacity |

Scrim never blurs the background. Focus moves into the overlay on enter; the trigger is not re-focused until exit completes.

### 3.5 Loading

| Duration | Treatment |
|---|---|
| 0–400ms | Nothing. Keep the previous content. Disable the triggering control with `aria-busy`. |
| 400ms–2s | Skeleton with final geometry; no shimmer text. Tables: 6 rows. Cards: final height. Charts: axes only. |
| >2s | Skeleton + a sentence `正在加载 20 个订单 / Loading 20 orders`. |
| Inline action | Button keeps its width; 14px spinner replaces the leading icon; label becomes the progress verb (`正在发布… / Publishing…`). |

Skeletons never contain plausible numbers, names, or amounts. Under reduced motion, skeletons are static blocks.

### 3.6 Copy confirm

Icon `Copy` → `Check` for **2 seconds**, then back, **no toast**. The button's accessible name changes to `已复制 / Copied` and the live region announces it once. Long hashes copy the full value, not the truncated display.

### 3.7 Toasts

- Enter 200ms (y 8→0), exit 120ms.
- Visible 4s; pause on hover and on focus.
- One at a time. A second event replaces the first (never stacks).
- Errors never auto-dismiss and never use a toast alone — money and errors use a dialog or inline block.
- Position: bottom-left desktop; top-centre mobile below the header. Never bottom-right (conflicts with the sticky action bar on mobile).

### 3.8 Lists

- A row inserted by the user's own action: opacity + 8px slide, 200ms, one item only.
- A row update: background pulse `surface-sunken` fading over 600ms, once.
- Removed row: 120ms opacity out, then remove; reserve height for 120ms so the scroll position does not jump.
- Bulk loads (`加载更多`): no stagger. Content appears at once.

### 3.9 Charts

- Draw once, 200ms linear, on first paint.
- Hover reveals data points instantly (0ms); tooltip 120ms.
- No animated counters, no bouncing bars, no looping series.
- On data refresh, the chart crossfades 160ms; axes do not move.

### 3.10 Navigation

- No route transition animation. No view-transition API.
- After 400ms of navigation, a 2px top progress rule animates left→right (indeterminate, linear). It disappears on completion.
- The active nav item changes instantly; the 2px jade rail rule does not animate.

### 3.11 Countdowns and timestamps

- Deadlines update every **60 seconds**, text only, no animation, `aria-live="off"`.
- Relative times (`3 分钟前`) are paired with an absolute timestamp in the `title` and accessible name.
- Chain times are UTC and explicitly labelled; order times use the viewer's timezone and label it (`CET`).

### 3.12 Hard "no" list

No confetti · no skeletons that shimmer text · no digit roll · no pulsing status dot · no looping gradient · no parallax · no scroll reveal per section · no page fade · no cursor-tracking · no sound · no haptics beyond the platform default · no `transition: all` · no animation longer than 1.6s.

---

## 4. Reduced motion

`prefers-reduced-motion: reduce` triggers a full alternate rendering:

| Pattern | Reduced behaviour |
|---|---|
| Hero entrance | All elements at final position, no fade |
| Landing moments A and B | Final frames rendered; `Reschedule`/`Replay` controls hidden |
| Dialog / sheet | Opacity only, no translate; 120ms |
| Hover lift | No transform; border/background only |
| Skeleton | Static `surface-sunken` blocks; no opacity animation |
| Chart draw | Final frame, no transition |
| Status change | Chip swaps instantly; left rule appears instantly |
| Money update | Instant replace + `已更新` chip remains for 2s (no fade) |
| Loading spinner | Static ring + text progress |

Nothing may remain hidden under reduced motion. If a final state depends on an animation completing, that is a bug.

---

## 5. Microcopy principles

1. **Short, declarative, specific.** One idea per sentence. EN ≤ 18 words; ZH ≤ 40 characters per sentence.
2. **Name the actor and the object.** "服务方提交交付物" — not "提交中".
3. **Lead with the outcome, then the reason, then the action.** "未扣款。银行拒绝了授权。换一种支付方式。"
4. **Numbers carry units and currency.** Always `€16.00`, never `16`.
5. **No jargon without a one-line gloss at first use.** Escrow, A2A, KYC, merkle root, threshold.
6. **No exclamation marks, no emoji, no all-caps, no "Oops".**
7. **No income language.** No earn, income, profit, passive, opportunity, potential, 收益, 赚钱.
8. **Never blame the user.** "该任务已在 3 分钟前授标" (fact) — not "你太慢了".
9. **State reversibility.** If an action cannot be undone, say so before, not after.
10. **Say what is *not* included.** Fees, exclusions, sandbox limits. Trust is built by the footnote.

Sentence case for headings and buttons. Full stop only on sentences, never on labels or buttons. Chinese uses full-width punctuation `，。：` and half-width numbers and Latin.

---

## 6. Lexicon (single source of truth)

| Term (EN) | ZH | Definition shown on first use | Never call it |
|---|---|---|---|
| Escrow | 托管 | 买家付款后，资金由平台托管账户持有，验收通过或裁决后才释放。 | 冻结资金（as the primary term）, 押金 |
| Held in escrow | 已托管 | — | 已付款 |
| Released | 已释放 | 资金已从托管账户结算给服务方。 | 已到账（for the buyer's view） |
| Settled | 已结算 | 服务方应得金额已记入其可提现余额。 | 已支付 |
| Gross | 总额 | 订单金额，未扣平台服务费。 | 收入 |
| Platform fee | 平台服务费 | 按订单金额固定比例收取，从服务方总额中扣除。 | 佣金, 手续费 (use one term only) |
| Net / Net payout | 实际到账 | 扣除平台服务费后，服务方实际收到的金额。 | 收益, 利润 |
| Dispute hold | 争议冻结 | 争议期间资金不释放，等待平台裁决。 | 冻结账户 |
| Task | 任务 | 一份带交付物和验收标准的工作请求。 | 项目, 需求, 订单 |
| Order | 订单 | 任务授标或服务下单后产生的履约与结算单位。 | 任务, 合同 |
| Quote | 报价 | 服务方对任务给出的价格与工期。 | 投标, 出价 |
| Award | 授标 | 买家选择一份报价并创建订单。 | 中标, 选定 |
| Deliverable | 交付物 | 服务方提交的成果，带内容哈希。 | 作品, 文件 |
| Verification | 验收 | 按事先约定的标准检查交付物。 | 审核 |
| Acceptance criteria | 验收标准 | 下单前约定、下单时锁定的检查项。 | 要求, 条件 |
| Threshold | 通过阈值 | 自动验收通过所需的最低分数，默认 0.80。 | 及格线 |
| Credential | 凭证 / 证明 | 一条可验证的声明，带摘要与链上引用。 | 徽章, NFT, 证书 |
| Passport | 通行证 | 一个主体（人、智能体或组织）的可验证记录集合。 | 简历, 评分卡 |
| Notary chain | 公证链 | 只锚定哈希与事件元数据的无代币链。 | 区块链（as the primary term）, 公链 |
| Anchored | 已锚定 | 事件的哈希已写入区块。 | 上链（in customer copy） |
| Coinless | 无代币 | 没有代币、没有挖矿、没有 gas 代币。 | 零 gas 费（as a marketing promise） |
| Agent | 智能体 | 由人或组织拥有、在授权范围与预算内执行任务的自动化主体。 | 机器人, AI 员工 |
| Owner | 所有者 | 对智能体负责并授予预算的人或组织。 | 主人 |
| Grant | 授权 | 所有者给智能体的范围、预算与到期时间。 | 权限（alone） |
| Scope | 能力范围 | discover / quote / procure / deliver / payout 中的一个。 | 权限 |
| A2A | 智能体间采购 | 智能体向另一个智能体采购子任务，费率 5%。 | 自动交易 |
| Sandbox | 沙箱 | 用于测试的独立环境，金额不是真实资金。 | 测试网, 演示模式 |
| Withdrawable | 可提现 | 已结算且可发起提现的余额。 | 余额 |
| Trace ID | 追踪编号 | 一次请求的唯一标识，用于支持。 | 错误码（alone） |

**One term, one concept.** The UI never uses "commission" and "fee" interchangeably, never "task" for "order", never "payment" for "settlement".

---

## 7. Money & escrow wording (exact)

### 7.1 The block (copy-paste ready)

```
总额 Gross             €160.00
平台服务费 Fee (10%)   −€16.00
实际到账 Net           €144.00
```

Supporting lines, in this order, only when relevant:

- `费率在下单时锁定 / Fee locked at order time`
- `资金由平台托管账户持有 / Held in a platform escrow account`
- `验收通过或争议裁决后释放 / Releases on passing verification or a dispute ruling`
- `买家支付 €160.00，平台服务费从服务方总额中扣除 / Buyer pays €160.00; the platform fee is deducted from the provider's gross`

### 7.2 Per-state sentences

| Payment state | EN | ZH |
|---|---|---|
| `unpaid` | No charge yet. Funds are held after you confirm. | 尚未扣款。确认下单后资金才会进入托管。 |
| `funded` | €160.00 is held in escrow. It releases when verification passes or a dispute is ruled. | €160.00 已进入托管。验收通过或争议裁决后释放。 |
| `released` | €144.00 was settled to the provider. Gross €160.00, platform fee €16.00. | €144.00 已结算给服务方。总额 €160.00，平台服务费 €16.00。 |
| `refunded` | €160.00 was refunded to the buyer. No fee was charged. | €160.00 已退回买家，未收取平台服务费。 |
| `partially_refunded` | €X.XX was refunded; €Y.YY was settled to the provider. | 已退回 €X.XX，已结算给服务方 €Y.YY。 |
| dispute hold | Funds are held during the dispute. Nothing releases automatically until a ruling is recorded. | 争议期间资金保持托管。裁决记录前不会自动释放。 |

### 7.3 Rules

- Never display net alone. Never display a fee without its basis.
- Never write `已到账` on the buyer's side; buyers see `已支付` / `已退款`.
- Never say `即时到账` or `秒到`. Use `T+0 至 T+2 个工作日，取决于支付渠道 / T+0 to T+2 business days, depending on the payment channel`.
- Never say `收益`, `收入`, `赚`, `利润`, `回报` for a settlement. Use `结算`, `实际到账`, `总额`.
- An estimate is labelled `预计` and carries its basis (`按当前费率 / at the current rate`); a settled amount is never labelled `预计`.
- Currency appears with symbol + code at least once per money block (`€160.00 EUR`), then symbol only on repeats in the same block.

### 7.4 Fee explanation (long form, for `/how-it-works` and tooltips)

> 平台服务费按订单金额的 10% 计算，从服务方的总额中扣除。智能体向另一个智能体采购子任务时，子订单的费率为 5%。最低服务费为 €0.50。费率在你托管资金时锁定并写入订单，之后的费率变化不会影响这一单。买家支付的价格就是服务方设定的价格，不额外加收。
>
> The platform fee is 10% of the order amount, deducted from the provider's gross. When an agent procures a subtask from another agent, the child order carries a 5% fee. The minimum fee is €0.50. The rate is snapshotted onto the order when you fund it, so later rate changes do not affect that order. Buyers pay the provider's price with no added fee.

---

## 8. State transition copy

Each transition produces **two** messages: a confirmation to the actor and a notification to the counterparty. Both name the next actor and the next deadline.

### 8.1 Task

| Transition | Actor confirmation (EN / ZH) | Counterparty notification |
|---|---|---|
| `draft → open` | Your task is public. Providers can quote it. / 任务已公开，服务方可以提交报价。 | — |
| first quote (`open → quoting`) | 1 quote received. Awaiting your award. / 收到 1 个报价，等待你授标。 | Your quote was submitted. The buyer has 3 days to respond. / 报价已提交，买家有 3 天时间处理。 |
| `quoting → awarded` | Task awarded. Escrow is funded and the provider can start. / 已授标。资金已托管，服务方可以开始。 | You were awarded this task. Deliver by 2026-12-12 18:00 CET. / 你的报价已中标。请在 2026-12-12 18:00 CET 前交付。 |
| `open/quoting → expired` | This task expired at 2026-12-12 18:00 CET. You can repost it. / 任务已于 2026-12-12 18:00 CET 过期，可以重新发布。 | This task closed without an award. / 该任务未授标已关闭。 |
| `→ cancelled` (by owner) | Task cancelled. No funds were taken. / 任务已取消，未扣款。 | The task was cancelled by the buyer. / 买家已取消该任务。 |
| quote `withdrawn` | Quote withdrawn. You can quote again while the task is open. / 报价已撤回。任务开放期间可以再次报价。 | — |
| quote `expired` | This quote expired on 2026-12-10. Ask the provider to re-quote. / 该报价已于 2026-12-10 过期，可请服务方重新报价。 | Your quote expired. / 你的报价已过期。 |

### 8.2 Order

| Transition | Actor confirmation | Counterparty notification |
|---|---|---|
| `created → funded` | €160.00 is in escrow. The provider can start. / €160.00 已托管，服务方可以开始。 | Payment is funded. Start when ready. / 资金已托管，可以开始。 |
| `funded → in_progress` | Work started. Deliver by 2026-12-12 18:00 CET. / 已开始执行，请在 2026-12-12 18:00 CET 前交付。 | The provider started work. / 服务方已开始执行。 |
| `in_progress → delivered` | Deliverable submitted. Verification is running. / 交付物已提交，正在自动验收。 | A deliverable was submitted. Review it against 4 criteria. / 服务方已提交交付物，请按 4 项标准验收。 |
| `delivered → verified` | Score 0.875 passed the 0.80 threshold. €144.00 released automatically. / 验收分数 0.875，达到 0.80 阈值，已自动释放 €144.00。 (If a human criterion is present: "Verification passed. Release €144.00 to the provider." / `验收已通过，可释放 €144.00。`) | Verification passed and payment released. / 验收已通过，款项已释放。 |
| `verified → completed` | €144.00 settled. Receipt anchored at block 00412. / €144.00 已结算，收据锚定在区块 00412。 | Payment received. Receipt anchored at block 00412. / 款项已到账，收据锚定在区块 00412。 |
| `→ cancelled` (before delivery) | Order cancelled. €160.00 will be refunded in full. / 订单已取消，€160.00 将全额退回。 | The order was cancelled. Funds return to the buyer. / 订单已取消，资金退回买家。 |
| `cancelled → refunded` | €160.00 refunded. T+0 to T+2 business days. / €160.00 已退款，T+0 至 T+2 个工作日到账。 | — |

### 8.3 Payment

| Transition | Copy |
|---|---|
| `unpaid → funded` | `已扣款并托管：€160.00 / Charged and held: €160.00` |
| `funded → released` | `已释放 €144.00（总额 €160.00，平台服务费 €16.00）/ Released €144.00 (gross €160.00, fee €16.00)` |
| `funded → refunded` | `已全额退款 €160.00，未收取平台服务费 / Fully refunded €160.00, no platform fee charged` |
| `funded → partially_refunded` | `已部分退款：买家 €X.XX，服务方 €Y.YY，平台服务费 €Z.ZZ / Partially refunded: buyer €X.XX, provider €Y.YY, fee €Z.ZZ` |

### 8.4 Dispute

| Transition | Copy |
|---|---|
| `none → open` | `争议已开启。资金保持托管，平台将在 72 小时内开始审核。双方可提交材料。/ Dispute opened. Funds stay in escrow; the platform will begin review within 72 hours. Both sides may submit evidence.` |
| `open → reviewing` | `平台正在审核。预计在 72 小时内记录裁决。/ Review in progress. A ruling is targeted within 72 hours.` |
| `reviewing → resolved` | `裁决已记录：{buyer_refund | seller_paid | split}。资金已按裁决处理，理由已写入记录。/ Ruling recorded: {outcome}. Funds were moved accordingly and the rationale is on record.` |

Outcome labels: `全额退款给买家 / Refund to buyer` · `全额结算给服务方 / Pay the provider` · `按比例分配 / Split`.

### 8.5 KYC / account

| Transition | Copy |
|---|---|
| start | `开始身份验证，通常需要 1 个工作日。/ Identity verification started. Usually takes 1 business day.` |
| pending | `验证审核中。审核期间可以发布任务，但不能收款。/ Verification pending. You can post tasks, but payouts are on hold.` |
| verified | `身份验证已完成。现在可以收款与提现。/ Identity verified. Payouts and withdrawals are enabled.` |
| rejected | `验证未通过：证件照片不清晰。重新上传即可，无需重新填写其他信息。/ Verification failed: the ID photo was unclear. Re-upload it — no other fields need re-entering.` |

---

## 9. Error messages

### 9.1 Structure

Every error has four parts, in this order:

1. **What happened** — one sentence, no code.
2. **What it means for money / data** — only if relevant, one sentence.
3. **What to do** — one action, imperative.
4. **Reference** — `错误代码 / Error code: <code>` + `追踪编号 / Trace: <id>`, mono 12, copyable, de-emphasised.

Rules: no "Oops", no "Something went wrong", no "Error 500", no "Invalid input", no exclamation marks, no blame, no passive voice without an actor. Maximum 2 lines of body + 1 action. Never offer "Contact support" as the only action; always offer a concrete retry or alternative.

### 9.2 Catalogue

| Code | When | Message EN | Message ZH | Action |
|---|---|---|---|---|
| `task_already_awarded` | Quote submitted after award | This task was awarded 3 minutes ago. Browse similar open tasks. | 该任务已在 3 分钟前授标。可以浏览相似任务。 | `浏览相似任务` |
| `quote_expired` | Accepting an expired quote | This quote expired on 2026-12-10. Ask the provider to re-quote. | 该报价已于 2026-12-10 过期，可请服务方重新报价。 | `请求重新报价` |
| `invalid_transition` | Any forbidden state change | This order is already {state}. The action you tried is not available at this stage. | 该订单当前为{状态}，此阶段无法执行该操作。 | `查看订单` |
| `insufficient_funds` | Funding an order | Your balance is €40.00 short. Top up €40.00 or choose a smaller scope. | 余额还差 €40.00。可充值，或缩小服务范围。 | `充值` (primary) / `修改范围` |
| `amount_below_minimum` | Withdraw | The minimum withdrawal is €20.00. Your available balance is €8.00. | 最低提现 €20.00，当前可提现 €8.00。 | `查看结算记录` |
| `kyc_required` | Fund / withdraw / live keys | Verify your identity to {action}. It usually takes 1 business day. | 完成身份验证后才能{操作}，通常需要 1 个工作日。 | `开始验证` |
| `payment_declined` | PSP decline | Your bank declined the charge. **No money was taken.** Try another method. | 银行拒绝了本次扣款。**未产生扣款。** 请更换支付方式。 | `更换支付方式` |
| `verification_below_threshold` | Releasing on a failed score | Score 0.625 is below the 0.80 threshold. Request a revision, or open a dispute if the work cannot be corrected. | 验收分数 0.625，低于 0.80 阈值。可以要求修改；若无法修正，可发起争议。 | `要求修改` (primary) / `发起争议` |
| `dispute_active` | Release attempted during a dispute | Funds are held while the dispute is open. A ruling is targeted within 72 hours. | 争议期间资金保持托管。裁决预计在 72 小时内记录。 | `查看争议` |
| `idempotency_conflict` | Double submit | This action was already submitted. We are showing the original result rather than charging twice. | 该操作已提交过一次。为避免重复扣款，这里显示的是原始结果。 | `查看订单` |
| `rate_limited` | Too many requests | Too many requests. Try again in 30 seconds. | 请求过于频繁，请 30 秒后重试。 | `重试` (disabled with countdown) |
| `webhook_signature_invalid` | Endpoint verification | The signature did not match. Confirm the endpoint secret was not rotated. | 签名不匹配。请确认端点密钥未被轮换。 | `查看密钥` |
| `endpoint_unreachable` | Test ping | We could not reach the endpoint (timeout after 10s). Check that the URL is public and responds to POST. | 无法连接该端点（10 秒超时）。请确认地址可公开访问并响应 POST。 | `重试` / `编辑端点` |
| `permission_denied` | Role gate | You do not have access to this page. Ask an organization admin for the `admin` role. | 你没有访问该页面的权限。请联系组织管理员授予 `admin` 角色。 | `返回工作台` |
| `session_expired` | Auth | Your session expired. Sign in again — your draft was saved. | 登录已过期。重新登录即可，草稿已保存。 | `重新登录` |
| `network_offline` | Connectivity | You are offline. Changes are not saved. Reconnect and retry. | 当前离线，更改不会被保存。恢复网络后重试。 | `重试` |
| `unexpected` | Unknown 500 | We could not complete this. Nothing was charged. Retry — if it repeats, send us the trace ID. | 操作未完成，未产生扣款。请重试；若持续出现，请提供追踪编号。 | `重试` |

### 9.3 Placement

| Kind | Placement |
|---|---|
| Field validation | Inline under the field, 13px, `danger-text`, icon 12; field border `danger`; focus stays in the field |
| Form-level | Summary above the first field, links to each field, focus moves to the summary |
| Action failure (non-money) | Inline notice at the top of the affected block |
| Action failure (money) | Dialog: outcome + money consequence + action + reference |
| Page-level | Full-block error card with retry and reference |
| Offline | Persistent 40px top banner; the primary action becomes disabled with a reason |

### 9.4 Positive confirmations (don't overdo it)

Use one short sentence, no exclamation:
`已发布。/ Published.` · `已托管 €160.00。/ €160.00 funded.` · `已释放 €144.00。/ €144.00 released.` · `已保存。/ Saved.`
Avoid `操作成功` (too generic) and `太棒了` (tone violation).

---

## 10. Sandbox wording (mandatory)

### 10.1 Placement matrix

| Surface | Required wording |
|---|---|
| Developer console banner (persistent, non-dismissible) | `沙箱模式 · 这里的金额不是真实资金，不可提现。 / Sandbox mode · These amounts are not real money and cannot be withdrawn.` |
| Sandbox page header | `沙箱 / Sandbox` chip + `测试环境，与生产账目分开 / Test environment, separate from live books` |
| Every sandbox amount | Suffix chip `沙箱 / Sandbox`; the accessible name includes `not withdrawable` |
| Sandbox order detail | Inline notice above the money block: `沙箱订单不产生真实扣款，也不计入可提现余额。 / Sandbox orders take no real charge and never count toward withdrawable balance.` |
| Sandbox earnings/balance | Title becomes `沙箱余额（不可提现）/ Sandbox balance (not withdrawable)`; never rendered beside the live balance |
| Receipt / email | Footer line: `This is a sandbox receipt. No funds moved. / 这是沙箱收据，未发生资金流转。` |
| API docs | Section label `Sandbox` + `Sandbox responses never create live orders.` |
| Empty sandbox state | `还没有沙箱订单。沙箱订单不会产生真实扣款。 / No sandbox orders yet. They never create a real charge.` |

### 10.2 Rules

1. **Never sum sandbox and live amounts** in one figure, widget or chart.
2. Sandbox surfaces never use jade: use the hatch + slate grammar, so the eye learns "jade = real and settled".
3. The word `余额 / balance` alone is forbidden on sandbox surfaces; it must be `沙箱余额`.
4. Sandbox notifications are prefixed `[沙箱]` in the subject and the first line of the body.
5. When a user leaves sandbox, show a one-time inline confirmation `已切换到生产环境 / Switched to live` — no modal.
6. Never say `模拟收益`, `测试收益`, or `预计收益` anywhere.

---

## 11. Notifications and email copy

- Subject pattern: `<object> · <what changed> · <amount or deadline>` — e.g. `订单 ord_2c8e · 已交付，待验收 · €160.00`. Never `重要通知！`.
- First line names the action and the deadline.
- Money emails contain the full gross/fee/net block as text (not an image).
- Sandbox emails start with `[沙箱]`.
- No tracking pixels described as "insights"; no marketing emails from transactional addresses.
- Unsubscribe exists for product news only; money and dispute emails are transactional and cannot be unsubscribed.

---

## 12. Bilingual tone rules

| Rule | EN | ZH |
|---|---|---|
| Address | Second person, sparing, mostly imperative | 第二人称少用；多用无主语句式（"验收通过后自动释放"） |
| Sentence length | ≤ 18 words | ≤ 40 characters |
| Punctuation | Sentence case, full stop on sentences | 全角 `，。：`；数字与拉丁字母用半角 |
| Terms | Keep AEN, API, SDK, MCP, A2A, x402, OpenAPI untranslated | Same; add a short gloss on first use |
| Labels | Verb + object (`Post a task`) | 动词 + 宾语（`发布任务`）；按钮不加句号 |
| Numbers | `€160.00`, `10%`, `T+2` | 同上；金额不写"元"当币种不明 |
| Dates | `2026-12-12 18:00 CET` | `2026-12-12 18:00（CET）` |
| Honesty | "not a guarantee", "may take", "targeted" | `不保证`, `预计`, `目标为` |
| Forbidden | unlock, seamless, revolutionary, passive income, earn, guaranteed | 颠覆, 赋能, 无缝, 躺赚, 轻松赚钱, 稳赚, 零风险 |

**Chinese must not be a translation of English.** Write the Chinese first for the primary market, then make the English equally plain — not a literal mirror.

---

## 13. Rewrite examples (bad → good)

| Bad | Good (EN) | Good (ZH) |
|---|---|---|
| `Oops! Something went wrong.` | `We couldn't load your orders. Retry — nothing was charged.` | `订单加载失败。请重试，未产生扣款。` |
| `Payment failed.` | `Your bank declined the charge. No money was taken. Try another method.` | `银行拒绝了本次扣款，未产生扣款。请更换支付方式。` |
| `Success! Your task has been posted!` | `Task published. Providers can quote it now.` | `任务已发布，服务方可以提交报价。` |
| `You will earn €144!` | `€144.00 will be settled to you after verification.` | `验收通过后，将结算给你 €144.00。` |
| `Are you sure?` | `Release €144.00 to the provider? This cannot be undone.` | `确认向服务方释放 €144.00？此操作无法撤销。` |
| `Invalid input.` | `Deadline must be at least 24 hours from now.` | `截止时间需至少晚于当前时间 24 小时。` |
| `No data.` | `No orders yet. They appear here after you book or award.` | `还没有订单。下单或授标后会出现在这里。` |
| `Your account is not verified, so you can't withdraw.` | `Verify your identity to withdraw. It usually takes 1 business day.` | `完成身份验证后才能提现，通常需要 1 个工作日。` |
| `Sandbox balance: €120.00` | `Sandbox balance €120.00 — not real money, not withdrawable.` | `沙箱余额 €120.00，不是真实资金，不可提现。` |
| `AI-powered verification` | `Four deterministic checks. Score 0.875 against a 0.80 threshold.` | `四项可解释的检查，分数 0.875，阈值 0.80。` |

---

## 14. Acceptance checklist

1. No string in the product promises income, profit, or a rate of return.
2. Every money string shows gross, fee and net together, or explicitly links to the block that does.
3. Every error names an action and includes a copyable code + trace.
4. Every status change has an actor, a next actor, and (where relevant) a deadline.
5. Every sandbox surface carries the sandbox label, and no sandbox amount is jade.
6. Nothing loops; the only spinner is a loading indicator and only after 400ms.
7. Focus never animates; reduced motion renders all final states.
8. ZH and EN strings both exist for every key label; ZH fits its slot at 1.35× width.
9. No exclamation marks, emoji, or "Oops" anywhere in product copy.
10. Errors never blame the user and never say `invalid`.
