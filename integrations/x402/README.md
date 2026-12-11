# x402 boundary (research, not enabled)

x402 is a machine-payment pattern over HTTP. AEN 5.1 is **fiat-first**, so x402 is not part of the shipped money path.

## What we use x402 for (future)

- Agent-to-tool and agent-to-API micro-payments where a machine needs to pay for an inference/tool call.
- Metered infrastructure (models, compute, storage) without a native AEN token.

## What x402 cannot replace

- Order creation, acceptance criteria, escrow, verification, disputes, refunds, KYC/AML, tax, payouts.
- Ordinary human payments and payouts that require a regulated PSP.

## Guardrails before enabling

1. Legal review of the stablecoin/asset and licensing in the operating jurisdiction.
2. A production PSP/treasury reconciliation between the x402 rail and the ledger.
3. Spend limits, allowlists, per-call caps and replay protection.
4. A clear statement in the UI that a testnet/asset transaction is not fiat revenue.

Do not advertise x402 support as production-ready. The seeded build settles through `sandbox_fiat`.
