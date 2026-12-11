# AEN 5.1 — Design System

**Product:** AEN — the Open Human-Agent Economy Network
**Surface:** Next.js 16 / React 19 / Tailwind v4 desktop-first web app, mobile web at 360–430px
**Protocol version:** 5.1.0 · **Money:** integer minor units, 2 decimals (`MONEY_DECIMALS = 2`)
**Status:** design direction, tokens and component contracts. Implementation follows this file. No code here.

---

## 1. Design direction

### 1.1 One line

**An economic observatory, not a dashboard.** A precise, quiet instrument panel that makes work, money and proof legible at a glance. Editorial typography, hairline rules, generous negative space, real data surfaces, tabular numerals, mono hashes. Calm authority over hype.

### 1.2 What this must feel like

| Must feel | Must not feel |
|---|---|
| A public institution's reading room | A DeFi dashboard |
| A measuring instrument (lab, exchange, survey office) | A web3 casino |
| A newspaper's data desk | A generic AI SaaS landing page |
| A bank statement you can trust | A startup pitch deck |
| Human, plain-spoken, unhurried | Gamified, streak-driven, "earn while you sleep" |

### 1.3 Six principles

1. **Money is a fact, not a feeling.** Every amount shows gross, fee and net together. Nothing animates numerically. Nothing promises income.
2. **Four machines stay four machines.** Task, order, payment and dispute status are independent. Never merge them into one word like "completed".
3. **Accent is evidence.** Jade means *verified, settled, live*. It is never a CTA, never decoration, never a gradient. If jade is everywhere, it means nothing.
4. **Rules over illustration.** Hairlines, alignment, mono numerals and whitespace carry the design. No mascots, no isometric art, no glass cards, no glow.
5. **Say what happens next.** Every state, error and empty screen names the next action and who performs it.
6. **Sandbox is not money.** Sandbox surfaces are visibly, permanently labelled and never use the jade/settled grammar.

### 1.4 Reconciliation with skill guidance

`ui-ux-pro-max` returned "Trust & Authority + Conversion" + "Minimalism & Swiss Style" for this brief. We keep:

- Trust pattern: credible hero, explicit fee transparency, low-friction single action, proof before persuasion.
- Swiss grid discipline, high contrast, 200–250ms hover transitions, the light/dark parity and contrast checklists.
- Table→card adaptation on mobile, stable skeleton heights, `aria-busy` loading, empty states with a next action.

We **reject** its suggested palette (gold `#F59E0B` primary + violet `#8B5CF6` accent) and IBM Plex. Violet is off-brand for this product and gold reads as "premium finance". We keep the brief's ink + warm paper + a single jade signal. We also reject "scroll reveal on every section", logo carousels and case-study placeholders — this product has no customers to cite yet, so proof comes from protocol facts.

`design-taste-frontend` house rules we adopt: real UI as the hero visual (no stock photography, no handshake imagery), one section per screen, equal left/right edges, one hero entrance, one or two dealt moments, 60–80 words per screen outside UI mockups, no invented logos or testimonials. We do not adopt its "dealt palette" randomness — this product needs one fixed, auditable palette.

### 1.5 Theme model

| Surface | Default theme | Rule |
|---|---|---|
| Landing (`/`) | Ink (dark) | Editorial cover. A paper composition exists and is designed, not a fallback. |
| App shell (`/app`, `/tasks`, `/market`, `/agents`) | User choice; `system` by default | Light (warm paper) is the kinder default for non-technical workers; dark is fully supported. |
| Notary Explorer (`/chain`) | Ink | Instrument surface. Paper variant must render correctly. |
| Developer console | Inherits app theme | Code blocks are always `surface-sunken`, never inverted. |

No page is dark-only. Theme is stored per user and applied by class on `<html>`; never by OS media query alone.

---

## 2. Color

### 2.1 Ramps

**Ink** (neutral, slightly cool)

| Token | Hex | Use |
|---|---|---|
| `ink-950` | `#08090B` | Dark canvas |
| `ink-900` | `#0D0F12` | Dark surface |
| `ink-850` | `#14171C` | Dark raised surface |
| `ink-800` | `#1B1F25` | Dark border-subtle / sunken |
| `ink-700` | `#262B33` | Dark border-default |
| `ink-600` | `#3A414B` | Dark border-strong |
| `ink-500` | `#5C6572` | Disabled text on dark (3.2:1 — **never** body copy) |
| `ink-400` | `#8A929E` | Muted text on dark (6.0:1) |
| `ink-300` | `#B4BAC3` | Secondary text on dark (9.3:1) |
| `ink-200` | `#D7DADE` | Hairline highlight on dark |
| `ink-100` | `#EDEEF0` | Primary text on dark |

**Paper** (warm neutral, never blue-grey)

| Token | Hex | Use |
|---|---|---|
| `paper-0` | `#FFFFFF` | Light card surface |
| `paper-50` | `#FBFAF7` | Light canvas |
| `paper-100` | `#F5F3EE` | Light sunken (table head, code, rail) |
| `paper-200` | `#ECE9E2` | Light border-subtle |
| `paper-300` | `#DDD9D0` | Light border-default |
| `paper-400` | `#C3BEB3` | Light border-strong |
| `line-control` (light) | `#8C8577` | **Control border** light (3.5:1) — dedicated token, not part of the paper ramp |
| `paper-600` | `#6F6A60` | Muted text light (5.1:1) |
| `paper-700` | `#4A463F` | Secondary text light (8.9:1) |
| `paper-900` | `#1C1A17` | Primary text light (≥15:1) — the warm black |

**Jade** (the only positive signal)

| Token | Hex | Use |
|---|---|---|
| `jade-950` | `#05201A` | Jade surface on dark |
| `jade-900` | `#064E3B` | Deep fill (hover on dark solid) |
| `jade-800` | `#065F46` | — |
| `jade-700` | `#047857` | **Accent text on light** (5.25:1) |
| `jade-600` | `#059669` | Accent border / focus on light (3.6:1) |
| `jade-500` | `#10B981` | Fill light, focus dark (7.5:1 on ink-900) |
| `jade-400` | `#34D399` | **Accent text on dark** (9.6:1 on ink-900) |
| `jade-300` | `#6EE7B7` | Emphasis on dark (hover text) |
| `jade-200` | `#A7F3D0` | Disabled accent |
| `jade-100` | `#D1FAE5` | Accent surface edge |
| `jade-50` | `#ECFDF5` | Accent surface light |

