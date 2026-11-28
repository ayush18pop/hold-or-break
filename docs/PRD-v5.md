# Hold or Break: product requirements

*UHI11 Hookathon, general track. Written 24 Nov 2026. Deadline 3 Dec 2026, so 9 build days.*

## 1. The idea in one line

Polymarket for token launches. The team bets the price holds. If it breaks, the team's losing bet pays the LPs.

## 2. The full idea, step by step

1. A new token launches on Uniswap v4 with our hook.
2. The hook draws a band: the price range where LPs keep up with just holding.
3. A betting market opens for launch week: will the price Hold or Break?
4. The token team bets Hold in USDC. A calm launch is what it wants.
5. Traders bet Break. They like betting on big moves.
6. Every LP who deposits gets free Break tickets.
7. After a week, the hook checks the pool's own average price.
8. Inside the band: Hold wins, and the team collects the traders' bets.
9. Outside the band: Break wins, and the team's bet pays LPs and traders.
10. In 42 real 2026 launches on Base, 26% broke, all on pumps, when the team can best afford it.

## 3. The problem

- New tokens need LPs on day one.
- Launch pools hurt LPs the most. In a pump, the pool sells the LP's tokens all the way up. In a crash, it buys more all the way down. Either way the LP ends up behind someone who just held.
- Traders already bet on launches all day. None of that money reaches LPs.
- Teams pay LPs with free-token rewards. Those are paid whether LPs did well or not, and they usually get sold straight away.

## 4. Who uses it

| Who | What they want | What they do |
|---|---|---|
| **Token team** | Deep, calm liquidity at launch | Creates the launch and bets Hold in USDC |
| **LP** | Fees without getting wrecked | Deposits liquidity and gets free Break tickets |
| **Trader** | A fun bet on a big move | Bets Hold or Break |
| **Judge (demo)** | To see it work | Watches a replay, maybe bets by QR code |

## 5. What success looks like at the hookathon

- The demo runs end to end with no hand-waving: launch, bets, LP deposit, a real pump replayed, settlement, payouts.
- A judge can say what it is after 10 seconds: "Polymarket for launches where the team's losing bet pays LPs."
- The hook visibly does work no plain contract could: tickets at deposit, sign-up cutoff, settlement on the pool's own price.
- One real proof number on screen: 26% of real launches broke, with the caveat said out loud.
- Contracts are tested, and deployed on Unichain Sepolia.

## 6. How it works in detail

### 6.1 The band

- At launch, the hook records the start price `P0` and the pool's fee counters.
- At any moment it can compute the fee yield `f` that a full-range LP has earned since launch, from the fee counters. That gives the band where LPs beat holding: the end price ratio `r = P_end / P0` must satisfy `IL(r) + f ≥ 0`.
- Closed form (Appendix A): `r_low = x_low²` and `r_high = x_high²`, where `x = (1 ± √(1 − (1−f)²)) / (1−f)`.
- More fees mean a wider band, and the UI shows it widening live.

### 6.2 The launch timeline (one market per launch)

| Phase | Default | Demo setting | What happens |
|---|---|---|---|
| Launch | t = 0 | t = 0 | Team creates the market and bets Hold; pool initialised |
| LP sign-up | 0 to 48 h | 0 to 2 min | LPs who deposit full range get Break tickets |
| Betting | 0 to 120 h | 0 to 5 min | Anyone bets Hold or Break, within caps |
| Settlement window | 162 to 168 h | 6 to 7 min | Average price measured over the final 6 hours |
| Settle | after 168 h | after 7 min | Anyone calls `settle()` |

All durations are set per launch. The demo uses short ones.

### 6.3 Who gets paid

**Hold wins** (the average end price is inside the band):
- Hold bettors, including the team, get their stake back plus all Break stakes, split by stake.
- LP tickets expire. LPs keep their fees as usual.

**Break wins** (the average end price is outside the band):
- Break bettors get their stake back first.
- The Hold pot is split in two:
  - `lpShare` (default 50%) goes to ticketed LPs, split by their liquidity. Each LP is capped at their actual shortfall versus holding.
  - The rest, plus anything left over from the caps, goes to Break bettors, split by stake.

**No protocol fee in v1.** It keeps the story clean; a fee can come later.

### 6.4 Anti-gaming rules

| Risk | Rule |
|---|---|
| LPs join once the outcome is obvious | Tickets only before the sign-up cutoff (48 h) |
| LP grabs a ticket, withdraws, and keeps it | Removing liquidity before settlement forfeits the tickets (`beforeRemoveLiquidity`) |
| Someone pushes the price at the last minute | Settles on the average price over the final 6 hours, not a single moment |
| A whale bets big on Break, then dumps or pumps | Total Break stakes capped at `maxBreakBps` of pool liquidity (default 10%) |
| The team holds the price, then dumps after the week | Out of scope. Protection covers launch week only, and we say so |

## 7. Contracts

| Contract | Job |
|---|---|
| `HoldOrBreakHook` | The v4 hook. `afterInitialize`: start snapshot. `afterAddLiquidity`: issue tickets to full-range LPs before the cutoff. `beforeRemoveLiquidity`: forfeit tickets. `afterSwap`: update the time-weighted tick accumulator. |
| `LaunchMarket` | One per launch. Hold and Break stakes in USDC, caps, settlement, claims. Reads the band and the average price from the hook. |
| `LaunchFactory` | The team calls `createLaunch(poolKey, holdAmount, params)`. It deploys the market, pulls the Hold stake and initialises the pool. |
| `BandMath` (library) | Impermanent loss, band edges from fee yield, fee yield from fee counters. |

