# The look of the v6 page: design pass

28 Nov 2026. This pass covers fonts, type sizes, colour, the background and components. The user's call:

> fonts, colours, background, buttons, components, typography: none of it was designed, and no options were given

That is fair. The earlier passes designed layout and flow; the visual system was never designed.

## 0b. Kind

This is a page and its visual system (a redesign of the look, not the layout), so sections 1 to 7 run as written. The layout, copy and flow from DESIGN-v6 and DESIGN-v6-read stay. This pass changes how the page looks, not what it says.

## 1. Job and budget

- **The page's one job:** read today's launch day, decide Hold or Break, and bet. Then watch the last 6 hours decide it.
- **Who sees it:**
  - a trader on a phone, mid-scroll, deciding in about 10 seconds;
  - a judge watching a projector or a laptop from 3 m away;
  - an LP or a team member checking what they earned.
- **The one focal point:**
  - before 18:00, the chance it breaks ("Break 63%");
  - after 18:00, the verdict ("HOLD" or "BREAK").
  - Everything else is subordinate. Second is the chart (price against the band); third is the action (the slip, or the pinned bar on a phone).

**What's wrong today, measured on the 1440 px and 390 px screenshots:**

- **Three equal heroes.** "37%" Hold, "63%" Break and "−6.8%" today are all 28 px Space Grotesk at one weight, so the eye has nowhere to land first.
  - The ticker, the thing you're betting on, is 16 px, smaller than all three.
  - The type scale is 11 / 12 / 13 / 14 / 16 / 28 / 40, with no step between 16 and 28 and no family contrast.
- **Fonts.** Space Grotesk plus Inter is the default crypto-template pair. It has nothing to do with "a match day" or "a forecast", which is what this product is.
- **Background.** One flat `#0d0f13`: no depth, no light, no sense that something is live. Cards are `#14171d` on `#0d0f13`, a 1.1:1 step, so the page reads as one grey slab.
- **Colour, counted on the laptop screen:**
  - Green appears in 9 places: the Hold %, the bar, the band fill (about 25% of the chart), 2 axis tags, the price dot, the "If today ended now" verdict, the Hold side and "Hold $50".
  - Orange appears in 6 places: the Break %, the bar, the selected Break side, the CTA, and 2 feed words.
  - Green is the loudest thing on screen, yet it isn't the focal point.
- **Components.**
  - The buttons, chips, day squares and side cards all use the same 1 px border, `#1b1f27` fill and 8–12 px radius, so nothing reads as pressable versus informational.
  - The CTA has no weight beyond its colour.
- **Posting.** What does a user post from here? A screenshot of the Read ("63% it breaks, and it pays 4×"), or the week stamp ("3 held · 4 broke"). Today neither looks like something you'd share.

**Common to every option below, a type system:**
- **One display size for the focal number:** 64 px on laptop, 48 px on phone.
- **Number L:** 24 px on laptop, 20 px on phone, for today's move.
- **Ticker:** 22 / 20.
- **Body:** 14; small 12; label 11, uppercase.
- **Hold %** in the Read drops to 14 px beside the bar. The bar already shows the split. This is the Polymarket rule: one "% chance" number, not two.
- **Band fill:** drops from 12% to 6–7% alpha. The two edges carry the band, so green stops flooding the chart.
- **Chart text** uses the option's number font, not hard-coded Inter.

## 2. References

**Everyday apps with the same job:**

1. **A live match centre** (FotMob, Cricbuzz, ESPN): one huge scoreline, the match clock, a momentum graph and an events feed.
   - FotMob's first phone screen holds 4 sections: score, momentum, key events, lineups tab.
   - Ours holds 5: bar, header, Read, chart, week strip. So the density is right; the hierarchy and the look are what's missing.
   - Taken: a condensed scoreboard numeral, team colours as solid blocks, a floodlit background.
