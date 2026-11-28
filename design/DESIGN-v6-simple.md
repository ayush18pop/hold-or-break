# Simple, live, obvious: design pass

28 Nov 2026. The user's notes on the look D build:
- "There is too much text."
- "It's not intuitive at all."
- "There is no How it works section."
- The background should be "a little more animated", with "some sort of a texture".
- The chart "is not a TradingView chart or a betting kind of chart. It is not intuitive that if it goes out of this band then we have to do something." It should feel live.
- Keep the fonts (Bricolage Grotesque and Manrope).

The user said to go ahead and build, so section 5 records my pick instead of waiting for theirs.

## 0b. Kind

This redesigns one page's content and its chart. It is not a new layout: the two-column laptop grid, the phone's pinned bar and the sheet all stay. Sections 1 to 7 run as written.

## 1. Job and budget

- **Job.** Read one launch's day and bet on whether the price stays inside its band. Unchanged.
- **The new reader** is someone who has never seen it: a judge on a projector, or a trader landing from a shared link. They must get the game in about 5 seconds, without reading a rule.
- **Focal point.** The chart becomes the explanation: a price line running between two Break lines. The Break % stays the one big number. The chart is now the second focal point, and it is the one that teaches.

**Measured today** (look D, 28 Nov, case "awake morning"):
- Words on the first screen: 142 on laptop, 123 on phone. About 40 of those on laptop are the demo bar and the launch rail. The product itself puts about 100 words on screen.
- Number-heavy lines a new reader must parse before they can bet: 9.
  - 37% / 63%;
  - "21 of 33 days like this broke";
  - 3 signal chips;
  - "Breaks above +92% or below −48%";
  - "Day 2 · price vs today's open";
  - pays 1.00× and fair 2.72×;
  - pays 71.56× and fair 1.58× · good price;
  - "If Break wins, at today's pots";
  - "Decided by: Average price, 18:00–24:00".
- The rule is never stated in a sentence anywhere on the page. It lives only behind (i).
- The chart:
  - The band fills about 90% of its height, so the area outside it (the Break zone) is 2 thin strips of about 10 px. You can't see that leaving the band is the event.
  - The live price is a small pill floating beside the dot, not on the axis.
  - Nothing moves between data points, and nothing marks the place where bets close.
- Laptop, right column: the slip ends at y=500, leaving 400 px of empty column on a 900 px screen. That is where How it works can go at no cost.

**Budget:**
- At most 45 product words on the laptop's first screen and 35 on the phone's. The demo bar doesn't count.
- No more than 3 numbers to decide with: the Break %, the payout on the chosen side, and your win in dollars.
- How it works: visible without a tap, in 3 steps of 6 words or fewer.

**What gets posted:** a screenshot of the chart with the price leaving the band and "BREAK 63%". The chart has to read on its own.

## 2. References

**The everyday app with the same job: a weather app's "chance of rain".** Look D already takes the sky and the single number from it. Apple Weather puts one number, one sentence ("Rain expected around 6 PM") and a graph with a "now" marker on its first screen: 3 sections. Ours has 5 (bar, header, Read, chart, week strip). The cut is the paragraphs inside them, not the sections.

**Strong products:**
- **TradingView.** The live price sits in a coloured tag on the right axis, with a dashed line across the chart at that price. The line has an area gradient under it. A crosshair follows the pointer. *Taken: the axis price tag, the dashed price line, the area fill and the crosshair.*
- **Binance / Hyperliquid position view.** The liquidation price is a labelled dashed line ("Liq. price"), and you can see how far it is. *Taken: the band edges become labelled Break lines, and the distance to the nearest one is shown ("38% to Break").*
- **Binary-option and "higher/lower" betting tickets** (the generic UI, not a brand). They show a strike line, an expiry line with a countdown flag, and the winning zone tinted in its colour. *Taken: the 18:00 "Bets close" flag, the 18:00–24:00 "Decides" window, and orange-tinted Break zones above and below.*
- **Crash games.** One line climbs live, the head pulses, and the screen reacts at the moment of the event. *Taken: a pulsing live head, the Break line glowing as the price gets near it, and a one-time flash when the price crosses it.*
- **Polymarket.** One "% chance" number, and the button carries the price. *Kept: one number, and the payout on the button.*
- **Linear's and Stripe's backgrounds.** Grain, slow light. *Taken for the texture.* Weather radar maps: isobar contour lines. *Taken for the motion.*

