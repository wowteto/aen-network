# AEN Node App

A desktop-style local node app for the **coinless AEN notary chain**. It runs one node, produces blocks, exposes a local dashboard and includes a mini block explorer. It is **not** a public mainnet and holds **no funds, no token, no wallet**.

## What it does

- Starts a local node profile (one validator, quorum 1) with a generated Ed25519 key and genesis.
- Produces heartbeat blocks every 3 seconds; accepts notary events via RPC.
- Dashboards: height, validators, quorum, events, mempool, blocks, validators, node levels, checkpoints.
- Start / Stop / Restart from the local dashboard.
- Data and keys live under `data/`; keys are local files and never printed.
- Chain RPC: `http://127.0.0.1:9311/rpc`; dashboard: `http://127.0.0.1:9310`.
- No token, no gas coin, no custody. No production settlement.

## Run from source

```bash
npm install
npm -w @aen/node-app run dev
# dashboard http://127.0.0.1:9310
```

`AEN_NODE_NO_OPEN=1` prevents auto-opening the browser. `AEN_NODE_DATA` overrides the data folder; `AEN_NODE_ADMIN_PORT` overrides the dashboard port.

## Package

```bash
npm -w @aen/node-app run build
```

Artifacts in `release/`:

- `aen-node-app-5.1.0-win-x64.zip` — portable, includes Node runtime.
- `AEN-Node-Setup-5.1.0.exe` — Windows per-user installer (NSIS), Start Menu/Desktop shortcuts, uninstaller.
- `installer.nsi` — generated installer script.

The installer preserves `data/` on uninstall. Build is unsigned; SmartScreen may warn. Verify `SHA256SUMS.txt` from the release.

## GitHub release

Workflow: `.github/workflows/release-node-app.yml` builds on Windows and attaches ZIP/Setup/checksums to a tag release.

Local publish helper (requires a repo and token):

```powershell
$env:GITHUB_TOKEN = "ghp_..."
.\scripts\publish-github.ps1 -Repo owner/name -Tag v5.1.0-node
```

## Boundaries

- The node app is a local/candidate node; it does not automatically join the public testnet or candidate cluster.
- Joining an operator network requires an operator-provided genesis, peer list and validator key; do not reuse production keys.
- No token, no staking, no funds. Optional node bonds belong to the fiat/PSP layer and are not implemented in this app.
- Installer is unsigned and not code-signed; a store/auto-update channel needs signing and review.
