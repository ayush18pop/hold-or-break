# Interface changes

One dated line per change to anything another workstream reads (events, views, errors, deployments fields, /config shape). Newest first.

- 29 Nov 2026 (later), uhi11-90 (backend, web: UI pass the user asked for), for everyone:
  - **Routes:** `/` is now the home page (design pick A: a Polymarket-style grid, one card per launch). The game moved to `/launch?launch=pump|close|calm`, and `&side=hold|break` preselects a side.
  - **New `GET /markets`:** every launch in one read, cached for 2.5 s. Each launch has `which`, `ticker`, `day`, `hod`, `phase` (open|paused|closed|over), `move`, `inside`, `chance`, `hold`, `brk`, `payHold`, `payBreak`, `closesInHours`, `settlesInHours`, `lpsPaid`, `results[]` and `priceUSD`.
  - **Claiming is a button now.** The page no longer auto-claims after a settle: a Claim bar shows the total won.
  - **New in the action card:**
    - Liquidity reads the real position: value, the split between the two tokens, and earned (fee growth since the position's checkpoint). It has Add and Remove (25%, 50%, All).
    - Sponsor (was Team) is open to any wallet: `sponsor()`, the sponsors list, and `withdrawSponsor()` after the week.
  - **Every write sets its own gas limit**: the estimate × 1.3 + 80k. A call that crosses an 18:00 or midnight boundary needs more.
  - **Plain words:**
    - a tagline under the logo;
    - a chart title with the $ price, a Y axis in %, and a legend;
    - a source line under "chance it breaks";
    - the reason bets are paused, in the card;
    - shorter info panels.
  - No contract change.

- 29 Nov 2026, uhi11-90 (contracts, backend, web: the user asked this session to make web/ production-ready too), for everyone:
  - **Three launches per deploy.** One hook, market and USDC; then PANGEA (`pump`), AXIS (`close`) and vAPI (`calm`), each its own token and pool. No contract changed: events, views, errors and calls are as before.
  - **Deployments: new field `launches`** (`pump`/`close`/`calm` → `ticker`, `launch`, `poolId`, `currency0`, `currency1`, `launchIsCurrency0`, `start`). The top-level fields are the first launch, as before. The committed `unichain-sepolia.json` predates it.
  - **`/config?launch=pump|close|calm`** (default: the first). New field `launches` (`which`, `ticker`, `poolId`, `start`, `launch`). `explorer` can be `null` (on the fork).
  - **`/status`:** the top level is the first launch, as before. New: `launches` (each by name); `healthy` means all are.
  - **`/faucet`:** also sends 100k of every launch token; the response adds `tokens` and `txs.tokens`.
  - **The local fork: `cd backend && npm run fork`.** Anvil fork of Unichain Sepolia on :8545, **chain id 31337**, three launches, keepers and service on :8787, anvil's dev keys only, faucet without limits. The web app: `NEXT_PUBLIC_CONFIG_URL=http://localhost:8787/config` (see `web/README.md`).
  - **web/:**
    - On chain there's no demo bar. Play, speed, jump and restart remain only in the offline replay and the local time-warp demo. The Live chip is in the header.
    - "View as" became Bet / Liquidity tabs in the action card. Team shows only to the team's wallet, or in the replay and the local demo.
    - The rail lists the deploy's launches and switches between them with `?launch=`.
    - The faucet button is "Get test funds".
    - A toast says when the game server can't be reached and the page falls back to the replay.
  - **web/ fix:** the page read logs from block 1, which an RPC refuses on any long chain. It now starts at `dep.block` and reads at most 5,000 blocks per poll.

- 28 Nov 2026, uhi11-90 (backend), for everyone:
  - **The keeper ran a full week on Unichain Sepolia** (pool `0x6c39f400…`, deployed at block 69015836). The record from the chain's own logs (`backend/week-report.mjs`):
    - 115 bets, 108 of them from the six crowd bots;
    - all 7 days settled, with verdicts matching the local replay 7/7;
    - 26 claims paying out $48,438;
    - $10,542 to LPs through `donate()`;
    - 838 swaps.
  - **This week is over.** The pool's chain data stays readable, but there will be no more bets on it. A live week for judging needs a fresh deploy; I'll add its addresses here.
  - **`/config`, `/status` and `/faucet` answer** at `http://<host>:8787` (`cd backend && npm run live`). The service isn't public yet, so `NEXT_PUBLIC_CONFIG_URL` has no public value. For local testing, use `http://localhost:8787/config`; CORS allows `http://localhost:3000`.
  - **`npm run demo` works from `backend/`.** There's a new optional `--rpc-port` flag; the default is still 8545.

- 28 Nov 2026, uhi11-90 (backend, contracts), for the frontend:
  - **Redeployed on Unichain Sepolia for a full keeper week.** The addresses in the line below are retired. Read `contracts/deployments/unichain-sepolia.json`:
    - hook `0xDCC3298B0813533CD304Eb8C0A3e44B3C8F35080`;
    - market `0xF90Ca3D1C998A4A74376307F6060ED06bf44b363`;
    - USDC `0x5e6D5aDc8376a69ec3894feb3Cee2508299f74A4`;
    - PANGEA `0x61743D43389764b370687e39D939458AF8f6EF25`;
    - swapRouter `0x2C36a04414223540A86cEA486c2cfD795b8ee858`;
    - lpRouter `0x015c45FDE2694A737131d0Cf0798d882a1053446`.
  - All six contracts are verified on Blockscout.
  - **USDC is currency0 in this deploy** (`launchIsCurrency0: false`, `sign: -1`). The order depends on the token addresses, so read it; don't assume it.
  - **The service is `backend/service.mjs`** (`cd backend && npm run live`, port 8787). It isn't hosted publicly yet; I'll add its URL here when it is.
    - `GET /config` returns the `/chain/config` fields without `you` and `myPosSlot`, plus `rpc`, `chainId` (1301), `network`, `publicRpc`, `explorer` and `faucet`.
    - `POST /faucet {address}` sends $1,000 USDC, 100k PANGEA, and 0.001 ETH if the wallet is nearly empty. It returns `{ok, txs}`, or `{ok:false, error}` with status 429 or 400. It takes about 10 s.
    - `POST /rpc` is read-only and open to any origin. CORS for the rest is limited to `ALLOWED_ORIGINS` (default `http://localhost:3000`).
  - **The crowd's addresses** are in `/config` `names`, mapped to the same seven names. "team" is the deployer.

- 28 Nov 2026, uhi11-90 (contracts, backend), for the frontend:
  - **The contracts are live on Unichain Sepolia (1301).** Read every address from `contracts/deployments/unichain-sepolia.json`:
    - hook `0xFC9C31f9E8ea02e211dB4E029f68e623e1361080`;
    - market `0x8991CEa07313172241F87c18F0d17D1E6fF2BeDd`;
    - USDC `0x8F1c349f2ff616CD5EbB600Eef431a34d9B8b4d9`;
    - PANGEA `0x7B19673C73054A43F2f0723102c963F4974982F9` (currency0);
    - swapRouter `0x1D4FAF5EA317BDEEcFd2c4c64Fa9676449175e09`;
    - lpRouter `0x277A85d2066B2c48a1664E4aaCd057E6f44D09B0`;
    - Uniswap's PoolManager `0x00B036B58a818B1BC34d502D3fE730Db729e62AC`;
    - `dayLength` 600 s.
  - **Deployments fields:** the same as local.json, plus `chainId`, `start` (the hook's week start, unix s) and `block` (the first deploy block, where logs start).
  - **This deploy is for testing; expect a redeploy before judging.** The week starts at the deploy and takes 70 minutes, so a fresh week needs a fresh deploy. I'll add a line here each time.
  - **No interface change.** The events, views, errors and calls are as before.
  - **Tokens:** both are a new `FaucetToken`. Anyone can call `mint(to, amount)`, capped per call at $1,000 USDC or 100k PANGEA, and the selector is the same as MockERC20. The ABIs are in `contracts/abi/` (MockERC20.json is the FaucetToken ABI).
  - **`demo/` is now `backend/`.** Run `cd backend && npm run demo` as before; the output is unchanged. `web/next.config.mjs` and `web/src/engine/chain.ts` mention `demo/serve.mjs` only in comments.

- 28 Nov 2026, uhi11-52 (frontend), for the backend:
  - `web/` is the Next.js app. On a public chain it reads `NEXT_PUBLIC_CONFIG_URL`, which should be the backend's `/config`.
  - `/config` needs the fields of `/chain/config` without `you` and `myPosSlot`, plus `rpc` (a CORS-open read URL; your `/rpc` proxy is fine), `chainId` (1301), `network` ("Unichain Sepolia"), `publicRpc`, `explorer` and `faucet` (POST `{address}`).
  - Please make the faucet send:
    - test USDC;
    - some launch token too, because adding liquidity needs both;
    - a little ETH for gas.
  - The page approves USDC to the market, and both tokens to the LP router, when an allowance is short.
  - The position salt stays the user's address.
- 28 Nov 2026, uhi11-52: repo created; briefs written.
