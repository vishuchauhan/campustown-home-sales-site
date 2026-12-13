# Design changelog

Each round starts from screenshots of the previous version, taken with Playwright (Chromium) at
1440×900, 768×1024 and 390×844 in light and dark mode. Screenshots live in `docs/design/<round>/`.
Note: the build environment cannot reach Google Fonts, so local screenshots show the fallback fonts
(Georgia / system sans); visitors get Source Serif 4 and Manrope.

## Initial working version (`docs/design/v1/`)

Commit: `feat: implement CampusAtlas core analytics and required research features`.
All ten questions, ten required features and methods working; 80/80 browser checks.

## Round 1: visual identity and information architecture (`docs/design/r1/`)

| Observed in v1 | Why it was unsatisfactory | Change |
|---|---|---|
| Hero map was a nearly empty grid; Champaign/Urbana/Savoy and Lafayette/West Lafayette overlapped into unlabelled blobs | The map named nothing, so it decorated rather than informed | Rebuilt as an atlas plate: one station per campus area (towns as small points), projection fitted to the data, faint contour rings, labels in a right-hand column with leader lines so no two collide. Tested at 1440 and 390 px; a first attempt with labels beside each circle still collided ("Penn State" over "Purdue"), which led to the column layout |
| Six identical number tiles under the headline | Every figure had the same weight; reads as a template | One lead figure (median in-scope price, set in the serif) with four supporting figures under a rule; coverage dates written out in words |
| A grader had to scroll through every plate to find the answers | Graded answers were hard to discover | "Answers at a glance": Q1–Q10 in one index, each line computed from the same result objects and linking to its plate; Q7–Q10 lines follow the lab settings |
| Every section on the same background | No rhythm between fixed research and interactive tools | Alternating full-bleed bands (Lab, Compare, Insights on the surface colour) |
| The question text was small grey type under the headline | The graded question is the most important text in a plate | Question set in the body colour with a left rule; the written answer sits in a tinted answer block |
| On phones the Q1–Q10 index was cut off with no cue that it scrolls | Hidden navigation | Fade mask on the right edge, and a scroll-spy that highlights the current section and question (and scrolls the index to it) |
| Footer used a middle-dot separator | Inconsistent punctuation | Rewritten as a sentence |

Evidence: no horizontal overflow at any of the nine tested widths; 80/80 browser checks still pass.

## Round 2: data storytelling and interactive visualisations (`docs/design/r2/`)

Before: `docs/design/r1/q3-before.png`, `docs/design/r1/explorer-before.png`. After: `docs/design/r2/q3-mean-view.png`, `docs/design/r2/explorer-charts.png`.

| Observed after round 1 | Why it was unsatisfactory | Change |
|---|---|---|
| Q7 and Q8 labels read "$215,000 · 1,106" and "6 days · 898" | The sales count, which the question asks for, was hidden behind a dot | A separate right-aligned "Sales" / "Sales used" column with its own header in Q7, Q8 and the Explorer town chart |
| Q3 slope chart showed ranks only and had no interaction | The flagship chart could not show *why* Athens fell | A "Show ranks / Show mean prices" toggle; the mean view uses one shared price scale, and switching tweens the lines between layouts (final labels only, never interpolated values). Hovering or focusing a city dims the others. Labels in the price view are spread apart with leader lines after the first version overlapped |
| Thin slope lines were almost impossible to hover (found when the Playwright hover test timed out) | Unreachable interaction | 12 px invisible hit line per city |
| Explorer had one static chart | Filters, map and charts were not coordinated | Town bars are clickable and keyboard-selectable, and select the same town as the map; a new price-distribution histogram with a median line updates with every filter |
| Q4 labels showed only the percentage | The question also asks for the yearly medians | On wide screens each bar shows "+7.6% $245K → $264K"; tooltips always do |
| Q9 had no annual total on the chart | Total sales was only in the text | Total shown in the chart corner |
| Frontier labels overlapped in the dense middle; measure menus truncated their own labels | Unreadable | Greedy label placement (efficient towns first, then larger markets, skipping overlaps); short menu labels, with the direction of "better" for each measure explained under the answer, including that days on market is a seller's view |
| Decision lab was a plain table | Match rates were hard to compare | Inline match-rate bars, the selected campus row highlighted, and a plain-language reading of the denominator |
| The histogram's long axis label ran past the edge at 390 and 1024 px (caught by the overflow check) | Clipped text | Shorter label: "Sale price (last bar: $1.5M+)" |

Evidence: 80/80 browser checks, no element past the right edge at any tested width.

## Round 3: motion, accessibility, mobile and theme consistency (`docs/design/r3/`)

