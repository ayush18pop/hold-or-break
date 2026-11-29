#!/usr/bin/env bash
# Hold or Break live on a local anvil fork of Unichain Sepolia: Uniswap's real PoolManager, anvil's free accounts,
# real-time days (DAY_SECONDS, default 600), the keeper and crowd bots, and an unlimited faucet.
#   ./fork.sh [pump|close|calm]     (npm run fork)
# anvil on :8545 (chain id 1301, 1 s blocks), a fresh deploy to contracts/deployments/unichain-sepolia.fork.json,
# then the service on :8787 (/config, /status, /faucet, /rpc). Ctrl-C stops both. No keys from .env are used.
set -euo pipefail
cd "$(dirname "$0")"
FORK_PORT=${FORK_PORT:-8545}
RPC=http://127.0.0.1:$FORK_PORT
UPSTREAM=$(grep '^UNICHAIN_SEPOLIA_RPC=' ../contracts/.env 2>/dev/null | cut -d= -f2- || true)
UPSTREAM=${UPSTREAM:-https://sepolia.unichain.org}
MNEMONIC="test test test test test test test test test test test junk" # anvil's public dev accounts
key() { cast wallet private-key --mnemonic "$MNEMONIC" --mnemonic-index "$1"; }
OUT=./deployments/unichain-sepolia.fork.json

anvil --fork-url "$UPSTREAM" --port "$FORK_PORT" --block-time 1 --silent &
ANVIL=$!
trap 'kill $ANVIL 2>/dev/null' EXIT
until cast chain-id --rpc-url "$RPC" >/dev/null 2>&1; do sleep 0.3; done
echo "anvil fork of Unichain Sepolia on $RPC"

cd ../contracts
PRIVATE_KEY=$(key 0) DAY_SECONDS=${DAY_SECONDS:-600} OUT=$OUT forge script script/DeployUnichain.s.sol --rpc-url "$RPC" --broadcast >/dev/null
# the hook's real week start and the first deploy block, as deploy-unichain.sh does
RUN=broadcast/DeployUnichain.s.sol/1301/run-latest.json
START=$(cast call "$(jq -r .hook $OUT)" "clocks(bytes32)(uint64,uint64,int64,uint8,uint64,int24)" "$(jq -r .poolId $OUT)" --rpc-url "$RPC" | head -1 | awk '{print $1}')
BLOCK=$(cast to-dec "$(jq -r '.receipts[0].blockNumber' $RUN)")
jq --argjson s "$START" --argjson b "$BLOCK" '. + {start: $s, block: $b}' $OUT > $OUT.tmp && mv $OUT.tmp $OUT
echo "deployed: $(jq -c '{hook, market, usdc, launch, poolId}' $OUT)"
cd ../backend

rm -f .faucet-state.fork.json
export FORK=$RPC RPC_URL=$RPC KEEPER_KEY=$(key 0) FAUCET_KEY=$(key 7) FAUCET_ETH=${FAUCET_ETH:-1}
BOT_KEYS=$(for i in 1 2 3 4 5 6; do key "$i"; done | paste -sd,)
export BOT_KEYS
node service.mjs "${1:-pump}"
