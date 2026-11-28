# Hold or Break v6: the Read (28 Nov 2026)

**Asked:** "what is their source? How can they predict it? Is there a clear learning curve?"

**Answer built here:**
- a Read on the launch page: how often days like this one broke, and why;
- payouts shown next to their fair price;
- launches ranked by how awake they are;
- a 3-step "how to read a day".

**Data:** `backtest/read_table.py` → `read_table.json`. That's 252 days from 36 real Base launches, run under the v6 rules.

## 0b. Kind
This is a panel added to a page that already exists (the Read), plus changes to two existing pieces (the launch rail and the info dialog), plus a first-visit nudge. So I ran section 0c for placement, then sections 1 to 7.

## 0c. Placing it on the existing page
1. **The page's job:** watch one launch's day and decide Hold or Break before 18:00, then watch it settle.
2. **The phone hierarchy today** (390 × 844, measured), top to bottom:

   | Section | Top (px) | Height (px) |
   |---|---|---|
   | Prototype bar (demo only) | 0 | 49 |
   | Header + launch rail | 49 | 102 |
   | Who line | 166 | 28 |
   | Verdict ("If today ended now HOLD") | 207 | 32 |
   | Band line | 243 | 20 |
   | Chart head | 267 | 40 |
   | Chart | 311 | 230 |
   | Week strip | 549 | 104 |
   | Feed | starts at 670 | |
   | Pinned bar | 771 | 73 |

   That's 5 sections on the first screen.
3. **The element's job:** give the trader the one input they decide with: how often days that looked like this broke, and what made it look like this.
   - **Who uses it:** traders mostly. The team reads it as risk to its Hold money. LPs read it as "today might pay".
   - **Rank:** it is the decision input, so it outranks the chart, which is only the evidence.
4. **The data truth:**
   - **Source:** `read_table.json`. Each cell is a window (00–06, 06–12, 12–18) × yesterday (launch, broke, held) × now (awake, calm), plus "outside the band" per window. A day counts once per cell.
   - **Honest label:** "21 of 33 days like this broke", not "64% chance". It is a count from history, not a promise.
   - **Small cells:**
     - A cell with fewer than 8 days pools across "yesterday" and says so in the info.
     - The % uses (b + 0.5) / (n + 1), so 0 of 149 shows "<1%", not 0%.
   - **What "live" means:** the Read changes only when a signal changes: the window rolls over, the price goes awake or calm, or it leaves or re-enters the band. No fake ticking.
   - **The sample has a known bias:** these are launches that survived to a top-pools list (survivor bias). This is stated in the dialog.
5. **Placements, each with its cost on the phone:**
   - **A.** A forecast row under the verdict: +60 px.
   - **B.** A Hold/Break bar in the verdict's slot, plus a chip row: +30 px.
   - **C.** Inside the bet buttons: 0 px.
   - **D.** A sentence card under the chart: +96 px, off the first screen.
   - **E.** Inside today's square in the week strip: 0 px.
6. **Previews:** `options-v6-read.html` shows the real 390 × 844 phone, with an option switcher and a moment switcher (calm, awake, paused).

## 1. Job and budget
- **The one job:** answer "is this coin awake, and is the price worth it?" in 5 seconds.
- **Budget:** at most +40 px on the phone's first screen. The chart stays above the fold, and the feed may slip by one row.
- **Focal point:** the Break % on the bar. The bar replaces the "If today ended now" word before 18:00. That word always said HOLD at 00:00 and taught nothing, so it was the weakest element in the slot.
- **Why each number is shown:**
  - **Break % and "21 of 33":** the decision input, plus how much history is behind it.
  - **Three signal chips** (yesterday, awake or calm, time of day): the "why". They are the learning curve made visible.
  - **"fair 1.56×" next to "pays 2.31×":** the decision rule as two numbers side by side.
  - **The rail's "64%" per launch:** lets the trader find the awake coin.
  - **Dropped:** a separate "good price" verdict line. The two numbers already say it; the slip adds only a quiet "good price" when pays ≥ 1.15 × fair.
- **What the user posts:** "Called it: PANGEA was 64% awake, Break paid 2.3×." It's a skill brag ("smart"), not just a win.

## 2. References
**The everyday app with the same job:** a weather app.
- Apple Weather puts "chance of rain" under the temperature: one %, one icon, and the hourly row as the why.
- Its first screen holds 4 sections: the hero, the hourly rail, the 10-day list, and a map tile.
- Ours holds 5 before this change and 5 after. Its density comes from one number per tile and a horizontal hourly rail.

