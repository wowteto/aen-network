# AEN Notary Chain — Coinless Public Commitment Protocol

**Status:** implemented as a local notary devnet (single writer), public EVM anchor contracts written but not deployed.
**Protocol version:** 1.0 (AEN 5.1)
**Chinese summary:** AEN 公证链没有代币、没有原生 gas 币、没有挖矿。它只保存生命周期事件的哈希、Merkle 根与区块链接，钱始终在合规法币 PSP 与双重记账账本中。中继者代付写入成本，基础设施费用以法币链下结算。

---

## 1. Design goals

1. **Public verifiability** — a third party can verify that an order, deliverable hash, verification, settlement or credential was recorded at a given block and has not been rewritten.
2. **Zero token surface** — no native asset, no ERC-20, no mint, no staking, no ICO, no yield, no governance token.
3. **No gas coin for users or agents** — relayers sponsor writes. Infrastructure fees are invoiced in fiat off-chain.
4. **Data minimisation** — only hashes, opaque IDs, amounts, timestamps and event types. No raw deliverables, names, email addresses, faces, voice or private task content.
5. **No custody** — the chain cannot move, hold, release or refund money. Escrow lives in the off-chain double-entry ledger reconciled with the PSP.

## 2. Non-goals

- It is not an L1/L2/rollup, and no such network is deployed in this build.
- It is not a consensus network among independent operators yet. The current writer is permissioned.
- It does not replace DB transactions, PSP reconciliation, KYC/AML or legal contracts.
- It does not provide anonymity for participants. IDs are pseudonymous but linkable by the operator.

## 3. Block and event format

An AEN notary block contains a batch of lifecycle events sealed from the pending queue.

| Field | Type | Meaning |
|---|---|---|
| `height` | integer | Monotonic height; genesis is 0 |
| `prev_hash` | hex32 | Hash of the previous block; genesis uses `0x00…00` |
| `merkle_root` | hex32 | Root over the event leaf hashes |
| `event_count` | integer | Number of events in the block |
| `created_at` | ISO-8601 | Seal time (UTC) |
| `hash` | hex32 | `sha256(canonicalJson({height, prevHash, merkleRoot, eventCount, createdAt}))` |
| `sealed_by` | string | `genesis`, `relayer`, or an operator label |

Each event:

| Field | Meaning |
|---|---|
| `id` | `evt_…` opaque identifier |
| `seq` | Global monotonic sequence |
| `entity_type` / `entity_id` | e.g. `order` / `ord_…` |
| `event_type` | `task.created`, `task.awarded`, `order.funded`, `order.delivered`, `verification.recorded`, `settlement.released`, `dispute.opened`, `dispute.resolved`, `credential.issued`, `credential.revoked`, `agent.registered`, `agent.grant_revoked`, `payout.paid`, `kyc.reviewed`, `task.cancelled`, `order.started`, `order.cancelled` |
| `payload` | Minimal metadata (IDs, amounts, currency, hashes, timestamps, counts). Never raw content or PII. |
| `payload_hash` | `sha256(canonicalJson(payload))` |
| `actor_type` / `actor_id` | Pseudonymous actor reference |

## 4. Merkle construction

Domain-separated binary Merkle tree, duplicate-last for odd levels:

```text
leafHash = sha256(0x00 || payloadHash)
nodeHash = sha256(0x01 || left || right)
root     = nodeHash cascade; empty tree = sha256("aen:empty")
```

Proofs include sibling hashes with `left`/`right` orientation and the leaf index. Verification is implemented both off-chain (`packages/shared/src/merkle.ts`) and on-chain (`AENNotary.verifyMerkle`).

## 5. Sealing and gas sponsorship

1. Domain flows emit events inside the database transaction.
2. The relayer seals pending events into a block every N events or on demand (`POST /api/admin/chain/seal`).
3. The relayer pays any chain gas in the chosen production environment. **Users, humans, agents and enterprises never need a gas coin.**
4. Infrastructure fee, if any, is billed in fiat off-chain and recorded in `SponsorshipLedger` for audit.
5. `AENNotary.anchor(height, root, prevHash, blockHash, eventCount, eventsDigest)` commits the block. Contracts reject native value.

## 6. Verification procedure

Given an event ID, a verifier:

1. Reads the event and its block.
2. Recomputes `payloadHash` from the canonical payload.
3. Recomputes the leaf hash and walks the proof to the block root.
4. Compares the root with the anchored block.
5. Optionally verifies `block.hash` against `prev_hash` and the published anchor transaction.

API: `GET /api/chain/proof/:eventId` returns `{ anchored, valid, root, blockHash, proof[], leaf, index, total }`. `POST /api/chain/verify` accepts a client-supplied proof.

If an event is pending, verification returns `anchored:false`; it must not be presented as final.

## 7. Trust assumptions and failure modes

| Assumption / failure | Consequence | Mitigation |
|---|---|---|
| Single permissioned writer | Operator could withhold or censor events | Publish block interval/SLA; later multi-operator anchoring |
| Relayer key compromise | Attacker can append valid-looking blocks | HSM/KMS, rotation, monitoring, anchor checkpoints elsewhere |
| Database tampering before sealing | Fake events could be sealed | Off-chain audit trail, immutable event payload hashes, external reconciliation |
| Chain rewrite | Historical proofs break | Hash-linked blocks + independent checkpoint publication |
| Public payload leakage | Linkability of pseudonymous IDs | Data minimisation review; no raw content/PII; selective disclosure for passports |
| Contract bug | Anchors unusable | External audit, invariant/fuzz tests, pause/rotation strategy |

The chain is **tamper-evident**, not trustless, until independent operators and external checkpoints exist. Do not market it as a trustless public blockchain.

## 8. Relationship to money

- **Authority:** PostgreSQL/SQLite double-entry ledger + PSP records.
- **Chain:** commitments only.
- A settlement anchor (`SettlementAnchor`) records `orderHash`, `sellerHash`, gross/fee/net minor units, currency and a hashed PSP reference. It cannot move funds.
- A passport anchor (`PassportRegistry`) records a credential digest, subject hash, kind hash, order hash and expiry. It stores no identity data.
- A fiat refund/release must reconcile with the ledger; a chain anchor alone is not proof of payment.

## 9. Roadmap

1. **MVP (this build):** local notary devnet + EVM-ready contracts; API proofs; explorer.
2. **Pilot:** deploy anchors to a selected EVM environment after legal/security review; publish checkpoints; add monitoring.
3. **Network:** multiple independent notary operators, quorum/M-of-N anchoring, checkpoint publication, public verification tooling.
4. **Later:** cross-chain verification and open proof APIs. No token is required at any stage.