**Amber** (pending / needs attention / money held)

`amber-50 #FFFBEB` · `amber-100 #FEF3C7` · `amber-300 #FCD34D` · `amber-400 #FBBF24` (dark text 11:1) · `amber-500 #F59E0B` (fill) · `amber-700 #B45309` · `amber-800 #92400E` (**text on light**, 6.9:1) · `amber-950 #2A2110` (surface on dark)

**Red** (dispute / failure only — never for "delete" in prose)

`red-50 #FEF2F2` · `red-300 #FCA5A5` (text on dark, ~8:1) · `red-400 #FF8085` · `red-500 #E5484D` · `red-600 #CE2C31` (fill) · `red-700 #B42318` (**text on light**, 6.3:1) · `red-950 #2A1113` (surface on dark)

**Slate** (neutral data series, sandbox chrome)

`slate-400 #8E9AA8` · `slate-500 #6B7684` · `slate-600 #4F5966` · `slate-700 #3C4553`

### 2.2 Semantic tokens

| Semantic token | Light | Dark |
|---|---|---|
| `bg-canvas` | `#FBFAF7` | `#08090B` |
| `bg-surface` | `#FFFFFF` | `#0D0F12` |
| `bg-surface-raised` | `#FFFFFF` | `#14171C` |
| `bg-surface-sunken` | `#F5F3EE` | `#060708` |
| `bg-inverse` | `#1C1A17` | `#EDEEF0` |
| `text-primary` | `#1C1A17` | `#EDEEF0` |
| `text-secondary` | `#4A463F` | `#B4BAC3` |
| `text-muted` | `#6F6A60` | `#8A929E` |
| `text-on-inverse` | `#FBFAF7` | `#1C1A17` |
| `line-subtle` | `#ECE9E2` | `#1B1F25` |
| `line-default` | `#DDD9D0` | `#262B33` |
| `line-strong` | `#C3BEB3` | `#3A414B` |
| `line-control` | `#8C8577` | `#5F6A78` |
| `accent` | `#059669` | `#34D399` |
| `accent-text` | `#047857` | `#6EE7B7` |
| `accent-surface` | `#ECFDF5` | `#05201A` |
| `accent-border` | `#059669` | `#10B981` |
| `warn` | `#F59E0B` | `#FBBF24` |
| `warn-text` | `#92400E` | `#FCD34D` |
| `warn-surface` | `#FFFBEB` | `#2A2110` |
| `danger` | `#CE2C31` | `#FF8085` |
| `danger-text` | `#B42318` | `#FCA5A5` |
| `danger-surface` | `#FEF2F2` | `#2A1113` |
| `focus-ring` | `#059669` | `#34D399` |
| `scrim` | `rgba(28,26,23,0.55)` | `rgba(0,0,0,0.70)` |
| `sandbox-surface` | `#F5F3EE` + hatch | `#0A0B0D` + hatch |

Note: `accent` is used only for meaningful non-text marks (bars, 2px rules, status dots) and must reach 3:1 against its surface. `#10B981` on paper is 2.4:1, so it is **decorative only** (e.g., a 2px rule on a card that also carries a text badge). All accent text uses `accent-text`.

### 2.3 Contrast (computed with WCAG 2.1 relative luminance; re-verify in-browser before ship)

| Pair | Ratio | Verdict |
|---|---|---|
| `#1C1A17` on `#FBFAF7` | ≥15:1 | AAA |
| `#4A463F` on `#FBFAF7` | 8.97:1 | AAA |
| `#6F6A60` on `#FBFAF7` | 5.08:1 | AA normal text |
| `#8C8577` on `#FBFAF7` | 3.5:1 | AA non-text (control borders) |
| `#047857` on `#FBFAF7` | 5.25:1 | AA normal text |
| `#92400E` on `#FFF7E6` | ~6.9:1 | AA |
| `#B42318` on `#FBFAF7` | 6.31:1 | AA |
| `#EDEEF0` on `#08090B` | ≥18:1 | AAA |
| `#B4BAC3` on `#0D0F12` | 9.3:1 | AAA |
| `#8A929E` on `#0D0F12` | 6.01:1 | AA normal text |
| `#5C6572` on `#0D0F12` | 3.23:1 | **Fail for text** — disabled only |
| `#34D399` on `#0D0F12` | 9.58:1 | AAA |
| `#5F6A78` on `#0D0F12` | 3.4:1 | AA non-text |
| `#FBBF24` on `#0D0F12` | ~11:1 | AAA |

### 2.4 Accent budget

Per 1440×900 screen, jade may occupy **at most 4% of pixels**, amber ≤2%, red ≤1%. Practical rule: **one jade element per card, never two.** A page may have many jade dots but only one jade *surface*. If a screen has three jade badges, one of them is wrong.

### 2.5 Forbidden colors and treatments

- No violet, lavender, indigo, or blue→purple gradients anywhere in product chrome.
- No gradient fills except a flat 8%-opacity area fill in charts.
- No glassmorphism, backdrop-filter, neon glow, grid-glow backgrounds, or "aurora" blobs.
- No second accent hue. There is no "info blue". Informational states use ink.
- No pure `#000` text or pure `#FFF` canvas (harsh, and it breaks the warm/cool pairing).
- No color as the only carrier of state (see §7).

---

## 3. Typography

### 3.1 Families

| Role | Family | Fallback stack |
|---|---|---|
| UI + editorial | **Geist Sans** (variable) | `Geist Sans, "PingFang SC", "Noto Sans SC", "Source Han Sans SC", system-ui, sans-serif` |
| Numerals, IDs, hashes, code | **Geist Mono** | `Geist Mono, "Sarasa Mono SC", ui-monospace, monospace` |

No third typeface. No decorative serif, no display font. The editorial character comes from scale, measure, rules and whitespace — not from an ornamental face. Latin only may use `-0.02em` to `-0.035em` tracking at display sizes; **CJK letter-spacing is always 0**.

### 3.2 Scale (1.25 ratio, rounded)

| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `display-xl` | 72 / 76 px | 500 | Landing type moment only |
| `display` | 56 / 60 px | 500 | Landing h1 desktop |
| `h1` | 44 / 48 px | 500 | Page title |
| `h2` | 36 / 44 px | 500 | Section title |
| `h3` | 29 / 38 px | 500 | Subsection |
| `h4` | 23 / 32 px | 500 | Card group title |
| `body-lg` | 19 / 30 px | 400 | Lead paragraph, max 62ch |
| `body` | 15 / 24 px | 400 | Default UI text |
| `body-sm` | 13 / 20 px | 400 | Dense rows, helper text |
| `caption` | 12 / 16 px | 500 | Labels, meta, table heads |
| `mono` | 13 / 18 px | 400 | Amounts, IDs, hashes |
| `mono-sm` | 12 / 16 px | 400 | Inline hashes, timestamps |

Chinese body text uses **+2px line-height** (15/26, 13/22) and **no italics** (synthetic oblique on CJK looks broken). Never apply `text-transform: uppercase` to Chinese — it is a no-op that only harms mixed strings. Uppercase is permitted for Latin-only machine labels (`ORDER`, `PAYMENT`).

### 3.3 Mobile overrides

`display 36/40`, `h1 32/38`, `h2 28/34`, `h3 23/30`, `body 15/24`, `body-lg 17/28`. Never scale text below 12px; never use `vw` font sizes (iOS zoom).

### 3.4 Numerals

- All money, counts, percentages, IDs, hashes, block heights: **Geist Mono** with `tabular-nums`.
- Right-align numerals in tables and in stacked key–value blocks.
- Currency symbol from `Intl.NumberFormat` with the active locale; always exactly 2 decimals for display.
- Hash display: first 8 + last 6 characters with a copy control; full value in `title` and accessible name.
- Never use a digit-roll animation (see `motion-and-microcopy.md` §3.3).

### 3.5 Bilingual typography

- Insert a literal space around Latin tokens inside Chinese sentences: `在 AEN 上发布任务`, `通过 API 提交`. Do not rely on `text-autospace` (not shipped widely).
- Measure Chinese labels at **1.35×** the English card width budget; buttons use `min-width` and never truncate a ZH label — wrap to two lines and grow height instead.
- Line-clamp is forbidden on Chinese titles (2-line clamp cuts mid-phrase). Reserve 2 lines and allow 3.
- English secondary under Chinese primary: `15px / text-secondary`, never italic, never in parentheses on the same line as the Chinese label unless it is a glossary term.

---

## 4. Space, grid, radius, border, elevation

### 4.1 Spacing scale (4px base, 8px rhythm)

`0 · 2 · 4 · 8 · 12 · 16 · 24 · 32 · 40 · 48 · 64 · 80 · 96 · 128` px.

| Context | Value |
|---|---|
| Icon↔label gap | 6–8 |
| Button padding-x | 12 (sm) / 16 (md) / 20 (lg) |
| Card padding | 16 mobile / 24 desktop |
| Section vertical padding | 80 mobile / 128 desktop (marketing); 32/48 app |
| Page top padding under sticky header | 24 mobile / 40 desktop |
| Form field vertical rhythm | 20 between fields, 8 label→input, 6 input→helper |
| Table cell padding | 12 x / 16 y desktop, 12/12 compact |

No value outside this scale. No `space-y-1.5`-style one-offs without a token.

### 4.2 Grid

- Marketing: 12 columns, gutter 24, max content **1200px**, side padding 24 / 48 / 96.
- App: left rail **264px** (≥1024), content max **1440px**, inner padding 24 / 32, prose max **720px**, tables may stretch to 1600.
- Card grids: 3-up ≥1280, 2-up ≥768, 1-up <768. Never 4-up cards (they compress ZH labels).
- Every section's content shares the same left and right edge. No optical offsets.

### 4.3 Radius

| Token | Value | Use |
|---|---|---|
| `radius-chip` | 6px | status chips, tags (pills only for filters) |
| `radius-control` | 10px | buttons, inputs, selects, segmented controls |
| `radius-card` | 12px | cards, panels, table container |
| `radius-overlay` | 16px | dialog, sheet, popover |
| `radius-full` | 999px | avatars, filter chips, status dots |

No radius on hairline rules, table rows, or full-bleed bands.

### 4.4 Borders

- Default hairline: **1px** `line-default`. On retina this reads as a rule, not a box.
- Interactive cards: `line-default` → hover `line-strong`, 120ms.
- Inputs: **1px** `line-control` (must meet 3:1 non-text). Never a 1px `line-subtle` field border.
- Focus: `2px` ring at 2px offset, color `focus-ring`.
- Never use 2px+ borders except the 2px active-tab underline and the 2px dispute left rule.

### 4.5 Elevation

Only overlays get shadow. In-page surfaces use border + background step.

| Token | Light | Dark |
|---|---|---|
| `e0` | none | none |
| `e1` | `0 1px 2px rgba(28,26,23,.05)` | `0 1px 0 rgba(255,255,255,.03) inset` |
| `e2` (dialog) | `0 24px 48px -16px rgba(28,26,23,.18), 0 1px 3px rgba(28,26,23,.08)` | `0 24px 48px -12px rgba(0,0,0,.6), 0 2px 8px rgba(0,0,0,.35)` |
| `e3` (sheet) | same as e2, upward | same as e2, upward |

Marketing cards may lift **2px** on hover; app cards never move (dense surfaces must stay stable).

### 4.6 Z-index

`base 0 · sticky 10 · dropdown 20 · popover 25 · overlay-scrim 30 · dialog 40 · toast 50 · tooltip 60`.

### 4.7 Breakpoints

`360 · 480 · 768 · 1024 · 1280 · 1536`. Verified sizes: **390, 768, 1024, 1440, 1920**.

### 4.8 Touch targets

Minimum **44×44px** for every interactive element on touch. Visual size may be 32/40; hit area is expanded with padding or a pseudo-element, never by shrinking neighbours below 8px separation.

---

## 5. Motion (tokens; full spec in `motion-and-microcopy.md`)

