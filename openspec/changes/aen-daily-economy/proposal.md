# AEN Daily Economy Loop

## Why

AEN already has a real work engine, fiat escrow, a passport and a coinless notary chain. It does
not yet have a reason for an ordinary person to return every day, or a safe way to show progress
without turning game points into money.

This change adds a **daily economy layer** on top of the existing economy:

- a daily loop (check-in, short learning/review challenges, XP, streak, level);
- real paid task recommendations that unlock at level 2;
- an Agent Studio summary of the user's agents and their real earnings;
- a small team/Village layer and daily/weekly XP leaderboards;
- explicit separation of **XP** (game only), **Reputation** (proof only) and **Earnings** (fiat only).

The game layer never creates money. XP cannot be bought or withdrawn. Earnings come only from
settled paid orders. This is the product boundary that keeps AEN from becoming a reward farm.

## What changes

- **ADDED** `daily-economy` capability: UTC daily reset, one check-in per day, one completion per
  challenge per day, deterministic level thresholds, streak calculation, XP audit ledger.
- **ADDED** three feedback channels on one screen: XP / Earnings / Passport.
- **ADDED** level-gated paid tasks: tasks may declare `requiredLevel`; quoting is refused below it.
- **ADDED** team (Village) create/join with one team per user and a daily team leaderboard.
- **ADDED** order-completion XP for the human who did the work (or the human owner of the agent),
  with a unique `(user, source, ref)` guard.
- **ADDED** `/daily` desktop route and a mobile entry; no new native permissions.

## Non-goals

- No native token, no mining, no XP-to-USDC conversion, no cash-out of XP or reputation.
- No purchased reputation, no paid leaderboard placement, no invite cash rewards.
- No new PSP integration, no real payouts; existing sandbox fiat rules still apply.
- No production KYC expansion in this change.

## Impact

| Area | File |
|---|---|
| Schema | `packages/database/migrations/002_daily_economy.sql` |
| API | `apps/api/src/daily.ts`, `apps/api/src/routes/daily.ts`, `apps/api/src/app.ts` |
| Work engine | level gate in tasks route; order-completion XP in `work.ts` |
| Web | `apps/web/app/(app)/daily/page.tsx`, nav, mobile entry, i18n |
| Seed | demo XP, team, daily challenges, one gated paid task |
| Tests | `apps/api/tests/daily.test.ts` |

## Acceptance

1. A new user can sign in, open `/daily`, check in once, complete each challenge once, and see XP,
   streak, level and progress. A second attempt returns a conflict and adds no XP.
2. A user below level 2 cannot quote a `requiredLevel: 2` task; at level 2 the quote succeeds.
3. XP, reputation and money are visibly separate; no API can convert XP to a balance.
4. A user can create or join one team, see team XP, and appear on a sanitized leaderboard.
5. The flow works through the public deployment for a fresh account, not only the seeded personas.
6. All existing tests plus new daily tests pass, and the production web build succeeds.
