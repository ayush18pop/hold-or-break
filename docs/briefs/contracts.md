# Brief: contracts on Unichain Sepolia

Owner: session uhi11-90. Folder: `contracts/`. Deadline for a working testnet deploy: **30 Nov 2026** (the hackathon closes 3 Dec).

## Where things stand (28 Nov)

- `src/HoldOrBreakHook.sol`: the hook. It sets a daily band in ticks from the opening price and fee growth, keeps a time-weighted average of the price from 18:00 to 24:00 on its own clock, and pauses bets while the price is outside the band (it uses the start-of-block tick, so a same-block push can't open or close bets).
- `src/HoldOrBreakMarket.sol`: the 7-day market. Bets on Hold or Break, a $10k Break cap per day, up to 4 sponsors, settlement, 70% of the losing side to winners and 30% donated to in-range LPs through `donate()` inside an unlockCallback.
- `src/BandMath.sol` and 24 passing tests (`forge test`).
- `script/DeployDemo.s.sol`: a local deploy. It creates its own PoolManager, a mock USDC, a launch token, $400k of full-range liquidity, the hook at a mined CREATE2 address, the market, and the team's $5k/day Hold sponsorship. It writes `deployments/local.json`. `DAY_SECONDS` shortens the day.
- Libraries are submodules pinned to the exact commits the tests pass on: forge-std 620536f, v4-core e50237c, v4-periphery 363226d. Don't bump them.

## The job

1. **A Unichain Sepolia deploy script** (`script/DeployUnichain.s.sol`, or a mode on DeployDemo):
   - Use Uniswap's own v4 PoolManager on Unichain Sepolia, not a new one. Look the address up in Uniswap's official deployments docs and check it has code (`cast code`) before using it. Chain id 1301.
   - Deploy a mock USDC (6 decimals) with a public, capped `mint` (a faucet, for example $1,000 per call), and the launch token.
   - Mine the hook address against the standard CREATE2 deployer (`0x4e59b44847b379578588920cA78FbF26c0B4956C`; check it exists on the chain).
   - Initialise the pool, add liquidity, register the market, sponsor the team's Hold.
   - A short day for a live demo: `DAY_SECONDS` (for example 600 or 900, so a 7-day week plays in 70 to 105 minutes). The 18:00–24:00 window must scale with it; check the hook does this and add a test if it doesn't.
   - Test routers: use the v4 test routers (PoolSwapTest, PoolModifyLiquidityTest) or periphery's, whichever you can verify. The frontend today adds liquidity through PoolModifyLiquidityTest with `salt = the user's address`, so each user gets their own position (a shared salt 0 broke on fees). Keep that unless you add a line to docs/briefs/CHANGES.md.
2. **Write `deployments/unichain-sepolia.json`** with the same fields as local.json (poolManager, hook, market, launch, usdc, swapRouter, lpRouter, currency0, currency1, launchIsCurrency0, dayLength, team, poolId) plus `chainId`, `start` (the hook's week start time) and `block` (the deploy block, so readers know where logs start). Commit it. Stop gitignoring it only for this network.
3. **Export ABIs** to `contracts/abi/` (HoldOrBreakHook, HoldOrBreakMarket, MockERC20, PoolSwapTest, PoolModifyLiquidityTest) as plain JSON arrays, with a small script so they can be regenerated.
4. **Dry-run first** on a fork (`anvil --fork-url <unichain sepolia rpc>`), then broadcast. Verify the contracts on the Unichain Sepolia explorer (Blockscout or Uniscan, whichever works with forge `--verify`).
5. **Keys:** the deployer key goes in `contracts/.env` as `PRIVATE_KEY`, and the RPC as `UNICHAIN_SEPOLIA_RPC`. Never commit them. Commit `contracts/.env.example` with empty values. If you need testnet ETH, tell the user the deployer address and ask them to fund it; don't paste the key anywhere.

## Don't change without a line in docs/briefs/CHANGES.md

The page reads these by selector, so a change to any of them breaks it:
- Events: `Swap` from PoolManager; `Bet(id, day, who, side, amount)` and `Settled` from the market.
- Views: `getDay`, `clocks`, `spot`, `isInside`, `claimable`, `balanceOf`.
- Calls: `bet`, `claim`, PoolModifyLiquidityTest `modifyLiquidity`.
- Errors: `Paused`, `BetsClosed`, `OverBreakCap`, `WeekOver`.
- The PoolManager storage layout it reads for fee growth and positions (v4-core e50237c).

## Done means

- `forge test` green, plus any new tests.
- The contracts deployed and verified on Unichain Sepolia, with `deployments/unichain-sepolia.json` and `abi/` committed and pushed.
- A short note in `contracts/README.md`: how to deploy, the addresses, the explorer links.
- A line in `docs/briefs/CHANGES.md` saying it is live.