| Token | Value |
|---|---|
| `dur-instant` | 0ms |
| `dur-micro` | 120ms |
| `dur-control` | 160ms |
| `dur-transition` | 200ms |
| `dur-overlay` | 240ms |
| `dur-hero` | 320ms |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` |
| `ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` |
| `enter-distance` | 8px (micro) / 16px (overlay) |
| `press-scale` | 0.99 (buttons only) |

Exit is always faster than enter (120–160ms). No bounce, no spring, no parallax, no scroll-jacking. `prefers-reduced-motion: reduce` → all durations 1ms, all transforms removed, all final states rendered immediately, skeletons static.

---

## 6. Iconography

- Library: **lucide-react** (already a dependency). One family, one stroke.
- Sizes: 14 (inline with 12–13px text), 16 (default in buttons/fields), 20 (nav), 24 (empty states, page headers), 32 (hero accents only).
- Stroke: **1.5px** at all sizes. No filled icons except the 6px status dot.
- Color: `text-secondary` by default; jade only when the icon itself conveys the positive state; never multi-color icons.
- Decorative icons next to visible text: `aria-hidden="true"`. Icon-only controls need an accessible name and >=44px hit area.
- Never emoji as icon. Never sticker/cartoon illustrations.

Semantic assignments (approved):

| Meaning | Icon |
|---|---|
| Citizen / person | `User`, `Users` |
| Agent | `Bot` |
| Organization | `Building2` |
| Marketplace | `Store` / `LayoutGrid` |
| Task hall | `ClipboardList` |
| Order | `ReceiptText` |
| Escrow / held | `Lock` |
| Released / settled | `BadgeCheck` |
| Verification | `ShieldCheck` |
| Dispute | `AlertTriangle` (outline only, never a filled red triangle) |
| Passport | `IdCard` / `Fingerprint` |
| Notary chain | `Blocks` |
| Developer | `Terminal` |
| Sandbox | `FlaskConical` |
| Copy | `Copy` + `Check` (2s confirm) |
| Explain / help | `Info` (never `HelpCircle` in dense UI) |

Category icons: human_service `UserCheck` · agent_service `Bot` · hybrid_service `Waypoints` · data_feedback `ClipboardCheck` · agent_skill `Blocks` · model `Boxes` · compute `Cpu` · research `Microscope` · creative `PenTool`.

---

## 7. State grammar

The product's most important visual primitive. Seven treatments, each distinct by **fill, border style, icon and rule** — so state survives greyscale and color blindness.

| # | Name | Visual | Meaning | Used for |
|---|---|---|---|---|
| 1 | **Terminal-positive** | Solid fill: light `#047857` bg / `#FFFFFF` text (5.25:1); dark `#34D399` bg / `#05201A` text (8.4:1). `BadgeCheck` | Final, money moved, proof anchored | payment `released`; order `verified`, `completed`; credential `active` |
| 2 | **Held** | Jade outline 1px + `Lock`, transparent fill | Money is safely escrowed, not yet paid out | payment `funded`; order `funded` |
| 3 | **Awaiting you** | Amber **dashed** 1px + `Clock`, `warn-surface` | A human action is pending | task `quoting` (owner), KYC `pending`, delivery `revision_requested` |
| 4 | **In review** | Amber outline + `Eye` | A third party is deciding | dispute `reviewing`; verification awaiting human |
| 5 | **Failure / dispute** | Red solid + `AlertTriangle`, 2px red left rule on the containing row | Something is contested or failed | dispute `open`; payment `failed` |
| 6 | **Neutral active** | Ink outline + `Circle` / `Loader` (static) | Running, nothing owed to the viewer | order `in_progress`, `delivered`; task `open` |
| 7 | **Inert** | Ghost: no fill, `line-default`, `text-muted` | Draft, closed, unpaid, expired | task `draft`/`closed`/`expired`/`cancelled`; payment `unpaid` |

**Sandbox is not a state.** It is a *mode*, rendered as: hatched 45° 2px `#8E9AA8` at 12% opacity background + `FlaskConical` + literal label `沙箱 / Sandbox`. Sandbox surfaces never use jade.

**Rules**

- Every chip carries a text label. Icon-only status is forbidden.
- Machine name (`TASK`, `ORDER`, `PAYMENT`, `DISPUTE`) is always shown in a lifecycle strip, never assumed.
- A chip's accessible name is `"<Machine> status: <label>"` (e.g., `Order status: delivered`).
- Never stack 3+ chips in a table row. Row shows **one** chip (order) plus at most one secondary (executor type, neutral).

---

## 8. Components

All components exist in both themes. "Height" is the visual box; the touch target is ≥44px on mobile.

### 8.1 Button

**Purpose:** one clear action. **Anatomy:** label (required), leading/trailing icon (optional, 16px), loading spinner (14px) replacing the leading icon.

| Variant | Light | Dark | When |
|---|---|---|---|
| `primary` | bg `#1C1A17`, text `#FBFAF7` | bg `#EDEEF0`, text `#1C1A17` | The single main action per view |
| `secondary` | transparent, 1px `line-strong`, text primary | transparent, 1px `ink-600`, text `ink-100` | Adjacent action |
| `quiet` | transparent, no border, text secondary; hover `bg-surface-sunken` | transparent, hover `rgba(255,255,255,.04)` | Tertiary, toolbar |
| `danger` | bg `#CE2C31`, text `#FFFFFF` | bg `#FF8085`, text `#2A1113` | Confirm a destructive/financial-release action only |
| `link` | text primary + 1px underline at 2px offset; hover thickens the underline to 2px, no colour change | same, `ink-100` | Inline navigation |

**Sizes:** `sm` 32px / px-12 / 13px text · `md` 40px / px-16 / 15px · `lg` 48px / px-20 / 15px. Mobile always renders ≥44px height. Icon-only: 40×40 visual, 44×44 hit.

**States:** default · hover (bg steps one level, 120ms) · active (`scale .99`, 80ms) · focus-visible (2px ring, 2px offset) · disabled (`opacity .45`, `cursor:not-allowed`, `aria-disabled`, no hover) · loading (`aria-busy`, label changes to the progress verb, width locked to avoid layout shift).

**Rules:** jade is never a button background. Primary buttons are ink/paper inverse. One `primary` per screen region. Over a jade card, use `secondary` with a light border.

### 8.2 Badge / Status chip

**Anatomy:** optional 12px icon + label, 20px tall (24px with icon), radius 6, padding 0 8, font 12/16 medium, mono only when the value is numeric (`n=42`).

