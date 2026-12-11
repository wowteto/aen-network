#!/usr/bin/env bash
# Deploy the coinless anchor contracts to an EVM environment.
# Never commit a real private key. Relayer pays gas; users and agents never do.
set -euo pipefail
: "${PRIVATE_KEY:?set PRIVATE_KEY}"
: "${RPC_URL:?set RPC_URL (e.g. https://sepolia.base.org)}"
: "${GOVERNOR:?set GOVERNOR address}"
: "${RELAYER:?set RELAYER address}"

forge script script/Deploy.s.sol \
  --rpc-url "$RPC_URL" \
  --broadcast \
  --slow \
  "$@"

echo "Deployment receipts: broadcast/Deploy.s.sol/<chainId>/run-latest.json"
echo "Next: verify contracts, publish addresses, and sync checkpoints with the relayer."
