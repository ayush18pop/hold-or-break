#!/usr/bin/env bash
# Verify the deployed contracts on Unichain Sepolia Blockscout, one at a time (its API rate-limits bursts).
set -euo pipefail
cd "$(dirname "$0")/.."
D=deployments/unichain-sepolia.json; V=https://unichain-sepolia.blockscout.com/api/
PM=$(jq -r .poolManager $D); DAY=$(jq -r .dayLength $D)
done_() { curl -s "https://unichain-sepolia.blockscout.com/api/v2/smart-contracts/$1" | jq -e '.is_verified == true' >/dev/null; }
v() { # address, contract id, constructor args
  for try in 1 2 3 4 5 6; do
    if done_ "$1"; then echo "verified $2 $1"; return 0; fi
    forge verify-contract "$1" "$2" --chain 1301 --verifier blockscout --verifier-url $V --constructor-args "$3" \
      --skip-is-verified-check --watch 2>&1 | tail -3 || true
    sleep $((try * 90))
  done
  done_ "$1" && echo "verified $2 $1" || { echo "FAILED $2"; return 1; }
}
for w in pump:Pangea close:Axis calm:vAPI; do # the three launch tokens (name from DeployUnichain._launch)
  k=${w%%:*}; n=${w#*:}; t=$(jq -r ".launches.$k.ticker" $D)
  v $(jq -r ".launches.$k.launch" $D) src/FaucetToken.sol:FaucetToken $(cast abi-encode "f(string,string,uint8,uint256)" "$n" "$t" 18 100000000000000000000000)
done
v $(jq -r .usdc $D) src/FaucetToken.sol:FaucetToken $(cast abi-encode "f(string,string,uint8,uint256)" "USD Coin (test)" USDC 6 1000000000)
v $(jq -r .swapRouter $D) lib/v4-core/src/test/PoolSwapTest.sol:PoolSwapTest $(cast abi-encode "f(address)" $PM)
v $(jq -r .lpRouter $D) lib/v4-core/src/test/PoolModifyLiquidityTest.sol:PoolModifyLiquidityTest $(cast abi-encode "f(address)" $PM)
v $(jq -r .hook $D) src/HoldOrBreakHook.sol:HoldOrBreakHook $(cast abi-encode "f(address,uint32)" $PM $DAY)
v $(jq -r .market $D) src/HoldOrBreakMarket.sol:HoldOrBreakMarket $(cast abi-encode "f(address,address,address,uint256)" $PM $(jq -r .hook $D) $(jq -r .usdc $D) 10000000000)