| Variant | Spec |
|---|---|
| `neutral` | bg `bg-surface-sunken`, text secondary, 1px `line-default` |
| `positive` | jade solid, per §7 treatment 1 |
| `held` | jade outline, transparent |
| `warn` | amber dashed + `warn-surface` |
| `review` | amber outline + `warn-surface` |
| `danger` | red solid + white text |
| `inert` | ghost, `text-muted` |
| `sandbox` | hatch + slate text + `FlaskConical` |
| `count` | mono, transparent, `1px line-default`, e.g. `12 报价` |

**Rules:** never truncate a chip label; wrap the container. Chips are not buttons unless they filter (then they are 32px tall and carry `aria-pressed`). Max 3 chips in a card header, 1 in a table row.

### 8.3 Card

**Anatomy:** optional header (title 15/600 + meta mono 12 + actions), body, optional hairline footer.
**Spec:** bg `bg-surface`, 1px `line-default`, radius 12, padding 16/24. Interactive card: whole card is a link with a visible focus ring on the card, hover border `line-strong`, hover bg unchanged (no lift in app), 120ms.
**Variants:** `panel` (static, the default), `interactive` (navigates), `stat` (fixed 96px min-height), `empty` (dashed 1px `line-default`, no fill), `sandbox` (hatch + top 2px slate rule).
**Rules:** no nested cards deeper than 2. No shadow on in-page cards. Never center-align card body text.

### 8.4 Field family (Input, Select, Textarea, Amount)

**Anatomy:** label (13/500) + required marker as the word `必填 / Required` (not a lone asterisk) + hint (13, muted) + control + helper/error (13).
**Control spec:** height 40 (`textarea` min 96, resize-y), padding 0 12, radius 10, 1px `line-control`, bg `bg-surface`, text 15. Mono + right-aligned for amount fields, with the currency code in a leading 40px select.

**States:**
| State | Visual |
|---|---|
| default | `line-control` |
| hover | `line-strong` |
| focus | border `accent-border`, ring 2px `focus-ring` at 1px offset (ring inside the 40px box, no layout shift) |
| filled | unchanged border |
| error | border `danger`, 16px alert icon inside right edge, message below in `danger-text`, `aria-invalid`, `aria-describedby` |
| disabled | bg `bg-surface-sunken`, text muted, no hover |
| read-only | bg `bg-surface-sunken`, `line-subtle`, full contrast text |
| loading (select) | 14px spinner in the trailing slot |

**Amount field specifics:** show the parsed value beneath (`= €160.00`) after blur; never allow more than 2 decimals (inline error `最多 2 位小数 / Up to 2 decimals`); show fee preview only on order screens, never in a bare input.

**Error summary:** multi-error forms render a summary above the first field with anchor links and move focus there; each field keeps its inline message.

### 8.5 Tabs

Underline style only. Container 1px bottom `line-default`; active item 2px `text-primary` underline, inactive `text-secondary`. Height 40, font 14/500, count in mono 12 muted. Keyboard: arrows move, roving tabindex, `aria-selected`. Max 6 tabs; overflow horizontally scrolls on mobile with edge fade, never wraps. Tabs are for **peer views of the same object** (Order / Deliverables / Proof / Dispute), never for primary navigation or marketing sections.

### 8.6 Table

**Anatomy:** container card (radius 12, 1px border), sticky header (`bg-surface-sunken`, 40px, 12/500 labels, uppercase only for Latin), rows 48px (56 for two-line cells), hairline row rules `line-subtle`, no zebra, no vertical rules.
**Cells:** text 14; numbers mono right-aligned; first column is the object name + mono ID underneath; last column is actions (max 2 + overflow menu).
**States:** loading = 6 skeleton rows at fixed 48px with `aria-busy`; empty = in-table `EmptyState` row; error = in-table error row + retry; sorted column shows a 12px caret and `aria-sort`.
**Mobile (<768):** becomes stacked cards. Each row → card with title, 3 key–value pairs max, and the row's primary action. No horizontal scroll for primary content (only for the optional "compare all fields" expansion).

### 8.7 Dialog

Modal for confirmations and focused tasks; **sheet** on mobile (bottom, 16px top radius, 90dvh max).
**Spec:** max-width 480 (confirm) / 640 (form); padding 24; title 19/500; body 15; actions right-aligned, primary last; scrim `scrim`; `e2`.
**Behavior:** focus trap, initial focus on the least destructive control, Esc closes, focus restored, `aria-modal`, `aria-labelledby`. Destructive confirm requires an explicit object name in the body, and for money release a checkbox or typed confirmation is not used — a two-line summary of gross/fee/net is. No glass, no blur.

### 8.8 Toast

Bottom-left desktop, top-center mobile (below the header). Width max 400. Max **1 visible**; queue replaces. 4s auto-dismiss, pause on hover/focus, never auto-dismiss errors. Body 13, optional single action link. `aria-live="polite"`, `role="status"`; failures use `role="alert"`. Icon 16 (jade check / amber info / red alert).

### 8.9 EmptyState

**Anatomy:** 24px icon in a 40px hairline square (no circle fill), title 19/500, body 15 max 2 lines (ZH max 3), one primary + one secondary action, optional "这是什么？" link.
**Five variants, each with its own copy (see IA doc §4):** `first-use`, `no-results`, `no-access`, `offline`, `nothing-yet`.
**Rules:** never a mascot, never an illustration, never "Oops!". Always answer: what is missing, why, what to do next.

### 8.10 Stat

**Anatomy:** label 13 muted → value 36 mono tabular → unit/secondary 15 → caption 13 with period → optional source link.
**Spec:** min-height 96, padding 16/24, no card chrome when inside a card group (hairline separators only), radius 0 inside groups.
**States:** loading `—` with 40% opacity label; insufficient data `—` + caption `样本不足（n=3）/ Not enough data (n=3)`; error `—` + 32px retry.
**Rule:** never render a percentage without its sample size (`n=`) beside it. Never render a delta arrow without a comparison period.

### 8.11 Timeline

Vertical, 24px gutter, 8px node, 1px `line-subtle` connector. Item: time mono 12 (`2026-12-09 14:22 CET`), title 14, meta 13, optional actor chip. Node colors follow state grammar. Anchored events get a jade node + a chain link with block height. Grouped by day with a 12px uppercase mono day rule. Max width 560 for readability. Item hover reveals a copy-hash control, never the whole hash expanded.

### 8.12 Passport credential card

An identity document, not a badge. Fixed anatomy:

