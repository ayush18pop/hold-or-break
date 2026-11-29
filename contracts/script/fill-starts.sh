#!/usr/bin/env bash
# Fill a deployments JSON with each launch's real week start (from the hook's clock) and the first deploy block.
#   script/fill-starts.sh <deployments.json> <rpc url> <forge broadcast run-latest.json>
set -euo pipefail
OUT=$1 RPC=$2 RUN=$3
HOOK=$(jq -r .hook "$OUT")
start_of() { cast call "$HOOK" "clocks(bytes32)(uint64,uint64,int64,uint8,uint64,int24)" "$1" --rpc-url "$RPC" | head -1 | awk '{print $1}'; }
BLOCK=$(cast to-dec "$(jq -r '.receipts[0].blockNumber' "$RUN")")
J=$(jq --argjson b "$BLOCK" '. + {block: $b}' "$OUT")
for k in $(jq -r '.launches | keys[]' <<<"$J"); do
  S=$(start_of "$(jq -r ".launches.$k.poolId" <<<"$J")")
  J=$(jq --arg k "$k" --argjson s "$S" '.launches[$k].start = $s' <<<"$J")
done
jq '. + {start: .launches.pump.start}' <<<"$J" > "$OUT"
