<p align="center">
  <img src="docs/img/logo.png" width="128" alt="Hold or Break logo: a coin mid-flip, green face, orange edge">
</p>

<h1 align="center">Hold or Break</h1>

<p align="center">A daily prediction market on a token's launch week, run by a Uniswap v4 hook. The losing side pays the LPs.</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Uniswap-v4%20hook-ff007a.svg" alt="Uniswap v4 hook">
  <img src="https://img.shields.io/badge/Unichain-Sepolia-f50db4.svg" alt="Unichain Sepolia">
</p>

Every day of a new token's first week, people bet whether its price stays inside the LPs' break-even band (**Hold**) or leaves it (**Break**). The hook sets the band from the pool's own fees and settles each day on the pool's own time-weighted price, so there is no oracle. The losing side pays 70% to the winners and 30% to the pool's LPs through `donate()`.

![The AXIS launch on day 1: the chance it breaks, today's band on the price chart, and the bet slip](docs/img/launch.png)

<sub>AXIS on day 1, live on the local fork of Unichain Sepolia.</sub>

## How a round works

Each pool runs one week of 7 daily rounds. The clock starts when the pool is initialised. A day is `dayLength` seconds: 24 h live, 600 s on the testnet and local fork, so a week plays in 70 minutes. "18:00" means 75% of the way through the day.

1. **Midnight: a new band.** The hook reads the pool's fee-growth counters and works out yesterday's fee yield `f` for a full-range LP. The band is the price range where that LP still keeps up with holding: `IL(r) + f >= 0`. It is symmetric in ticks around the open, `[openTick - halfWidth, openTick + halfWidth]`. Day 1 uses `f = 2%`; every day is clamped to 0.5% to 20%. Math in [`BandMath.sol`](contracts/src/BandMath.sol).
2. **Until 18:00: bets.** Anyone bets Hold or Break in USDC. Bets pause while the spot price is outside the band, because a Break bet there is close to free money. Break stakes are capped at $10k a day, so pushing the price costs more than it can win.
3. **18:00 to 24:00: the average decides.** The hook keeps a running `tick × seconds` sum and records it at 18:00 and 24:00. The day's result is the time-weighted average tick over those 6 hours. Average inside the band: Hold wins. Outside: Break wins.
4. **Settle.** Anyone can call `settle(poolId, day)` once the day has ended; the keeper does it on time. The losing side is split 70% to the winners, pro rata, and 30% to the LPs via `poolManager.donate()` inside an unlock callback. Every in-range LP is paid with no LP tracking. If nobody bet on the winning side, the losers get their 70% back and LPs still get 30%. Winners call `claim`.
5. **Sponsors.** A sponsor, usually the token team, funds Hold for the rest of the week with `sponsor(poolId, perDay)`. Its daily stake goes on Hold at each day's open, so the calm side always has money. Up to 4 sponsors per pool; unspent funds come back with `withdrawSponsor` after the week. The deploy script sponsors $5k a day for the team.
6. **Day 7 ends the week.** After 7 rounds the market stops taking bets. A new week needs a new pool.

## Architecture

```mermaid
flowchart LR
  subgraph chain["Unichain Sepolia, or a local anvil fork"]
    PM["Uniswap v4 PoolManager"]
    Hook["HoldOrBreakHook<br/>clock, band, TWAP"]
    Market["HoldOrBreakMarket<br/>bets, sponsors, settle, claim"]
    Tokens["FaucetToken<br/>USDC + launch tokens"]
    PM -- "afterInitialize, beforeSwap" --> Hook
    Market -- "checkpoint, isInside, result" --> Hook
    Market -- "donate() 30% to LPs" --> PM
  end
  subgraph backend["backend/ (Node, viem)"]
    Keeper["keeper.mjs<br/>settle, price path, crowd bots"]
    Service["service.mjs :8787<br/>/config /markets /status /faucet /rpc"]
  end
  Web["web/ (Next.js)<br/>/ and /launch"]
  Wallet["User wallet"]
  Keeper -- "settle, swaps, bets" --> Market
  Keeper -- "swaps via PoolSwapTest" --> PM
  Service -- "reads, faucet transfers" --> chain
  Web -- "config, markets, reads via /rpc" --> Service
  Wallet -- "bet, claim, add/remove liquidity, sponsor" --> Market
  Web --> Wallet
```

- **Contracts** ([`contracts/`](contracts)): the hook, the market, `BandMath`, and `FaucetToken` (a testnet ERC-20 with a capped public `mint`).
- **Keeper** ([`backend/keeper.mjs`](backend/keeper.mjs)): settles each day as it ends, replays one of three real launch price paths (`pump`, `close`, `calm`) through swaps, tops up fees, places bets from six named crowd bots until 18:00, and claims for everyone after the week.
- **Service** ([`backend/service.mjs`](backend/service.mjs)): runs the keepers and an HTTP API for the page: config per launch, all markets in one read, keeper status, a faucet and a read-only RPC proxy.
- **Web** ([`web/`](web)): Next.js 15, React 19, no UI library. Reads the chain over raw JSON-RPC; the wallet signs every write.

## Hook permissions

The hook address is mined with CREATE2 for exactly two flags (`AFTER_INITIALIZE_FLAG | BEFORE_SWAP_FLAG`). Every other callback reverts.

| Callback | What it does | Why it has to be a hook |
|---|---|---|
| `afterInitialize` | Starts the pool's clock, records day 1's open tick and price, and sets day 1's band from the 2% default. | The week, and the TWAP, must start at the exact moment the pool exists. Only the pool's creation can mark that. |
| `beforeSwap` | Checkpoints: adds `tick × elapsed` to the running sum, records any 18:00 / 24:00 boundary crossed since the last checkpoint, and opens new days (open tick plus fee counters, so the band uses yesterday's fee yield). Also stores the tick at the start of the block. | The tick only changes on swaps. Checkpointing right before every swap keeps the time-weighted sum exact. The start-of-block tick makes `isInside` ignore same-block pushes, so nobody can swap into the band, bet Break and swap out in one block. |

`checkpoint(key)` and `checkpointId(id)` are public too, so the market can roll days over on a bet or a settle even when nobody swaps. The hook never changes swap amounts or fees: `beforeSwap` returns a zero delta and no fee override.

## Screenshots

| Home: one card per launch | Phone, 390 px |
|---|---|
| ![Home grid with three live launches on the local fork](docs/img/home.png) | <img src="docs/img/phone.png" width="260" alt="AXIS launch page on a phone"> |

| Liquidity tab | Sponsor tab |
|---|---|
| <img src="docs/img/liquidity.png" width="360" alt="Add liquidity: earnings from bets and swap fees"> | <img src="docs/img/sponsor.png" width="360" alt="Sponsor Hold: the team puts $5,000 a day on Hold"> |

| Home | New pool |
|---|---|
| ![Markets, with the recorded week drawn once](docs/img/home-land.png) | ![Initialize a pool: test USDC on one side, the new token on the other](docs/img/new-coin.png) |

<sub>The first four shots are the local fork on day 1: AXIS is open for bets; PANGEA and vAPI have left their bands. Home and New pool below are the running app. Initializing a pool does not change the contracts: the wallet deploys a faucet token, opens a Uniswap v4 pool with the existing hook, and deposits test USDC plus the new token.</sub>

## Repo layout

```
contracts/   Foundry: HoldOrBreakHook, HoldOrBreakMarket, BandMath, FaucetToken; tests; deploy scripts; abi/ and deployments/
backend/     keeper.mjs, service.mjs, fork.sh (local fork), serve.mjs + driver.mjs (time-warp demo), week-report.mjs
web/         Next.js app: / (markets), /sim (the same view on a recorded week), /new (initialize a pool), /launch?launch=pump|close|calm or ?pool=
design/      prototype, design notes, and launch-paths.json (the three real launch weeks the keeper replays)
backtest/    Python backtests over real Base launches
docs/        briefs/ (workstream briefs and CHANGES.md, the interface log), images, older PRD and descriptions
PRD.md       product requirements (v6): the rules in full
```

## Quickstart

The whole product on your machine: an anvil fork of Unichain Sepolia, so the pools run on Uniswap's real v4 PoolManager.

### Setup

**Needs:** [Foundry](https://book.getfoundry.sh) (`anvil`, `forge`, `cast`), Node 20+, `jq`.

```sh
git clone --recurse-submodules https://github.com/ayush18pop/hold-or-break.git
cd hold-or-break/backend
npm install
npm run fork          # chain, contracts, keepers and service
```

`npm run fork` runs [`backend/fork.sh`](backend/fork.sh): anvil on `:8545` (chain id 31337, 0.25 s blocks), a fresh deploy of three launches (PANGEA `pump`, AXIS `close`, vAPI `calm`), and the keepers plus the service on `:8787`. It signs only with anvil's public dev accounts. The upstream RPC is `UNICHAIN_SEPOLIA_RPC` from `contracts/.env` if set, otherwise the public `https://sepolia.unichain.org`. The week starts at the deploy and lasts 70 minutes; rerun it for a fresh week.

### Web app

In a second terminal:

```sh
cd web && npm install
echo NEXT_PUBLIC_CONFIG_URL=http://localhost:8787/config > .env.local
npm run build && npm start        # or: npm run dev
```

Open http://localhost:3000. In your wallet, add a network with RPC `http://127.0.0.1:8545` and chain id `31337`, connect, then press **Get test funds** for $1,000 test USDC, every launch token and 1 ETH.

Without a chain, `http://localhost:3000/launch?offline` replays the three real launch weeks in the browser. Other modes (the time-warp demo, live Unichain Sepolia) are in [`backend/README.md`](backend/README.md) and [`web/README.md`](web/README.md).

## Tests

```sh
cd contracts
forge test
```

47 tests: the hook and market suites run twice, at a 24 h day and at the testnet's 600 s day, plus `BandMath` and the faucet token. Libraries are submodules pinned to forge-std `620536f`, v4-core `e50237c` and v4-periphery `363226d`.

`cd backend && npm run week` replays a whole week against a local anvil deploy and checks that the money adds up.

## Deployments

Live on Unichain Sepolia (chain id 1301), deployed 30 Nov 2026 at block 69176750. Days are 600 s, so each launch's week runs 70 minutes.

| Contract | Address |
|---|---|
| PoolManager (Uniswap's) | [`0x00B036B58a818B1BC34d502D3fE730Db729e62AC`](https://unichain-sepolia.blockscout.com/address/0x00B036B58a818B1BC34d502D3fE730Db729e62AC) |
| HoldOrBreakHook | [`0x2E6ff604732ed2bd6135A9289fABB2969CaB5080`](https://unichain-sepolia.blockscout.com/address/0x2E6ff604732ed2bd6135A9289fABB2969CaB5080) |
| HoldOrBreakMarket | [`0x9E869F4c657D243cDDcbA135113d7C80ECd489CC`](https://unichain-sepolia.blockscout.com/address/0x9E869F4c657D243cDDcbA135113d7C80ECd489CC) |
| USDC (FaucetToken, test) | [`0xc771A321D3D79b6ADF3a23574A66b6F28c7FF789`](https://unichain-sepolia.blockscout.com/address/0xc771A321D3D79b6ADF3a23574A66b6F28c7FF789) |
| PANGEA (`pump`, FaucetToken) | [`0xb913a049A1b827898b653E4645af8BbbaEd3d6D2`](https://unichain-sepolia.blockscout.com/address/0xb913a049A1b827898b653E4645af8BbbaEd3d6D2) |
| AXIS (`close`, FaucetToken) | [`0xa3aC746ca092F3e987D78B29c117B07A0433A45a`](https://unichain-sepolia.blockscout.com/address/0xa3aC746ca092F3e987D78B29c117B07A0433A45a) |
| vAPI (`calm`, FaucetToken) | [`0x26f743151097f2936e740B41E9e257Bdc3A093a6`](https://unichain-sepolia.blockscout.com/address/0x26f743151097f2936e740B41E9e257Bdc3A093a6) |
| PoolSwapTest | [`0xc50a97184AAe40cD1CaA03f0c98a7108604b0Bb4`](https://unichain-sepolia.blockscout.com/address/0xc50a97184AAe40cD1CaA03f0c98a7108604b0Bb4) |
| PoolModifyLiquidityTest | [`0xc9E117c180Eac4E92c10e1c90A08e714dffCDd9E`](https://unichain-sepolia.blockscout.com/address/0xc9E117c180Eac4E92c10e1c90A08e714dffCDd9E) |

| Pool | Pool id |
|---|---|
| PANGEA / USDC | `0x616cb62c10fe0aa340fcdb49b26e71b30faccf08c77f24807e4e12a3c80ea4d2` |
| AXIS / USDC | `0x933cc2ad2e4796d9e3290d956fb207e340b88c1548381041cd5cc35dd9fa0654` |
| vAPI / USDC | `0xe36eeabc7f8c2bc224462f44b6b40b1fb8ac153c5a1ae7e3bdfe685ec1f5651a` |

The deploy script writes every address and pool id to [`contracts/deployments/unichain-sepolia.json`](contracts/deployments/unichain-sepolia.json). Explorer: https://unichain-sepolia.blockscout.com. How to deploy and verify: [`contracts/README.md`](contracts/README.md).

An earlier testnet deploy ran one full keeper week on 28 Nov 2026: 115 bets, all 7 days settled (matching the local replay 7 of 7), 26 claims paying $48,438, and $10,542 to LPs through `donate()`.

## Limits

- Testnet prototype. The contracts are not audited.
- A determined trader can still push the price and hold it for 6 hours. The Break cap, the 6-hour average and swap fees make that expensive, not impossible.
- The LP donation lands in one step at settlement, so just-in-time liquidity could capture part of it.
- Payouts are pool-style: the multiplier shown before 18:00 moves as bets come in.

More in [`PRD.md`](PRD.md), section 6.6.

## Hackathon and credits

Built for the **UHI11 Hookathon** (Uniswap Hook Incubator), general track, Nov to Dec 2026.

- [Uniswap v4](https://github.com/Uniswap/v4-core): v4-core, v4-periphery (`HookMiner`, test routers).
- [Unichain](https://unichain.org) Sepolia for the testnet.
- [Foundry](https://github.com/foundry-rs/foundry), [viem](https://viem.sh), [Next.js](https://nextjs.org), [OpenZeppelin](https://github.com/OpenZeppelin/openzeppelin-contracts) and [solmate](https://github.com/transmissions11/solmate).

## License

[MIT](LICENSE)
