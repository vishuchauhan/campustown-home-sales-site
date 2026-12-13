# Rubric traceability and self-audit (140 points)

An honest self-audit against the assignment rubric, done before submission. "Estimated" points are
my judgement as an independent grader, not a guaranteed grade. Status values: PASS (verified by a
test or screenshot), PARTIAL, NOT TESTED, USER ACTION (needs the owner).

Evidence files: `docs/ANALYSIS_VALIDATION.md` (engine vs pandas), `tests/analytics.test.mjs`,
`tests/browser_qa_report.json` (Playwright), `docs/DESIGN_CHANGELOG.md` (screenshots per round).

## Part 1: graded questions (50)

| ID | Requirement | Max | Est. | Location | Source | Evidence | Status |
|---|---|---:|---:|---|---|---|---|
| Q1 | Highest median price by city; all cities shown | 5 | 5 | `#q1` ranked bars | `analytics.q1` | 18/18 medians and answer match pandas | PASS |
| Q2 | All rows: mean vs median gap; cause explained | 5 | 5 | `#q2` dumbbell | `analytics.q2` | 54 values + answer match; cause checked by removing the top sale | PASS |
| Q3 | Two rankings by mean; movers and positions | 5 | 5 | `#q3` slope chart | `analytics.q3` | 72 means/ranks + movers match | PASS |
| Q4 | % change in median 2024→2025 by campus | 5 | 5 | `#q4` diverging bars | `analytics.q4` | 33 values, largest and decreases match | PASS |
| Q5 | Median days on market; slowest, fastest | 5 | 5 | `#q5` lollipop | `analytics.q5` | 22 values match; 4-way tie reported | PASS |
| Q6 | Aggregate tax burden; highest, lowest | 5 | 5 | `#q6` dot plot | `analytics.q6` | 33 values match; aggregate-ratio unit test | PASS |
| Q7 | Exact beds → lowest median by city | 5 | 5 | `#q7` own selector | `analytics.q7` | 15 bed counts × 18 cities match; browser check at 2 beds | PASS |
| Q8 | Price range → fastest median DOM by city | 5 | 5 | `#q8` number inputs | `analytics.q8` | 13 ranges incl. above $5M, equal and reversed; browser checks | PASS |
| Q9 | City + year → sales per month, peak | 5 | 5 | `#q9` columns | `analytics.q9` | 19 city-years incl. empty; browser check | PASS |
| Q10 | Campus, budget, min beds → median miles, count | 5 | 5 | `#q10` histogram | `analytics.q10` | 11 settings match; browser check | PASS |

Q1–Q6 never change with Explorer filters (browser check). Eight chart types are used across Q1–Q10.

## Part 2: insights (10)

| ID | Requirement | Max | Est. | Location | Evidence | Status |
|---|---|---:|---:|---|---|---|
| P1 | Data-quality problem, numbers before/after, chart or table | 5 | 5 | `#p1` | Live-computed figures, scope toggle chart and table; 150–300 words (browser check) | PASS |
| P2 | Agent vs notebook, specific examples, preference | 5 | 4–5 | `#p2` | Examples are from this project's log; the owner's own preference still needs to be confirmed | USER ACTION |

## Part 3: required features (50)

| ID | Feature | Max | Est. | Location | Evidence | Status |
|---|---|---:|---:|---|---|---|
| F1 | Campus/town, year, beds, price filters + key numbers | 5 | 5 | `#explorer` | Browser: KPIs match pandas for a filtered URL | PASS |
| F2 | Map filter | 5 | 5 | `#explorer` map | Town selection filters KPIs (browser). Leaflet/CARTO only verifiable on the live site | PASS (fallback) / NOT TESTED (live tiles) |
| F3 | Range slider + number inputs, in sync | 5 | 5 | Distance, living area | Browser: typing moves slider, slider updates input and URL | PASS |
| F4 | Garage/basement/fireplace Any/Yes/No/Unknown | 5 | 5 | Filters | Unit test: blank = Unknown, not No; URL restore | PASS |
| F5 | Shareable filters in the URL | 5 | 5 | Address bar, Copy view link | Fresh browser context restores filters; malformed params ignored | PASS |
| F6 | Side-by-side comparison | 5 | 5 | `#compare` | Browser check of both medians and counts | PASS |
| F7 | Sortable table with icons | 5 | 5 | Explorer table | aria-sort, SVG icons, correct ascending sort | PASS |
| F8 | Responsive, no sideways scroll on phones | 5 | 5 | All | 9 widths × 2 themes: no overflow, no element past the edge | PASS (emulation) |
| F9 | Light and dark modes | 5 | 5 | Header toggle | Toggle + persistence after reload; dark contrast ≥ 6.79:1 | PASS |
| F10 | Data and methods; ≥ 3 chart types | 5 | 5 | `#methods` | Section present; 8 chart types listed | PASS |

## Part 4: design and polish (20)

| Item | Rating (self) | Evidence |
|---|---|---|
| Typography | Polished | Source Serif 4 headings, Manrope body, tabular numbers (verify fonts on the live site) |
| Colour palette | Polished | One token set across charts, map and controls; answers in the accent colour; AA contrast measured |
| Layout and spacing | Polished | 4/8 px scale, editorial plates, alternating bands; screenshots at 9 widths |
| Controls | Polished | Styled selects, inputs, segmented controls, SVG sort icons, visible focus, 44 px touch targets |
| Chart finish | Polished | Titles, axis labels, formatted numbers, no clipped labels (overflow check), theme-aware tooltips |
| Finishing touches | Polished | Streamed loading message, error + retry, empty states, real title, favicon, no template text |
| Design rounds | Done | Three separate `design:` commits with before/after screenshots |

Estimated 18–20 of 20 (overall impression is the grader's call).

## Part 5: repository and submission (10)

| Requirement | Status |
|---|---|
| Public repository, site URL in About | PASS (set in Part 1; confirm it still shows) |
| Commit history in rounds | PASS: audit → initial version → 3 design rounds → verification |
| README for visitors | PASS |
| Canvas submission with each agent session link | USER ACTION: share this Claude session (Claude Opus 5.5) so anyone with the link, or ypark32@illinois.edu and ck58@illinois.edu, can open it, and check it in a private window |

## Remaining actions for the owner

1. Read P2 and confirm or change the stated preference; it must describe your own experience.
2. Merge the pull request into `main` (this publishes the site), then check the live site on a phone.
3. Share the agent session link and submit on Canvas.
