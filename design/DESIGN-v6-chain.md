# Chain mode for the v6 page: design pass

28 Nov 2026. This pass covers the page served by `demo/serve.mjs`, which reads a real local chain (anvil running the real hook and market). Opened as a file, the page stays the self-contained replay.

## 0b. Kind

This pass adds five elements to a page that already exists. It does not redesign the page. So section 0c runs per element, then sections 3 to 7, with placements as the options.

## 0c. The page and the elements

**1. The page's job.** You watch one launch day and decide Hold or Break, then you bet. Next you watch the last 6 hours settle it.

**2. The page's hierarchy today, on a 390 px phone (first screen 844 px):**

| # | Section | Job | Height |
|---|---|---|---|
| 1 | Demo bar | Prototype tag, View as, Jump to, play, speed, Restart | 48 |
| 2 | Header | Logo, launch rail, wallet chip | 52 |
| 3 | Score card | Ticker, phase, the Read (Break %), price, why | ~250 |
| 4 | Chart and band | Price against today's band | ~220 |
| 5 | Week strip | 7 day squares | ~90 |
| 6 | Live feed | Below the fold | |
| 7 | Pinned Hold / Break bar | Opens the bet sheet | 64 |

**3. The elements, their jobs and viewers:**

- **A. Proof that it is live on chain.** Viewer: a judge watching the demo. Job: they believe the numbers come from contracts and the bets are transactions. This is proof, not an action, so it must not outrank the Read or the bet.
- **B. Bet states for a real transaction.** Viewer: the trader (the presenter on stage). Job: pressing Bet visibly puts money on chain, and a refusal says why.
- **C. Controls that cannot rewind a chain.** Restart, Jump to and switching launch in the rail can't apply to a chain. Play, pause and speed now drive the chain. Job: no dead or lying controls.
- **D. The LP role.** Viewer: an LP, or a judge asking "what do LPs get?". Job: show the real LP income from donate(), and let them add real liquidity.
- **E. Winnings after a day settles.** Job: the money lands in the wallet, as the offline page already shows.

**4. The data truth:**

- **Block and contracts:**
  - source: `eth_getBlockByNumber`;
  - addresses from `contracts/deployments/local.json`, served at `/chain/config`;
  - chain 31337.
- **Live:**
  - The page polls every 250 ms. The driver mines about 10 blocks per 15 minutes of the week, so the block number changes about 40 times a second at 1x.
  - Because of that the number is never animated. It renders in tabular digits at a fixed width, so it doesn't jitter.
- **Price:**
  - source: the PoolManager `Swap` logs (sqrtPriceX96, timestamped by block);
  - the chart joins the 15-minute points, so it is the real chain path.
- **Band, open, fee yield:** `hook.getDay(d)`.
  - halfWidth is in ticks and symmetric, so lo = 1.0001^−hw and hi = 1.0001^hw.
- **If today ended now:**
  - after 18:00, the average comes from the hook's own clock: (cum + tick × (now − tLast) − cumClose) / (now − close);
  - after settlement, the market's `Settled` event.
- **Pots and the feed:**
  - source: the market's `Bet` logs;
  - the team's sponsor stake counts in the pots, and the feed shows it as the "team put $5,000 on Hold" line.
- **Your bets:** `Bet` logs from your address (anvil account 7). **Your balance:** `usdc.balanceOf(you)`.
- **Bets open or paused:** `hook.isInside`. That is the start-of-block tick, the same rule the contract enforces, so the page never offers a bet the chain refuses on the price rule.
- **What the page cannot know honestly:** the future. The chart and the marks stop at now, and there is no "jump to the end".

## 2. References

- **Everyday app with the same job:** a live sports score page (BBC Sport, Cricbuzz) during a match. It shows a small "LIVE" marker by the score and nothing more; the proof is that the numbers move. On its first phone screen: score, a status line, a ball-by-ball feed. The Live marker is about 20 px tall and never a banner.
- **Robinhood order flow:** the Submit button becomes the state ("Order placed"), then the order appears in the history. No modal.
- **Uniswap app:** a pending transaction shows as a quiet state in the button. A failure shows one line under it in plain words ("Price moved too much"), never a raw revert.
- **Etherscan and Polymarket:** the block or transaction proof sits one tap away, not inline. Polymarket hides the chain entirely behind "Activity".
- **Taken:**
  - the small LIVE marker from Cricbuzz;
  - the button-becomes-the-result from Robinhood;
  - the one-line plain failure from Uniswap;
  - the proof behind a tap from Polymarket.

## 3. Options (placements)

**A. Live proof:**