## 3. Options

**Chart: five options**
1. **TradingView area** (the obvious one). An area gradient under the line, the axis price tag with a dashed line, a crosshair, and the band edges as two lines.
2. **Liquidation lines.** The two edges are dashed orange "BREAK" lines with their price on the axis, plus a live "38% to Break" distance tag on the nearer edge.
3. **Betting ticket.** Tinted zones: green "HOLD" inside, orange "BREAK" outside. A "Bets close" flag at 18:00 with the countdown. A "Decides" window from 18:00 to 24:00.
4. **Tunnel** (the bold one). The band is drawn as a glowing corridor. Its walls brighten and pulse as the price nears them. Leaving it flashes the screen orange once, and the line turns orange.
5. **Gauge beside the chart.** A vertical meter at the right edge shows where the price sits between the two Break lines, like a thermometer.

**How it works: five options**
1. **A 3-step strip, always visible.** On laptop it goes in the empty right column under the slip. On phone it goes under the week strip.
2. **Coach marks on first visit.** Three bubbles point at the band, the % and the button.
3. **A "How it works" button** that opens an animated sheet of 3 scenes.
4. **The chart labels itself:** HOLD, BREAK, BETS CLOSE, DECIDES.
5. **The question as the headline.** "Will PANGEA stay in its band today?" replaces "Today: Hold or Break?".

**Background: five options**
1. The sky plus film grain plus 2 slow aurora blobs drifting (40 s and 55 s).
2. The sky plus faint isobar contour lines drifting slowly, like a weather map, plus grain.
3. The sky plus falling particles (rain).
4. The sky plus an animated SVG cloud-noise filter.
5. The sky plus a grid with a slow scanning light.

## 4. Debate

**Chart**
- **1. TradingView area.**
  - Gains: instantly reads as "a live price".
  - Loses: on its own it still doesn't say that leaving the band is the event. The edges are just lines.
- **2. Liquidation lines.**
  - Gains: every trader knows "the liq line": cross it and something happens. The distance tag gives a number that changes on every tick, which is real motion from real data.
  - Loses: one more number on screen. It replaces "Breaks above +92% or below −48%", so the count is flat.
- **3. Betting ticket.**
  - Gains: the zones carry the rule in colour, so no sentence is needed. The 18:00 flag makes the deadline a place on the chart.
  - Loses: three tinted areas can get loud. It needs low alpha.
- **4. Tunnel.**
  - Gains: the strongest "don't leave the corridor" feeling, and the exit is a moment.
  - Loses: pulsing walls are a decorative loop if they pulse all the time. Gate it: the glow only rises within 15% of an edge, and the flash fires once per exit, a real event.
- **5. Gauge.**
  - Gains: compact.
  - Loses: it duplicates the chart (the same thing twice) and takes 40 px of width on a phone. Killed.

**Pick:** 1 + 2 + 3, with 4's glow gated to real proximity. The focal point stays single: the live price tag on the axis.

**How it works**
- **1. The strip.** Gains: it was asked for by name, and it costs nothing on laptop (empty column). On phone it adds about 120 px below the fold. Keep.
- **2. Coach marks.** Lose: they block the page, and judges dismiss them unread. Killed.
- **3. A button and a sheet.** Loses: it is hidden behind a tap, which is exactly the complaint. Keep only as the deeper rules: the existing (i) dialog.
- **4. Self-labelling chart.** Gains: teaches in place, zero extra words elsewhere. Keep.
- **5. The question as headline.** Gains: one sentence states the whole game. Keep, as the slip's title.

**Background**
- **1. Aurora.** Gains: soft and cheap (transform only). Loses: generic.
- **2. Isobars plus grain.** Gains: on-theme for "Forecast", it gives a texture, and the motion is slow enough to read as living, not busy. Pick, with the grain from 1.
- **3. Rain.** Too busy behind numbers. Killed.
- **4. SVG noise animation.** Too costly on a phone GPU. Killed.
- **5. Scanning grid.** A trading-terminal look, against D. Killed.

