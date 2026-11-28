# Hold or Break v6: launch page, full design-process pass (28 Nov 2026)

v6 changes the product, so the page is redesigned from scratch:
- 7 daily rounds instead of one week-long bet;
- bets pause while the price is outside today's band;
- the losing side pays 70% to the winners and 30% to the LPs;
- the team puts money on Hold every day.

## 0b. Kind
A page (redesign). Sections 1 to 7 as written.

## 1. Job and budget

**The page's one job:** show whether *today* is holding or breaking, and let you take a side in one tap while bets are open.

**Who sees it:**
- traders (the main viewer);
- LPs (deposit, and see today's cut);
- the token team (see its daily Hold money);
- judges watching the demo, who are new viewers.

**Space budget on a 390 px phone (first screen = 844 px):**
- Header and launch rail: about 100 px, one row each.
- Score strip (today's verdict, % move, countdown): about 120 px.
- Today's chart: about 240 px. It is the focal point.
- The week strip, 7 squares (Cricbuzz's "this over"): 48 px.
- The live feed starts below it.
- A pinned bar sits at the bottom: two odds buttons, 64 px.

That makes 5 sections on the first screen, so it passes the density rule (3 or more).

**The one focal point:** today's chart. The price line runs against today's band, with the live verdict "If today ended now: BREAK". Everything else is quieter.

**Numbers, and why each is shown:**

| Number | So what, for this viewer |
|---|---|
| Today's move, in % from the day's open (+12%) | Where we are against the band |
| Band edges (Break above +22%, below −18%) | What has to happen for Break |
| Time left today, and the state (open, paused, closed) | Can I bet now, and how long it has to hold |
| What each side pays (Break pays 9.2×) | What I win per $1 |
| Your bets today, and "if it ended now" | My money |
| LPs' cut today if it ended now (LP view) | What I earn today |
| The week strip (5 held, 1 broke, today live) | The story so far, and the streak |

**Demoted behind a tap:** raw pot sizes, the fee yield, pool liquidity, the Break cap, the extra fee on pushes.

**What people post from here:**
- traders: "Called the Break on PANGEA day 4: 9× 🎯";
- LPs: "Made $84 from bets on my own pool today";
- the team: "PANGEA held 6 of 7 days".

Each post links to the launch page, which is how a new person arrives.

## 2. References

**Everyday app first: Cricbuzz or the bet365 in-play match page.** A launch week is a 7-day Test match, and each day is a session with its own result.

Cricbuzz's first phone screen shows 5 sections:
- the score header (team, score, run rate);
- a "this over" strip of balls;
- a live win-probability bar;
- tabs (Commentary, Scorecard);
- the first commentary lines.

bet365 in-play's first screen shows:
- the score header;
- a match-tracker animation;
- market tabs;
- 3 or 4 odds buttons;
- and, while a market is SUSPENDED, a padlock on the odds buttons.

Ours has 5 sections. That's dense enough.

| Reference | Exact element taken |
|---|---|
| Cricbuzz | The "this over" ball strip becomes the week strip: 7 squares, coloured by result, today pulsing |
| bet365 in-play | SUSPENDED odds with a padlock when the price leaves the band; the bet slip pinned to the bottom |
| Polymarket | Two outcome buttons, each showing what $1 pays |
| Stake Crash | A live × tag riding the tip of the line |
| Robinhood | The 1D / 1W range toggle on the chart, and a scrub readout that follows the finger |
| pump.fun | A live feed with handles and amounts |
| Hyperliquid | Laptop layout: chart on the left, ticket on the right |

## 3. Five options

1. **A. v5 plus day tabs (the obvious one).** The same page with Day 1 to Day 7 tabs above the chart.
2. **B. Match centre (Cricbuzz).** The week strip sits under the score strip and is tappable. Today's chart has a "Today / Week" toggle. Odds buttons are pinned, and a padlock shows while paused.
3. **C. Daily cards (Polymarket).** A vertical list of 7 day-cards, each a question ("Will PANGEA hold on day 4?") with a mini chart and odds. Today's card is open.
4. **D. Tunnel (the bold one).** A full-bleed live chart where today's band is a glowing tunnel. A countdown ring to midnight sits around the price tag, and the odds buttons float on the chart. The week strip runs along the bottom edge like a streak counter.
5. **E. Board (pump.fun).** A grid of today's rounds across all launches, each card a mini band plus odds; you bet inline.

## 4. Debate

- **A loses.** Tabs hold lists of the same kind, but 6 of the 7 tabs would be finished days that nobody browses. The tabs cost a row and show nothing live.
- **C loses on phone density.** 7 cards, each 200 px or more, push today's action off the first screen. Finished days are history; they should fold away, not be cards.
- **E loses as a page.** It is a different job: "what's out there", not "this launch". It survives as the slim launch rail in the header, one row tall.
- **D gains drama but loses clarity.**
  - A countdown ring plus floating buttons over the chart make two loud things.
  - The buttons hide the line at the moment it matters most.
  - A glow breaks the "no glows" rule.
  - Keep its idea of padlocked odds over the chart, and drop the ring.
- **B wins:**
  - one focal point (today's chart);
  - the week strip says the story in 48 px;
  - the action has one home (the pinned odds and the right-rail slip);
  - the padlock makes "paused" obvious without any text.

**Pick: B, with D's padlock on the odds buttons and the E rail.** Following the user's standing instruction ("pick yourself"), I made the pick. The options page with all five as phone mocks is `options-v6.html`.

## 5. Pick
B (match centre), as above.

## 6. Build rules: how each one was applied

- **One CTA per panel.** The slip has one button, and it changes with the state:
  - "Bet $50 on Break";
  - "Opens if it comes back inside";
  - "Bets closed".
- **Copy.** One fact line, the action, one quiet line. Every term is defined at first use behind (i) "How a day works", in 4 numbered steps.
- **Progressive reveal.**
  - At rest: the verdict, today's move, the band edges, the countdown and the odds.
  - One tap away: pot sizes, the Break cap, the 70/30 split (behind (i)), and each past day's detail (tap a square).
- **Notices are toasts.** A toast shows when a day settles ("Day 4 broke at +133%. You got $3.74.") or when you add liquidity. Toasts clear on a jump.
- **Lists that grow.**
  - Your bets: 2 for today, then "+N more today", then one line "Earlier days · N bets · net".
  - Feed: 6 rows, then "+N earlier".
- **Nothing twice.** "Paused" used to appear 3 times on the laptop; now the phase line says it once.
  - The slip header stays "Today: Hold or Break?" with a small "paused" label.
  - The why line was reworded to "Break needs it to stay out here from 18:00 to 24:00".
- **Phone density.** 5 product sections on the first 390 px screen:
  - the rail;
  - the score strip;
  - the chart with its range control;
  - the week strip;
  - the start of the feed.
  The odds bar is pinned.
- **Every constant has a source or is marked as a placeholder** (top of the script):
  - team $5k a day: placeholder;
  - pool $400k: placeholder;
  - Break cap $10k a day: placeholder;
  - the 30% LP cut and the 2% / 0.5% band fees: rules v6.

## 6b. Motion

- **Frequency gate.**
  - Odds and countdowns update with no animation.
  - Feed rows: one 280 ms ease-out drop-in for the newest row only.
- **Confirm success.** The Bet button turns into "✓ $50 on Break" in place for 1.4 s. The new row grows into "Your bets" from 0 height, and the balance bumps.
- **Peak (a day settles, 7 times a week):**
  - the verdict word re-enters with a mask wipe;
  - the day's square lands (0.9 → 1.04 → 1);
  - the balance bumps as a secondary action;
  - a toast shows your result.
- **End (week over):** a dialog with a mask-wipe stamp "3 held · 4 broke", the 7-square strip, your net, and "Copy post", which turns into "✓ Copied". Its last line links to the next launch; the flow never ends on an empty screen.
- **Play/pause** icons crossfade with a 4 px blur and scale .8 (180 ms).
- **The phone sheet** rises from the bottom edge (320 ms ease-out) and closes 700 ms after a bet, once the confirm is seen.
- **Grep results:** 0 `infinite`, 0 `ease-in`, reduced-motion respected, no `scale(0)`.

## 6c. Colour

- **Meanings:** green = Hold or inside the band; orange = Break or outside the band. Nothing else is coloured.
- **Rarity:**
  - calm days in the week strip are neutral, and only broke days are orange;
  - in the launch rail, HOLD is grey and only BREAK is orange;
  - band labels are grey (the band's fill already says green).
- **The price line is white inside the band and turns orange the moment it is outside,** the same meaning as everywhere else.
- **While paused, the odds buttons go neutral with a padlock,** so the screen loses its colour exactly when you can't act.

## 6d. Space
- `space.js` (`dead-space.cjs` adapted to this page) ran on every jump case × every role × 1440 and 390: **0 findings**.
- The laptop slip ends short of the main column instead of stretching ("let the column end short").

## 6e. Lifecycle
- **Bets are repeatable,** so there is never a done stamp. You get a count, "+N more today", and an "Earlier days" net.
- **Adding liquidity is repeatable** ("Add $1,000 more"). New liquidity starts earning from bets at the next midnight, and the slip says so.
- **Who moves each number:**
  - the replay clock moves the price, odds and verdict;
  - the scripted crowd moves the pots and the feed.
  In the product these come from pool events and refresh live.
- **Over time:**
  - launch (00:00, day 1);
  - open;
  - paused;
  - final 6 h;
  - settle (each midnight);
  - week over.

  Each one has its own copy in the phase line, the slip and the pinned bar.

## 6f. Things that feel broken
- **Pinned bar:** sits on the real bottom edge (gap 0 px, touch emulation).
- **Control heights:** all demo-bar controls are 32 px.
- **The chart:** has times on the axis (00:00…24:00, or D1…D7), a Today/Week range control attached to it, and a scrub readout that follows the finger.
- **Wrong network:** not modelled; the prototype has a demo wallet. Spec for the build: tapping Bet switches to Unichain first. If the wallet refuses, the line under the button says "Your wallet couldn't switch to Unichain. Add it in your wallet's settings, then tap again."

## 7. Self-check
- **Real-click walk** (`/tmp/hob6/walk6.js`) at 1440×900 and 390×844 touch:
  - open a day, bet Break $50, then bet Hold $10 (repeat);
  - paused case;
  - add liquidity as an LP;
  - a day settles;
  - a wild day settles;
  - Week view;
  - tap a past day;
  - week over;
  - the team view;
  - the other two launches.

  Result: **overflow 0, console errors 0**, and the live number moves between two reads 2 s apart.
- **Compared to the references:**
  - the padlocked odds read like bet365's SUSPENDED state;
  - the week strip reads like Cricbuzz's over strip;
  - the chart and slip split works like Hyperliquid.

## Product findings from building it (honest)
1. **Day 1 of a pump is over in an hour.** Real meme launches leave any day-1 band within 1 to 3 hours, so bets pause almost at once. That's fair (no free money), but the demo's betting moment belongs on day 2 or later. The jump cases pick the first day with 6+ open hours.
2. **Early Break bets get huge odds.** With the team's $5k on Hold and few Break bets, a first Break bettor sees 70× to 350×. This is honest parimutuel maths and it works as the early-bird reward. It looks wild, so the pitch should say it out loud.
3. **LP income from bets is small in dollars.** On a $400k pool, $1,000 of liquidity earned about $4 from bets in PANGEA's week, about 0.4% a week. That beats nothing, but it's a bonus, not a reason to LP on its own. Bigger team money or more betting volume scales it.
4. **Hold pays about 1.0× to 1.1×** because the team's money dominates the Hold side. "Beat the team" is the game for traders; Hold is the favourite.

## 8. Audit pass, then design-process again (28 Nov)
**Audit.** The ui-audit skill ran in autonomous mode. It found 21 findings: 16 Ship and 5 Skip. All Ship fixes are applied. The full list is in AUDIT-v6.md.

**Two findings needed a real design choice,** so each went back through the options and debate steps:
- **Band labels:** pick C, axis tags.
- **Week-over action home:** pick B, a "Your week" receipt plus one CTA.

**What changed in the prototype:**
- **Loading:** it loads on the first open day and keeps playing, with day 1 already in the strip.
- **Chart band edges:** the edges are now axis tags ("+92%", "−48%"), and nothing overlaps the plot.
- **Phone chart:** a tap on the chart keeps the readout for 2.5 s.
- **Week over:** the toggle switches to Week; the slip shows "Your week" with "Watch the next launch"; the copy is honest about LPs; the post carries a link.
- **After 18:00:** the slip shows what each side pays plus your bets. On the phone, the bar is a status line unless you have bets today.
- **Info:** a bottom sheet on the phone; on the laptop it grows from the (i).
- **LP empty state:** shows what your $1,000 earns, from bets and from swap fees.
- **Bug fixes:** the (i) is clickable while playing; closed dialogs are hidden from Tab.

**Checks after the fixes:**
- walk6, laptop and phone touch: overflow 0, errors 0, phone bar gap 0.
- Dead-space script: 0 findings across all cases and roles.
- audit.js: errors 0, and the closed phone bar is not a button.
- Ghost check: the info dialog is at opacity 0 within 400 ms of closing and stays hidden at week over.
