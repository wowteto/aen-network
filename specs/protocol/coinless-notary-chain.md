# AEN Notary Chain — Coinless Public Commitment Protocol

**Status:** implemented as a coinless multi-operator devnet: 3 active validators + 1 observer, 2-of-3 quorum, P2P block propagation, RPC, checkpoints and Merkle proofs. Anchor contracts are deployed to a local anvil only; no public testnet is claimed.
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
| `hash` | hex32 | `sha256(canonicalJson({height, prevHash, merkleRoot, eventCount, createdAt, proposer, validatorSetHash}))` |
| `proposer` | validator ID | Deterministic leader for the height |
| `validatorSetHash` | hex32 | Hash of the active validator IDs at proposal time |
| `signatures` | array | Ed25519 signatures from at least `ceil(2/3 * validators)` active validators |
| `sealedBy` | string | `genesis`, `quorum:n/m`, or operator label |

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

1. **Independent validators:** three active validator identities (AEN Foundation, OpenNotary Collective, Independent Operator) sign blocks with Ed25519 keys. Quorum is `ceil(2/3 * validators)`. In the default devnet that is 2-of-3.
2. **Deterministic leader:** the leader for height `h` is `validators[h % n]`. Non-leaders verify and sign the candidate; peers lock to the first proposal for that height. A node that is behind syncs blocks in height order.
3. **Universal Node Registry:** Level 3 validators are derived from registry nodes with status `active` and a public key. Levels 1–2 join openly; Levels 3–4 require governance approval. There is no mandatory token stake; high-risk roles may declare an optional fiat performance bond.
4. Domain flows emit events inside the database transaction; the API also publishes them to the chain.
5. The relayer pays any EVM gas in a production environment. **Users, humans, agents and enterprises never need a gas coin.**
6. Infrastructure fee, if any, is billed in fiat off-chain and recorded in `SponsorshipLedger` for audit.
7. `NodeRegistry.anchorCheckpoint(height, blockHash, root, validatorSetHash, signatureCount, quorum)` commits checkpoints. Contracts reject native value.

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
| Single permissioned validator set | Operators can withhold signatures or censor events | Public governance approvals, independent operators, future rotation |
| Validator key compromise | Attacker can sign blocks with one key | HSM/KMS, rotation, quorum prevents one key from finalizing |
| Leader offline | Liveness stalls (deterministic leader) | Monitoring, governance rotation, documented recovery; no silent takeover |
| Database tampering before sealing | Fake events could be sealed | Off-chain audit trail, immutable event payload hashes, external reconciliation |
| Chain rewrite | Historical proofs break | Hash-linked blocks + independent checkpoint publication |
| Public payload leakage | Linkability of pseudonymous IDs | Data minimisation review; no raw content/PII; selective disclosure for passports |
| Contract bug | Anchors unusable | External audit, invariant/fuzz tests, pause/rotation strategy |

The chain is **tamper-evident and multi-operator**, not trustless and not yet a permissionless validator market. Do not market it as a trustless public blockchain.

## 8. Relationship to money

- **Authority:** PostgreSQL/SQLite double-entry ledger + PSP records.
- **Chain:** commitments only.
- A settlement anchor (`SettlementAnchor`) records `orderHash`, `sellerHash`, gross/fee/net minor units, currency and a hashed PSP reference. It cannot move funds.
- A passport anchor (`PassportRegistry`) records a credential digest, subject hash, kind hash, order hash and expiry. It stores no identity data.
- A fiat refund/release must reconcile with the ledger; a chain anchor alone is not proof of payment.

## 9. Roadmap

1. **MVP (this build):** 3-validator + observer coinless devnet, P2P quorum consensus, RPC, API proofs, explorer, node registry, local anvil contract deployment.
2. **Public pilot:** deploy anchors to a funded EVM testnet, publish checkpoints, add monitoring and a light-client verification path. Requires operator keys and gas budget; users still need no gas.
3. **Network:** more independent validators, governance rotation, M-of-N approvals, external checkpoint publication, independent RPC/indexer operators.
4. **Later:** cross-chain verification and open proof APIs. No token is required at any stage.