**Motion budget**
- The background drifts one cycle per 90 s, and it is off under `prefers-reduced-motion`. The user asked for it explicitly; it overrides the "no decorative loops" rule, so it stays slow and faint (≤6% alpha).
- Everything else that moves is real data:
  - the price head;
  - the axis tag;
  - the distance number;
  - the edge glow (only within 15% of an edge);
  - one flash on exit.

## 5. The pick (mine; the user said build)

**Chart:**
- Area under the line (green inside the band, orange outside).
- Orange-tinted Break zones above and below, with the y range padded so each zone is at least 18% of the chart's height.
- The edges are dashed "BREAK" lines with their % on the axis.
- A TradingView price tag on the axis, with a dashed line to the head.
- A pulsing head.
- "38% to Break" on the nearer edge.
- A "Bets close" flag at 18:00 and a "Decides" window from 18:00 to 24:00.
- The edge glows when the price is within 15% of it, and flashes once on exit.
- A crosshair on hover or touch.

**Text cuts:**

| Before | After |
|---|---|
| "37% Hold" beside "Break 63%" | Break 63% only; the bar shows the split |
| "21 of 33 days like this broke" | Behind (i) on the % |
| 3 signal chips | Behind (i) |
| "Breaks above +92% or below −48%" | Gone; on the chart |
| "Day 2 · price vs today's open" | Gone |
| "Final 6h decides" | "DECIDES" in the window |
| pays 1.00× / fair 2.72× / good price | pays 1.00×; fair price behind (i) |
| "If Break wins, at today's pots $3,578" | On the button: "Bet $50 on Break · win $3,578" |
| "Decided by: Average price, 18:00–24:00" | In How it works |
| "Today: Hold or Break? closes 18:00" | "Will PANGEA stay in its band today?" |

**How it works** (3 steps, visible):
1. **Pick a side.** Hold: the price stays inside the band. Break: it leaves.
2. **Bet before 18:00.** Bets pause while the price is outside.
3. **18:00–24:00 decides.** The average price settles it. Winners split the losers' pot; 30% goes to LPs.

**Background:** the sky, grain at 5%, and isobar lines at 5% drifting over 90 s.

## 6. Build check (28 Nov, in `prototype-v6.src.html`)

- **Copy:**
  - One CTA per panel. The button carries the win ("Bet $50 on Break · win $3,578").
  - The rule is now stated in 3 visible steps, and the slip's title asks the question.
- **Progressive reveal:** nothing was deleted, only moved.
  - The Read's evidence ("21 of 33 days like this broke", why) is behind the (i) on the %, at the top of the "Read a day" tab.
  - The fair price is in the same tab.
  - The rules are behind "All the rules".
- **Nothing twice:** "+11% today" is gone from the score while the day view is on, because the chart's axis tag shows it. It comes back for the week view and after the week ends ("since launch").
- **Motion:**
  - Real events only:
    - the head pulse marks "live";
    - the edge glow rises only within 15% of the band from an edge;
    - a 700 ms flash fires once per exit.
  - The background drift, 90 s per cycle, is the one decorative loop. The user asked for it.
  - All of it is off under `prefers-reduced-motion`.
- **Responsive:** 390 px has 0 px of overflow in every case.
- **Chain mode:** a full week on the local chain gives the same result as before (bet, LP add, the day 3 bet, final balance $758, reload intact), with 0 errors.

## 7. Self-check (numbers)

**Words in the decision area** (score, chart header and slip on laptop; score, chart header and pinned bar on phone), case "awake morning":

| | Before | After | Budget |
|---|---|---|---|
| Laptop | 87 | 46 | 45 (1 over: the countdown line) |
| Phone | 59 | 28 | 35 |

The chart adds about 9 words of its own labels: BREAK ↑, HOLD, BREAK ↓, BETS CLOSE, DECIDES, "73% to Break".

**Numbers a new reader must parse before betting:** 9 lines before, 3 now:
- 63% chance it breaks;
- the side's payout;
- win $X on the button.

**Other checks:**
- Dead space (the skill's check, adapted to `.card`): 0 findings across 6 cases × 2 widths.
- Console errors: 0, offline and on chain.
- The Break zone is now at least 18% of the chart's height on each side (the y range is padded by 30% of the band's width). Before, it was 2 strips of about 10 px.
