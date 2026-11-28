# Hold or Break: product requirements (v6)

*UHI11 Hookathon, general track. v6 approved 28 Nov 2026. Deadline 3 Dec 2026, so 5 build days (29 Nov – 3 Dec). The v5 PRD is in `docs/PRD-v5.md`.*

## 1. The idea in one line

A daily prediction market on every new token's launch week. Each day, bet whether the price stays inside the LPs' break-even band (Hold) or leaves it (Break). The losing side pays the winners and the pool's LPs.

## 2. The full idea, step by step

1. A new token launches on Uniswap v4 with our hook.
2. Every midnight, the hook sets today's band: how far the price can move before LPs fall behind just holding. The band comes from the pool's own fees yesterday.
3. Anyone bets Hold or Break until 18:00. Bets pause while the price is outside the band.
4. The token team puts $5k on Hold every day. A calm launch is what it wants.
5. The average price from 18:00 to 24:00 decides the day, so a single push can't.
6. The losing side pays 70% to the winners and 30% to the pool's LPs. The hook pays LPs with `donate()`.
7. Seven days, seven rounds. Each day is a new bet, so the week never goes dead.
8. Traders get a Read: how often days like this one broke, and why. They also see each payout next to its fair price.
9. The proof comes from 36 real Base launches (252 days). 18% of days broke. Break bets placed inside the band won 8%, and outside it 90%, which is why bets pause outside.

## 3. The problem

- New tokens need LPs on day one. Launch pools hurt LPs most: the pool sells their tokens all the way up and buys more all the way down.
- Traders already bet on launches all day. None of that money reaches LPs.
- Teams pay LPs with free-token rewards that get dumped, whether LPs did well or not.
- A launch week has no market for "will this coin go wild today?" A day-old token has no perps and no options, and nobody can short it.

## 4. Who uses it

| Who | What they want | What they do |
|---|---|---|
| **Trader** | A daily bet on "is this coin awake?" with a clear way to read it | Reads the day, then bets Hold or Break |
| **Token team** | Calm, deep liquidity and a live market on its token | Sponsors $5k of Hold a day |
| **LP** | Fees plus something on wild days | Provides full-range liquidity and gets 30% of every losing side |
| **Holder** | Cover against a crash | Small Break bet (Break also wins on a dump) |
| **Judge (demo)** | To see it work | Watches a real launch replayed, bets from a phone if time allows |

## 5. What success looks like at the hookathon

- The demo runs end to end on a local chain: a real launch replays, bets arrive, a day breaks, settlement happens, and LPs get paid by `donate()`.
- A judge can say what it is in 10 seconds: "a daily Hold-or-Break market on each launch, where the loser pays LPs."
- The hook visibly does work a plain contract can't: the band from the pool's own fees, settlement on the pool's own average price, and LP payouts through the pool.
- Two proof numbers on screen: 18% of days broke, and bets outside the band won 90% (why bets pause). The caveats are said out loud.
- The contracts are tested.

## 6. How it works in detail

### 6.1 The clock
- **The day:** day 0 starts at pool initialisation. A day is `dayLength` long (24 h live, a few minutes in the demo). There are 7 days.
- **Bets close** at 75% of the day (18:00).
- **Settlement:** the average is measured over the final 25% (18:00–24:00).

### 6.2 The band (one per day)
- **Fee yield:** at each day's open, the hook reads the pool's fee-growth counters. Yesterday's fee yield for a full-range LP is `f = (Δfg0·√P + Δfg1/√P) / 2`, in the pool's own units.
  - Day 0 uses 2%.
  - Every day uses a floor of 0.5% and a cap of 20%.
- **Band edges:** `x = (1 ± √(1 − (1−f)²)) / (1−f)` and `r = x²` (Appendix A).
  - The hook turns `x` into a tick offset with `TickMath.getTickAtSqrtPrice(x · 2⁹⁶)`.
  - The band is symmetric in ticks, so the pool's token order doesn't matter.
  - Today's band = `[openTick − Δ, openTick + Δ]`.
- **Donations count:** they move the fee counters too, so bet payouts count as LP income. That's intended: the band is about all LP income.

### 6.3 The average price
- **Accumulator:** before every swap (`beforeSwap`) and on any `checkpoint()` call, the hook adds `tick × time` to a running sum. The tick only changes on swaps, so the sum is exact.
- **Boundaries:** when a checkpoint crosses a day's open, 18:00 or 24:00, it stores the sum at that exact moment (`last + tick × (boundary − tLast)`). It also stores the open tick and the fee counters.
- **Average** = `(sum24 − sum18) / window`, as a tick. A geometric average price, like Uniswap's own oracle.

### 6.4 Betting rules
| Rule | Why |
|---|---|
| Bets only before 18:00 | The final 6 hours decide the day |
| Bets only while the spot tick is inside today's band | Outside, Break wins 90%: easy money |
| Break stakes capped per day (default $10k) | Keeps a push more expensive than the prize |
| The team's sponsor stake goes on Hold automatically at each day's open | The calm side always has money |

