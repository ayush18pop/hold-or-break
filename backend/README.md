# Hold or Break: backend

Two jobs: the **local demo** (anvil, with a time warp) and the **live keeper and service** on Unichain Sepolia (real time). Both replay one of three real launch weeks (`pump`, `close` or `calm`, from `design/launch-paths.json`) through the real contracts.

```sh
npm install
```

## Local demo (no keys, no network)

```sh
npm run demo     # node serve.mjs pump --at 30: anvil, deploy, the page at http://127.0.0.1:5173, paced by its play/pause/speed
npm run week     # node replay.mjs pump: one whole week as fast as it goes, then checks the money adds up (expects a deployed anvil)
```

- **`serve.mjs`** starts anvil on :8545, deploys `contracts/script/DeployDemo.s.sol` and serves `GET /chain/config`, `GET /chain/status`, `POST /chain/drive` and `POST /rpc`.
- **`driver.mjs`** is the replay engine: it warps the clock, settles each day, moves the price, tops up fees and places crowd bets.
- **`replay.mjs`** runs `npm run week`. Point it at another anvil with `RPC_URL`.

## The whole product, locally (a fork of Unichain Sepolia)

```sh
npm run fork            # ./fork.sh: anvil fork on :8545, a fresh deploy of three launches, the keepers and the service on :8787
```

- **The chain** is an anvil fork of Unichain Sepolia, so the pools run on Uniswap's real v4 PoolManager. It uses chain id **31337**, so a wallet never confuses it with the real Unichain Sepolia, and 0.25 s blocks.
- **Three launches** play at once, each its own token and pool on the same hook and market: PANGEA (`pump`), AXIS (`close`) and vAPI (`calm`). A day is 10 minutes (`DAY_SECONDS`), so a week takes 70 minutes from the start of `fork.sh`.
- **Keys:** only anvil's public dev accounts. #0 is the team and keeper, #1–#6 the crowd bots, #7 the faucet. Nothing is read from `.env`.
- **The faucet** has no limits on the fork and sends 1 ETH.
- Restarting `fork.sh` starts a fresh chain and a fresh week. The web app then needs a reload, and MetaMask may need its activity cleared (Settings → Advanced) because the nonces start over.

Then the web app: see `web/README.md`.

## Live on Unichain Sepolia

```sh
cp .env.example .env    # KEEPER_KEY (the contracts' deployer), BOT_KEYS (6, comma-separated), FAUCET_KEY; never commit .env
npm run live            # node service.mjs [pump|close|calm]: a keeper per launch plus the HTTP service on :8787
npm run keeper          # node keeper.mjs [pump|close|calm]: the keepers alone, without HTTP
node week-report.mjs    # what happened this week, from the chain's logs: bets, settles, claims, LP donations, swaps
```

It reads addresses only from `contracts/deployments/unichain-sepolia.json` and ABIs from `contracts/abi/`.

**The keeper** (`keeper.mjs`) follows the market's own clock in real time. With the deploy's `dayLength` of 600 s, a market hour is 25 s and a quarter-hour is 6.25 s. The keeper:
- settles each day as soon as it ends. That also opens the next day and pays LPs through `donate()`.
- holds the price at the real path's midpoint for each quarter-hour, the same rule as `driver.mjs`.
- tops up fees each hour with a round trip, so fee yield follows the path.
- places crowd bets from the six named bots (kai.eth, mira, degenjoe, lena.base, tomo, nadia.eth) until 18:00. The bots read the day like the page does.
- funds the bots on start, with gas, $50k test USDC and the market approval, giving only what is missing.
- claims for everyone when the week is over.

It handles a real chain:
- one nonce queue per wallet;
- gas from the chain's estimates, reused per call because the public RPC takes about 1 s a call;
- retries with the nonce re-read from the chain;
- a restart picks the week up from chain state: the day, the settled rounds and the day's fee snapshot. If it falls behind, it jumps to the current quarter-hour.

There is one keeper per launch, all in one process, sharing one nonce queue per wallet. Run only one such process per deploy.

**The service** (`service.mjs`):

| Endpoint | What it does |
|---|---|
| `GET /config?launch=pump\|close\|calm` | Everything the page needs for one launch (default: the first), plus `launches` (`which`, `ticker`, `poolId`, `start` and `launch` of every launch on the deploy): `dep` (the deployments JSON), `poolId`, `start`, `hour`, `tick0`, `sign`, `sqrt0`, `usdcIs0`, `stateSlot`, `team`, `names` (address → bettor name), `path`, `which`, `ticker`, plus `rpc` (this service's `/rpc`), `chainId` 1301, `network`, `publicRpc`, `explorer` and `faucet` (this service's `/faucet`). It is `/chain/config` without `you` and `myPosSlot`. |
| `GET /markets` | The home page's data: every launch's phase, move, chance, pots, payouts, LPs paid and results, in one read (cached 2.5 s). |
| `GET /status` | The keepers. The top level is the first launch's; `launches` has each one by name, and `healthy` is true when all are. Each has `day`, `hour`, `step`, `settled[]`, `lastSettle`, `lastTx`, `bets`, `paused`, `errors`, `lastError`, `keeperEth`, `done`, `healthy`. |
| `POST /faucet {address}` | Sends $1,000 test USDC, 100k of every launch token, and 0.001 ETH if the address has under 0.0005 (1 ETH and no limits on the fork). Each address can claim once per 5 min, and each IP 5 times a day (`TRUST_PROXY=1` behind a proxy). The faucet signs from its own wallet, which the keeper tops up. |
| `POST /rpc` | A read-only JSON-RPC proxy to `RPC_URL`, open to any origin. Writes go through the visitor's wallet. |

CORS for `/config`, `/status` and `/faucet` is limited to `ALLOWED_ORIGINS`. Set `PUBLIC_URL` to the address the web app uses to reach the service, so `/config` hands out the right `rpc` and `faucet` URLs.

**First full week (28 Nov 2026, pump path, pool `0x6c39f400…`), from `week-report.mjs`:**
- 115 bets: 108 from the crowd bots, the rest the team's sponsorship.
- All 7 days settled: D1 broke, D2 held, D3 held, D4 broke, D5 held, D6 broke, D7 broke. That matches the local replay 7/7.
- 26 claims paid out $48,438.
- LPs got $10,542 through `donate()` (the local replay: $10,545).
- 838 pool swaps.

**A fresh week** needs a fresh deploy, because the hook's clock starts when the pool is created. Redeploy with `contracts/script/deploy-unichain.sh --broadcast`, verify, export the ABIs, then restart `npm run live`.
