# Contributing to AEN

AEN is an open economic protocol. Contributions should improve real human-agent economic activity, not add token mechanics or vanity metrics.

## Ground rules

1. **OpenSpec first.** Non-trivial changes start as a proposal in `openspec/changes/<change-id>/` with requirements, design, tasks and acceptance scenarios. Small fixes may go straight to a PR.
2. **No token, no fake economics.** Do not add a native token, mining, signup rewards, yield promises, simulated volume presented as real, or a “revenue” claim for sandbox money.
3. **Real states.** Do not collapse task/order/payment/dispute into one enum. Do not mark a task paid because a mock says so.
4. **Money is integer minor units + currency.** Never floats. Every ledger transaction must balance.
5. **Idempotency is mandatory for money/state operations.** New endpoints that move value need `Idempotency-Key`.
6. **Sensitive data stays off-chain.** Chain writes may include hashes, IDs, amounts and lifecycle metadata only.
7. **Honesty in docs.** If it is a stub, call it a stub. If it was not tested, say so.

## Development

```bash
npm install
npm run seed
npm test
npm run typecheck
npm run dev
```

Node ≥ 22.5 is required for `node:sqlite`. Development uses SQLite; production DDL is `packages/database/postgres/schema.sql`.

Contracts:

```bash
cd contracts
forge test
```

### Adding a migration

1. Add `packages/database/migrations/NNN_description.sql` (SQLite dialect).
2. Update `packages/database/postgres/schema.sql` with the Postgres equivalent.
3. Document the table, keys, indexes and retention in `specs/architecture/database-schema.md`.
4. Add/adjust API tests covering the new invariant.

### Adding an endpoint

1. Define the request schema in `apps/api/src/schemas.ts`.
2. Put business logic in a domain module (`work.ts`, `ledger.ts`, `passport.ts`, …), not in the route.
3. Check ownership (`actorOwnsParty`) and state transitions; write an audit entry; anchor a notary event when it is a lifecycle fact.
4. Use idempotency for value-moving or retryable operations.
5. Add the endpoint to `docs/API_CONTRACT.md`, `apps/api/src/openapi.ts` and the Developer UI if it is public.
6. Add a test for success, permission failure and at least one state guard.

### UI conventions

- Follow `docs/design/design-system.md`; jade is evidence, not a CTA.
- Four status machines are always visible as separate rows.
- Sandbox money is labelled in both copy and accessible names.
- Actions come from the server’s `can` object, never a client-side guess.
- Every page ships empty, loading, error and permission-denied states.

## Pull requests

- Focused, reviewed, and with tests.
- Include a short risk note for money, auth or privacy changes.
- Run `npm test`, `npm run typecheck`, `npm run build`, and `forge test` when contracts change.
- Sign off that you did not commit secrets, real personal data or production payment credentials.
- UI changes: include screenshots or a browser verification note (desktop + mobile, both themes, keyboard).

## RFC process

Substantial protocol changes (new economic module, settlement semantics, chain topology, passport disclosure) need an RFC in `specs/rfc/` plus an OpenSpec change. RFCs should state the problem, alternatives, trust assumptions, failure modes, migration and exit strategy.

## Code of conduct

Be direct, evidence-based and respectful. Do not use the project to promise income, solicit personal data without a real task, or pressure contributors into unsafe data sharing.
