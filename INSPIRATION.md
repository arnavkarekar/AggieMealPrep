# AggieMealPrep — design inspiration research

Research only. Nothing in `design/tokens.css`, `design/CLAUDE.md`, or `design/screens/*.html` was changed. Fixed constraints respected throughout: TAMU maroon `#500000` (dark `#A3243A` / text `#F08A98`) as brand/action color, Manrope typeface, the validated macro palette (calories blue, protein pink, fat amber, carbs green), MacroFactor-style structure (weekly macro grid, insight tiles, check-in strategy, bottom tab bar with center +), light + dark themes.

**Tooling note:** `design_extract_tokens` (live token extraction) is broken in this environment (`dembrandt failed: spawn dembrandt ENOENT`) — confirmed across four different sites, including `stripe.com`, so it's an environment/binary issue, not a site issue. The token comparison section below uses each reference's publicly published brand palette instead of a live extraction; it's labeled accordingly.

---

## 1. Dashboard — daily/weekly calorie and macro progress

1. **[MacroFactor iOS Daily Dashboard](https://mobbin.com/explore/screens/5976967c-e4b3-4b6a-a86d-c5d0e0e7f2ce)** — Mobbin. Does well: the 7-day capsule grid reads at a glance because each day is a *column* of stacked bars, not four separate charts. Borrow: our `Dashboard` screen already follows this; worth double-checking the capsule `fill` height animates on load so the grid doesn't feel static.
2. **[MacroFactor iOS Food Log Dashboard](https://mobbin.com/explore/screens/6fa1ba1e-263f-4153-a82c-5dbc3dfd1cac)** — Mobbin. Does well: keeps "consumed vs. target" as the only two numbers on screen, no third state competing for attention. Borrow: for our `nt-vals` column, keep the Consumed/Remaining segmented control as the *only* toggle — resist adding a third "average" mode later.
3. **[Lifesum iOS Daily Dashboard](https://mobbin.com/explore/screens/cb5efadc-4131-46eb-ac49-953ae5e3b013)** — Mobbin. Does well: meal-planning CTA sits directly below the macro summary, so the next action is adjacent to the number that motivated it. Borrow: consider putting our dock's "Search for a food" pill closer to the Nutrition & Targets card on taller phones instead of only at the very bottom.
4. **Nutrition Tracker App Dark Home Dashboard** (Abu Hossain, [Dribbble](https://dribbble.com/shots/27811937-Nutrition-Tracker-App-Dark-Home-Dashboard-Log)) — Dribbble. Does well: dark-mode macro bars use a slightly desaturated fill against a near-black track so nothing competes with the brand accent. Borrow: when we're in dark mode, confirm `--track: #2D2D2D` reads as clearly inert next to the brighter `--k/--p/--f/--c` fills — it does in our current tokens, good baseline to protect.
5. **AI-Powered Nutrition & Calorie Tracker Mobile App UI** (Mohammad Ali, [Dribbble](https://dribbble.com/shots/27899030-AI-Powered-Nutrition-Calorie-Tracker-Mobile-App-UI)) — Dribbble. Does well: large single "calories remaining" numeral anchors the top of the screen before any grid. Borrow: not for our Dashboard (MacroFactor's grid-first layout is the approved structure) — more relevant to Home/Strategy hero numbers already in `wireframe.html`.

## 2. Food logging — meal timeline, day picker, quick add

1. **[MacroFactor iOS — Date/Time Picker screen](https://mobbin.com/explore/screens/1050f3c3-0fcd-41ae-a519-3c5bc61236c1)** — Mobbin. Does well: logging a meal at the *actual* time eaten (not just "breakfast/lunch/dinner") via a lightweight time picker sheet. Borrow: directly supports the "time logged, not meal-period label" approach already chosen for our Food Log — use a time picker sheet (not a free-text field) when a user backdates an entry.
2. **[Lifesum iOS Daily Dashboard](https://mobbin.com/explore/screens/cb5efadc-4131-46eb-ac49-953ae5e3b013)** — Mobbin. Does well: meal rows show a macro-dot legend inline (`mdots`) so you don't need to open the entry to see its P/F/C split. Borrow: our `.res`/log-row pattern already has `mdots` in tokens.css — make sure the rendered Food Log screen actually surfaces 3 dots (P/F/C), not just the kcal number.
3. **[Noom iOS Track Progress Options](https://mobbin.com/explore/screens/84134c4e-3548-4984-b308-6b6da5de8fb3)** — Mobbin. Does well: a single "+"-triggered sheet lists every loggable type (meal, weight, exercise) instead of separate buttons scattered across the screen. Borrow: keep our center tab-bar `+` as the one entry point for quick add — don't duplicate it with a second floating button elsewhere.
4. **Food Tracking Mobile App UI with AI Scan** (Nixtio, [Dribbble](https://dribbble.com/shots/27377874-Food-Tracking-Mobile-App-UI-with-AI-Scan)) — Dribbble. Does well: a horizontal day-strip above the log keeps the "which day am I viewing" context without a full calendar sheet. Matches our `.days` component already in tokens.css — no change needed, just confirms the pattern.

## 3. Food search — results list + serving-size bottom sheet

1. **[MacroFactor Android — Search screen](https://mobbin.com/explore/screens/a1216197-147c-4034-af2c-92939a9e7210)** — Mobbin. Does well: results are grouped into accordions by source (your foods, recent, database) rather than one flat list, which is exactly our "Dining halls / Restaurants / My Foods / Quick add" grouping. Borrow: use an accordion/section-header pattern (collapsible per source) instead of chip-filtering the whole list, so a student can scan all four sources without re-filtering.
2. **[MyFitnessPal iOS — Adding food with search flow](https://mobbin.com/explore/flows/03129e29-ea82-4321-ab5d-b7040cfc6d61)** — Mobbin. Does well: the serving-size stepper and the "calories after adding" preview live in the *same* sheet, no extra tap. Borrow: our `.after` block in tokens.css already does this (totals preview inside the sheet) — keep it, don't move it to a separate confirmation screen.
3. **[MyFitnessPal iOS — Empty State](https://mobbin.com/explore/screens/fd0efc11-1d34-4bd6-82cc-a38a7aa3abf1)** — Mobbin. Does well: a "no results yet" state nudges toward Quick Add rather than just showing blank space. Borrow: when a dining hall / restaurant search returns nothing, the empty state should surface a "Quick add a custom food" button, not a plain "No results."
4. **[Swiggy iOS — No Results Page](https://mobbin.com/explore/screens/66dca8a2-81dc-4e85-863b-681ae3711265)** — Mobbin. Does well: echoes the exact search term back in the empty state ("No results for 'Ketoprak'") so the user trusts the search worked. Borrow: do the same for food search — "No matches for 'kolache'" reads as more trustworthy than a generic empty state.

## 4. Goal / strategy — progress rings and weekly targets

1. **[MacroFactor iOS Screen (check-in area)](https://mobbin.com/explore/screens/aa1abcd7-eb41-4207-a43b-563d4db97011)** — Mobbin. Does well: the check-in ring is framed as a *countdown* ("2 days until check-in"), which reads as a cadence, not a nagging progress bar. Borrow: already in our `CLAUDE.md` spec — keep the countdown framing instead of switching to a plain "X% complete" ring, which loses the weekly-cadence idea.
2. **[MyFitnessPal iOS — Weekly Calorie Data](https://mobbin.com/explore/screens/20991620-8f5a-46f0-9cd5-22e594f7fea9)** — Mobbin. Does well: a simple 7-row table (day → calories) under the ring gives the "why" behind the check-in number without a second chart. Borrow: our Strategy screen's `.prog` stacked P/F/C columns already do this visually — consider adding the day labels (`W T F S S M T`) directly under each column like MFP's table, not just a legend.
3. **Fitness Goals — App Design** (Anastasia Golovko, [Dribbble](https://dribbble.com/shots/25618792-Fitness-Goals-App-Design)) — Dribbble. Does well: the ring's center text states the *delta* ("3 lb to go"), not just a raw percentage. Borrow: our `.ringwrap .mid b/span` is well-positioned for this — make sure copy says "9 lb to goal" style deltas, consistent with the sample data in `CLAUDE.md` (178 → 150 lb).
4. **Gymlo — Workout Progress Tracker App UI** (Roohi Koohi, [Dribbble](https://dribbble.com/shots/27686915-Gymlo-Workout-Progress-Tracker-App-UI)) — Dribbble. Does well: "edit goal" and "new goal" sit as secondary line-buttons below the primary CTA, not as equal-weight buttons. Borrow: in Strategy, keep "Check in early" solid/primary and "New goal"/"Edit goal" as `.btn.line` per the existing token system — don't give all three equal visual weight.

## 5. Analytics — trend charts, time-range selectors, tiles

1. **[Oura iOS Home](https://mobbin.com/explore/screens/c986d305-8d2a-4194-8928-b943f2347785)** — Mobbin. Does well: the home screen's data visualization doubles as a call-to-action (tap the ring/chart to go deeper), rather than being purely decorative. Borrow: our Insights tiles (`.tile`) already link out to the full Insights screen on tap — confirm every tile (Expenditure, Weight Trend, Energy Balance, Goal Progress) is tappable, not just the first.
2. **[WHOOP iOS — Timeline & History screen](https://mobbin.com/explore/screens/f2bc622f-374f-4aa2-b0c1-16b118a01c1c)** — Mobbin. Does well: a horizontal carousel of day-cards sits above the main chart for quick day-to-day comparison. Borrow: optional future enhancement for Insights — not in current scope, flagged as low priority below.
3. **[Oura iOS — Sleep Alignment](https://mobbin.com/explore/screens/fb49ee69-838d-4018-a6e4-8eac8a95b7c7)** — Mobbin. Does well: uses a circular (not linear) chart for a cyclical metric, reinforcing the pattern that chart *shape* should match the metric's nature. Borrow: confirms our choice of a linear expenditure chart (not circular) is correct — expenditure is a trend over time, not a cycle, so no change needed.
4. **Mobile Dashboard** (tag roundup, [Dribbble](https://dribbble.com/tags/mobile-dashboard)) — Dribbble. Does well: small chart tiles consistently show range + one comparison stat (this week vs. last) rather than just a sparkline. Borrow: our `.tile .tv` already pairs a sparkline with one bold number — consider adding a small up/down delta chevron next to it (the `svg.i` chevron is already there, just confirm it's used for trend direction, not just as a static "go to detail" affordance).

## 6. Onboarding — one question per screen

1. **[Mobbin — "The Long Onboarding": a study of 1,460 flows](https://mobbin.com/blog/the-long-onboarding-a-study-of-1-460-flows)** — Mobbin blog/case-study. Does well: documents that a visible progress bar from screen one reduces drop-off versus revealing step count late. Borrow: our `.ob .bar .progress` is already present from screen one per `tokens.css` — good, matches the finding; don't hide it behind a "let's get started" screen first.
2. **[Visible iOS — Homepage](https://mobbin.com/explore/screens/8a98c611-1ad7-457d-8617-e737e8949834)** — Mobbin. Does well: tagged under "Onboarding, Progress Indicator, Button, Welcome" — a clean single-CTA welcome screen before the question flow starts. Borrow: not critical — our Login screen already serves as the single-CTA entry point before Onboarding's questions begin.
3. **Fitness App Onboarding UI Design** (Tanmoy Vision, [Dribbble](https://dribbble.com/shots/26363377-Fitness-App-Onboarding-UI-Design)) — Dribbble. Does well: each option card pairs an icon + label + short sub-label, never just a label alone. Borrow: our `.opt .oi/.ot b/.ot span` already supports icon + title + subtitle — make sure the Goal step (Lose/Maintain/Build) uses all three, not just the title, so "Lose fat" reads differently from "Lose weight fast."
4. **Onboarding Experience Design for Health and Fitness App — Get Fit** (Madhu Yadav, [Medium](https://medium.com/@madhuyadav.mail02/onboarding-experience-design-for-health-and-fitness-app-get-fit-08c55aa09c1f)) — case study. Does well: argues for asking the *rate* of change (slow/moderate/fast) as a separate screen from the *goal* (lose/maintain/gain), so one decision isn't buried as a sub-choice of another. Borrow: matches our spec exactly (Goal screen, then Rate screen as −0.5/−1.0/−1.5 lb/week) — confirms the two-screen split, not a combined one.

## 7. Settings — light/dark theme switch

1. **[Mobile — "Switching to Dark Mode" user flow](https://mobbin.com/explore/mobile/flows/switching-to-dark-mode)** — Mobbin flow collection. Does well: documents the common pattern of toggling theme from within Settings and having it apply instantly across every open tab, not just the current screen. Borrow: confirm our `data-theme` attribute lives high enough in the DOM (on `.amp`, which it does) that switching it from More/Settings repaints Dashboard/Strategy/Insights without a reload.
2. **[Yahoo Finance iOS — Dark Theme Settings](https://mobbin.com/explore/screens/e8e53fc0-4401-4e71-b837-a15962c50ce7)** — Mobbin. Does well: groups the theme choice with *other* personalization toggles (not alone on its own screen), which matches our More screen's layout (`Appearance`, then `Program`, then `Preferences` groups). Borrow: keep Appearance as the first `.grp-t` group on More, since it's the setting people look for first.
3. **[Target Android — Appearance settings](https://mobbin.com/explore/screens/c27828ae-c53e-45e4-ae00-4906a8df76c5)** — Mobbin. Does well: presents Light / Dark / System as three equal segmented options, not a binary switch, which better matches "both themes are first-class, system is default" from our own `CLAUDE.md`. Borrow: **this is a real gap** — our `tokens.css`/`MobileMore` currently only wire up a light/dark *toggle* (`setLight`/`setDark`), with no explicit "System" option in the markup. Worth adding a third segmented option for System default, matching the spec's own stated intent.

## 8. Apps using a deep red / maroon brand color well, in both themes

1. **YouTube** — brand palette per [Mobbin's brand color page](https://mobbin.com/colors/brand/youtube): Red `#FF0000`, White `#FFFFFF`, Black `#282828`. Does well: uses its red *only* for the record/live indicator and the subscribe button — never as a large background fill — so the red stays legible and alarming-in-a-good-way in both light and dark. Borrow: validates our own restraint in `tokens.css` — brand maroon is used for buttons/selection/accents only (`.btn.solid`, `.tab-plus`, `.chip.on`), never as a full-screen wash. Keep it that way.
2. **Apple Music** — brand palette per [Mobbin](https://mobbin.com/colors/brand/apple-music): Pink `#FF4E6B`, Red `#FF0436`, White. Does well: ships a *lighter, higher-chroma* red for dark mode than for light mode, exactly the move our tokens already make (`#500000` light → `#A3243A`/text `#F08A98` dark). Borrow: nothing to change — this independently confirms the light→dark brand-lightening approach already in `tokens.css` is the right call, not a shortcut.
3. **Target** — brand palette is publicly `#CC0000` red (not maroon, but the closest major retail app with a saturated red-family brand used confidently across light/dark via its [Appearance settings](https://mobbin.com/explore/screens/c27828ae-c53e-45e4-ae00-4906a8df76c5)). Does well: red is reserved for the logo, CTA buttons, and the circle "bullseye" mark — body text and most icons stay neutral gray/black. Borrow: same restraint lesson as YouTube above — our `--brand-text` (`#F08A98` in dark) should stay reserved for small text accents (section "more" links, active tab label) and never become a body-text or large-surface color.

*(Direct Mobbin search for "maroon" specifically surfaces mostly generic Dribbble concept shots, not shipped apps — maroon/burgundy as a primary brand color is genuinely rare among major shipped apps, which is itself a useful data point: AggieMealPrep's TAMU maroon is a differentiator, not a well-trodden pattern to copy from.)*

---

## Patterns to adopt

Ranked by impact vs. effort — highest-value, lowest-effort first:

1. **Add a "System" option to the theme switch (High impact / Low effort).** Target's three-way Light/Dark/System segmented control (area 7) matches what `CLAUDE.md` already promises ("system is the default") but the current `MobileMore` screen only wires up a binary toggle. This is a spec-vs-build gap, not a new idea.
2. **Accordion-style grouping in food search, by source (High impact / Medium effort).** MacroFactor's own Android search screen (area 3) groups results by source with collapsible sections — a direct match for our Dining Halls / Restaurants / My Foods / Quick Add split, and better than flat chip-filtering for scanning all sources at once.
3. **Empty states that echo the search term and offer Quick Add (Medium impact / Low effort).** Swiggy + MyFitnessPal (area 3) — cheap copy change, meaningfully reduces "search is broken" confusion and nudges toward the one food source (custom entry) that never returns zero results.
4. **Goal-ring center text as a delta, not a percentage (Medium impact / Low effort).** Area 4 — "9 lb to goal" over "60% complete" is just a copy/binding decision in the existing `.ringwrap .mid` markup.
5. **Per-day labels under the Strategy weekly P/F/C columns (Low-Medium impact / Low effort).** Area 4 — small addition to `.pcol .dl`, already has the slot, just needs the day-of-week binding confirmed.
6. **Tile tap targets + trend chevrons consistently wired on all four Insight tiles (Low-Medium impact / Low effort).** Area 5 — verification/QA item more than a new idea.
7. **Day-card carousel above the Insights trend chart (Low impact / Medium-High effort).** Area 5 (WHOOP) — nice-to-have, not core to the approved spec; defer.

## Don't copy

Every reference above is cited for an **interaction pattern or layout idea only** — never:
- another app's branding, logo, icon, or color *as our color* (we keep TAMU maroon, Manrope, and the validated macro palette, full stop)
- another app's illustrations, photography, or iconography style
- another app's exact copy/microcopy, wording, or marketing language
- a pixel-for-pixel layout lift — every "borrow" note above describes a *structural* idea (grouping, ordering, framing) to re-express in AggieMealPrep's own approved visual language, not a template to trace.

## Token comparison

`design_extract_tokens` could not run in this environment (tool/binary missing — see note at top), so this compares our tokens against each reference's **publicly published** brand palette, not a live-extracted stylesheet. Labeled accordingly.

| | **AggieMealPrep (`tokens.css`)** | **YouTube** (published brand) | **Apple Music** (published brand) | **Target** (published brand + Mobbin Appearance screen) |
|---|---|---|---|---|
| Brand/action color (light) | `#500000` | `#FF0000` | `#FF0436` | `#CC0000` |
| Brand/action color (dark) | `#A3243A` | `#FF0000` (unchanged) | `#FF4E6B` (lightened) | `#CC0000` (unchanged, per public guidelines) |
| Brand text-on-light color | `#500000` | n/a (red used as fill, not text) | n/a | n/a |
| Brand text-on-dark color | `#F08A98` | n/a | n/a | n/a |
| Typeface | Manrope (200–800) | Roboto (product UI) | SF Pro | Target's own "Helvetica Now"-based system face |
| Theme modes exposed in UI | Light / Dark (toggle only) | System-driven, no in-app toggle | Light / Dark / System (iOS system setting) | **Light / Dark / System (explicit 3-way in-app control)** |

**Where ours is weaker:**
- **Theme control completeness** — Target's Appearance screen (and Apple Music, via iOS system settings) exposes a true three-way Light/Dark/System choice; our `MobileMore` screen's `setLight`/`setDark` handlers only support a binary toggle, with no "follow system" state wired up even though `CLAUDE.md` states "system is the default." This is the one concrete, verifiable gap — not a palette weakness.

**Where ours is not weaker (said honestly, not invented):**
- **Color restraint and light/dark adaptation** — AggieMealPrep's `#500000 → #A3243A` / `#F08A98` text shift mirrors exactly what Apple Music does (lighten + desaturate-shift the brand hue for dark mode) and what YouTube does by *not* adapting at all because its red is used sparingly enough not to need to. Our usage (buttons, tabs, selection, small text accents only — never full-surface fills) already matches the restraint shown by all three references. No gap here.
- **Typeface system** — Manrope is a full 200–800 variable weight family purpose-picked for this product; nothing in the YouTube/Apple Music/Target comparison suggests a stronger type choice for a student-facing tracker — if anything Manrope's rounded, friendly geometry fits a campus app better than Target's or YouTube's more neutral/corporate system faces.
- **Macro color validation** — none of the three comparison brands ship a 4-color data palette at all (they're single-brand-color consumer apps, not data-dense trackers), so there's nothing to compare against for calories/protein/fat/carbs — AggieMealPrep's validated, colorblind-checked 4-hue system (per `CLAUDE.md`) is already ahead of what a brand-color comparison alone can surface.
