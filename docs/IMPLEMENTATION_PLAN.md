# Implementation plan: CampusAtlas (Part 2)

## Audit of the Part 1 repository

- **Stack:** one `index.html` with inline CSS and JavaScript that fetches the raw CSV and computes
  everything in the browser. GitHub Pages publishes the repository root through
  `.github/workflows/pages.yml` with no build step.
- **Reusable:** the client-side CSV approach and the $10,000–$5,000,000 price rule (already inclusive).
- **Conflicts with the Part 2 rules, fixed in Part 2:**
  - Part 1 dropped negative days-on-market gaps. The data has none, so results do not change, but
    Part 2 applies no undocumented limit.
  - Part 1's price-per-sq-ft rule (300–20,000 sq ft) is kept only for the explorer, and documented.
  - Part 1 grouped the table by city and state. Part 2 also groups campus areas by `university`.
- `AGENTS.md`: plain HTML/CSS/JS by default, relative paths, never edit the five data files,
  compute every number from the data, never ask the owner to run code locally.

## Stack decision

Stay with plain HTML, CSS and JavaScript ES modules, with no build step. Reasons: the workflow
already publishes the root as is; nothing to configure for the `/campustown-home-sales-site/` base
path; graders can read the code directly; and the engine runs unchanged in Node for tests.

| Concern | Choice |
|---|---|
| Analytics | `js/analytics.js`: pure functions, shared by the UI and the Node tests |
| Charts | Hand-written SVG (`js/charts.js`), one token-driven style, so every chart follows the theme |
| Map | Leaflet 1.9.4 from the unpkg CDN with OpenStreetMap standard tiles (no API key; CARTO tiles were tried first but now require a key, found on the live site). If Leaflet or tiles fail, an SVG locator map with the same markers and behaviour takes over |
| Fonts | Manrope (interface) and Source Serif 4 (editorial headings) from Google Fonts, both open source |
| Icons | Inline SVG |
| Tests | `node --test` unit tests on synthetic fixtures; `tests/compare.mjs` against pandas; Playwright (Python) browser QA |

## Layout

Overview → Research (Q1–Q6) → Lab (Q7–Q10) → Explorer (filters, map, KPIs, table) → Compare →
Decision Studio → Insights (P1, P2) → Data & Methods. Sticky navigation with a Q1–Q10 index;
every question has a permanent anchor (`#q1` … `#q10`).

## Phases and commits

0. Audit, data contract, independent expected values (this commit).
1. Initial working version: all ten questions, ten required features, methods.
2. Design round 1: identity, hierarchy, layout, responsive grid.
3. Design round 2: chart storytelling, map and filter interaction, Decision Studio.
4. Design round 3: motion, accessibility, mobile, theme consistency.
5. Final verification, README, rubric audit.

Each phase is reviewed in a real browser (Playwright screenshots) before the next one starts.
