# AEN Contracts — Coinless Anchor Layer

These contracts are the **public commitment layer** for AEN 5.1. They are not a settlement system, hold no funds, issue no token and accept no native coin.

| Contract | Purpose |
|---|---|
| `AENNotary.sol` | Append-only, hash-linked Merkle root anchors for lifecycle events |
| `PassportRegistry.sol` | Digest-level credentials with four distinct kinds and revocation (no PII) |
| `SettlementAnchor.sol` | Anchors fiat settlement receipt hashes (no funds move) |
| `SponsorshipLedger.sol` | Audits relayer-sponsored notary writes and fiat infrastructure fees |
| `NodeRegistry.sol` | Universal Node Network: levels 1–4, governance approval, optional fiat bond commitments, validator set, checkpoints |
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

**Status:** 24/24 Foundry tests pass (Foundry 1.6 nightly). Contracts are deployed to a local anvil (`contracts/deployments/local-anvil.json`). **Not audited. No public testnet deployment is claimed.** A Base Sepolia deployment requires a funded relayer key and a gas-sponsorship policy; users and agents still never need gas.

Before any public deployment: run the tests, add fuzz/invariant tests, commission an external audit, complete legal review of the anchor role and data minimisation, and verify the relayer/governor key custody.

## Deployment

Local anvil deployment (already performed, addresses in `deployments/local-anvil.json`):

```bash
# terminal 1
anvil --port 8545
# terminal 2
PRIVATE_KEY=0x... GOVERNOR=0x... RELAYER=0x... \
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Public testnet (requires a funded operator key; **not performed**):

```bash
PRIVATE_KEY=0x... GOVERNOR=0x... RELAYER=0x... RPC_URL=https://sepolia.base.org \
./script/deploy.sh
```

Gas is paid by the relayer/operator. Users, humans and agents never need a gas coin. A public deployment must be announced as a testnet until audited and legally reviewed. No native token is deployed.

No production deployment exists in this repository. Do not describe testnet activity as revenue.
