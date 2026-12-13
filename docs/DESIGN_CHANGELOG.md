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
