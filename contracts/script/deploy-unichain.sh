#!/usr/bin/env bash
# Deploy Hold or Break to Unichain Sepolia.
#   script/deploy-unichain.sh              dry run: a local anvil fork of Unichain Sepolia (writes deployments/unichain-sepolia.fork.json)
#   script/deploy-unichain.sh --broadcast  the real deploy (writes deployments/unichain-sepolia.json); then script/verify-unichain.sh
# Needs contracts/.env with PRIVATE_KEY and UNICHAIN_SEPOLIA_RPC. DAY_SECONDS (default 600) sets the day length.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a
: "${PRIVATE_KEY:?set PRIVATE_KEY in contracts/.env}" "${UNICHAIN_SEPOLIA_RPC:?set UNICHAIN_SEPOLIA_RPC in contracts/.env}"
export DAY_SECONDS="${DAY_SECONDS:-600}"

if [[ "${1:-}" == "--broadcast" ]]; then
  RPC="$UNICHAIN_SEPOLIA_RPC"; export OUT=./deployments/unichain-sepolia.json
  forge script script/DeployUnichain.s.sol --rpc-url "$RPC" --broadcast --slow
else
  RPC=http://127.0.0.1:8546; export OUT=./deployments/unichain-sepolia.fork.json
  anvil --fork-url "$UNICHAIN_SEPOLIA_RPC" --port 8546 --silent & ANVIL=$!
  trap 'kill $ANVIL' EXIT
  for _ in $(seq 50); do cast chain-id --rpc-url $RPC >/dev/null 2>&1 && break; sleep 0.2; done
  forge script script/DeployUnichain.s.sol --rpc-url "$RPC" --broadcast
fi

# fill in each launch's real week start and the first deploy block from the chain
script/fill-starts.sh "$OUT" "$RPC" broadcast/DeployUnichain.s.sol/1301/run-latest.json
cat "$OUT"
