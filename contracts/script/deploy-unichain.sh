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

# fill in the hook's real week start and the first deploy block from the chain
RUN=broadcast/DeployUnichain.s.sol/1301/run-latest.json
POOL=$(jq -r .poolId "$OUT"); HOOK=$(jq -r .hook "$OUT")
START=$(cast call "$HOOK" "clocks(bytes32)(uint64,uint64,int64,uint8,uint64,int24)" "$POOL" --rpc-url "$RPC" | head -1 | awk '{print $1}')
BLOCK=$(( $(jq -r '[.receipts[].blockNumber] | map(if type=="string" then (.|ltrimstr("0x")) else . end) | .[0]' "$RUN" | sed 's/^/0x/' ) ))
jq --argjson s "$START" --argjson b "$BLOCK" '. + {start: $s, block: $b}' "$OUT" > "$OUT.tmp" && mv "$OUT.tmp" "$OUT"
cat "$OUT"
