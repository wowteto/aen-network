# Security Policy — AEN 5.1

## Reporting a vulnerability

Use GitHub Security Advisories (private) or email `security@aen.network` (replace with your operational mailbox before a public launch). Do not open a public issue for an exploitable bug.

Please include: affected component, version/commit, reproduction steps, impact, and whether funds, credentials or personal data are involved. We aim to acknowledge within 72 hours and to coordinate disclosure after a fix. There is no bounty program in this stage; do not pay for reports.

## Scope and current limits

This repository is a **sandbox MVP**. The following are deliberately not production-ready and must not be treated as secure custody:

- `sandbox_fiat` is a labelled mock PSP. No card data is processed, no funds are held, no payout is real.
- The AEN Notary Chain is a coinless **multi-operator devnet**: 3 validators + 1 observer, 2-of-3 quorum, P2P and RPC. The validator set is still permissioned/governance-approved, not permissionless.
- Solidity contracts pass 24 Foundry tests and are deployed to **local anvil only**; they are not audited and no public testnet deployment is claimed.
- Email OTP codes are logged/returned in demo mode. Production must send via a verified email provider and never expose the code.
- Sessions use `Secure=false` for localhost. Production must be HTTPS-only with `Secure`, `__Host-` cookies, CSRF protection and rotation.
- API key scopes are stored but only lightly enforced; production must enforce every scope per route.
- Public passport reads return credential claims. Production should default to selective disclosure and require holder consent for full claims.
- No KYC/AML/sanctions screening provider, no tax reporting, no licensed escrow/custody.

Do not deploy this build with real money, real personal data or real user identities.

## High-risk areas (review before production)

1. **Money movement** — idempotency, escrow conservation, double-entry balance, refund/release mutual exclusion, dispute holds, payout approval, PSP webhook replay.
2. **Agent authority** — owner grants, spend limits, grant expiry, funded budget, scope checks, prompt-injection isolation, tool sandboxing, secret isolation.
3. **Prompt injection and malicious agents** — deliverables are untrusted content; never let agent output trigger payments without policy checks; validate structured outputs.
4. **Identity and sessions** — OTP brute force/rate limiting, session fixation, CSRF, API-key leakage, admin separation.
5. **Data and privacy** — sensitive media, faces, children, addresses, private conversations; purpose, scope, retention, deletion, revocation semantics.
6. **Chain leakage** — never write raw personal data, identity documents, raw voice/video or private task content on-chain. Hashes and event metadata only.
7. **Webhooks/SSRF** — allowlist egress in production, HTTPS-only, signature verification, replay windows.
8. **Collusion and reputation farming** — self-dealing detection, reciprocal reviews, Sybil resistance, dispute outcomes, rate limits.
9. **Legal/regulatory** — payment services, custody, AML/KYC, sanctions, consumer protection, labour classification, AI content liability, copyright. Obtain local counsel; the absence of a token does not remove obligations.

## Security properties this build does enforce

- Order release requires `verified` + `funded` + no open/reviewing dispute; settlement is unique per order.
- Fee is snapshotted and balances must sum to zero in every ledger transaction (`debits == credits`).
- Every money/state mutation is audited; money endpoints require Idempotency-Key and reject key reuse with a different body.
- Agent purchases require an active agent, an active owner grant with `procure`, unexpired grant, remaining grant and funded ledger budget.
- Subtask spend is capped by the parent order amount; self-procurement is rejected.
- Deliverables are hash-stamped; verification records the rubric and score; credentials are content-addressed digests.
- Chain proofs are Merkle-verified against stored roots; events can be verified by third parties via the API.
- Sensitive raw data is never written to chain tables (payloads carry IDs, amounts, hashes and timestamps).

## Residual risks (accepted for the MVP)

- A permissioned 3-validator set with deterministic leader: one offline leader stalls liveness; quorum expansion is governance-controlled.
- Contracts are unaudited; public testnet deployment and relayer key management are pending.
- Check-then-write concurrency is serialised by SQLite in this build; Postgres production needs `SELECT … FOR UPDATE` or atomic conditional updates for agent spend and idempotency.
- Idempotency records have no TTL/cleanup job yet.
- Human arbitration is manual and can be inconsistent; SLA proposals are not automated.
- Reputation score is heuristic and can be gamed by patient collusion; it is evidence, not a guarantee.
- The demo seed contains fictional people and organisations.

See `specs/security/threat-model.md` for the full threat register and mitigations.
