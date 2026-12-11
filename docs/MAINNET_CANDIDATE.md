# AEN Notary Mainnet Candidate — First Block

**Status:** isolated **candidate/testnet profile**. No funds, no token, no public mainnet claim.

This profile exists to prove the mainnet node bring-up and first-block certification flow without touching the Work Engine testnet or any user funds. It runs on separate ports and stores separate keys/data.

## Start

```bash
npm run mainnet:genesis     # generate isolated validator keys + public genesis
npm run mainnet:cluster     # 3 validators + observer on :9201–:9204
npm run mainnet:certify     # sign the first-block certificate
```

- Chain ID: `aen-mainnet-candidate-1`
- Validators: 3 active; quorum `ceil(2/3)` = 2; 3/3 signatures on block 1.
- RPC: `http://127.0.0.1:9201/rpc` … `:9204/rpc` (localhost only).
- Data/keys: `apps/chain/mainnet/` (gitignored; never use these keys for production).
- Public certificate: `apps/chain/deployments/mainnet-candidate/first-block-certificate.json`
- Web view: `/mainnet` and `/mainnet-candidate/first-block-certificate.json`

## First-block certificate

The certificate contains:

- network, chain ID, candidate status and no-funds boundary;
- genesis hash and quorum;
- block height 1, block hash, prev hash, Merkle root, validator-set hash, proposer, timestamp, tx count;
- validator IDs, node IDs, names and Ed25519 public keys;
- block signature IDs (3/3) and certificate attestations signed by all three validator keys;
- RPC verification endpoints and steps.

Certificate verification is reproducible:

```bash
curl http://127.0.0.1:9201/rpc/blocks/1/raw
curl http://127.0.0.1:9201/rpc/validators
```

For each signature, verify Ed25519 over the block hash against the public key; check signatures ≥ quorum. The script also verifies the certificate attestations before writing.

Block 1 is an empty heartbeat block. The certificate proves consensus/finality, not economic volume.

## Boundary — do not overclaim

- Not a public mainnet: RPC is localhost-only, validators are operated in one environment, no external audit.
- No funds: the chain cannot custody, release or refund money; no wallet or token exists.
- No production settlement: the Work Engine remains sandbox fiat and labeled testnet.
- Public mainnet requires independent hosting/operators, external audit, KMS/HSM key custody, monitoring, checkpoint publication, legal review and a funded gas-sponsorship policy. Users still never need a gas coin.

See `contracts/deployments/README.md` for the local contract deployment and `docs/DEPLOYMENT.md` for the full gate.
