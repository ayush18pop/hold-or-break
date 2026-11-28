# Interface changes

One dated line per change to anything another workstream reads (events, views, errors, deployments fields, /config shape). Newest first.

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
