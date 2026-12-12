# Design — AEN Daily Economy Loop

## Product direction

**Civic arcade, not a casino.** The page keeps AEN's editorial ledger surface: warm paper or ink,
thin rules, mono numerals, one primary action. It borrows only two game cues: a streak flame and a
compact XP meter. No claymorphism, no loot boxes, no confetti that implies money.

- Light: existing `--surface` / `--text` / `--accent`; streak uses `--warn` amber.
- Dark: same tokens; amber and green remain readable.
- Type: existing sans for copy, existing mono for XP, money and dates.
- Motion: 160–220 ms press/fade; no looping animation. Respect reduced motion.
- Layout: one vertical loop on mobile; three columns on desktop (Today / Studio / Village).
- Every money value carries the existing sandbox chip. XP never uses a currency symbol.

## Three ledgers

| Asset | Storage | Spendable? | Source |
|---|---|---|---|
| XP | `user_progress` + `xp_events` | No | check-in, one-shot daily challenges, completed order |
| Reputation | `reputation_events` / Passport | No | settlement, quality, delivery facts |
| Earnings | accounts, ledger, settlements | Sandbox fiat only | paid orders |

`xp_events` is an audit log, not a balance. There is no endpoint to spend, transfer or redeem XP.

## Daily rules

- Day key is UTC `YYYY-MM-DD`; response states the reset zone so users are not surprised.
- Check-in: once/day, +20 XP. Streak = yesterday's check-in ? streak+1 : 1.
- Learning/review: one completion per challenge per day; server verifies the option key. Correct
  answer + XP; wrong answer returns 422 and does not consume the attempt.
- Level thresholds: L1 0, L2 100, L3 300, L4 700, L5 1200. Titles Explorer / Contributor /
  Reviewer / Steward / Architect. Paid tasks unlock at L2.
- New user first full day = 20 + 30 + 50 = 100 XP, so level 2 is reachable in one honest session.
- Completed fiat order: 25 XP + up to 75 XP from net value, capped at 100, unique by order id.

## Paid task gate

`tasks.required_level` defaults 0. The task list/detail exposes `requiredLevel`. The quote route
checks the actor's level and returns `403 level_required` with the required level. Seeded gated
tasks stay open for the seeded personas that already have enough demo XP. Existing tasks are not
retroactively gated.

## Team / Village

One team per user, enforced by `UNIQUE(user_id)` on `team_members`. A team has an invite code.
Leaderboards aggregate `xp_events` for today / last 7 days, show display name only, and expose the
current user's rank. No emails, IPs or earnings are included.

## API

- `GET /api/daily` — loop, progress, challenges, earnings, gated tasks, studio, team, boards, passport
- `POST /api/daily/checkin`
- `POST /api/daily/challenges/:id/complete` `{ answer }`
- `POST /api/daily/team` `{ name, description }`
- `POST /api/daily/team/join` `{ inviteCode }`

All require an authenticated session. Public task/leaderboard reads remain separate.

## Failure and abuse cases

- Duplicate check-in/challenge/order XP: unique indexes; map to 409, never double-add.
- Wrong challenge answer: 422, attempt not recorded.
- Team spam: one team, name length and invite-code checks.
- Leaderboard: only users with XP; no PII; limit 20.
- Game overclaim: copy says "XP is not money"; no XP symbol that looks like a currency.

## Verification

- API tests for check-in, duplicate, wrong answer, level gate, team, leaderboard privacy.
- Fresh account E2E through the public tunnel: OTP sign-in, check-in, challenge, level, team.
- Browser QA at 390px and 1440px, light and dark, no overflow; external URL not localhost.
