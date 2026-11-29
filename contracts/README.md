# Hold or Break: contracts

A Uniswap v4 hook (`HoldOrBreakHook`) and its 7-day market (`HoldOrBreakMarket`). How the game works is in `../PRD.md`, sections 6 and 7.

## Build and test

```sh
forge test          # 47 tests: the hook and market suites at a 24 h day and again at the testnet's 600 s day, plus the faucet token
```

Libraries are submodules pinned to forge-std 620536f, v4-core e50237c and v4-periphery 363226d. Don't bump them.

## Local demo

`backend/serve.mjs` runs this for you. By hand: `anvil`, then `forge script script/DeployDemo.s.sol --rpc-url http://127.0.0.1:8545 --broadcast`. It writes `deployments/local.json`, which is gitignored. `DAY_SECONDS` shortens the day. The script signs with anvil account #0, or `DEMO_PRIVATE_KEY` if set. It doesn't read `PRIVATE_KEY`, which holds the testnet key in `.env`.

## A local fork of Unichain Sepolia (the whole product, locally)

`backend/fork.sh` (`cd backend && npm run fork`) starts an anvil fork of Unichain Sepolia on :8545 (chain id 31337, 0.25 s blocks), deploys with `FORK=true`, fills in each launch's `start`, and runs the keeper and service on it. It writes `deployments/unichain-sepolia.fork.json`, which is gitignored. It signs with anvil's public dev accounts only.

## Unichain Sepolia (chain 1301)

```sh
cp .env.example .env                    # then fill in PRIVATE_KEY (never commit .env)
script/deploy-unichain.sh               # dry run on a local anvil fork
script/deploy-unichain.sh --broadcast   # the real deploy; writes deployments/unichain-sepolia.json
script/verify-unichain.sh               # verifies on Blockscout, one contract at a time (its API rate-limits)
script/export-abi.sh                    # regenerates abi/*.json
```

- **PoolManager:** Uniswap's own v4 PoolManager, `0x00B036B58a818B1BC34d502D3fE730Db729e62AC`. The script checks it has code.
- **Hook address:** mined against the standard CREATE2 deployer `0x4e59b44847b379578588920cA78FbF26c0B4956C`.
- **Three launches:** one hook, one market and one USDC, then one token and pool per real launch week in `design/launch-paths.json`: PANGEA (`pump`), AXIS (`close`) and vAPI (`calm`). Each pool starts at $0.01 with $400k of full-range liquidity and the team's $5k/day Hold sponsorship.
- **Tokens:** USDC (6 decimals) and the launch tokens (18) are `FaucetToken`s. Anyone can `mint` up to the cap per call ($1,000 of USDC, or 100k of a launch token, which is $1,000 at launch). The deployer has no cap.
- **Routers:** our own `PoolSwapTest` and `PoolModifyLiquidityTest`, built from the pinned v4-core so they match the ABIs.
- **The week starts at the deploy.** Pool initialisation starts the hook's clock. `DAY_SECONDS=600` makes a day 10 minutes, so a week takes 70 minutes. A fresh week needs a fresh deploy.

Addresses: [`deployments/unichain-sepolia.json`](deployments/unichain-sepolia.json). It also holds `start` (the hook's week start) and `block` (the first deploy block, where logs start). `launches` maps `pump`, `close` and `calm` to each launch's `ticker`, `launch`, `poolId`, `currency0`, `currency1`, `launchIsCurrency0` and `start`; the top-level fields of the same names are the first launch (`pump`). The committed file predates `launches` (one launch, PANGEA); the next deploy writes all three. Explorer: https://unichain-sepolia.blockscout.com/address/<address>

## ABIs

`abi/` holds plain ABI arrays for HoldOrBreakHook, HoldOrBreakMarket, FaucetToken (also copied as MockERC20.json), PoolSwapTest, PoolModifyLiquidityTest and PoolManager.
