# Brief: the backend (keeper and demo driver)

Owner: session uhi11-90. Folder: `backend/` (move `demo/` there with `git mv`, and keep `npm run demo` working). Start after the contracts deploy, or against a local anvil until then.

## Where things stand (28 Nov)

- `demo/driver.mjs`: replays a real launch week (one of three real paths: pump, close, calm, from `design/raw-paths.json`) through the real contracts on a local anvil. Every 15 minutes of market time it:
  - sets the clock (anvil time warp);
  - at 00:00, settles the previous day;
  - swaps the price to the path's midpoint for that quarter hour (compares sqrtPrice, not tick, to avoid PriceLimitAlreadyExceeded);
  - each hour, tops up fees with a round-trip swap so fee yield follows the path;
  - before 18:00, places crowd bets from 7 named bettors.
  - Txs use unlocked anvil accounts with a fixed gas of 5,000,000 (viem's estimate was too low for swaps).
- `demo/serve.mjs`: starts anvil, deploys, paces the driver (1×, 3×), proxies JSON-RPC at `POST /rpc`, and serves `GET /chain/config`, `GET /chain/status` and `POST /chain/drive` to the page.
- `demo/replay.mjs`: runs a whole week flat out and checks the money adds up (it does, to $0 of dust, on all three paths).

## The job

1. **A keeper for a real chain** (`backend/keeper.mjs`). Unichain Sepolia has no time warp, so the market's own clock runs in real time with the short `dayLength` from the deploy. The keeper:
   - reads `contracts/deployments/unichain-sepolia.json` and the ABIs in `contracts/abi/`;
   - settles each day as soon as it ends;
   - moves the price along the chosen real path in real time (the same midpoint-per-quarter rule, scaled to `dayLength`);
   - tops up fees and places crowd bets the same way the driver does, from a few funded bot wallets;
   - signs with keys from `backend/.env` (`KEEPER_KEY`, `BOT_KEYS`, comma-separated), never committed. Commit `backend/.env.example`.
   - Handles a real chain: nonces, retries, gas from the chain (not the fixed anvil 5M, unless that is what the chain needs), and it survives a restart by reading the chain's state to find where it is in the week.
2. **A small HTTP service** the Next.js app can call:
   - `GET /config`: the same fields as `/chain/config` today (network, chainId, addresses, poolId, start, dayLength, tick0, the path, the bettors' names), for the chosen network;
   - `GET /status`: the keeper's state (current day, last settle, last tx, healthy or not);
   - `POST /faucet {address}`: mints test USDC to a visitor (rate-limited per address and per IP), so a judge with a fresh wallet can bet.
   - CORS open to the web app's origin only.
3. **Keep the local demo** (`npm run demo` and `npm run week`) working exactly as today; the frontend session uses it while the testnet is not up.
4. **A `backend/README.md`**: how to run locally, how to run against Unichain Sepolia, which env vars.

## Don't change without a line in docs/briefs/CHANGES.md

- The JSON shape of `/chain/config` (and of `/config`).
- The bettor names (team, kai.eth, mira, degenjoe, lena.base, tomo, nadia.eth, you).
- The paths in `design/raw-paths.json` (owned by the frontend; read only).

## Done means

- The keeper runs a full week on Unichain Sepolia with settled days and visible crowd bets, and `/config`, `/status`, `/faucet` answer.
- `npm run demo` still works locally.
- A line in `docs/briefs/CHANGES.md` with the service URL (or how to start it), and anything the page must change.
