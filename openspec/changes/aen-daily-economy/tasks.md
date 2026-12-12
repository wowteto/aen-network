# Tasks — AEN Daily Economy Loop

Status: implemented and verified on the public sandbox (2026-12-11).

## 1. Data and domain

- [x] 1.1 Migration `002_daily_economy.sql`: `tasks.required_level`, `user_progress`, `xp_events`,
  `daily_challenges`, `daily_completions`, `teams`, `team_members`, indexes and uniqueness.
  Verified by migrate on a fresh in-memory DB and by the live migration (`schema v2`).
- [x] 1.2 `apps/api/src/daily.ts`: UTC day key, level thresholds, ensure progress, idempotent award,
  streak update, challenge answer verification, work XP helper.
- [x] 1.3 Seed: daily challenge catalog, demo XP/levels, one seeded team, level-2 gates. Verified by
  `npm run seed` on a temp DB and `npm -w @aen/api run seed:daily` on the live DB.
- [x] 1.4 Order release awards work XP once for the human seller or human agent owner. Verified by
  the duplicate-XP unit test and unique `xp_events`.

## 2. API

- [x] 2.1 `GET /api/daily` for an authenticated user, including earnings, gated tasks, studio,
  team, leaderboards and passport summary.
- [x] 2.2 `POST /api/daily/checkin` once/day and streak.
- [x] 2.3 `POST /api/daily/challenges/:id/complete` with server-side answer check and one/day.
- [x] 2.4 `POST /api/daily/team` and `/api/daily/team/join`; one team per user.
- [x] 2.5 Quote route enforces `requiredLevel`; task creation accepts it and task detail exposes it.
- [x] 2.6 Tests: fresh user loop, duplicate, wrong answer, level gate, team, leaderboard privacy.
  (`apps/api/tests/daily.test.ts`; 20/20 API tests pass.)

## 3. Web and mobile

- [x] 3.1 `/daily` page with XP/streak/level, 3 challenges, earnings, Agent Studio, Village,
  leaderboard and paid tasks. Existing design tokens; sandbox labels on money.
- [x] 3.2 Daily added to the app rail and mobile home; public task/reputation links kept.
- [x] 3.3 Responsive screenshots at 390 and 1440, browser interaction, no console errors, and
  Lighthouse accessibility/best-practices/SEO 100.
- [x] 3.4 New-user copy states XP is not money, level-gate rule and UTC reset.

## 4. Public delivery

- [x] 4.1 `npm test` (20 API + 5 chain), `npm run typecheck`, `npm run build`, Foundry 24/24.
- [x] 4.2 Rebuilt API/web, restarted the public deployment, migrated the live database
  (backup at `release/backup/aen-pre-daily.db`).
- [x] 4.3 Fresh external account through the public tunnel: OTP sign-in, check-in, two challenges,
  XP 100 / level 2 / streak 1, Village create, wallet unchanged, rank. Level-1 quote on a level-2
  task returns 403 `level_required`; level-2 user can quote.
- [x] 4.4 Docs updated (`docs/DAILY_ECONOMY.md`, `docs/MOBILE.md`, README). Source/release publish
  follows in the handoff commit.

## 5. Testnet onboarding (no email)

- [x] 5.1 `POST /api/auth/guest` creates a unique `accountKind=guest` user and HttpOnly `aen_guest`
  device cookie; repeat calls on the same device return the same account.
- [x] 5.2 Guest onboarding is the primary CTA on the landing page, `/signin`, `/daily` AuthGate and
  mobile `/m`; demo personas are secondary and labelled as examples.
- [x] 5.3 Copy states the truth: clearing browser data starts a new account; guest accounts are not
  linked to email and are not guaranteed recoverable.
- [x] 5.4 API guest test 21/21, browser one-tap to daily verified, public `/daily` and `/m` 200.
