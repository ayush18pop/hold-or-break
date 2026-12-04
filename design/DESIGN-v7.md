# Hold or Break v7: the whole app, from scratch

4 Dec 2026. A full design-process pass (`~/.claude-work/skills/design-process/SKILL.md`, every section) over every page of `web/`. The trigger, in the user's words: make it "more attractive", "production ready", "professional", with "micro animations, nice cards, nice borders", and "nothing extremely geometric". The landing page is in scope as a first-class surface.

The skill was written for ZAPS. Its token rules are translated: violet (the action) → off-white; volt → none; green = Hold; orange = Break; coss ui → our own CSS. Every general rule stands.

Options page: `design/options-v7.html` (published privately). It has 6 surfaces, 5 options each, a laptop/phone switcher, a case switcher, ticking timers and playable flows.

## What is wrong today (measured from `docs/img/*.png`)
- **Two products.** `/launch` and `/sim` use the Forecast look: a mood sky, glass cards and a 64px thin number. `/` and `/new` are flat `#0d0f13` with heavy Bricolage. The nav changes between pages: the launch header in `App.tsx` versus `Nav.tsx`.
- **The landing hero says nothing.** The right half is a bare green line: no band, no axis, no time. It is the product's core idea (a band) left out of its own hero. The hero has 3 equal CTAs.
- **Cards are flat slabs.**
  - Same fill, same 1px border, same weight for live, paused and finished.
  - "Bets paused" is a grey bar that reads as a disabled button, yet a paused market is the most tense state.
  - The pot and price footer is the same grey as the status line.
- **The week strip's future days are dashed empty boxes,** which read as loading skeletons.
- **The chart is noisy.** Diagonal hatching on both break zones, dashed band lines, an orange pill for every label, and "BETS CLOSE / DECIDES" as tracked capitals. Everything has the same weight, so the price line, the one thing that matters, is not the loudest.
- **Peaks are flat.** A bet placed, a day settled and a win all end in the same 13px toast.
- **`/new` is a 440px form in a black field.**
- **Dev leftovers:** the Next.js "N" badge, "(local fork)" in the main header, and replay controls styled like product UI.

## 0b. Kind
A redesign of several pages and flows, so sections 1–7 run as written. The surfaces:

| # | Surface | Code |
|---|---|---|
| S1 | Landing / Markets home | `web/src/components/Home.tsx` |
| S2 | Market card | `Card` in `Home.tsx` |
| S3 | Launch match centre | `App.tsx` (Score, Week, Feed) and `Chart.tsx` |
| S4 | Action home: bet slip, phone sheet | `Slip`, `Amount`, `MyBets`, `ClaimBar` in `App.tsx` |
| S5 | Settle and win moment | dialogs and `.stamp` in `App.tsx` |
| S6 | New pool | `NewCoin.tsx` |
| S7 | Shell: nav, wallet, sheet, toasts | `Nav.tsx`, `WalletButton.tsx`, `ConnectSheet.tsx` |

## 1. Job and budget

**S1, Landing.**
- **Job:** in 5 seconds a newcomer gets "bet whether a new coin stays in today's band" and opens a live market.
- **Who:** signed-out visitors, hackathon judges and returning bettors.
- **Focal point:** one live market, moving inside its band.
- **Budget:**
  - Laptop: hero ≤ 520px, and the first market row starts above 900px.
  - Phone (390×844): headline, one CTA and the first market on screen 1, 3+ sections in all.
- **Numbers:**
  - launches live (the game is on now);
  - bet today (money is here; floor $1k);
  - paid to LPs (the twist; floor $1k).
  - A quiet line, never a hero row.
- **What people post:** the settle card ("AXIS broke on day 3, I called it at 3.12×").

**S2, Card.**
- **Job:** decide in 2 seconds whether to open this market, and which side.
- **Focal point:** the chance it breaks.
- **Budget:** about 190px on a laptop and at most 160px on a phone.
- **Rule:** a link card has no button inside, so either the whole card is the link or only its title is.

