# AEN Node App

A desktop-style node app for the **coinless AEN notary chain**. It can run a standalone local
network or join an operator-provided network, produces blocks when it is a validator, exposes a local
dashboard and includes a mini block explorer. It is **not** a public mainnet and holds **no funds,
no token, no wallet**.

## What it does

- Starts a local node profile (one validator, quorum 1) with a generated Ed25519 key and genesis.
- Can join an existing AEN network from an operator package: genesis, peer URLs and tokens.
  Observer mode needs no key; validator mode needs a validator key supplied by the network operator.
- Produces heartbeat blocks every 3 seconds; accepts notary events via RPC.
- Dashboards: height, validators, quorum, events, mempool, blocks, validators, node levels, checkpoints.
- Start / Stop / Restart from the local dashboard.
- Data and keys live under `data/`; keys are local files and never printed.
- Chain RPC: `http://127.0.0.1:9311/rpc`; dashboard: `http://127.0.0.1:9310`.
- No token, no gas coin, no custody. No production settlement.

## Join another AEN network (operator package)

The dashboard has a **Join an AEN network** panel. The simplest flow for two operators:

1. On the existing node open the dashboard and click **Copy my network package**. It copies JSON with
   the genesis, peer URLs, P2P token and local RPC key. It contains **no private key**.
2. Send that JSON to the second operator over a trusted channel.
3. On the second machine paste it into **Join an AEN network** and click **Join / restart node**.
4. The second node restarts as an **observer** and syncs from the peers. To run a validator, the
   package must also contain a validator key for a public key registered in that genesis; only the
   network operator should ever create and share that key.

Peer URLs must be reachable chain RPC/P2P endpoints (`http://host:port` or `https://host`), not the
dashboard URL. For machines behind NAT, expose the chain port through a tunnel or port-forward first.

`GET /api/network/package` and `POST /api/network/join` implement this locally. The join endpoint
validates the genesis hash and peer URL shape, rewrites `node-config.json`, and restarts the node.
Keep the package private to your operator group; treat the P2P/RPC tokens as shared secrets.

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

The release workflow is kept as a template at `docs/github-workflows/release-node-app.yml` because the
repository upload credential lacks the GitHub `workflow` scope. It builds on Windows and attaches
ZIP/Setup/checksums to a tag release once copied into `.github/workflows/`.

Local publish helper (requires a repo and token):

```powershell
$env:GITHUB_TOKEN = "ghp_..."
.\scripts\publish-github.ps1 -Repo owner/name -Tag v5.1.0-node
```

## Boundaries

- The node app is a local/candidate node; joining the public testnet or candidate cluster requires
  their genesis and reachable peer endpoints.
- Do not reuse production keys. A validator key is a signing identity, not a token or a stake.
- No token, no staking, no funds. Optional node bonds belong to the fiat/PSP layer and are not
  implemented in this app.
- Installer is unsigned and not code-signed; a store/auto-update channel needs signing and review.