**Hook permissions:** `afterInitialize`, `afterAddLiquidity`, `beforeRemoveLiquidity`, `afterSwap`. The address is mined for these bits.

**Simplifications for v1:**
- Full-range positions only. Other ranges get no tickets.
- USDC is the betting asset. The launch pool pairs the new token with WETH or USDC.
- Positions are tracked by owner plus salt from the hook call. This needs care with the router; test it on day 3.

## 8. Frontend (one page)

The page is a single launch view, built with Next.js, viem and wagmi:
- **Chart:** pool price, the green band (widening as fees arrive) and the settlement window shaded.
- **Gauge:** Hold versus Break, with the implied odds and pot sizes.
- **Two LP cards:** Alice (deposited before the cutoff, holds a Break ticket) and Bob (plain LP). Each shows value now, value if held, and payout.
- **Bet box:** pick Hold or Break, enter an amount, confirm.
- **Replay controls:** Play DOT launch, Play calm launch, and a speed control.
- **The real-launch dot grid:** 42 dots, 11 red, with the caveat line.

The design follows the report's rules: the idea first, little text at rest, and detail on tap.

## 9. Demo setup

- **Local Anvil chain** with v4 deployed: the main demo, with no network risk.
- **Replay engine** (TypeScript or Foundry script): takes a stored hourly price path and, each step, swaps the pool to the target price. Random small trades generate fees, and time is fast-forwarded.
  - **Pump replay:** the real DOT launch, up 15× in week 1, from our backtest data.
  - **Calm replay:** a launch that stayed inside the band.
- **Seed script:** deploys everything, creates the launch, makes the team's Hold bet, adds Alice and Bob, and places scripted Break bets.
- **Unichain Sepolia deployment** so judges can see real contracts. QR betting from phones if time allows.
- **Backup:** a recorded video of the full demo.

## 10. The 3-minute pitch

| Time | Say | Show |
|---|---|---|
| 0:00 | "LPs get sold out of the moon." | A picture: a token goes up 15×, the LP ends with far less than a holder |
| 0:30 | "The team bets Hold in USDC." | The gauge and the band |
| 0:55 | "Traders bet Break. Alice deposits and gets a free Break ticket." | Alice's ticket appears |
| 1:20 | **Wow:** "A real launch, replayed." | DOT pumps through the band. Break wins, and the team's bet pays Alice |
| 2:00 | "A calm launch: the team wins the traders' bets." | Calm replay |
| 2:30 | **Proof:** "26% of 42 real launches broke, all on pumps." | The dot grid, with the caveat |

## 11. Build plan (9 days)

| Day | Date | Build |
|---|---|---|
| 1 | 25 Nov | Scaffold (Foundry + v4 template). `BandMath` with unit tests against the Python backtest numbers |
| 2 | 26 Nov | `LaunchMarket`: bets, caps, settlement, claims, with tests |
| 3 | 27 Nov | `HoldOrBreakHook`: tickets, forfeit, average-price accumulator. Integration tests with the real PoolManager |
| 4 | 28 Nov | `LaunchFactory`, seed script, replay engine on Anvil (pump + calm) |
| 5 | 29 Nov | Frontend: chart, band, gauge |
| 6 | 30 Nov | Frontend: LP cards, bet box, replay controls, dot grid |
| 7 | 1 Dec | Deploy to Unichain Sepolia. Dune rerun of the backtest if time allows |
| 8 | 2 Dec | README, rehearse the pitch, record the demo video |
| 9 | 3 Dec | Buffer, fixes, submit |

**Rule:** if a day slips, cut from "if time allows" (section 12), never from the demo path.

## 12. Scope

**Must have:** band maths, market, hook tickets and cutoff, settlement on the average price, local replay demo, one-page UI, tests, video.

**If time allows:** Unichain Sepolia deploy, QR betting, the Dune rerun, positions with a custom price range.

**Not in v1:**
- a protocol fee;
- launch-tax funding (tested; it covers only 13–25% of losses);
- insurance vaults;
- perps;
- multiple betting assets;
- cross-chain.

## 13. Open questions and known weak points

| Item | Status | Owner |
|---|---|---|
| Will a real team or launchpad want this? | Unproven | **You:** ask Flaunch, Doppler or Clanker for one line of interest |
| Backtest only has tokens still trading today | Known bias | Dune rerun on every Base launch (day 7, if time) |
| "In a pump, LPs still made money" | True, but they made far less than holding | Pitch: "sold out of the moon" |
| Fee yield in the backtest uses today's pool size | Rough estimate | State it; the live hook uses real fee counters |
| Tracking LP positions through the router | Technical risk | Test on day 3 |

## Appendix A: the band maths

- For a full-range LP, the loss versus holding at price ratio `r` is `IL(r) = 2√r / (1 + r) − 1`, which is ≤ 0.
- The LP beats holding when `IL(r) + f ≥ 0`, where `f` is the fee yield.
- Let `x = √r` and `a = 1 − f`. Then `2x = a(1 + x²)`, so `x = (1 ± √(1 − a²)) / a`.
- Band: `r_low = x_low²` and `r_high = x_high²`.
- Example: with `f = 2%` the band is about 0.67× to 1.49× the start price.

## Appendix B: where things are

- Idea report (all versions): `../research/volatus-winning-idea.html`
- Form description: `docs/project-description.txt`
- Backtest scripts and results: `backtest/`