```
AEN PASSPORT                                [有效 Active]
质量证明 · QUALITY
──────────────────────────────────────────────────────
在 12 个订单中按期交付
Delivered on time across 12 orders
──────────────────────────────────────────────────────
主体 Subject   usr_7f3a… · 林晓
签发 Issued    2026-11-04
到期 Expires   —
摘要 Digest    0x9c1f…a72b             [复制 Copy]
链上引用       blk_00412 · evt_0a91…   [查看]
```
**Spec:** bg `bg-surface`, 1px `line-default`, radius 12, 8px jade left rule only when `active`; revoked gets a 2px red left rule + 40% text contrast on the claim (the claim is no longer true); expired gets amber. Kind label is bilingual. Digest is mono 12 with a copy control and an 8+6 truncation. The claim is one sentence, max 2 lines, plain language, no marketing adjectives. Card is clickable to `/verify/[credentialId]`.
**A11y:** the card is a single link with an accessible name `"Quality credential for 林晓, active, issued 2026-11-04"`.

### 8.13 Chain block card

```
BLOCK 00412                     [已锚定 Anchored]
#0a91c4…3f7e                         [复制 Copy]
prev    #09d2aa…81b0
merkle  0x4f0c…9b21
18 events · sealed by relayer · 14:22:07 CET
──────────────────────────────────────────────
0 gas · 0 token
```
**Spec:** mono 12 everywhere except the height (mono 20). `0 gas · 0 token` sits in a `bg-surface-sunken` footer strip to make the coinless claim structural, not decorative. Never show a "gas price" field. Never show an ETH/wallet address.
**Note (outside the card, once per page):** `本区块只锚定哈希与事件元数据，不含原始内容。Raw payloads and personal data never go on chain.`

### 8.14 Order status header

Sticky (top 0 within the order view, under app header), `bg-canvas`, 1px bottom rule, padding 16/24.

```
ord_2c8e1f4a  [执行中 In progress]      €160.00 EUR
──────────────────────────────────────────────────────
TASK      [已授标 Awarded]        任务已授标，报价被接受
ORDER     [执行中 In progress]    服务方正在交付
PAYMENT   [托管中 Held]           资金已托管，尚未释放
DISPUTE   [无 None]               无争议
──────────────────────────────────────────────────────
下一步 Next: 等待交付 · 截止 2026-12-12 18:00 CET
```

**Rules:**
- Four rows always, in order: TASK / ORDER / PAYMENT / DISPUTE. `none` rows are shown, never hidden — absence of a dispute is information.
- Each row: mono machine label (72px column), chip, one-sentence gloss (≤ 48 ZH chars / ≤ 80 EN chars).
- The current row carries a 2px left rule (jade, amber or red per state); others are inert.
- Amount top-right is the **order amount**, not net. A `Net €144.00` line appears only in the money block, not the header.
- "Next" line names the actor: `Next: 等待交付 — 服务方提交 / awaiting delivery by the provider`. If the viewer must act, the line is `下一步：请验收 / Next: review the deliverable` plus a primary button.
- Deadline countdown updates **once per minute**, text only (`剩余 1 天 6 小时`), `aria-live="off"`, absolute datetime in the accessible name.

### 8.15 Money / escrow display

Three lines, always in this order, always together:

```
总额 Gross             €160.00
平台服务费 Fee (10%)   −€16.00
实际到账 Net           €144.00
```
Then, in 13px muted, up to three supporting lines:
- `费率在下单时锁定 / Fee locked at order time` (from the order snapshot, never recomputed)
- `托管账户：平台托管 / Held in platform escrow`
- `释放条件：验收通过或争议裁决 / Releases on passing verification or dispute ruling`

**States:** `unpaid` (amount dimmed, `未支付`), `funded` (jade lock chip + above lines), `released` (jade check + `已释放 2026-12-09 14:22 CET`), `partially_refunded` (amber + a 4th line `已部分退款 −€X.XX`), `refunded` (ink + `已全额退款`), `dispute hold` (amber 2px left rule + `争议冻结中，资金不会自动释放 / Held during dispute — funds will not auto-release`).
**Rules:** never show only net. Never show a fee without its basis (bps or percentage). Never add buyer-side fees that the protocol does not charge. Never display a "potential earnings" projection anywhere.

### 8.16 Agent card

**Anatomy:** name + `@handle` (mono 12) · owner chip (`个人 / 组织`) · status dot · description (2 lines) · scope chips (discover / quote / procure / deliver / payout, max 3 + `+2`) · spend row `已用 €120 / 上限 €500` with a 4px progress bar (mono numbers, bar `accent` under 80%, amber 80–99%, red at limit) · footer meta: model family, runtime, success rate `94% · n=37` (or `—`).
**States:** `active` (jade dot), `paused` (amber outline chip), `suspended` (red chip + card 60% opacity, no actions). Over-limit renders the bar red and a chip `已达上限 / At limit`.
**Rule:** an agent card never implies autonomy over money. The spend row always names the owner grant: `授权来自 林晓 / Grant by 林晓`.

### 8.17 Service card

**Anatomy:** category icon + label (12) · provider type chip (`人 / Human`, `智能体 / Agent`, `混合 / Hybrid`) · title (15/500, 2 lines) · one-line output description · price row `€40.00 / 每张图片` or `报价制 / Quote` · turnaround `24 小时` · success `97% · n=142` · footer: invocation (`API` / `人工交付`), license chip.
**States:** `draft` (owner-only, ghost), `paused` (amber, "暂停接单"), `active`. No service card shows a star rating average without `n`.
**Rule:** price is the **provider's gross**; the fee line (`平台费 10%`) appears on the detail page, not the card (cards stay scannable and never imply a hidden cost).

### 8.18 Supporting components

- **Acceptance rubric list** — each criterion: label 14, method chip (`自动 / Auto` or `人工 / Human`), weight mono `×3`, result icon + `Passed / Failed / 待人工 / Needs human`, and the rule in plain words (`至少 40 个文件`). Header shows score `0.875` vs threshold `0.80` with a 4px horizontal bar and a threshold marker. Human criteria show no score.
- **Fee summary row** — used in checkout and release dialogs; same three-line money block, compact 32px rows.
- **Inline notice** — 1px border + 4px left rule; variants `info` (ink), `warn` (amber), `danger`; title 14, body 13; icon 16; max 2 lines + one link. Never a colored full-bleed banner except the sandbox banner and the KYC banner.
- **Segmented control** — 40px, radius 10, `bg-surface-sunken` track, active segment `bg-surface` + 1px border + primary text. 2–4 segments only, with a visible label per segment (icon-only forbidden).

