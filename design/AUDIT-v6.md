# UI audit: Hold or Break v6 prototype (28 Nov 2026)

**Method:** the ui-audit skill in autonomous mode. Steps:
- **Rules.** Collected from design-process sections 6 to 6f and the WRITING.md copy rules.
- **Grep.** Ran the source patterns.
- **Real-click walk.** At 1440×900 and 390×844 touch (`/tmp/hobaud/audit.js` plus `/tmp/hob6/walk6.js`). It covers:
  - every jump case;
  - all 3 roles;
  - the info dialog;
  - the error state;
  - the LP empty state;
  - chart scrub;
  - the other launches;
  - week over.

Checked against `prototype-v6.src.html` on 28 Nov.

**Grep results:**
- em dashes in copy: 0;
- `infinite`: 0;
- `ease-in`: 0;
- `scale(0)`: 0;
- reduced-motion: 1;
- `transform-origin`: 0 (see #8).

**Summary:** 21 findings. 16 Ship, 5 Skip. #18 to #21 came from the second walk after the first fixes went in.

## Real bugs
| # | Finding | Rule | Verdict |
|---|---|---|---|
| 1 | During the final 6 hours, the "why" line breaks into 4 columns on the phone ("Average / since / 18:00:" stacked). Its text nodes are flex items. | Fidelity, layout | **Ship**: wrap the text in one span. |
| 2 | At week over, the Today/Week toggle says "Today" while the chart shows the week. The control lies. | One control per job (6d) | **Ship**: switch the toggle to Week at the end. |
| 3 | On the phone, the band labels collide with "Final 6h decides" at the top and with the time axis at the bottom. | Labels never collide (6f) | **Ship** (design options below). |
| 4 | On the phone, the scrub readout vanishes the moment the finger lifts, so a tap shows nothing. | A chart has a readout that follows the finger (6f) | **Ship**: on touch, keep the readout for 2.5 s after the finger lifts. |

## Fixes that touch every visit
| # | Finding | Rule | Verdict |
|---|---|---|---|
| 5 | The page loads on day 1, paused, with an empty week strip: you can't bet and the strip shows nothing. | Prototype fidelity: the first case shows the most features | **Ship**: load on the first open day, with day 1 already in the strip, and keep playing. |
| 6 | After 18:00 the slip repeats "If today ended now: Hold", which the score strip already shows. On the phone, "Bets closed" opens a sheet that repeats what's behind it. | Nothing twice; every tap earns its place | **Ship**: the closed slip shows what each side pays now plus your bets. The phone bar is a status line, not a button, unless you have bets today. |
| 7 | At week over, the laptop slip is an empty card ("Week over" and nothing else), so the action home is empty at the end. | Peak-end: end on what to do next (6b); no holes (6d) | **Ship** (design options below). |
| 8 | "How a day works" opens as a centred modal on the phone and pops from the centre on the laptop. | Origin awareness: phone sheets rise from the bottom; popovers grow from their trigger (6b) | **Ship**: a bottom sheet on the phone; on the laptop it grows from the (i). |
| 9 | The LP empty state shows the 30% rate and the total for all LPs, but not what *your* $1,000 would earn. | Show what a rate buys (6e) | **Ship**: "Your $1,000 would earn: from bets today, from swap fees". |

## Copy
| # | Finding | Rule | Verdict |
|---|---|---|---|
| 10 | Stray " ." before the (i) button ("−48% . (i)"). | Copy | **Ship** |
| 11 | "CAP $10.0K" in the info dialog: an uppercase label used as a value. | Copy | **Ship**: "· cap $10k" in muted body text. |
| 12 | At week over, "Breaks this week paid LPs $4,758" is wrong, because calm days pay LPs too. | Honest numbers | **Ship**: "Bets paid this pool's LPs $4,758 this week." |
| 13 | "Copy post" has no link, so a reader has nowhere to land. | Every entry point | **Ship**: add the launch link (placeholder domain, marked in code). |

## Second walk (after the first 13 fixes)
| # | Finding | Rule | Verdict |
|---|---|---|---|
| 18 | The (i) button can't be clicked while the game plays. The why line was rebuilt every frame, so the button kept being replaced under the cursor. | Every tap works (6f) | **Ship**: the button is static; only the text span updates, and only when the text changes. |
| 19 | Closed dialogs were only faded to 0, so Tab could still reach their buttons, and a window resize made the info dialog flash. | Hidden means hidden (6f) | **Ship**: closed dialogs and sheets get `visibility:hidden` once the fade ends (0.32 s). |
| 20 | At week over the feed header still says "6 betting today". | Honest windows (6f) | **Ship**: hidden once the week is over. |
| 21 | On the phone at week over, "Watch the next launch" shows in the dialog and on the dimmed bar behind it | Nothing twice | **Skip**: the bar is the action home after the dialog closes, and the scrim makes clear which one is live. |

## Skipped
| # | Finding | Why skipped |
|---|---|---|
| 14 | Every feed row colours its side (Hold green, Break orange), so the hue count is high | pump.fun and Polymarket feeds colour buys and sells. The feed is where the eye scans sides, so trust the reference. |
| 15 | "0%" is the hero number at 00:00 | It's a live price, not an empty state, and it moves within seconds. |
| 16 | The error state puts "More than your balance." under a disabled CTA | It's clear, and it sits next to the input. A "Max" chip is nice to have, not needed. |
| 17 | The phone bar has two saturated buttons plus the verdict word | The two choices *are* the action (the Polymarket pattern), and the paused state takes the colour away. |

## Design-process pass on the two fixes that need a real choice

### #3 Band labels
- **A. In-chart labels, right side (now):** collide with the header and the axis on the phone.
- **B. In-chart labels, left:** collide with the price line, which starts at the left.
- **C. Axis tags (TradingView / Hyperliquid price lines):** the band edges become two filled tags on the right axis ("+92%", "−48%"), and normal ticks within 16 px of a tag are dropped. The word "Break" lives in the why line ("Breaks above +92% or below −48%").
- **D. A legend row above the chart:** repeats the why line (nothing twice).
- **E. Labels just inside the band:** the price line runs through them most of the time.

**Pick C.** Nothing ever overlaps the plot, it's the pattern traders already read, and it removes the duplicate text.

### #7 Week-over action home
- **A. Empty card (now):** a hole.
- **B. Your week receipt:** bets placed, days won, net, plus one CTA "Watch the AXIS launch".
- **C. A "See the week" button that reopens the dialog:** repeats the dialog.
- **D. Every bet listed by day:** too long; the strip already shows the days.
- **E. An inline share card:** repeats "Copy post" in the dialog.

**Pick B.** It ends on what to do next, has one CTA, and fills the slot with the viewer's own numbers. LP and team views get the same CTA under their own week totals.