**S3, Match centre.**
- **Job:** watch today's price against its band and know what 18:00 means for you.
- **Focal point:** the chance before 18:00, the verdict after.
- **Budget:** the chart is the one big element.

**S4, Slip.**
- **Job:** a bet in 3 taps: side → amount → confirm.
- **Focal point:** the CTA.
- **Rule:** one action home; Bet, Claim and Sponsor replace each other in the same slot.

**S5, Settle.**
- **Job:** make the result felt, then lead to Claim or the next day.
- **Focal point:** the HOLD or BREAK stamp, then your payout.

**S6, New pool.**
- **Job:** create a market and see it before deploying.
- **Focal point:** the market you are making.

**S7, Shell.**
- **Job:** the same nav and wallet everywhere, and always a way back.
- **Budget:** one 56px bar.

## 2. References
**Everyday apps first.**

| Surface | Everyday app with the same job | Taken |
|---|---|---|
| Landing | Cricbuzz / ESPN home | A "live now" rail of score chips, compact match cards, 4+ sections on the first phone screen |
| Card | Cricbuzz match card | Teams, score and one status line; the whole card is the tap target |
| Match centre | Cricbuzz live scorecard | The "this over" ball strip is our week strip; commentary feed under the score |
| Slip | Swiggy / Uber checkout | Receipt rows, one pinned CTA, a live total |
| Settle | Dream11 result screen, Strava finish | Result stamp, your points, a share card |
| New pool | Canva "create", Shopify add product | Form on the left, live preview on the right |

**In our space.**

| Reference | Element taken |
|---|---|
| Polymarket | Card shape: question, big %, two outcome buttons with price, volume footer |
| Kalshi | Neutral surfaces, colour only on outcomes |
| Robinhood | Digits roll and flash on new data; gridless chart; the scrub readout follows the finger |
| Uniswap | Receipt rows; tx states inside the button |
| Hyperliquid | Tabular density |
| Linear / Vercel | A 1px light top edge on cards, one shadow style, a sliding nav pill |
| Family / Rainbow | Button morphs into its success state; sheet springs |
| pump.fun | Generated token identity when there's no art |

## 3. Options (five per surface)
All 30 are built in `options-v7.html`. Each option there carries its reference and its gains/loses notes.

## 4. Debate and recommendation

### S1 Landing hero

| Option | Gains | Loses | Verdict |
|---|---|---|---|
| A. Polished today: copy plus a band chart of the recorded week | Cheap; the band finally appears | Recorded data in the hero of a live product; nothing happens | Kill |
| B. Live top market as the hero (Polymarket featured) | Real, and moves on real events; teaches by showing; one tap to bet | Needs an offline fallback | **Pick** (hero) |
| C. Explainer scene: a recorded day plays once (price leaves the band, BROKE stamps) | Explains the rule in 5 seconds without words | Plays a recording while live markets wait below | **Keep as B's offline fallback** |
| D. Scoreboard first: slim headline, a rail of live score chips, the grid | Densest (4+ sections on a phone screen); "live now" energy | Weak first impression for a newcomer: no picture of the idea | **Pick** (the rail, under the hero) |
| E. Giant two-colour HOLD / BREAK headline | Bold, memorable | Colour in the headline is decoration, not state; it competes with the cards' own colours | Kill |

### S2 Card

| Option | Gains | Loses | Verdict |
|---|---|---|---|
| A. Polished today | Familiar | Still no picture of the band; paused looks disabled | Kill |
| B. Polymarket card plus a mini band sparkline | The band shows on every card; one focal % | Needs the day's price points: read in the browser from the chain's Swap logs (`engine/paths.ts`), no backend change | **Pick** |
| C. Compact row (Cricbuzz) | Densest; the whole card is a link | Loses the in-card bet shortcut; too quiet for 3 launches | Keep for 10+ launches |
| D. Thermometer: the price dot in a band bar | Distance to the edge at a glance | A bar alone hides the day's path | **Use for the paused state inside B** |
| E. Money split as the hero | Shows the crowd | Money isn't the decision; chance is | Kill |