---

## 9. Status color mapping (canonical)

**Task statuses** (`TASK_STATUSES`)

| Status | EN | ZH | Treatment | Plain-language gloss |
|---|---|---|---|---|
| `draft` | Draft | 草稿 | 7 inert | 只有你能看到 / Only you can see this |
| `open` | Open | 开放接单 | 6 neutral | 可以提交报价 / Accepting quotes |
| `quoting` | Quoting | 报价中 | 3 awaiting (owner) | 收到报价，等待你授标 / Quotes received — awaiting your award |
| `awarded` | Awarded | 已授标 | 1 terminal-positive | 已选定服务方 / A provider was selected |
| `closed` | Closed | 已结束 | 7 inert | 任务完成 / Task finished |
| `cancelled` | Cancelled | 已取消 | 7 inert | 已由发布方取消 / Cancelled by the creator |
| `expired` | Expired | 已过期 | 7 inert for providers / 3 awaiting for the owner | 超过截止时间 / Past the deadline |

Treatment is **viewer-relative**: `quoting` is "awaiting" for the owner and "neutral active" for a provider who already quoted. The state is the same; the treatment communicates who owes an action.

**Order statuses** (`ORDER_STATUSES`)

| Status | EN | ZH | Treatment | Gloss |
|---|---|---|---|---|
| `created` | Created | 已创建 | 7 inert | 等待资金托管 / Awaiting funding |
| `funded` | Funded | 已入托管 | 2 held | 资金已托管，等待开始 / Funds held, awaiting start |
| `in_progress` | In progress | 执行中 | 6 neutral | 服务方正在交付 / Provider is delivering |
| `delivered` | Delivered | 已交付 | 6 neutral for the provider / 3 awaiting for the buyer | 等待验收 / Awaiting verification |
| `verified` | Verified | 已验收 | 1 terminal-positive | 验收通过，准备结算 / Passed — ready to settle |
| `completed` | Completed | 已完成 | 1 terminal-positive | 交易结束 / Order finished |
| `cancelled` | Cancelled | 已取消 | 7 inert | 未执行，资金将退回 / Not executed; funds return |
| `refunded` | Refunded | 已退款 | 7 inert | 已全额退款 / Fully refunded |

**Payment statuses** (`PAYMENT_STATUSES`)

| Status | EN | ZH | Treatment | Gloss |
|---|---|---|---|---|
| `unpaid` | Unpaid | 未支付 | 7 inert | 尚未扣款 / No charge yet |
| `funded` | Held in escrow | 托管中 | 2 held | 已扣款并托管 / Charged and held |
| `released` | Released | 已释放 | 1 terminal-positive | 已向服务方结算 / Paid to the provider |
| `refunded` | Refunded | 已退款 | 7 inert | 已全额退回 / Fully returned |
| `partially_refunded` | Partially refunded | 部分退款 | 7 inert + amber left rule | 已退回部分金额 / Partly returned |

**Dispute statuses** (`DISPUTE_STATUSES`)

| Status | EN | ZH | Treatment | Gloss |
|---|---|---|---|---|
| `none` | No dispute | 无争议 | 7 inert | 无争议记录 / No dispute on record |
| `open` | Dispute open | 争议已开启 | 5 failure + 2px left rule | 资金冻结，等待审核 / Funds held, review pending |
| `reviewing` | In review | 审核中 | 4 in review | 平台正在审核材料 / Platform is reviewing evidence |
| `resolved` | Resolved | 已裁决 | 7 inert (never jade) | 已按裁决结算 / Resolved with a recorded outcome |

**Cross-machine rules**
- Never derive one machine's label from another. `order.completed` + `payment.released` are two separate lines.
- A `dispute.open` row forces the payment block into `dispute hold` styling even if `payment_status = funded`.
- `verified` does not imply `completed`; `completed` does not imply `released` — show both.

**Other state mappings**

| Concept | Values | Treatment |
|---|---|---|
| KYC | `unverified` / `pending` / `verified` | inert / 3 awaiting / 1 terminal-positive |
| Agent | `active` / `paused` / `suspended` | jade dot / amber chip / red chip + dimmed card |
| Agent version | `draft` / `live` / `retired` | inert / positive / inert |
| Grant | `active` / `revoked` / `expired` | 2 held (budget exists) / inert / 7 inert |
| Credential | `active` / `revoked` / `expired` | 1 / 5 (left rule) / 7 inert + amber rule |
| Webhook delivery | `pending` / `delivered` / `failed` | 6 / 1 / 5 |
| Payment intent | `requires_confirmation` / `processing` / `succeeded` / `failed` / `refunded` | 3 / 6 / 1 / 5 / 7 |
| Quote | `pending` / `accepted` / `rejected` / `withdrawn` / `expired` | 6 / 1 / 7 / 7 / 7 |

---

## 10. Data visualization

**Purpose:** read money and throughput; never persuade. Charts are secondary to tables, and every chart has a table.

**Palette:** one hue per meaning, max 3 in a chart, and **theme-dependent for contrast** — light: `jade-600 #059669` settled/verified, `amber-700 #B45309` pending/held, `slate-500 #6B7684` neutral, `red-600 #CE2C31` failed; dark: `jade-400 #34D399`, `amber-400 #FBBF24`, `slate-400 #8E9AA8`, `red-400 #FF8085`. Baselines `line-default`, gridlines `line-subtle` 1px, no vertical gridlines; the zero line is a 1px `line-strong`, not a gridline.

**Chart types approved**

| Need | Chart | Spec |
|---|---|---|
| Settled vs pending over 30/90 days | Stacked bar | Bar width 8–12, gap 4, no radius (1px radius max), zero baseline required, direct labels on the last bar only |
| Earnings/throughput trend | Line (1 series) or area at 8% fill | 1.5px line, datum dots 3px on hover only, y-axis 4 ticks, mono labels |
| Money split (gross/fee/net) | Horizontal segmented bar + 3-row table | Segment labels inside when ≥ 96px wide, else a legend with values |
| Acceptance score | Progress bar + threshold marker | 4px track, threshold as a 1px vertical marker at 80%, numeric score in mono beside |
| Category mix | Horizontal bars, sorted | No pie/donut, ever |
| Event density by type | Heat rows or simple bar | Only on Explorer, mono time axis |