**Product references, and what each lends:**
- **Google / Cricbuzz match page:** the two-sided win-probability bar above the scorecard. It becomes the Hold/Break bar.
- **Polymarket:** the % beside Yes/No. It becomes the % on each rail chip.
- **bet365 / Cricbuzz form guide:** W/L chips. They become the signal chips, lit when a signal points to Break.
- **DexScreener / pump.fun "trending" sort:** it becomes the rail, ranked by how awake each launch is.
- **Robinhood "analyst ratings":** a % plus the count behind it ("21 of 33").
- **Betting exchanges** (Betfair "fair odds" tools): it becomes "fair 1.56×" next to "pays".

## 3. Five options
These are on the options page, each tied to its reference:
- **A. Forecast row** (Apple Weather)
- **B. Hold/Break bar** (Google/Cricbuzz win probability + Polymarket %): the bold one, because it replaces the hero
- **C. Inside the bet buttons** (Polymarket order panel): the obvious one
- **D. Coach sentence** (Robinhood "why it's moving")
- **E. Form strip** (Cricbuzz recent form)

## 4. Debate
- **A** gives two heroes: a big HOLD and a big 64%. Early in the day they seem to contradict each other ("HOLD" vs "64% broke"). It also costs +60 px. **Killed.**
- **B** gives one hero that answers the real question, and the chips sit right under it.
  - **Cost:** +30 px, because the bar takes the verdict's slot.
  - **Loses:** after 18:00 there is nothing to forecast. The verdict word returns to the same slot then, which is fine because the job changes at 18:00 (from "should I bet" to "who's winning").
  - **Colour:** adds one more place where both side colours appear. Acceptable, because the big coloured HOLD word it replaces was a side colour too.
- **C** costs nothing, but the why is hidden. On the phone, "BREAK 64%" reads like a price. **Killed as the main form; its "% per launch" idea moves to the rail.**
- **D** is a paragraph below the fold, and it tells you what to do instead of teaching you to read. **Killed.**
- **E** puts 11 px text on the one number you decide with, far from the buttons. **Killed.**

## 5. Pick
**B, plus pays-vs-fair on the buttons, plus the rail ranked by Break %.** The user said "pick yourself", so I picked after building the options page.

**Intro:** a first-visit toast, "New here? Read a day in 3 steps", with one action. The rule says notices are toasts, not panels. It opens the info dialog on a new "Read a day" tab. The dialog now has two tabs of numbered steps:
- **Read a day:** opened from the toast and from the "21 of 33" line;
- **Rules:** opened from the (i) on the band line.

**Crowd fix (a product correction, not decoration):** the scripted crowd now bets on value. Each bot compares (pays × chance) for both sides and mostly takes the better one. Before this, Break paid 70–350× early on calm days, which was dishonest. Now the odds settle near fair, the way a real crowd would push them.

## 6. Build rules: how each one was applied
- **One CTA per panel:** unchanged. The Read has no button. The "21 of 33" line is a quiet link to "Read a day".
- **Progressive reveal:** at rest, the trader sees the bar, the count and 3 chips. How it's measured, the sample and the caveats are one tap away (the "Read a day" tab).
- **Notices are toasts:** the first-visit intro is a toast with "Show me". The quiet-launch nudge ("Quiet day on AXIS. PANGEA is awake: Break 53%." [Go]) is a toast, once per launch per day.
- **Nothing twice:**
  - The bar replaces the verdict word before 18:00 instead of sitting beside it.
  - The (i) opens Rules and the count line opens Read a day: one dialog, two tabs, no second dialog.
  - "fair" appears once on each button. "good price" appears only in the slip, never on the phone bar.
- **Lists that grow:** the rail is ranked and scrolls sideways. It keeps the current launch in view after a reorder. At 50 launches it would need a "+N more", which is not built (3 launches in the prototype).
- **Numbers:**
  - Tabular figures throughout.
  - "<1%" and ">99%" at the ends.
  - Fair above 99× shows as "99×+".
  - Every constant has a source: READ comes from read_table.py; GOOD = 1.15 is a margin for the small sample, marked in code.
- **Honesty:**
  - "days like this broke", not "chance".
  - "If Break wins, at today's pots".
  - "Payouts move as others bet" in step 3.
  - "Survivors only" in the dialog.
- **Crowd:** the bots bet on value, so odds settle near fair. On calm launches Break pays 18–71× against a fair price of 99×+ (honestly bad). On awake mornings Break starts at about 4× against a fair 1.9× ("good price") and narrows as bets arrive.

