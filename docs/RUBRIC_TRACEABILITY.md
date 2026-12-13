# Rubric traceability (140 points)

Where each requirement lives and how it is checked. Status is updated after the final verification;
"NOT TESTED" here means planned but not yet verified.

| ID | Requirement | Pts | Site location | Source | Evidence |
|---|---|---:|---|---|---|
| Q1 | Highest median price by city; every city shown | 5 | `#q1` ranked bar chart | `analytics.q1`, `charts.hbar` | compare.mjs |
| Q2 | All rows: mean vs median gap; explain cause | 5 | `#q2` dumbbell chart | `analytics.q2` | compare.mjs |
| Q3 | Rank by mean, all rows vs in-scope; movers | 5 | `#q3` slope chart | `analytics.q3` | compare.mjs |
| Q4 | % change in median 2024→2025 by campus | 5 | `#q4` diverging bars | `analytics.q4` | compare.mjs |
| Q5 | Median days on market by campus; slowest, fastest | 5 | `#q5` lollipop | `analytics.q5` | compare.mjs (4-way tie) |
| Q6 | Aggregate tax burden by campus | 5 | `#q6` dot plot | `analytics.q6` | compare.mjs |
| Q7 | Exact beds → lowest median by city | 5 | `#q7` own control | `analytics.q7` | compare.mjs, 15 inputs |
| Q8 | Price range → fastest median DOM by city | 5 | `#q8` own number inputs | `analytics.q8` | compare.mjs, 13 ranges |
| Q9 | City + year → sales per month | 5 | `#q9` column chart | `analytics.q9` | compare.mjs, 19 inputs |
| Q10 | Campus, budget, min beds → median miles, count | 5 | `#q10` histogram | `analytics.q10` | compare.mjs, 11 inputs |
| P1 | Data-quality insight with numbers and a chart or table | 5 | `#insights` | `app.js` | — |
| P2 | Coding-agent reflection | 5 | `#insights` | owner's experience | — |
| F1 | Filters (campus/city, year, beds, price) + key numbers | 5 | `#explorer` | `analytics.explore` | browser QA |
| F2 | Map filter | 5 | `#explorer` map | `app.js` map | browser QA |
| F3 | Range slider + number inputs (distance; also living area) | 5 | `#explorer` | `app.js` range | browser QA |
| F4 | Garage/basement/fireplace: Any/Yes/No/Unknown | 5 | `#explorer` | `analytics.flag` | unit tests |
| F5 | Shareable URL | 5 | address bar, Copy link | `app.js` URL state | browser QA |
| F6 | Side-by-side comparison | 5 | `#compare` | `analytics.summarize` | browser QA |
| F7 | Sortable table with icons | 5 | `#explorer` results | `app.js` table | browser QA |
| F8 | Responsive, no sideways scroll on phones | 5 | all | `css/app.css` | Playwright widths 320–1920 |
| F9 | Light and dark modes | 5 | header toggle | tokens | browser QA |
| F10 | Data and methods; ≥3 chart types | 5 | `#methods` | — | — |
| D1–D6 | Typography, palette, layout, controls, chart finish, finishing touches | 20 | all | — | screenshots |
| D7 | Three design rounds, separate commits | (in D) | commit history | `docs/DESIGN_CHANGELOG.md` | git log |
| R1 | Public repo, URL in About | 10 | GitHub | — | already set in Part 1 |
| R2 | Commit history in rounds | | git log | — | |
| R3 | README for visitors | | `README.md` | — | |
| R4 | Canvas submission with agent session links | | Canvas | — | owner action |