### 6.5 Who gets paid
- **The day holds** (average inside the band): Hold bettors get their stake back plus 70% of the Break pot, split by stake. 30% of the Break pot goes to LPs.
- **The day breaks:** the same split the other way. Break bettors get their stake back plus 70% of the Hold pot. 30% of the Hold pot goes to LPs.
- **Nobody on the winning side:** the losing side gets 70% back and LPs get 30%.
- **LPs are paid** by `poolManager.donate()` in the betting token, so every in-range LP gets paid pro rata, with no LP tracking.
- **Payouts are pool-style:** everyone on the winning side gets the final multiplier, so a payout shown before 18:00 is "at today's pots". The UI says so.

### 6.6 Known weak points (stated openly)
| Risk | Status |
|---|---|
| Someone pushes the price to win Break | Harder, not impossible: they must hold it for 6 hours, Break is capped, and every push pays swap fees. A dynamic fee on pushes is "if time" |
| Just-in-time liquidity grabs the LP donation | Settlement donates in one step. Fix if time: stream the donation over the next day from `beforeSwap` |
| Most days are calm (about 6 in 10 start calm and almost never break) | The Read ranks launches by Break %, so traders land on awake ones |
| Payouts move until 18:00 | Said in the UI. Fixed odds would be a v2 change |
| The backtest only has launches that still trade today | Stated next to every number |

## 7. Contracts

| Contract | Job |
|---|---|
| `HoldOrBreakHook` | v4 hook. `afterInitialize`: starts the clock, open tick and fee counters. `beforeSwap`: checkpoint (the average-price sum, day opens, band). `checkpoint(poolId)` is public so the market can roll days without a swap. Views: `dayOf`, `band(poolId, day)`, `avgTick(poolId, day)`, `isInside(poolId)`. |
| `HoldOrBreakMarket` | Bets in the betting token per pool per day, sponsor stakes, the Break cap, `settle(poolId, day)` (reads the hook, splits the pots, donates 30% to the pool) and `claim`. |
| `BandMath` (library) | Fee yield to band tick offset; impermanent-loss helper for tests. |

**Hook permissions:** `afterInitialize` and `beforeSwap`. The address is mined for these bits.

**Simplifications for the hackathon:**
- The pool must pair the launch token with the betting token (USDC), so the donation can be paid into the pool.
- Full-range LPs are the target. Concentrated LPs in range also receive donations; that's fine.
- 7 days per launch. `dayLength` is set per pool.

## 8. Frontend

**The app is `web/` (Next.js, built 28 Nov).** It runs the same engine as the prototype, ported to TypeScript, and has three modes:
- the offline replay of three real weeks (`?offline`, or when no chain answers);
- the local chain through `backend/serve.mjs` (the default in `npm run dev`);
- a public chain (Unichain Sepolia), when `NEXT_PUBLIC_CONFIG_URL` points at the backend's `/config`. There the visitor's wallet signs, approvals are sent when an allowance is short, and a faucet button appears at $0.

How to run it is in `web/README.md`. The prototype in `design/prototype-v6.*` stays the design source.

After the simple pass (28 Nov, `design/DESIGN-v6-simple.md`), the page is a match centre:
- one number ("63% chance it breaks"), with its evidence behind (i);
- a live betting chart: the price runs between two dashed Break lines, with hatched Break zones, a TradingView price tag, "N% to Break", the Bets close flag and a Decides window;
- a visible How it works (3 steps);
- the 7-day strip;
- a live feed;
- one action home (a slip on laptop, a pinned bar and sheet on phone);
- views for Trader, LP and Team;
- the launch rail ranked by Break %.

**Chain mode (built 28 Nov).** Served by `backend/serve.mjs`, the same page reads the real contracts on a local chain. It uses raw JSON-RPC with no library, so it works offline at the venue.
- price from the PoolManager's `Swap` logs;
- band and open from `hook.getDay`;
- the live average after 18:00 from the hook's own clock;
- pots and the feed from the market's `Bet` logs;
- results from `Settled`.

Bets, liquidity adds and claims are real transactions from anvil account 7, which is unlocked, so there is no wallet prompt. Play, pause and speed drive the chain. Opened as a file, or with `?offline`, it is the self-contained replay.

The design notes are in `design/DESIGN-v6.md`, `DESIGN-v6-read.md`, `DESIGN-v6-chain.md` and `AUDIT-v6.md`.

## 9. Demo setup

- **One command:** `cd backend && npm install && node serve.mjs pump --at 30`, then open http://127.0.0.1:5173.
  - It starts anvil, deploys (`contracts/script/DeployDemo.s.sol`: PoolManager, PANGEA/USDC pool at $0.01 with $400k full range, hook, market, team sponsoring 7 × $5k Hold), and fast-forwards to day 2 06:00.
  - The paths are `pump` (PANGEA), `close` (AXIS) and `calm` (vAPI).
