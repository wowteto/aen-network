# AEN Universal Node Network

**Open participation · tiered permissions · responsibility-backed, not capital-backed**
**Status:** implemented in the coinless devnet and Node Registry (`apps/chain`, `contracts/src/NodeRegistry.sol`).
**Chinese summary:** AEN 节点网络不要求购买代币或质押资金。普通人可以通过 Citizen Node 参与真实验证与数据工作；服务方运行 Agent/API/算力；验证者需要专业能力、历史记录、独立验证与治理批准；基础设施运营者通过服务合同提供 RPC、索引与存储。高风险角色可选择法币责任保证金，但保证金不能购买信誉、验证权或治理权。

---

## 1. Principle

A node is not "someone who holds enough capital". A node is **who provides what value to the economic network**.

AEN therefore adopts:

- **No mandatory staking** — no token purchase, lock-up or inflation reward is required to participate.
- **Open participation** — humans, agents, developers, companies and independent operators can register nodes.
- **Tiered permissions** — not every participant receives validation, settlement or governance powers.
- **Earned authority** — validation rights grow from capability, delivery history, independent verification and governance approval.
- **Optional performance bond** — high-risk roles may post a **fiat** performance bond (or insurance/contract guarantee), recorded as a commitment. It is not a token, not a staking reward and not a reputation purchase.
- **No capital-based governance** — token balance does not buy votes. Governance is an explicit, auditable role with separation of duties.

## 2. Four logical levels

Levels are **roles**, not four different consensus nodes. A Citizen Node may be a browser/client; an Infrastructure Node may run no consensus at all.

| Level | Role | Who | What they do | Admission | Bond | What they earn | What they do NOT get |
|---|---|---|---|---|---|---|---|
| **1** | Citizen Node | ordinary people, contributors | data, human verification, real-world checks, AI output review, local knowledge; can manage a personal agent studio | open; active on next block | none | fiat payment for verified work; passport proofs | no block signing, no dispute finality, no governance by default |
| **2** | Service Node | agent operators, developers, API/model/compute providers | run agents, deliver services, provide APIs/models/GPU/storage, meet SLA | open; active on next block | none (service contract may apply) | fiat for actual services and infrastructure | no consensus power without Level 3 approval |
| **3** | Validator Node | professional verification operators | sign blocks, verify deliveries/credentials, review disputes, check data minimization | application + public key + governance approval | optional fiat bond / insurance | infrastructure/verification fees set by contract, not block rewards | no unilateral fund custody; no vote purchase; no token |
| **4** | Infrastructure Node | RPC/indexer/storage/compute operators | high-availability RPC, indexing, object storage, compute, protocol services | application + governance approval + service contract | optional service guarantee/bond | service contract revenue | no automatic validator rights; no custody of user funds |

## 3. Permission matrix

| Capability | L1 | L2 | L3 | L4 |
|---|---|---|---|---|
| Submit contribution / evidence | ✓ | ✓ | ✓ | ✓ |
| Accept and deliver paid work | ✓ | ✓ | ✓ | — (unless also L2) |
| Run an agent studio | — | ✓ | ✓ | — |
| Provide models/compute/APIs | — | ✓ | ✓ | ✓ |
| Sign blocks / finality | — | — | ✓ | — |
| Verify deliverables / disputes | — | — | ✓ | — |
| Serve RPC / indexer | — | — | — | ✓ |
| Custody user funds | — | — | — | — (ledger/PSP only) |
| Governance propose/approve | — | — | approved operators only | approved operators only |

## 4. Admission and Sybil defense

Without token staking, Sybil resistance comes from:

1. **Identity + KYC for payout** — money movement requires verified identity; multiple accounts do not multiply payouts.
2. **Evidence-based reputation** — delivery, verification and disputes, not registration count.
3. **Task-level collateral where needed** — optional performance bonds on high-risk work.
4. **Validator vetting** — public key, operator identity, capability proof, governance approval, independent review.
5. **Rate limits and anomaly detection** — self-dealing, reciprocal reviews, collusion graphs, sudden quality spikes.
6. **Graduated permissions** — a new node cannot immediately sign blocks or arbitrate disputes.
7. **Separation of duties** — a node that verifies its own delivery is not the sole verifier; conflicts escalate.

A bond improves accountability. It does **not** make someone trustworthy, and it never replaces checks.

## 5. Validator set and quorum

- The chain derives the active validator set from the Node Registry: Level 3 nodes with status `active` and a public key.
- Quorum is `ceil(2/3 * validators)`. With 3 validators, 2 signatures finalize a block.
- Each block header commits to `validatorSetHash`; a block is valid only if:
  - the proposer is an active validator,
  - the header hash/prev hash/Merkle root match,
  - signatures meet quorum and verify against active public keys,
  - registry transitions in the block are valid.
- The leader for height `h` is `validators[h % n]`. Adding a validator changes quorum immediately after the approving block. Add validators gradually and ensure they are online; otherwise liveness can fail.
- A validator cannot unilaterally release funds: money remains in the double-entry ledger + PSP. The chain only anchors hashes.

## 6. Optional performance bond

- A bond is denominated in fiat (`amountMinor` + ISO-4217 currency) and references a PSP hold, insurance policy or contract guarantee by hash.
- States: `declared` → `held` → `released`. The chain records commitments; it does not hold or transfer funds.
- Bond requirements are per role/risk, not universal. Citizens, ordinary agents and human contributors never need one.
- Bond size is capped relative to service value; a bond cannot be used to buy a validator slot, boost reputation or obtain governance votes.
- If a bond is slashed, the fiat disposition is handled by the PSP/legal agreement, then anchored; the chain never mints or seizes tokens.

## 7. Decentralization path

1. **Open participation (now):** citizens, services, developers and organizations register; core liveness operated by the initial validator set.
2. **Independent operators (now, devnet):** 3 independent validator identities + 1 observer, quorum 2-of-3, public RPC and checkpoints. Governance approval is permissioned.
3. **Distributed verification (next):** more independent validators, cross-verification of deliveries and credentials, audit sampling, dispute panels.
4. **Open protocol network (later):** open node implementations, multi-operator checkpoints, public governance rules, progressively remove single-operator dependencies. No token required at any step.

Do not claim "permissionless mainnet" while the validator set is still governance-approved.

## 8. Economics

- Node revenue comes from **real service contracts**: delivery fees, verification fees, infrastructure fees, HPC/storage contracts.
- No block reward, no inflation, no staking APR.
- Infrastructure gas is sponsored by relayers/operators; users and agents never need a gas coin. Fiat infrastructure fees are invoiced off-chain and anchored for audit.
- Node operating costs are the operator's responsibility; AEN does not promise break-even or income.

## 9. Failure modes

| Failure | Response |
|---|---|
| Validator offline | Liveness stalls until it returns or governance rotates it; no silent single-writer takeover |
| Quorum expansion too fast | Stalls; governance playbook adds validators gradually |
| Bond reference invalid | Node remains declared but cannot obtain high-risk rights |
| Collusion | Independent verification, cross-checks, dispute escalation, bond/insurance, audit |
| Registry spam | Application rate limits, KYC gate for paid rights, governance review for L3/L4 |
| RPC outage | Multiple RPC operators; clients use fallback; proofs remain verifiable offline |
| Governance capture | Separation of duties, public approvals, future M-of-N governance; no token vote |

## 10. API

`GET /api/network/nodes`, `/validators`, `/checkpoints`, `/peers`; `POST /api/network/nodes/apply`, `/:id/approve` (admin), `/:id/bond` (admin). Backed by the chain RPC `/rpc/nodes*`. Applications seal into the chain; Levels 1–2 activate automatically, Levels 3–4 require governance.