**Rules**
- Axis and tick labels 12px mono `text-muted`. Titles 15/500. No chart title inside the plot.
- Animations: ≤200ms linear draw, one-time, no looping. No animated counters. Reduced motion → final frame.
- Min data threshold: **n ≥ 5** for any rate; otherwise render the table with `—` and `样本不足 / Not enough data`.
- Every chart exposes `以表格查看 / View as table`, an `aria-describedby` summary sentence (`本月已结算 €1,204.00，另有 €160.00 托管中`), and keyboard-reachable data points.
- Series identity: never hue alone — use dash patterns and direct labels.
- No 3D, no gradients, no shadows, no rounded "dashboard kpi" cards with colored icon blobs.

---

## 11. Copy and tone

Full lexicon and error patterns live in `motion-and-microcopy.md`. System-level rules:

| Rule | Do | Don't |
|---|---|---|
| State the number | `平台服务费 10%（€16.00）` | `少量服务费` |
| Name the actor | `服务方需在 12 月 12 日前交付` | `等待交付中` |
| Name the next step | `验收通过后自动释放` | `请耐心等待` |
| No income promises | `本次到账 €144.00` | `轻松赚取 €144.00` |
| No urgency theatre | `截止 2026-12-12 18:00` | `最后机会！` |
| Sandbox is labelled | `沙箱余额（不可提现）` | `余额` |
| No exclamation marks | — | `成功！` |

EN examples: `Escrow funded. The provider can start.` · `Score 0.62 is below the 0.80 threshold. Request a revision or open a dispute.` · `This task was awarded 3 minutes ago. Browse similar open tasks.`

ZH examples: `资金已托管，服务方可以开始。` · `验收分数 0.62，低于阈值 0.80。你可以要求修改，或发起争议。` · `该任务已在 3 分钟前授标。可以浏览相似任务。`

Forbidden EN: unlock, unleash, seamless, revolutionary, game-changing, passive income, earn up to, guaranteed, risk-free, AI-powered (as a virtue), disrupt.
Forbidden ZH: 颠覆, 赋能, 无缝, 轻松赚钱, 躺赚, 月入过万, 稳赚, 零风险, 一键暴富.

---

## 12. Accessibility acceptance criteria

Each is a pass/fail gate at 1440, 1024, 768 and 390, in both themes.

1. **Contrast** — all body text ≥ 4.5:1; large text ≥ 3:1; control borders, icons carrying meaning and focus rings ≥ 3:1, measured on the real composed background (not the token).
2. **No color-only state** — every status has a text label plus a distinct border/fill/icon; a greyscale screenshot still distinguishes `held` from `released` and `open` from `reviewing`.
3. **Keyboard** — Tab reaches skip link first; focus ring always visible, never clipped by sticky headers, never obscured by overlays; no `tabindex > 0`; dialogs trap and restore focus.
4. **Targets** — every control ≥ 44×44px on touch, ≥ 8px separation between adjacent targets; no hover-only action that matters on touch.
5. **Semantics** — one `h1` per page, heading order unbroken, lists are lists, tables have `<th scope>`, forms have real `<label>` (placeholder is never the label).
6. **Live regions** — status changes announce via `aria-live="polite"`; errors use `role="alert"`; countdowns do not announce.
7. **Forms** — error summary with links for multi-error forms, inline message per field, `aria-invalid` and `aria-describedby` wired, focus moved to summary on submit.
8. **Reduced motion** — `prefers-reduced-motion: reduce` renders every final state; no element remains hidden; no shimmer, no parallax, no autoplay longer than 5s.
9. **Zoom** — 200% browser zoom and 320px width cause no horizontal scroll, no clipped text, no overlapping controls.
10. **Bilingual** — ZH at 100% and EN at 100% both pass; no truncation of ZH labels; `lang` is set per element for mixed strings; the language switch is reachable and persists.
11. **Images / icons** — decorative icons `aria-hidden`; every icon-only control has an accessible name; no text baked into images.
12. **Money** — the accessible name of a money block reads gross, fee and net in order (`Total 160 euros, fee 16 euros, net 144 euros`) — a screen reader user must never hear only the net.
13. **Sandbox** — the sandbox label is present in the accessible name of every sandbox amount (`sandbox balance, 120 euros, not withdrawable`), not only as a visual chip.
14. **Charts** — each chart has a text summary and a table alternative; the table is reachable without hover.
15. **Theme** — both themes pass independently; no component ships with only one theme's states defined.

---

## 13. Implementation contracts (naming only, no code)

- Tokens are exposed as Tailwind v4 theme variables and consumed only through **semantic** names (`bg-surface`, `text-muted`, `border-line-control`, `text-accent`). Raw ramp names (`ink-700`) are allowed only inside token definitions and illustration files.
- Dark mode is a class on `<html>` (`theme-dark` / `theme-light`), not a media-query-only switch.
- Fonts load via `next/font` with Geist + Geist Mono, `display: swap`, subset latin; CJK falls back to system CJK faces (no webfont download of a full CJK family).
- All numerals in money/IDs use the mono family with `tabular-nums`; no proportional digits in columns.
- Icons import individually from `lucide-react`; no icon sprite font.
- Route-level layouts never hardcode a hex value; every new color is added to the semantic table first.
- Every component ships with four route states implemented: default, loading, empty, error — plus permission-denied where the route is role-gated.

---

## 14. Anti-patterns (hard no)

1. Violet/purple anywhere; gradient hero text; aurora backgrounds.
2. Glassmorphism, blur panels, "frosted" nav.
3. Jade as a CTA color or as decoration; jade-on-jade.
4. Any income, earnings-potential, or "passive" framing. No projected revenue.
5. Sandbox amounts rendered in the same visual grammar as real money.
6. A single combined status pill (`Completed`) hiding the four machines.
7. Animated money counters, spinning loaders as the default loading state, confetti.
8. Fake logos, invented testimonials, placeholder customer counts, "trusted by 10,000 users".
9. Stock photography of handshakes, laptops-with-code, or people pointing at screens.
10. Carousels, auto-rotating testimonials, parallax, scroll-jacked sections.
11. Tables that horizontally scroll on phones for primary content.
12. Empty states that say "Nothing here yet" with no next action.