2. **Apple Weather / Google Weather:** "Chance of rain 63%" is literally our Read ("chance of Break 63%").
   - The sky behind the screen changes with the forecast. One huge light-weight numeral, glass cards on a gradient.
   - Taken: the background follows the state, and the hero is a thin, giant number.

**Strong products:**

- **Polymarket:** one big "% chance" per market, Yes/No buttons carrying their price.
  - Taken: one chance number, the price on the button.
- **Robinhood:** the whole UI turns green or red with the day's move; the chart owns the screen.
  - Taken: colour follows the state (option D).
- **Hyperliquid and Bloomberg:** monospace numbers, hairline grids, small uppercase labels, density.
  - Taken: option B.
- **The FT and The Economist charts:** warm paper, a serif headline, ink lines, one red.
  - Taken: option C, and a light UI that stands out in a hackathon full of dark ones.
- **pump.fun and Stake:** chunky pressable buttons, high energy.
  - Taken: option E's 3D press buttons.

## 3. Five options

Each option is a full look on the same page and layout: fonts, colour tokens, background, components. "Now" stays in the switcher for comparison.

**A. Floodlight** (match night; FotMob plus a stadium)
- **Fonts:** Barlow Condensed 600/700/800 for numbers and headings; Barlow for text.
- **Colour:**
  - page `#080b12`, card `#0f1420`, raised `#161c2b`;
  - text `#f2f4f8`, muted `#8f9ab0`;
  - Hold `#2fe39a`, Break `#ff5a2a`.
- **Background:** two floodlight cones from the top corners (cool white, 9–10% alpha) and a dark vignette at the bottom. Static; it only adds depth.
- **Components:**
  - 8 px radius;
  - condensed uppercase scoreboard numbers ("BREAK 63%");
  - the side buttons are team kits: solid colour when picked;
  - the day strip reads like a scoreboard row;
  - a 14 px Read bar.

**B. Desk** (trading terminal; Hyperliquid)
- **Fonts:** IBM Plex Mono for every number, label and button; IBM Plex Sans for sentences.
- **Colour:**
  - page `#06080a`, card `#0b0e12`, raised `#11151b`;
  - hairlines `#1a2028`;
  - Hold `#3ddc97`, Break `#ff7b3a`.
- **Background:** a 20 px dot grid (6% white) that fades out down the page, like graph paper under the chart.
- **Components:**
  - 4 px radius, hairline borders, uppercase 10.5 px mono labels;
  - outline buttons that fill only when chosen;
  - the densest option.

**C. Paper** (editorial light; the FT)
- **Fonts:** Instrument Serif for the hero number, ticker, verdict and headings; Inter Tight for UI.
- **Colour:**
  - paper `#f3efe6`, card `#fffdf8`, ink `#17150f`, muted `#6b6455`;
  - Hold `#0e7a4f` (forest), Break `#e0461c` (vermilion).
- **Background:** paper grain (SVG noise at 5%) with a faint warm fade at the top.
- **Components:**
  - 14 px radius cards with ink hairlines;
  - a big serif number ("63%") like a newspaper headline stat;
  - filled ink CTA, coloured by side;
  - the only light option.

**D. Forecast** (the weather; Apple Weather plus Robinhood) *(the bold one)*
- **Fonts:** Bricolage Grotesque for display (the hero at weight 300, giant and thin); Manrope for UI.
- **Background is the state.** A sky gradient behind the whole page, set by the day:
  - **calm** (Break under 30%): deep teal dusk;
  - **awake** (30% or more): amber;
  - **bets paused** (outside the band): storm orange-red;
  - **final 6 hours:** indigo night;
  - **week over:** neutral.
  - It changes only when the state changes (a real event), with a 1.2 s crossfade. It never loops.
- **Components:** glass cards (12% white border, 18 px backdrop blur) and 18 px radius. Hold and Break stay green and orange.

**E. Arcade** (degen; pump.fun plus Stake)
- **Fonts:** Rubik 500–900, rounded and loud.
- **Colour:**
  - violet-black page `#120d1d`, card `#1b1528`;
  - Hold `#3cf2a0`, Break `#ff6a2b`.
