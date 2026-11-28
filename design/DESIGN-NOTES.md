# Hold or Break: launch page design (design-process pass, 28 Nov 2026)

## 1. Job and budget

- **The page:** one launch's market page. Everything happens here.
- **Its one job:** show at a glance whether this launch is holding or breaking right now, and let you take a side in one tap.
- **Who sees it:**
  - traders (bet);
  - LPs (deposit, see their cover);
  - the token team (see its Hold bet);
  - judges watching the demo.
- **The one focal point:** the live chart, with the price line moving against the green band. One verdict rides with it: "If it ended now: HOLD / BREAK".

**Numbers, and why each is shown:**

| Number | So what, for the viewer |
|---|---|
| Price as × of the start price (e.g. 1.31×) | Where we are relative to the band |
| Band edges (0.67× to 1.49×) | What has to happen for Break |
| Time left, and which phase | How long it has to hold |
| What each side pays (Break pays 6.2×) | What I win per $1 |
| Your stake and payout "if it ended now" | My money |

Demoted behind a tap: raw pot sizes, fee yield, pool liquidity, the cap.

**What people post from here:**
- traders: "I called the Break on CAT: +$420";
- LPs: "CAT mooned and the team's bet paid me $180".

## 2. References

**Everyday app with the same job:** a live match page in a sports-betting app (bet365 in-play, Dream11, Cricbuzz). A launch week is a live match.

Its first phone screen holds four things:
- a score strip;
- a momentum graph;
- two odds buttons;
- the start of a live commentary feed.

A bet slip is pinned to the bottom. We copy that density.

| Reference | What we take |
|---|---|
| bet365 in-play | Score strip pinned on top, odds buttons, bet slip pinned to the bottom, live commentary |
| Polymarket | Two outcome buttons that show what you'd win |
| Stake Crash | The drama of a rising line; a live tag riding the line's tip |
| pump.fun | A live feed with handles and amounts |
| Robinhood | A scrub readout that follows the finger on the chart |
| Hyperliquid | Laptop layout: chart on the left, ticket on the right |

## 3. Five options

1. **A. Polymarket clone (the obvious one).** The question as the title, a big "% chance", an odds-history chart, and Yes/No buttons.
2. **B. Live match (bet365).** A score strip ("Day 3 of 7 · 1.31× · Hold leading"), a price-vs-band chart, Hold/Break buttons showing payouts, a commentary feed, and a pinned bet slip.
3. **C. Crash arena (the bold one).** The chart fills the screen, the price tip carries a live × tag, the band edges are lines, and a giant "If it ended now" verdict. Bet buttons float over the chart.
4. **D. Tug of war.** The two pots as a rope that slides; the chart is small.
5. **E. Launch board (pump.fun).** A grid of live launches, each with a mini band; tap one to bet.

## 4. Debate

- **A loses.** A "% chance" from a parimutuel pot is misleading, and the odds chart hides the real story, which is the price against the band.
- **D loses.** The pots aren't the story, and a rope is decoration.
- **E loses as a page,** but it survives as a slim rail of other launches across the top. It shows scale for one row of height.
- **B wins on structure:**
  - the action has one home (the slip);
  - the commentary feed makes things happen;
  - it shows four sections on the first phone screen.
- **C wins on drama:** the line's tip and the verdict.

**Pick: B's structure with C's chart, plus E as a rail.**

## Product findings while designing (honest)

1. **Most launches are decided early.** If the price leaves the band on day 1 and never comes back, days 2 to 7 are dead. A live "If it ended now" verdict helps, but shorter windows (24 h) or daily rounds may be better.
2. **Crossing the band mid-week decides nothing**, because settlement uses the final 6-hour average. Without a clear line on screen ("Break needs it to stay out through the final 6 h") this confuses people.
3. **Break bettors are stuck for a week.** Parimutuel bets can't be sold. A "cash out" would make it far more exciting, but it needs a counterparty. This is a future idea.
4. **The LP's cover is invisible until the end** unless we show "your cover if it ended now". It is shown.

## 5. UI audit (autonomous, 28 Nov 2026), walked at 1440×900 and 390×844 touch

**Fixed (Ship):**
- The closed phone sheet blocked taps on the pinned bar (`top:auto`).
- The chart was blank on load: a negative first frame gave NaN (now clamped).
- Jump-to wiped your bets (it now keeps actions up to the new time).
- A timeline row repeated the chart labels (removed; the phase line has a countdown instead).
- "0 bettors" showed (hidden at zero).
- The slip after bets closed was a dead end (it now shows pots, "If it ended now" and your bets).
- Phone demo bar wrapped (now one scrollable row).
- Hole under the CTA on laptop (`.note:empty`).
- The LP result said "+$90" while the LP was $1,752 behind holding. It now says how much of the gap the cover filled (5%).

**Skipped:** LP can add liquidity only once (fine for a demo).

## 6. What playing it shows (product)

1. **Decided on day 1.** PANGEA is out of the band within ~7 hours and stays out. Days 2 to 7 are dead air.
2. **Late Break bets are free money.** Break still pays 1.9× on day 3 when it is obviously breaking. Early birds and late bettors get the same deal per dollar.
3. **Nobody bets Hold.** The team's $50k makes Hold pay ~1.03×. Traders only have one real side.
4. **The LP cover is tiny.** $25k of cover over $300k of ticketed liquidity fills ~5% of an LP's gap in a 12× pump. The headline promise ("the team's bet pays LPs") is true but small.