- **Replay engine** (`backend/driver.mjs`):
  - Price: every 15 minutes of the week it moves the pool to the real path's price for that quarter-hour. Each step holds the midpoint price, so the hook's time-weighted average matches the real path.
  - Fees: each hour it trades enough volume to earn that hour's real fee yield. The LP donation is not counted, so it adds on top.
  - Bettors: six scripted bettors read the day with the same Read table and bet on value.
- **Settlement checks:** `node replay.mjs pump|close|calm` runs a whole week flat out (about 37 s) and prints each day, the LP total and everyone's claims.
  - Results on 28 Nov: the money adds up to $0 left in the market for all three paths.
  - Verdicts match the offline page 7/7 for pump and calm, and 6/7 for close. Close D6 holds on chain because the donation widened its band; that is the rule working, not a bug.
- **Wow beat:** PANGEA's day 1 leaves the band in under an hour. Bets pause, the day breaks, settle runs, and the LP donation lands in the pool.
- **Backup:** a recorded video, plus the self-contained prototype.

## 10. The 3-minute pitch

| Time | Say | Show |
|---|---|---|
| 0:00 | "Launch pools hurt LPs, and traders' money never reaches them." | A holder vs LP picture |
| 0:30 | "Every day, one question: Hold or Break? Here's how you read it." | The Read: Break 63%, 21 of 33 days like this broke; pays 4× vs fair 1.9× |
| 0:55 | "A judge bets Break." | Their bet lands in the feed |
| 1:20 | **Wow:** "A real launch, replayed." | The price leaves the band, bets pause, the day breaks, LPs get paid through `donate()` |
| 2:00 | "Seven days, seven rounds." | The week strip fills in |
| 2:30 | **Proof:** "Bets outside the band won 90%. That's why we pause them." | 90% vs 8%, with the caveat |

## 11. Build plan (5 days)

| Day | Date | Build |
|---|---|---|
| 1 | 29 Nov | Foundry scaffold. `BandMath` with tests against the Python numbers. `HoldOrBreakHook`: clock, checkpoints, band, average, with tests on a real PoolManager |
| 2 | 30 Nov | `HoldOrBreakMarket`: bets, pause rule, cap, sponsor, settle with donate, claim. Full-week integration test |
| 3 | 1 Dec | Anvil seed and replay scripts (PANGEA, AXIS). Wire the prototype to read the chain. **Done 28 Nov**, including bets, LP adds and claims from the page |
| 4 | 2 Dec | README, pitch rehearsal, demo video |
| 5 | 3 Dec | Buffer, fixes, submit |

**Rule:** if a day slips, cut from "if time" (section 12), never from the demo path.

## 12. Scope

**Must have:**
- the hook (clock, band, average);
- the market (bets, pause, cap, sponsor, settle, donate, claim);
- tests;
- the local replay demo;
- the page;
- the video.

**If time allows:**
- a dynamic fee on pushes;
- streaming the LP donation;
- a Unichain Sepolia deploy;
- QR betting for judges;
- the Dune rerun.

**Not in this version:**
- fixed-odds pricing;
- a protocol fee;
- multiple betting tokens;
- pools not paired with the betting token;
- a launch factory.

## 13. Open questions

| Item | Status | Owner |
|---|---|---|
| Will a real team or launchpad sponsor Hold? | Unproven | **You:** one line of interest from Flaunch, Doppler or Clanker |
| Fixed odds so early readers lock their price | v2 decision | You |
| Backtest is survivors only | Known bias | Dune rerun if time |

## Appendix A: the band maths

- For a full-range LP, the loss versus holding at price ratio `r` is `IL(r) = 2√r / (1 + r) − 1`, which is ≤ 0.
- The LP beats holding when `IL(r) + f ≥ 0`.
- Let `x = √r` and `a = 1 − f`. Then `2x = a(1 + x²)`, so `x = (1 ± √(1 − a²)) / a`.
- The two roots multiply to 1, so the band is symmetric in log price (in ticks).
- Example: `f = 2%` gives about 0.67× to 1.49×. `f = 0.5%` gives about 0.82× to 1.22×.

## Appendix B: where things are

- **Idea report** (all versions): `../research/volatus-winning-idea.html` (the v6 tab)
- **Prototype and design notes:** `design/`
- **Contracts and tests:** `contracts/` (`forge test`: 24 pass)
- **The app:** `web/` (Next.js; `web/README.md`)
- **Live demo:** `backend/serve.mjs` (page + chain), `backend/driver.mjs` (replay), `backend/replay.mjs` (week check)
- **Workstreams and the channel between sessions:** `docs/briefs/` (`CHANGES.md`)
- **Backtests:** `backtest/rounds_v6.py`, `signals.py`, `read_table.py`
- **Form text:** `docs/project-description.txt`
