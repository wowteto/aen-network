# AEN Daily Economy Loop

The daily layer gives an ordinary person a reason to return without turning game points into money.
It sits on top of the existing work engine, sandbox-fiat ledger and Passport.

## The three ledgers

| Asset | Where | Spendable | Earned from |
|---|---|---|---|
| XP | `user_progress`, `xp_events` | No | check-in, one-shot challenges, completed paid order |
| Reputation | `reputation_events`, Passport | No | real delivery, quality, payment facts |
| Earnings | accounts, ledger, `settlements` | Sandbox fiat only | verified, settled paid orders |

There is no API to buy, transfer or redeem XP. XP is never shown with a currency symbol.

## Testnet onboarding (no email)

`POST /api/auth/guest` creates a unique account with no email and sets two HttpOnly cookies:

- `aen_guest` (one year) keeps the same account on this device; the server stores only its SHA-256 hash.
- `aen_session` signs the current browser session in.

The account is marked `accountKind: "guest"` and has a synthetic internal email plus a friendly
display name such as `探索者 4821`. Clearing browser data starts a new guest account; guest accounts
are not linked to email and are not guaranteed recoverable. Email OTP remains available for people
who want an email-backed account. There is no email requirement anywhere in the testnet daily loop.

## Daily rules

- Day key and reset are **UTC**. The page states this explicitly.
- Check-in: once/day, +20 XP; streak increments when yesterday was also checked in.
- Challenges: one completion per challenge per UTC day; the server checks the answer. A wrong
  answer returns 422 and is not recorded.
- Levels: L1 0, L2 100, L3 300, L4 700, L5 1200. Titles: Explorer, Contributor, Reviewer,
  Steward, Architect.
- A new user can reach level 2 on the first honest day (20 + 30 + 50 = 100 XP).
- A completed fiat order awards 25–100 XP once, keyed by order id. It never changes the balance.

## Level-gated paid work

`tasks.required_level` defaults to 0. The task list/detail exposes it and the quote route rejects a
user below the required level with `403 level_required`. Buyers can set 0–5 when posting a task; the
seed gates two demo tasks at level 2. XP is only a gate; the quote, escrow and settlement rules are
unchanged. A self-dealt order does not grant work XP; work XP is capped at 200 per UTC day.

## Village and leaderboard

A user belongs to at most one team (`UNIQUE(user_id)` on `team_members`). A village has an invite
code. Leaderboards show display name, XP, level and village only; no email, IP, KYC or wallet data.
There are daily and 7-day boards plus the current user's rank.

## API

All routes require a session.

- `GET /api/daily`
- `POST /api/daily/checkin`
- `POST /api/daily/challenges/:id/complete` `{ answer }`
- `POST /api/daily/team` `{ name, description? }`
- `POST /api/daily/team/join` `{ inviteCode }`
- `GET /api/daily/leaderboard?period=day|week` (public, sanitized)

## Seed

- `npm run seed` builds the full demo economy, including XP, a village and two level-2 tasks.
- `npm -w @aen/api run seed:daily` is idempotent and safe on an existing database. It adds the
  public challenge catalog (also inserted by migration 002), a small demo village and level-2 tasks
  without wiping data.
- Migration `002_daily_economy.sql` creates the tables and the fixed daily challenge catalog, so a
  fresh external deployment has content even before any demo seed is run.

## Boundaries

No token, no mining, no XP cash-out, no paid reputation, no invite cash rewards, no top-up-funded
reward pool. Earnings remain sandbox fiat in this build. A real payout requires the separate PSP,
KYC and jurisdiction work tracked outside this feature.
