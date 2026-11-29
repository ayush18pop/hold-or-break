# Hold or Break: the web app

Next.js 15, React 19, no UI library. The engine (`src/engine/model.ts`) is the prototype's model ported to TypeScript; `src/engine/chain.ts` reads the contracts over raw JSON-RPC.

## Run it

**The whole product, locally** (a fork of Unichain Sepolia, a real wallet):

```
cd backend && npm install && npm run fork                                    # chain :8545, three launches, keepers, service :8787
cd web && npm install
echo NEXT_PUBLIC_CONFIG_URL=http://localhost:8787/config > .env.local
npm run build && npm start                                                   # http://localhost:3000
```

In the wallet (MetaMask, Rabby), add a network: RPC `http://127.0.0.1:8545`, chain id `31337`. The page asks to switch to it when you connect. Then **Get test funds** sends $1,000 test USDC, every launch token and 1 ETH. The rail at the top switches launches (`?launch=pump|close|calm`).

**The local time-warp demo** (play, pause, 3×):

```
cd backend && npm install && node serve.mjs pump --at 30   # anvil + contracts + replay on :5173
cd web && npm install && npm run dev                     # http://localhost:3000
```

`next.config.mjs` proxies `/rpc` and `/chain/*` to the demo server (`DEMO_URL`, default `http://127.0.0.1:5173`). "You" is an unlocked anvil account, so there is no wallet prompt.

**Offline:** open `http://localhost:3000/?offline`. The three real launch weeks replay in the browser. Useful flags: `?case=awake|paused|final|wild|over|sheet`, `?pause`, `?quiet`, `?sc=pump|close|calm`.

**A public chain** (Unichain Sepolia): set `NEXT_PUBLIC_CONFIG_URL` to the backend's `/config` (see `docs/briefs/backend.md` and `.env.example`). The page is read-only until a wallet connects. After that, the wallet signs bets, liquidity, approvals and claims.

## What `/config` must return

The same fields as the demo's `/chain/config`, without `you` and `myPosSlot`, plus:

- `rpc`: a JSON-RPC URL the browser can read from (CORS open);
- `chainId`, `network`, `publicRpc` and `explorer`, for the wallet;
- `faucet`: a URL that takes POST `{address}` and sends test USDC.
- optional `launches`: every launch on the deploy (`which`, `ticker`, `poolId`, `start`), for the rail. The page asks for one with `?launch=`.

## Pages

- `/`: the home page. One card per live launch (from the backend's `/markets`), with filter chips. Without `NEXT_PUBLIC_CONFIG_URL` it goes straight to `/launch`.
- `/launch?launch=pump|close|calm[&side=hold|break]`: one launch, with Bet, Liquidity (add and remove) and Sponsor tabs, and a Claim bar when you have winnings.

## Checks (29 Nov, later, the fork, a real browser)

- **Claim:** bet $20 on each side of AXIS. Day 3 held, the bar showed "$23 to claim", and Claim took the balance from $960 to $983.
- **Liquidity:**
  - add $1,000: a position of $1,004, made of $502 + 51k AXIS;
  - remove 50%: the wallet went from $500 to $751.
- **Sponsor:** $50 a day, and the list shows "You" next to the team.
- **Home:**
  - 3 cards from `/markets`;
  - Hold opens `/launch?launch=calm&side=hold` with Hold picked;
  - a card opens its launch, and the logo goes home.
- **Phone and laptop:** 0 px overflow at 390 and 1440 px, and 0 console errors on every walk.

## Checks (29 Nov, the local fork, production build, a real browser with a stub wallet)

- **A fresh visitor (no ETH, no tokens), end to end:** read-only, connect, Get test funds ($0 → $1,000 and 1 ETH), bet $50 on Hold ($950), add $500 of liquidity ("Your liquidity $500", $700), switch launch through the rail. Day 1 settled (AXIS held) and the page claimed the $57.97 win by itself ($758). 0 console errors.
- **Both token orders:** PANGEA has USDC as currency0; AXIS and vAPI have the launch token as currency0. Bets and liquidity work on both.
- **Phone, 390 px:** 0 px overflow, no demo controls.

## Checks (28 Nov)

- **Local chain, a full week through the page:** bet, LP add, a second bet, auto-claim. Final balance $758, LPs $10.6k, the reload is intact, 0 errors. The prototype gives the same numbers.
- **Wallet path, with a stub wallet on anvil:** read-only, then connect, then the faucet ($0 → $1,000), then approve and bet ($950). 0 errors.
- **Offline:** 6 cases × 2 widths, 0 px overflow at 390 px, 0 errors.
