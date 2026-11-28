#!/usr/bin/env bash
# Export plain ABI arrays from forge's out/ to abi/ (out/ is gitignored; abi/ is committed for the web app and backend).
set -euo pipefail
cd "$(dirname "$0")/.."
forge build >/dev/null 2>&1
mkdir -p abi
for c in HoldOrBreakHook HoldOrBreakMarket FaucetToken PoolSwapTest PoolModifyLiquidityTest PoolManager; do
  jq '.abi' "out/$c.sol/$c.json" > "abi/$c.json"
done
# MockERC20.json: the token ABI under the name the briefs use (FaucetToken is a superset of solmate's MockERC20)
cp abi/FaucetToken.json abi/MockERC20.json
ls abi