| | Placement | Phone cost | Competes with |
|---|---|---|---|
| A1 | Replace the "Prototype" tag in the demo bar with `● Live · local chain · block 1,284`. Tapping it opens the info dialog at an "On chain" tab: contracts, pool, block, how bets are sent | 0 px. It replaces a tag that would now be false | Nothing. The demo bar is already the quietest row |
| A2 | Wallet chip shows the real address `0x14dC…9955` | 0 px | Nothing |
| A3 | A footer line under the feed: "Read from HoldOrBreakHook 0xe507… at block N" | +24 px, below the fold | Nothing, but nobody sees it |
| A4 | A transaction link icon on every feed row | 0 px, plus 6 icons of noise | The feed's names and amounts |
| A5 | A one-time toast on connect: "Live on a local chain. Every number comes from the contracts." | 0 px, 7 s | The intro toast at 1.2 s |

**B. Bet states:**

| | Option |
|---|---|
| B1 | In place: the CTA turns to "Placing…" (disabled) while the transaction runs, then into the existing done state ("✓ $50 on Break"). A refusal shows as one plain line in the note under it |
| B2 | A toast per transaction with the hash |
| B3 | Your feed row shows a "pending" tag until mined |
| B4 | A confirm modal "Sign in wallet". The account is unlocked, so this is a tap that only confirms |
| B5 | Fully optimistic: show done at once and roll back on failure |

**C. Controls:**

| | Option |
|---|---|
| C1 | Hide Restart and Jump to in chain mode. Play, pause and speed send `/chain/drive`. The rail shows the one live launch |
| C2 | Keep Restart and Jump visible but disabled, with a tooltip |
| C3 | Restart becomes "New chain" (the server restarts anvil and redeploys) |
| C4 | Jump to keeps only future moments and fast-forwards the chain to them |

**D. LP role:**

| | Option |
|---|---|
| D1 | Real: Add calls `modifyLiquidity` (full range) from your account. The slip shows your share of the pool's in-range liquidity, today's LP cut if today ended now (your share × the losing pot × 30%), and what donate() has paid this week |
| D2 | Keep the simulated LP with a "simulated" label |
| D3 | Read-only: the pool's real LP income, with no Add |
| D4 | Hide the LP role in chain mode |

**E. Winnings:**

| | Option |
|---|---|
| E1 | Auto-claim: after a day settles, the page sends `claim()`. The existing toast and balance bump show it |
| E2 | A Claim button per day in the slip: 7 extra taps a week |
| E3 | One "Claim all" at the end of the week |

## 4. Debate

- **A1 wins.**
  - It costs 0 px and replaces a now-false label.
  - It is the Cricbuzz marker, and the proof sits behind a tap.
  - A2 joins it at no cost: a real address is itself proof.
  - Killed:
    - A3: nobody scrolls to it;
    - A4: six icons of noise competing with the names;
    - A5: a second toast in the first 2 s competes with the intro toast. Hick: one nudge at a time.
- **B1 wins.**
  - Doherty: anvil answers in under 100 ms, so "Placing…" is usually a flash. It still exists for a slow RPC.
  - The button becomes the result, then your feed row arrives from the chain's own `Bet` log. That is the secondary action.
  - Killed:
    - B2: a toast per bet duplicates the done state and the feed (nothing twice);
    - B3: a pending tag that lasts 50 ms is flicker;
    - B4: a confirm-only tap;
    - B5: optimistic display on a market can lie about a paused bet, and the pause is the rule judges should see enforced.
- **C1 wins.**
  - A chain has no rewind, and a disabled control (C2) is a dead click with a tooltip.
  - Killed:
    - C3: restarting the chain mid-demo is a server concern, a command, not a page button;
    - C4: fast-forwarding the chain at 9 hours/s is slower than the page promises. The chain runs about 5 s per day, so a jump to day 6 takes about 25 s, a dead wait. The presenter starts the server at a chosen hour instead (`--at`).
  - The rail with one launch follows the list rule: 1 item → show it by name.
- **D1 wins.**
  - The LP is the reason a Uniswap judge cares, and a "simulated" label (D2) on the one real-money page breaks the whole claim.
  - D3 leaves the LP with nothing to do.
  - Cost: about an hour of work (mint the launch token, approve the router, compute liquidity from the dollar amount).
  - Rule note: LP money pays out as fee growth on the position. The slip shows it as "from bets", the same words as offline.
- **E1 wins.**
  - The button does the thing: the page already says "You got $X" and bumps the balance.
  - E2 adds 7 taps a week that only confirm.
  - The info tab says plainly that on mainnet this is one `claim()` the app sends for you.
- **End of the week in chain mode.** "Watch the AXIS launch" can't run on this chain. Peak-end says never end on an empty screen, so the CTA becomes "Replay the other launches", which opens the same page in offline mode.

## 5. Pick

The user said "pick yourself" for design picks, so the pick is mine: **A1 + A2, B1, C1, D1, E1**, and the end CTA "Replay the other launches".

These are element placements, so the previews are the built page in both modes. The screenshots are under section 7. No separate options page was built for this pass.

