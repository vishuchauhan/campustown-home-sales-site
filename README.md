# CampusAtlas — College Town Real Estate Intelligence

*Every campus has a different housing story.*

CampusAtlas is an interactive research site on **35,442 recorded home sales** in 18 college towns near
11 universities, including Champaign and Urbana. It answers ten graded questions about prices, selling
speed, property tax and distance to campus, and gives visitors tools to explore, compare and weigh
markets for themselves. Every number is computed in the browser from the raw dataset on each visit.

**Live site: https://vishuchauhan.github.io/campustown-home-sales-site/**

![CampusAtlas on a desktop, light theme](docs/design/r3/1440-light.png)

| Phone, dark theme | Phone filter drawer |
|---|---|
| ![Phone, dark](docs/design/r3/390-dark.png) | ![Phone filter drawer](docs/design/r3/phone-filter-drawer.png) |

## What it answers

| # | Question | Answer on the full dataset |
|---|---|---|
| Q1 | Highest median sale price by city | Davis, CA: $889,000 |
| Q2 | Mean furthest above median (all rows) | Athens, GA: mean 32.8% above median, driven by one $81,510,000 record |
| Q3 | Rank changes by mean, all rows vs in-scope | Athens, GA falls 2; Madison, WI and State College, PA rise 1 |
| Q4 | Change in median price 2024 → 2025 by campus | Illinois +7.6% (largest); UNC Chapel Hill and UC Davis decreased |
| Q5 | Median days on market by campus | Slowest Georgia (27 days); fastest a four-way tie at 7 days |
| Q6 | Property tax as % of sale price by campus | Highest Illinois 1.93%; lowest Purdue 0.63% |
| Q7–Q10 | Bedroom count, price range, city/month and budget questions | Recalculated for whatever settings the visitor chooses |

## What's on the site

- **Research (Q1–Q6)** and **Research lab (Q7–Q10)**: each question in its own numbered section with a
  written answer, a chart, the underlying table, the method and a **View calculation** panel showing
  the formula, scope, sample size and exclusions. An *Answers at a glance* index lists all ten.
  Charts include ranked bars, a dumbbell, a slope chart with a rank/mean-price toggle, diverging bars,
  lollipops, a dot plot, monthly columns and a histogram.
- **Market explorer**: filters for campus area, town, year, bedrooms and price; range sliders synced
  with number inputs for distance to campus and living area; garage, basement and fireplace filters
  with Any/Yes/No/Unknown; removable filter chips; live key numbers; a map (Leaflet with OpenStreetMap
  tiles) that filters by town; coordinated charts; a sortable, paginated table; CSV download.
- **Shareable views**: every filter, question setting, comparison and sort is kept in the address bar,
  so a copied link reopens the same view. Back and forward work.
- **Compare**: two campus areas or two towns side by side with sample sizes and differences.
- **Decision studio**: a budget unlock curve, a historical match-rate lab and a Pareto trade-off frontier.
- **Insights**: P1 (data quality: extreme sale prices) and P2 (working with a coding agent).
- **Data & methods**: every rule used, with the dataset citation.
- Light and dark themes, a phone layout with a slide-up filter drawer, keyboard support.

## Analytical rules

The full contract is in [`docs/DATA_CONTRACT.md`](docs/DATA_CONTRACT.md). In short:

- **Price scope**: sales from $10,000 to $5,000,000, both ends included (35,371 sales). Q2, the
  all-rows ranking in Q3, and Q9 use all rows, as the questions ask. Out-of-scope sales are outside the
  assignment's scope, not necessarily errors.
- **City** = city and state together; **campus area** = the `university` column.
- **Days on market** = `contract_date − list_date` in calendar days, only when both dates exist.
- **Year and month** come from `sale_date`. Medians unless a question asks for the mean.
- Missing values are never treated as zero or as "No". Ties are always reported in full.

## How it's built

Plain HTML, CSS and JavaScript ES modules, with no build step, published by the repository's
GitHub Pages workflow. External resources: Google Fonts (Manrope, Source Serif 4) and Leaflet 1.9.4
from unpkg with OpenStreetMap tiles (no API key). If the map can't load, a built-in SVG locator map takes over.

| Path | What it is |
|---|---|
| `index.html`, `css/app.css` | Page structure and the design system (one token set for both themes) |
| `js/analytics.js` | Pure analytics engine shared by the site and the tests |
| `js/charts.js` | SVG chart components |
| `js/app.js` | Rendering, filters, URL state, map, comparison, studio |
| `scripts/verify_analysis.py` | Independent pandas implementation of Q1–Q10 |
| `tests/` | Unit tests, engine-vs-pandas comparison, browser QA |
| `docs/` | Data contract, plan, rubric traceability, validation report, design changelog and screenshots |
| `data/` | The dataset in five formats (never modified) |

## Run it and check it

```bash
# Serve the site locally, then open http://localhost:8765/
python3 -m http.server 8765

# Independent answers with pandas, then compare the site's engine against them
python3 scripts/verify_analysis.py      # writes tests/expected.json
node tests/compare.mjs                   # 1,335 checks; writes docs/ANALYSIS_VALIDATION.md

# Unit tests (Node 18+)
node --test tests/analytics.test.mjs

# Browser QA with Playwright (Python): features, Q7–Q10 at grader-style settings,
# shared links in a fresh browser, and 9 screen sizes in both themes
python3 tests/browser_qa.py http://localhost:8765/
```

Latest results: 1,335/1,335 comparisons with pandas, 22/22 unit tests, 93 browser checks passing
(Chromium; Firefox and WebKit were not installed in the build environment). The live site was also checked in a real browser; see docs/RUBRIC_TRACEABILITY.md.

## Coding agent

- **Part 1:** Claude, in a claude.ai chat, wrote the first `index.html`, which I uploaded through GitHub.
- **Part 2:** Claude Opus 5.5 (Anthropic) working directly in this repository, on the
  `part2-campusatlas` branch, with Playwright for browser testing.

The agent log is in [`AGENT_LOG.md`](AGENT_LOG.md), and the design rounds are in
[`docs/DESIGN_CHANGELOG.md`](docs/DESIGN_CHANGELOG.md).

## Known limitations

- Values are as reported by one source in March 2026, not verified against county records.
- Days on market describes listed homes only; unlisted sales lean toward new construction.
- A change in a median compares the homes sold in each year, not the same homes revalued.
- The map needs unpkg and OpenStreetMap tiles; without them the simplified locator map is shown.
- The site loads the full 9 MB CSV, about 2 MB compressed over the network, so the first visit takes a few seconds on slow connections.
- Browser testing used Chromium with mobile emulation, not physical phones.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation
Center for Business Emerging Technologies. Data collected March 2026.