### S3 Match centre

| Option | Gains | Loses | Verdict |
|---|---|---|---|
| A. Today, cleaned | Low risk | Keeps the score/chart split weak | Kill |
| B. Robinhood chart: soft band corridor, glowing head, scrub readout; orange only near an edge | The line leads; proximity is the drama | Canvas redraw work in `Chart.tsx` | **Pick** |
| C. A distance-to-edge gauge beside the chart | Explicit | Says twice what the chart shows | Kill |
| D. Night falls: the 18:00–24:00 window shades in as time passes | Makes "the average decides" visible | Only matters after 18:00 | **Pick** (with B) |
| E. Full-bleed chart, score overlaid | Dramatic | The overlay collides with band labels on a phone (AUDIT-v6 #3) | Kill |

### S4 Slip

| Option | Gains | Loses | Verdict |
|---|---|---|---|
| A. Today, polished | Familiar | Two big side cards say the same as the CTA | Kill |
| B. Segmented Hold/Break with a sliding highlight; the CTA takes the side's colour | Compact; the choice moves as one element | None of note | **Pick** |
| C. Receipt-first rows (pay / pays / win) | The payout is the reason to bet | Alone it hides the side choice | **Pick** (with B) |
| D. Two big targets plus a slider | Thumb-friendly | Sliders are poor at exact sums | Kill |
| E. Quick-bet chips (one tap bets) | Fewest taps | A mis-tap stakes money; no review | Kill |

### S5 Settle

| Option | Gains | Loses | Verdict |
|---|---|---|---|
| A. Today's dialog with the stamp wipe | Exists | Appears from nowhere; the week strip never changes | Kill |
| B. Coin flip lands on the result | Uses the logo's own idea | Alone, it's a modal | **Secondary action in E** |
| C. 70/30 flow animation | Teaches the economics | Too long for every settle | **One line in E** (split bar fills) |
| D. Share card first | Made to be posted | Puts sharing before claiming | **The end of E** |
| E. Stage the focus: the page dims, today's week tile flips and grows into the result card | Grows the same element (the eye never loses it); peak-end | The most build work | **Pick** |

### S6 New pool

| Option | Gains | Loses | Verdict |
|---|---|---|---|
| A. Single column, polished | Small | The empty-black-page problem remains | Kill |
| B. Form plus a live preview card | Fills the space with the thing you're making | No sense of the 4 transactions | Part of D |
| C. Stepper | Shows the 4 transactions | Abstract without a preview | Part of D |
| D. B + C | Both | None of note | **Pick** |
| E. One question per screen | Friendly | Slow for a 4-field form | Kill |

## 5. The pick
Ask with the link, recommendations first. No app code before the answer.

## 6. Build rules (applies after the pick)
- **One look on every route:** the Forecast sky (calm on `/` and `/new`), glass cards, a 1px light top edge, one shadow, radii 20/12/8.
- **One number style:** Bricolage 600 with tabular figures.
- **Labels:** sentence case, 12px, muted. This changes the `.lbl` tracked capitals.
- **Glow:** no glows except the logo and the one live head dot.
- **Colour:** green = Hold, orange = Break, off-white = the action, red = error only.
- **Token avatars:** a low-chroma gradient from the ticker's hash, identity without meaning.
- **New pieces:** `<Num>` (digit roll on new data only), `TokenAvatar`, `engine/floors.ts`. `Nav` is used everywhere; `next.config.mjs` gets `devIndicators:false`.
- **No backend change.** Card and hero sparklines read today's path in the browser: one batched `eth_getLogs` for the PoolManager's Swap events of every pool on the page (900-block windows, then only new blocks), plus `hook.getDay` for the open tick and half-width (`web/src/engine/paths.ts`). Day and hour of day come from `/markets`, which reads chain time.

## 6b–6g. Audits (4 Dec 2026, local fork)
**6b Motion.** Every animation and what triggers it:

| Animation | Trigger | Budget |
|---|---|---|
| Number roll (`<Num>`, .38s) | a new read changes the value | frequent: short, no bounce |
| Head-dot ping (.7s, chart and sparklines) | a new price | frequent |
| Nav pill and filter pill slide (.28–.3s) | hover or tap | frequent |
| Card lift 2px | hover | frequent |
| Toggle highlight slide (.32s), CTA colour crossfade | tap Hold/Break | standard |
| Spinner | a transaction is pending | while pending only |
| Check stroke draw | bet placed | once per bet |
| Inline error shake (.32s) | a new error | once per error |
| Week tile flip | a day settles | once a day |
| Settle: tile grows into the card (FLIP .52s), coin turn, stamp wipe, 70/30 fill, count-up, confetti on a win | a day settles while you watch | the peak |
| Hero scene draw (2.4s) and stamp | scrolled into view, or Replay | once |
| How-it-works drawings | scrolled into view | once |

`infinite`: 3 in CSS. The live dot's breathe (the one allowed loop), the spinner (only while a transaction is pending), and the old `.iso` drift, which is no longer rendered. `ease-in` without `-out`: 0. `scale(0)`: 0. `prefers-reduced-motion` turns all of it off; wipes, draws and fills show their end state.

**6c Colour.**
- Green appears only for Hold (sides, the band, held days, the live dot) and orange only for Break (sides, edges near or past, broke days).
- The orange zone in the chart appears only when the price is within 25% of the band from an edge, or past it.
- Off-white is the one primary button per panel.
- Token avatars are low-chroma gradients that carry no state.

**6d Space.** The check looks for column bottoms more than 64px apart and for holes over 48px inside a card. It ran on `/`, `/launch`, `/sim` and `/new` at 1440 and 390.
- **390:** clean on every route.
- **`/`:** clean at both sizes.
- **1440, `/launch` and `/sim`:** the slip column ends 349px above the feed. It is sticky (top 80px), so it stays beside the chart while you scroll.
- **1440, `/new`:** the preview ends 433px above the form. It is sticky by design, so it follows the form.

**6e Lifecycle.**
- Markets are read every 4s, and again when the tab comes back.
- Paths are read with each markets read, fetching only new blocks.
- The user's own pools are read every 8s.
- The hero falls back in this order: top open, paused, closed market; the recorded scene when every week is over; the same scene when offline. It never shows an empty-state sentence.

**6f Broken-feeling.**
- `/launch` and `/sim` use the same Nav as `/` and `/new`.
- The launch rail moves to its own row.
- The dev "N" badge is off.
- "(local fork)" is stripped from the network chip; the full name stays in its title.

**6g Small numbers.** Floors live in `engine/floors.ts`:
- hero money ≥ $1,000;
- a card's pot ≥ $100, otherwise "Be first to bet today";
- LPs earned ≥ $100.

These are placeholders, set against this fork's week (pots $560 to $10.8k).

## 7. Self-check
- `npm run typecheck`: pass. `npm run build`: pass (every route static, 104 kB first load).
- Playwright and Brave screenshots of `/`, `/launch?launch=pump`, `/sim?case=awake`, `/new` at 1440×900 and 390×844 (touch): horizontal overflow 0 on all 8, console errors 0.
- Bugs found and fixed while looking:
  - Whitespace was lost in the flex status lines ("settles in4h").
  - The settle card fired on load when the chain caught up. It now plays only for the day that just ended, and only 4s or more after load.
  - The `.why` class collided with the score's own.
  - The chart legend still showed hatching.
  - The phone hero was too tall: the market card now starts on the first screen.
- Not done:
  - The share card is "Copy post" text, not an image.
  - Wrong-network auto-switch is unchanged (it lives in `engine/chain.ts`).
  - The phone sheet has no drag-to-dismiss.