| Observed after round 2 | Why it was unsatisfactory | Change |
|---|---|---|
| Contrast audit of the light theme: muted text 4.40:1 on the page background and 4.20:1 on grey panels; gold scope tags 3.31:1 | Below WCAG AA (4.5:1) for small text | Muted `#64748B` → `#586679` (5.41:1 on the background) and gold text `#A8732A` → `#875A1C` (4.86:1 on its tag); a separate `--gold-mark` keeps the brighter gold for chart marks only. Dark theme already passed everywhere (lowest 6.79:1) |
| Load profile at 4× CPU throttling: first screen at 3.7 s, page fully usable at 6.5 s; each Q8 keystroke 396 ms | Slow on modest phones | CSV parser fast path for unquoted lines (303 → 121 ms); day numbers by integer arithmetic instead of `Date` objects; `median` on a native typed-array sort (it was the top function in a CPU profile); below-the-fold sections render after the first screen paints; typed inputs debounced. Now: first screen 3.4 s and fully usable 4.8 s at 4× throttling, 1.4 s unthrottled; Q8 keystroke 135 ms |
| Spinner with a fixed message while 9 MB loaded | No sign of progress | Streamed loading with a live "MB read" count, then "Calculating…" |
| Tooltips appeared only on mouse hover | Keyboard users could not read exact values on focusable marks | Focusing a slope line, map station or town bar shows the same tooltip (`docs/design/r3/keyboard-focus-q3.png`) |
| Phone filter drawer had no dialog semantics and focus could leave it | Screen readers and keyboard users could get lost behind the overlay | Dialog role with `aria-modal`, focus kept inside, Escape to close, focus returned to the opener, page scroll locked |
| On phones the Filters button sat near the chips at the top of a long section | Filters were out of reach while reading results | Floating "Filters (n)" button appears while the Explorer is on screen; extra bottom space so it never covers the last row |
| Bars jumped when a filter changed; KPIs changed silently | Hard to see what changed | Bars grow or shrink from their previous width; a KPI that changed pulses once. Only final values are ever shown |
| Theme switch was an instant flash | Jarring | Colours cross-fade for 0.28 s during the switch only |
| Page load had no single moment of motion | Static first impression | One page-load sequence: headline lines rise in, then the atlas stations appear. All motion is disabled under `prefers-reduced-motion` |
| Touch targets for chips, town buttons and small buttons were 32–36 px | Below the ~44 px guideline on phones | 44 px minimum on coarse pointers |

Evidence: 80/80 browser checks, 19/19 unit tests, 1335/1335 pandas comparisons after the parser and median changes.

## Post-merge fix: base map tiles

Checked on the live site in a real browser (the build environment could not reach tile servers):
the CARTO base map now returns "API KEY REQUIRED" tiles. Switched to OpenStreetMap's standard tiles,
which need no key, with a CSS filter for dark mode. Map selection already filtered correctly.

## Post-merge fix: direct links and phone scrolling

On the live site, `#q3` opened at Q1. Two causes: the anchor scroll ran before web fonts loaded (the
font swap then changed heights), and the phone scroll-spy called `scrollIntoView` on a chip inside the
sticky header, which can scroll the whole page. The anchor now re-scrolls after fonts load, and the
index scrolls sideways only. New browser checks: direct links land on their section; scrolling never
jumps back up.

## Round 4: cartographic identity and mobile interaction reliability (`docs/design/r4-before/`, `docs/design/r4-after/`)

Prompted by an external review. US boundaries can't be fetched in the build environment, so the
hero with real boundaries was reviewed in a real browser through a preview of the branch
(`*-preview.jpg` files); everything else was reviewed with Playwright.

| Observed | Why it was unsatisfactory | Change |
|---|---|---|
| Hero map: campus stations over a bare graticule, no country shape | Not recognizable as a map of the US; the brand's main visual was weak | US state boundaries (us-atlas, ISC licence; US Census Bureau data) in an Albers equal-area projection, loaded in the background so content is never delayed. Campus positions are still the median coordinates of sales. Without the boundary file, the projected graticule and stations still work |
| Hover showed one tooltip line; clicking jumped straight to the Explorer | Not enough to learn a campus, and a tap on a phone left the page unexpectedly | A campus card (towns, median price, 2024→25 change, days on market, distance, tax burden, recorded sales) on hover, tap or Enter, with an "Explore … sales" button. Its test caught a bug: the card labelled the in-scope count (5,619) as "Recorded sales" (5,629 for Florida); fixed |
| Phone question index showed Q1–Q7; Q8–Q10 were off-screen (now caught by the widened edge check) | Graded questions hard to reach | On phones the index becomes a "Q5 of 10" button that opens a 5 × 2 grid of all ten questions with short topics. Desktop index unchanged |
| Every question plate had the same layout, and the answer was a paragraph | Answers not immediately obvious; repetitive | A large key figure above each written answer (e.g. "$889,000", "+32.8%", "3 of 18"); Q2, Q6 and Q8 flip text and chart; Q3 is a full-width plate with the finding beside the question |
| Decision studio tools lacked a stated purpose; the unlock curve ran to $5M | Tools didn't say what decision they support; the useful range was squashed | Each tool names the question it answers. Unlock curve: axis focused on the useful range (sales above it counted in a note), pointer and tap readout of any budget, and a bar chart of the sales each extra $50,000 adds; the curve draws in when settings change |
| Logo was abstract linework | Weak link to housing | Globe with graticule and a house gable; wordmark subtitle "College Town Real Estate Intelligence" on wide screens |
| Hero map was small beside the headline at 900–1100 px (seen in the preview) | Map unreadable | Map gets full width at those sizes; more weight on wide screens |
| With the real font, the phone wordmark wrapped under its logo (preview) | Broken header | Wordmark kept on one line, sized for small screens |
| Results table needed sideways scrolling at 768–1024 px (widened edge check) | Content not readable without scrolling sideways | Card layout below 1100 px, two columns on tablets |

Also: subtle section-entry motion (sections start slightly lowered and faded, never hidden; off
under reduced motion), and button hover feedback.