## 6b. Motion
- **How often it's used:** the Read changes a few times a day, so it gets standard motion. The bar segments move with flex-grow over 0.45 s ease-in-out, because they move between two places.
- **Rail reorder:** FLIP, translateX over 0.3 s ease-in-out. It's interruptible because transforms retarget.
- **Toasts:** reuse the existing rise (0.3 s ease-out).
- **Dialog:** grows from whichever trigger opened it: the (i), the count line, or the toast's button area. On the phone it rises from the bottom.
- **Grep:** `infinite` 0, `ease-in` (not -out) 0, `scale(0)` 0. Reduced motion kills all of it (existing rule).

## 6c. Colour
New coloured elements, each with its meaning:
- **Bar:** green for Hold and orange for Break. These are the same two meanings as the side colours. It replaces the big coloured verdict word, so the hue count on screen is unchanged.
- **Rail:** labels are neutral. Awake launches are bright, calm ones faint. Orange is kept only for "outside the band now". Before this fix, two rail chips plus the bar plus the slip were orange at once.
- **Chips:** neutral. A lit chip is brighter, never coloured.
- **"good price":** text colour, no hue.
- **Blur test (laptop load):** the eye lands on "Break 53%" first, then the orange CTA. That's the intended order: read, then act.

## 6d. Space
- **Phone:** the score card grows by about 30 px. The chart stays fully above the fold, and the feed header is still on the first screen. Sections on the first screen: header with rail, the Read, the chart, the week strip, and the pinned bar (5, same as before).
- **Laptop:** the Read is capped at 460 px, so the % labels don't drift 700 px apart.
- **Dead-space script:** 0 findings across every case and role.

## 6e. Lifecycle
- **Who moves the Read:** the price path, the clock (window roll-over at 06:00 and 12:00), and yesterday's result. It's recomputed every frame, but the DOM is redrawn only when the shown values change.
- **Over time:**
  - before 18:00: the Read;
  - while paused: the Read switches to "days out here at this hour" (e.g. 31 of 37);
  - 18:00–24:00: the verdict word returns;
  - at week over: the verdict shows the week.
- **Repeatable:** the quiet nudge fires once per launch per day. The intro fires once per browser (localStorage, wrapped in try/catch).
- **Rail and nudge actions** keep the same moment. Switching launches no longer jumps the clock, so the "53%" in the toast is the "53%" you land on.

## 6f. Things that feel broken
- **Team view contradicted the Read** ("Calm day" next to "Break 53%"). Fixed: before 18:00 the team note reads from the Read.
- **The current launch scrolled out of the rail** after a reorder. Fixed: it scrolls back into view.
- **"pays 71×" at 00:15 looked like a locked price.** Fixed with "at today's pots" and the step-3 line.
- **Tested as a touch phone** (isMobile, hasTouch).

## 7. Self-check (real clicks, 1440 × 900 and 390 × 844 touch)
- walk6.js: overflow 0, errors 0, phone bar gap 0.
- space.js (dead space): 0 findings.
- audit.js: errors 0.
- ghost check: dialogs at opacity 0 after close.
- audit2.js (new pieces):
  - the rail reorders while playing;
  - the (i) opens Rules and the count line opens Read a day;
  - tab switching works;
  - at week over the Read is hidden and the verdict is shown;
  - the intro doesn't show on a second visit;
  - overflow 0 and errors 0 on both sizes.
- quiet.js: the nudge shows on AXIS's calm morning, "Go" lands on PANGEA at the same 53%, the current chip is in view, and the team note matches the Read.
- **Compared with the references:** Google's match page shows the win bar plus a short "why"; we show the bar plus 3 chips. Polymarket would also show the % per market in the list, which is the rail.

## 8. Audit pass (ui-audit, autonomous)
| # | Finding | Verdict |
|---|---|---|
| R1 | Team note said "Calm day" while the Read said Break 53% | **Ship** (done) |
| R2 | "pays 71×" right after midnight reads as a locked price; it's an empty pot | **Ship**: "at today's pots" plus step 3 (done) |
| R3 | Four orange marks on the laptop (two rail chips, bar, slip) | **Ship**: rail goes neutral (done) |
| R4 | The current launch is hidden after the rail reorders on the phone | **Ship** (done) |
| R5 | Rail and toast "Go" jumped the clock, so the % changed on arrival | **Ship**: keep the moment (done) |
| R6 | Calm launches are dead: Hold pays 1.00–1.02× | **Ship**: the quiet-launch nudge to an awake one (done) |
| R7 | "awake morning" case landed at 00:30 on a calm chart | **Ship**: requires awake and after 01:00 (done) |
| R8 | 11 px "fair" on the laptop side buttons is small | **Skip**: it's secondary to "pays", same size as other tertiary lines |
| R9 | The Read has no history (how the % moved today) | **Skip**: it would be a second chart; the chips explain the moves |
