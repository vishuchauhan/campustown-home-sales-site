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
