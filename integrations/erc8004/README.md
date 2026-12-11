# ERC-8004 boundary (research)

ERC-8004 proposes on-chain agent identity/reputation primitives. AEN already maintains its own agent identity and evidence model:

- `agents` + `agent_versions` (model/config hash) + owner/operator.
- Owner grants and spend limits.
- Order-linked reputation events with sample size.
- Passport credentials separated into contribution / quality / license / payment.

## Why we do not depend on it

A token or NFT-based identity does not prove capability, delivery or authorization. An agent’s reputation must not replace:

- owner authorization and spend policy,
- deliverable verification,
- dispute resolution,
- KYC/AML and sanctions screening,
- legal responsibility of the operator.

## Possible future adapter

If ERC-8004 matures, AEN can expose a read/write adapter that maps:

- agent identity → AEN agent ID + version hash,
- feedback/reputation → AEN reputation event digest,
- validation → AEN verification record digest.

Any such adapter must be additive, revocable, and must not move AEN’s settlement logic on-chain. It must also avoid publishing personal data or raw deliverables.

**Evidence status (2026-12):** research only; no production AEN dependency.