- **Background:** halftone dot fields fading in from two corners, with a violet wash at the top.
- **Components:**
  - every button has 4 px of depth (a darker bottom edge) and presses down 3 px;
  - pill chips, 14 px radius;
  - day squares as tiles with depth.

## 4. Debate

- **A. Floodlight.**
  - Gains:
    - the strongest fit to "a match day", which is the product's own metaphor (7 rounds, a scoreline, a live feed);
    - condensed numerals let the 64 px hero fit on a 390 px phone without wrapping;
    - the floodlights give depth without decoration.
  - Loses: sports styling can feel like a betting site, which matters to a Uniswap judge. Condensed text is weaker below 13 px, so body text stays in Barlow, not Barlow Condensed.
- **B. Desk.**
  - Gains:
    - the most credible to DeFi judges;
    - mono numbers never jitter while they tick;
    - the densest layout, best for LPs.
  - Loses: least exciting. "Things happening" has to come from the feed alone, and a new user may read it as a tool, not a game. It's closest to what we have now, just more disciplined, so it's the obvious option.
- **C. Paper.**
  - Gains:
    - instantly different from every dark hackathon entry;
    - the serif hero number looks like a headline stat, which suits the Read's honesty ("21 of 33 days like this broke");
    - best on a projector, since light UIs survive washed-out projectors and dark ones don't.
  - Loses: crypto users expect dark, and some will read light as "not a trading app". Orange on paper needs a darker vermilion (`#e0461c`, 4.0:1 on white). That works for large text and fills but is borderline for small text, so small Break text uses `#c23a12`.
- **D. Forecast.**
  - Gains:
    - the background finally means something: you can tell the state of the day from across the room;
    - the weather metaphor makes the Read instantly understood ("63% chance it breaks" next to "63% chance of rain");
    - the most memorable, the bold one.
  - Loses:
    - glass with backdrop blur costs GPU on cheap phones;
    - text contrast on glass has to be checked per state;
    - a full-screen colour change is a lot of motion, so the frequency gate applies: at most one change per real state change, about 4–6 a day.
- **E. Arcade.**
  - Gains: the most fun to press; 3D buttons make the action obvious.
  - Loses:
    - it fights the honesty story (backtests, fair price) and reads like a casino;
    - Rubik at 900 is heavy, so the hierarchy collapses into "everything loud";
    - the weakest fit for a Uniswap judge.

**Recommendation: D (Forecast)**, built on A's type discipline.
- It is the only option where a design element carries information: the background is the state of the day.
- It matches the Read's own language: a chance, like a forecast.
- If D's glass costs too much on a phone, A is the fallback.

## 5. The pick

`design/options-v6-look.html` shows all five plus "Now":
- on the real page, laptop and phone side by side;
- with a case switcher: awake morning, bets paused, final 6 hours, the bet sheet, week over;
- with each option's gains and losses beside it.

**Picked: D. Forecast** (28 Nov). It is built as the default look; `?look=N` shows the old page and `?look=A`–`E` the others.

## 6 and 7. Build and self-check

- **Contrast:** the first cut failed on the bright skies (muted text 3.7:1, faint 2.5:1, Break 2.4:1). The cards became dark glass (`rgba(7,11,16,.40)`), muted and faint went up to 74% and 56%, and Break moved to `#ff8352`. Measured on every sky:

  | Text | Contrast |
  |---|---|
  | Main text | at least 11.2:1 |
  | Muted | at least 6.5:1 |
  | Faint | at least 4.4:1 |
  | Hold | at least 7.5:1 |
  | Break | at least 4.9:1 |

- **Dead space:** 0 findings across 6 cases × 2 widths. **Console errors:** 0.
- **A bug found later:** a `//` comment swallowed the line that turns the look on, so the page fell back to the old look unless a case set it. Fixed 28 Nov.
- **The next pass** (less text, How it works, the live chart, the animated background) is `DESIGN-v6-simple.md`.
