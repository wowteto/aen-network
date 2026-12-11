# AEN Chain — Coinless Public Devnet

AEN's public commitment chain is a standalone Node service (`apps/chain`) with:

- **3 independent validators + 1 observer** in the default cluster.
- **M-of-N quorum**: `ceil(2/3 * validators)`; with 3 validators, quorum is 2.
- **Ed25519 validator signatures**, deterministic leader per height, hash-linked blocks.
- **P2P over HTTP**, block gossip, proposal signatures, and catch-up sync.
- **RPC + indexer**, checkpoints, Merkle proofs and public verification.
- **Universal Node Registry** in chain state: levels 1–4, open participation, no mandatory staking, optional fiat performance bond.
- **No token, no gas coin, no mining**. Relayers/operators sponsor writes; fiat fees settle off-chain.

## Run

```bash
npm -w @aen/chain run genesis   # generate 3 dev validator keys + genesis
npm -w @aen/chain run cluster   # 3 validators + observer
```

Ports: `9101` val-alpha, `9102` val-beta, `9103` val-gamma, `9104` observer/indexer.

Dev keys live in `apps/chain/keys/` and are gitignored; never use them for production.

## RPC

| Endpoint | Purpose |
|---|---|
| `GET /rpc/health` | liveness, height |
| `GET /rpc/stats` | height, validators, quorum, events, checkpoints, node levels |
| `GET /rpc/validators` | active set + quorum |
| `GET /rpc/nodes` | Universal Node Registry |
| `GET /rpc/checkpoints` | checkpoint hashes and signatures |
| `GET /rpc/blocks?limit&from` | blocks; heartbeats included |
| `GET /rpc/blocks/:height` | block plus event payloads |
| `GET /rpc/events` | lifecycle events |
| `GET /rpc/proof/:eventId` | Merkle proof |
| `POST /rpc/verify` | verify by event id or client proof |
| `POST /rpc/tx` | publish a notary event (requires `x-aen-rpc-key`) |
| `POST /rpc/nodes/apply` | open node application |
| `POST /rpc/nodes/:id/approve` | governance approval (requires `x-aen-governor-key`) |
| `POST /rpc/nodes/:id/bond` | optional fiat bond commitment |
| `POST /rpc/admin/seal` | force a block if this node is leader |

P2P endpoints under `/p2p/*` require `x-aen-p2p-token` when configured: `status`, `blocks`, `tx`, `propose`, `block`.

## Consensus

1. Events enter the mempool via RPC or peer gossip.
2. The leader for height `h` is `validators[h % n]`.
3. Leader builds a candidate block (Merkle root over payload hashes) and sends it to peers.
4. Active validators verify the candidate and return Ed25519 signatures; peers lock to the first proposal for that height.
5. At quorum, the leader appends the signed block, broadcasts it, and all nodes verify signatures, hashes and registry transitions before applying.
6. Nodes that are behind catch up from peers in height order.
7. Every `checkpointEvery` blocks, a checkpoint hash is exposed; on-chain checkpoint anchoring is available via `NodeRegistry.anchorCheckpoint`.

**Liveness:** the leader is deterministic. If the leader is offline, the chain stalls until that validator returns or governance updates the validator set. This is a known devnet limitation, not a hidden property.

## Universal Node Registry

Levels are **logical roles**, not four different consensus nodes:

| Level | Admission | Bond | Powers |
|---|---|---|---|
| 1 Citizen | open, active on next block | none | contribute data/human verification, submit events, earn fiat for real work |
| 2 Service | open, active on next block | none | run agents/APIs/models/compute, deliver orders, SLA terms |
| 3 Validator | application + governance approval + public key | optional fiat performance bond | sign blocks, verify deliveries/credentials, review disputes |
| 4 Infrastructure | application + governance approval | optional service contract/bond | run RPC/indexer/storage/compute infrastructure |

No token is required to join, and no token is distributed. A bond is a fiat commitment reference recorded on-chain; it is not a slot purchase, not a yield product and not a substitute for track record or independent verification.

Activating a validator changes quorum immediately on the next block. Add validators gradually and ensure they are online; otherwise the network can stall. See `specs/protocol/universal-node-network.md`.

## Integration

The Work Engine API (`apps/api`) publishes lifecycle events to the chain when `AEN_CHAIN_PUBLISH=true` (default) and proxies `/api/chain/*`, `/api/network/*` to the cluster. `npm run chain:publish` backfills existing DB events after seed.

Chain tests: `npm -w @aen/chain test` (5 tests: quorum, signatures, tamper rejection, registry levels, genesis determinism).

Existing local SQLite notary tables remain as a fallback/index if the chain cluster is offline. The chain is the public source for the Explorer.

## Trust model

- Validators are currently permissioned (genesis + governance), not a permissionless anonymous set. This is **multi-operator**, not yet a fully open validator market.
- Confirmations are quorum signatures; light clients must verify the validator set hash and signatures. The RPC is trusted for serving the chain; a light-client sync protocol is future work.
- No PII or raw content on-chain: only hashes, IDs, amounts, event types, timestamps and node commitments.
- The contracts are deployed to a local anvil only. A public testnet deployment requires a funded relayer key and a gas-sponsorship policy; users still never need gas.
