# Hold or Break: the web app

Next.js 15, React 19, no UI library. The engine (`src/engine/model.ts`) is the prototype's model ported to TypeScript; `src/engine/chain.ts` reads the contracts over raw JSON-RPC.

## Run it

**The local chain** (the demo):

```
cd demo && npm install && node serve.mjs pump --at 30   # anvil + contracts + replay on :5173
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

## Checks (28 Nov)

- **Local chain, a full week through the page:** bet, LP add, a second bet, auto-claim. Final balance $758, LPs $10.6k, the reload is intact, 0 errors. The prototype gives the same numbers.
- **Wallet path, with a stub wallet on anvil:** read-only, then connect, then the faucet ($0 → $1,000), then approve and bet ($950). 0 errors.
- **Offline:** 6 cases × 2 widths, 0 px overflow at 390 px, 0 errors.
