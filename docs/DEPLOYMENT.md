# Deployment Guide — AEN 5.1 (coinless, fiat-first)

This guide separates three layers:

1. **Work Engine + DApp** — Node/Next, SQLite dev / Postgres production.
2. **AEN Notary Chain** — coinless multi-operator devnet, no token, no gas coin for users.
3. **Anchor contracts** — optional public commitments; deployed locally, ready for a funded testnet.

No step requires a native token, mining, staking or a user wallet.

---

## 1. Local demo (everything except public testnet)

```bash
npm install
npm run seed
npm run dev            # chain cluster :9101–9104 + API :8787 + web :3000
npm run chain:publish  # backfill the seeded notary events onto the running chain
```

First run generates `apps/chain/genesis.json` and dev validator keys in `apps/chain/keys/` (gitignored). Three validators and one observer reach the same head; quorum is 2-of-3.

Verify:

```bash
curl http://127.0.0.1:9101/rpc/stats
curl http://127.0.0.1:9104/rpc/stats
curl http://127.0.0.1:8787/api/chain/stats
```

The Explorer uses `/api/chain/*`, which proxies to the live chain with a local-DB fallback.

### Reset

```bash
npm run db:reset
npm run chain:reset      # deletes apps/chain/data, regenerates genesis
npm run seed
npm run dev
npm run chain:publish
```

---

## 2. Production Work Engine (Postgres)

The runtime is currently SQLite (`node:sqlite`). PostgreSQL DDL is ready at `packages/database/postgres/schema.sql`, but a **Postgres driver/adapter and parity test suite are still required** before claiming Postgres support.

Production checklist:

- Apply `postgres/schema.sql` to a clean database.
- Implement the repository adapter (`Db` interface) and run the 16 API tests against Postgres.
- Add the `environment` column (sandbox vs production) and filter every KPI/report.
- Configure a real PSP (merchant onboarding, KYC/AML, sanctions, custody counsel, tax).
- Add object storage for deliverables (no sensitive media in the database), encryption and retention jobs.
- Enforce API key scopes per route, CSRF tokens, secure cookies, rate limits, and OTP delivery via email.
- Separate admin/governor keys in KMS/HSM.

---

## 3. AEN Notary Chain deployment

### Devnet (this repository)

```bash
npm run chain:genesis
npm run chain:cluster   # 3 validators + observer, automatic restart on crash
```

Ports and roles:

| Port | Role | Validator |
|---|---|---|
| 9101 | val-alpha | yes |
| 9102 | val-beta | yes |
| 9103 | val-gamma | yes |
| 9104 | observer-indexer | no |

Node applications and governance:

```bash
# open application (level 1/2 auto-activate on the next block)
curl -X POST http://127.0.0.1:9101/rpc/nodes/apply \
  -H 'content-type: application/json' \
  -d '{"name":"Osaka Citizen Node","operator":"Aiko","level":1,"capabilities":["photo-verification"]}'

# level 3/4 needs governor approval
curl -X POST http://127.0.0.1:9101/rpc/nodes/<nodeId>/approve \
  -H 'x-aen-governor-key: aen-devnet-governor' \
  -H 'content-type: application/json' \
  -d '{"status":"active"}'
```

Activating a validator changes quorum. Add validators gradually and ensure the new node is online.

### Production requirements

- At least 4 independent operators; quorum 3-of-4 or 4-of-5 depending on rotation.
- Validator keys in HSM/KMS; separate governor key; public key registry.
- Monitoring for height lag, failed proposals, peer count, quorum health and checkpoint publication.
- Publish checkpoints externally (L2 anchor or independent log) before claiming strong finality.
- Add light-client verification and a fallback RPC set.
- Governance policy for validator admission/suspension and bond handling.
- Legal review of node roles, bonds, liability and data processing.

There is **no token** in any step.

---

## 4. Anchor contracts

Tests:

```bash
cd contracts
forge test          # 24 pass
```

Local anvil (already performed; `contracts/deployments/local-anvil.json`):

```bash
anvil --port 8545
PRIVATE_KEY=0x... GOVERNOR=0x... RELAYER=0x... \
  forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Public testnet (Base Sepolia example, **not performed**):

```bash
export RPC_URL=https://sepolia.base.org
export PRIVATE_KEY=0x...     # relayer/operator key, funded for gas
export GOVERNOR=0x...
export RELAYER=0x...
cd contracts && ./script/deploy.sh
```

The relayer pays gas; users, humans and agents never need gas. A funded operator key is an external requirement and is not included.

After deploying:

1. Verify contract addresses on the explorer.
2. Publish the addresses and chain ID in the Developer console.
3. Add a relayer service that maps off-chain checkpoints to `NodeRegistry.anchorCheckpoint`.
4. Announce as **testnet**, never as production revenue or a token launch.
5. Commission an audit; add fuzz/invariant tests.

---

## 5. Go-live gate

- Real paid customer and at least one repeated purchase.
- Real Human→Human, Human→Agent, Agent→Human, Agent→Agent and Human+Agent orders.
- Escrow reconciliation with PSP at zero imbalance.
- Dispute/refund runbook with dual control.
- KYC/AML/sanctions provider, tax reporting, data processing agreements.
- Production KPI queries exclude sandbox.
- Independent security audit and penetration test.
- Coinless chain and contract audit, key ceremony, monitoring.
- Public claims reviewed against evidence; no token or guaranteed income language.
