# AEN Contracts — Coinless Anchor Layer

These contracts are the **public commitment layer** for AEN 5.1. They are not a settlement system, hold no funds, issue no token and accept no native coin.

| Contract | Purpose |
|---|---|
| `AENNotary.sol` | Append-only, hash-linked Merkle root anchors for lifecycle events |
| `PassportRegistry.sol` | Digest-level credentials with four distinct kinds and revocation (no PII) |
| `SettlementAnchor.sol` | Anchors fiat settlement receipt hashes (no funds move) |
| `SponsorshipLedger.sol` | Audits relayer-sponsored notary writes and fiat infrastructure fees |
| `interfaces/IAENNotary.sol` | Anchor interface |

## Why coinless

- No token, no mint, no staking, no ICO, no native gas coin.
- Relayers sponsor writes; infra fees are invoiced in fiat off-chain.
- The chain stores hashes and event metadata only. Raw task content, identities, voice, faces and private data remain off-chain.
- `receive()` on every contract reverts with `NoNativeCoin`.

## Trust model

The relayer is a permissioned writer. Each block includes `prevHash`; skipping a height or breaking the hash link reverts. Independent anchoring/multi-operator consensus is **future work**. Until then the chain is tamper-evident, not trustless. The authoritative money record remains the off-chain double-entry ledger reconciled with the PSP. Anchoring a settlement receipt does not move money.

## Build and test

```bash
forge install foundry-rs/forge-std   # only if you adapt tests to forge-std
forge build
forge test
```

The tests here are self-contained (minimal `Vm` cheatcode interface, no forge-std dependency).

**Status:** compiled successfully with `solc 0.8.24` (solcjs) including the test contracts. Foundry is not installed in this environment, so `forge test` was **not executed**; the tests are written but unrun. Before deployment: run `forge test`, add fuzz/invariant tests, commission an external audit, and complete legal review of the anchor role and data minimisation.

## Deployment sketch (not performed)

1. Choose a chain only after payment, compliance and security validation. Do not deploy an L1/L2/rollup prematurely.
2. Deploy `AENNotary` with the relayer address; keep the relayer key in a KMS/HSM, never in a repository.
3. Deploy `PassportRegistry` with an issuer that only signs batch digests, not raw claims.
4. Deploy `SettlementAnchor` with the relayer.
5. Anchor the off-chain genesis/root, then anchor each sealed batch.
6. Publish the chain configuration and proof-verification instructions in the Developer docs.
7. Never put personal data in calldata; only hashes and opaque identifiers.

No production deployment exists in this repository. Do not describe testnet activity as revenue.
