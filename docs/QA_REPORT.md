# QA Report — AEN 5.1 (2026-12-11)

## Automated

| Check | Command | Result |
|---|---|---|
| API + domain tests | `npm test` / `npm -w @aen/api test` | **16/16 pass** |
| Chain consensus tests | `npm -w @aen/chain test` | **5/5 pass** (quorum, signatures, tamper, registry levels, genesis) |
| Contracts | `cd contracts && forge test` | **24/24 pass** (Foundry 1.6 nightly) |
| Contract deployment | `forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast` | **success on local anvil**; addresses in `contracts/deployments/local-anvil.json` |
| Typecheck | `npm run typecheck` | **pass** (shared, database, SDK, chain, API, integrations, web) |
| Production build | `npm -w @aen/web run build` | **pass**, 20 routes |
| Ledger reconciliation | `npm -w @aen/api run check:ledger` | **OK** — balanced transactions, settlements consistent, hash-linked notary |
| Seed / reset | `npm run seed`, `npm run db:reset` | 7 users, 2 orgs, 4 agents, 8 services, 7 orders, 63 anchored events, 4 settlements |

## Live chain verification

- Cluster: 3 validators + 1 observer on `:9101–:9104`, quorum **2-of-3**, Ed25519 signatures, deterministic leader rotation.
- All four nodes converged on the same height and head hash after restart.
- Submitted notary event received a valid Merkle proof; API proxy `/api/chain/proof` returned `valid: true`, `total: 64`, `signatures: 3`.
- `npm run chain:publish` backfilled 64 events; chain height and `anchoredEvents` matched.
- Node registry: levels 1–4 present; Level 1/2 auto-active, Level 3 candidate `applied`; optional USD 500 bond recorded as a commitment (not a token).
- Checkpoints produced every 10 blocks with 3/3 signatures (empty heartbeat blocks are labelled as heartbeats).
- Live data is shown in `/nodes` and `/explorer`; no console errors and no horizontal overflow at 1440/1080 widths.

## Browser smoke

Verified through the in-app browser:

- `/` landing with live stats, sealed order story, fee and coinless copy.
- `/workspace`, `/orders`, `/orders/[id]` as demo roles (agent order, four status machines, actions driven by `can`).
- `/nodes`: 4 level cards, validator set 3 / quorum 2, node registry 7 entries, checkpoints, sandbox/no-token labels, sign-in-gated application form.
- `/explorer`: chain id, height, validator quorum, checkpoints, validator set, event list and proof tools.
- `/m`: mobile app at a real **390px/844px** viewport (Edge CDP): mobile home, persona entry, open tasks, chain strip, install card, bottom nav; `scrollWidth = 390`, **no horizontal overflow**, no console errors.
- `/mainnet`: mainnet-candidate certificate renders at 390px: chain ID, block 1 hashes, 3/3 signatures, validator public keys, attestations, verification commands; no overflow.
- `/nodes`, `/tasks`, `/marketplace`, `/workspace`, `/explorer` at 390px: no horizontal overflow, no console errors.
- PWA: `/manifest.webmanifest` 200 with standalone/start_url `/m`/icons, `/icons/icon-192.png` 200 as image/png, service worker registered.
- Console: no runtime errors after login; no 5xx responses during page loads.

Mobile screenshots: `docs/screenshots/mobile-home-390.jpg`, `mobile-node-network-390.jpg`, `mobile-mainnet-certificate-390.jpg`.

The first render of `/nodes` briefly shows zero counts while queries resolve; skeletons/loading states cover it.

## Mainnet-candidate first block

- Isolated profile `aen-mainnet-candidate-1` on `:9201–:9204`, 3 active validators, quorum 2.
- Block 1 (heartbeat) produced by `val_9411d44b67d33004`, `3/3` signatures, validator set hash present.
- First-block certificate signed by all three validators and verified before writing:
  `apps/chain/deployments/mainnet-candidate/first-block-certificate.json`
- Public genesis with no-funds boundary: `apps/chain/deployments/mainnet-candidate/genesis.json`
- Web certificate view `/mainnet`; RPC localhost only; no funds, no token, no public mainnet claim.

## Not verified / not delivered

- **Public testnet deployment** (Base Sepolia etc.) — requires a funded relayer key and gas policy; only local anvil deployment was performed.
- **External audit / penetration test** — not performed.
- **PostgreSQL runtime parity** — DDL exists, no Postgres driver or parity suite.
- **Production PSP / KYC / payouts / tax** — sandbox only.
- **Permissionless validator market** — validator set is governance-approved; no open validator auction.
- **Light-client sync** — RPC is trusted for block serving; proof verification is available.
- **Selective disclosure** — passport digests verify, but full claims are still returned by public profile endpoints.
- **Passkeys/WebAuthn** — not enabled; email OTP is shipped.
- **Manual visual design review** — browser/DOM checks only; no human visual sign-off.