## 6. Build rules check

- **Copy:**
  - Live chip: `Live · local chain · block 1,284`.
  - Placing: `Placing on chain…`.
  - Refusals, one line each:

| Revert | Line under the button |
|---|---|
| Paused | Not placed: the price was outside the band when this block started. |
| BetsClosed | Not placed: bets closed at 18:00. |
| OverBreakCap | Not placed: Break is at today's cap. |
| Other | Not placed: the chain refused it (code). |

- **Colour:**
  - The Live chip is neutral text with a muted dot. Green and orange stay Hold and Break, the only two hues.
  - The block number is muted. Counted: no new coloured element.
- **Numbers:** the block number uses tabular digits at a fixed width; dollar amounts use the existing formats.
- **Motion:**
  - Gate: the block number changes about 40 times a second, so it gets no motion.
  - "Placing…" to done reuses the existing done morph. The balance bump on claim reuses `bump`.
- **Nothing twice:** the tx hash appears only in the "On chain" tab (the last 5 of your transactions), not in toasts.

### 6e. Lifecycle

- Bets are repeatable: every bet adds a row, and "+N more today" already handles 3 or more.
- Liquidity adds are repeatable too: "Add more".
- **Who moves the numbers:**
  - the driver (price, fees, crowd bets, settlements);
  - you (bets, liquidity);
  - the page reads all of it every 250 ms and resumes when the tab comes back.
- **Over time:** before 18:00, open or paused; 18:00–24:00, closed; settled → auto-claim; day 7 settled → week over.
- **Failure:** if 3 reads in a row fail, the chip turns into `Chain offline · retrying`, the numbers freeze, and Bet is disabled with that line. It recovers by itself.

### 6f. Things that feel broken

- There is no wallet (an unlocked dev account), so wrong-network handling doesn't apply. Mainnet would need it; it's noted in the PRD.
- Pinned bar unchanged.

## 7. Self-check (real clicks in Brave, served by `demo/serve.mjs pump --at 30`)

### Laptop, 1440×900

- **Live chip:** reads "Live · local chain · block 362". Restart and Jump to are hidden, and the rail shows the one live launch.
- **Bet:** $100 on Hold → balance $1,000 → $900, and Your bets shows "Hold $100, $114 if today ended now".
- **LP:** Add $500 → the balance drops by $250 (the USDC half). The slip shows "Your liquidity $500" and the toast.
- **Play at 3×:**
  - after 18:00 the score shows "Average since 18:00: −22%", from the hook's clock;
  - at midnight: "Day 2 held at −22%. You got $58." The balance went $900 → $1,058, and "Claim day 2" is in the On chain tab.
- **Whole week:**
  - D1–D7 read Broke, Held, Held, Broke, Held, Broke, Broke, the same as the server's settlement log;
  - final balance $758 = $1,000 − $250 LP + $158 − $50, which is what the chain holds;
  - result dialog: "3 held · 4 broke … LPs $10.6k … You +$12".
- **LP share:** your L ÷ the pool's L = 0.0425%, and 0.0425% × $1,830 = $0.78, as shown for D2.
- **Reload late in the week:** bets, the LP position (read from the PoolManager's storage) and all settled days come back from the chain.
- **Refusal:** a Break bet over the cap simulates to `0x1392f877` and shows "Not placed: Break is at today's cap."
- **Console errors:** 0.

### Phone, 390×844 with touch

- Overflow is 0.
- The chip shows "Live" only, so play and speed fit on the bar (it was clipped before this fix).
- The intro toast covered the sheet's Bet button; it now hides while a sheet or dialog is open. That bug already existed offline.
- Bet from the sheet: "✓ $50 on Hold".
- The On chain tab lists hook, market, pool, block and your last transactions.

### Offline, `?offline` or opened as a file

- The Prototype tag, Restart, Jump to and all 3 launches are back. 0 errors.

### Speed

- With the page open, the chain runs at 6.0 s per day, and the page's 1× is 8 s per day, so 1× plays at true speed. 3× plays as fast as the chain goes.
- Without the page it runs at 4.9 s per day. Logs carry `blockTimestamp`, so there are no extra block reads.

### Known differences

- **Donations widen tomorrow's band.** The donation counts as LP income, as the PRD says, so it widens the next day's band by 0.05–0.46% of fee yield. The offline page doesn't model this.
  - Pump and calm match the offline page 7/7.
  - Close matches 6/7: on D6 the chain held (band −24% vs average −22%) where offline broke (band −22% vs −23%).
- **Auto-claim** stands in for a claim the app would send on mainnet.
- **No wallet:** the dev account is unlocked. A testnet deploy needs a wallet and wrong-network handling (section 6f).

### Not run

- `dead-space.cjs` and the full ui-audit before/after page. The layout didn't change: one chip swapped for a tag, plus button text states.
