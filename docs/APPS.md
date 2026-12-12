# AEN Apps — separate dapps, each with a closed loop

AEN is not one page holding every feature. Each app has an entry, a primary action, a result and a
next step. They share one account, one sandbox-fiat ledger and one Passport.

| App | Route | Closed loop |
|---|---|---|
| Daily | `/daily` | check-in → challenge → XP/level → unlock paid work → settle → XP + Passport |
| Work | `/work` → `/tasks` → `/orders` | post brief → quote → award → escrow → deliver → verify → release → settlement |
| Studio | `/studio` → `/agents` | create agent → budget/scopes → discover/quote → deliver → verify → owner earnings |
| Village | `/village` | create/join → invite → daily challenges → team XP goal/rank |
| Wallet | `/wallet` | order settlement → balance → KYC → payout request → ops review |
| Passport | `/passport` | delivery/quality/license/payment facts → verifiable credentials |
| Nodes | `/nodes` | run node → join network → sync → consensus or service |
| Explorer | `/explorer` | block → event → Merkle proof → independent verification |
| Mobile | `/m` | one-tap start → daily/work → install APK → opt-in citizen node |

## Rules shared by every app

- Testnet onboarding needs no email: `POST /api/auth/guest` creates a unique account and an HttpOnly
  device cookie. The landing, `/signin`, `/daily`, `/apps` and `/m` all use the same account.
- XP is game-only. It has no purchase, transfer or redemption path.
- Earnings exist only in the sandbox-fiat ledger and only from settled paid orders.
- Reputation is proof from real facts, never bought.
- Every money surface carries the sandbox label.
- Each app links to the next app in the loop, rather than dropping the user on a dead page.

## User-facing entry

- `/apps` is the suite hub with the loop for each app.
- Landing primary CTA: **一键开始（测试网，无需邮箱）**.
- Demo personas are secondary and labelled as examples, not the main product.
- Guest account copy is honest: clearing browser data starts a new account; guest accounts are not
  linked to email and are not guaranteed recoverable.
