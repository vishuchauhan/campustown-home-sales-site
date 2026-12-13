# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-11-19: Building the first page from the dataset

- **Asked:** "I am planing to use claude code, my claude is connected to my github ... tell me what to do now" (I attached the assignment instructions, screenshots of my repository, and the README outline.)
- **Agent produced:** Claude tried to connect to my repository directly, but that access was denied. It read the template's data description sheet and wrote a single `index.html` instead. The page loads `data/college_town_home_sales.csv` in the browser, removes sales under $10,000 or over $5M, and shows headline numbers, a bar chart by town, a chart of price by distance to campus, and a sortable city table, with a section explaining how each figure is defined.
- **Checked or changed:** I uploaded `index.html` through GitHub's "Add file → Upload files" and committed it to main.

## 2026-11-19: Site not updating

- **Asked:** "why is it not working?"
- **Agent produced:** Claude checked the live URL, saw it was still the "Under construction" placeholder, and listed likely causes: the commit not being finished, the file going to a branch other than main, the publish workflow still running, or a cached page.
- **Checked or changed:** After the Actions run finished, I reloaded the site and the dashboard appeared. I checked the numbers: Pittsboro's median is $876,986, which matches the $876,985.5 shown in the assignment's example once rounded, and the page reports 35,371 of 35,442 rows kept.

## Where the agent got something wrong

- Claude wrote the page without being able to test it on the real CSV, so I had to confirm on the live site that the data loaded and the figures made sense.
- The city table is wider than the page, so the "Median miles to campus" column is cut off and needs a sideways scroll. I caught this by looking at the live site. I'll fix it on a separate branch after Part 1 grades are released, since main must stay unchanged after the deadline.

## 2026-12-13: Connecting the repository for Part 2

- **Asked:** "https://github.com/vishuchauhan/campustown-home-sales-site connect to this so that we can make changes", then "is it connected now ?"
- **Agent produced:** Claude (Claude Opus 5.5) attached and cloned the repository. Write access was refused at first because the Claude GitHub App wasn't installed; after I installed it, Claude confirmed push access with a dry run.
- **Checked or changed:** Part 1 grades were already released, so I told Claude it could work on Part 2 in this repository.

## 2026-12-13: Building CampusAtlas (Part 2)

- **Asked:** "yes i got full ,now i want to mae part 2", then I attached my written specification ("# CAMPUSATLAS — College Town Real Estate Intelligence Platform", with a mobile-first addendum) and screenshots of the Part 2 assignment.
- **Agent produced:**
  - Phase 0: an audit, `docs/DATA_CONTRACT.md`, and an independent pandas script (`scripts/verify_analysis.py`) computing every answer separately from the site's JavaScript. All 1,335 comparisons agreed.
  - The initial working version: Q1–Q10, the ten required features, the decision studio, insights and methods.
  - Three design rounds, each reviewed from Playwright screenshots and committed separately (see `docs/DESIGN_CHANGELOG.md`).
  - A final round of tests and documentation.
- **Checked or changed:**
  - Checks the agent ran: 19 unit tests, 1,335 comparisons with pandas, and 80 browser checks. The browser checks include Q7–Q10 at settings that match the pandas answers, a shared link opened in a fresh browser, and nine screen sizes in both themes.
  - Findings worth noting: Q5 has a four-way tie for fastest at 7 days, and Q8 at $200,000–$400,000 has a three-way tie. Athens's Q2 gap traces to one $81,510,000 record with 121,392 sq ft. The $1,000,000,000 tax bill is in Charlottesville and is excluded by the Q6 rule.

## Where the agent got something wrong (Part 2), and how it was caught

- **Loading message:** it never disappeared, because a CSS `display` rule overrode the `hidden` attribute. This was caught in the first full-page screenshot.
- **Layout overflow:** the results table spilled out of its column on desktop and pushed the page sideways at 768 px. The Q3 labels also ran off phone screens. These were caught by the automated overflow check at nine widths.
- **Hero map labels:** the first redesign placed labels beside each campus, and "Penn State" landed on "Purdue". This was seen in a screenshot and fixed with a separate label column.
- **Q3 mean-price labels:** the labels overlapped, and the 1.5 px lines were too thin to hover. The Playwright hover test timed out, which exposed this.
- **Histogram label:** the explorer histogram's axis label was too long and ran past the edge at 390 and 1024 px.
- **Light-theme contrast:** the contrast audit found muted and gold text below WCAG AA (4.20–4.40:1 and 3.31:1).
- **Load time:** at 4× CPU throttling the page took 6.5 s to become usable. A CPU profile showed the median function was the hotspot.
- **Network limits:** the build environment could not reach the map tiles, Leaflet or Google Fonts. The real map and fonts could only be checked on the live site.
- **Map tiles:** after merging, Claude opened the live site in the desktop app's browser. The CARTO base map showed "API KEY REQUIRED" on every tile; nobody had noticed earlier because the build environment could not load tiles. It was switched to OpenStreetMap tiles.
- **Anchor links and phone scrolling:** on the live site, the link `#q3` opened at Q1. Claude found two causes. First, the page scrolled to the anchor before the web fonts loaded, and the font swap then moved everything. Second, on phones the scroll-spy kept the active question chip in view with `scrollIntoView`, which can scroll the whole page because the chip sits inside the sticky header; this could pull readers back up the page. Both are fixed, and browser checks now cover direct links and steady scrolling.

## 2026-12-13: External review of the test suite

- **Asked:** a review prompt ("# CAMPUSATLAS — FINAL PRODUCT REFINEMENT AND INDEPENDENT AUDIT") pointing out that the browser-back test in `tests/browser_qa.py` ended in `or True`.
- **Agent produced:** Claude agreed this was a real defect: the check could never fail. It audited the whole suite and found two more weak checks:
  - The "no element past the right edge" check looked only inside `<main>`, skipping the sticky header, and it skipped the question index and results table entirely.
  - `overflow-x: clip` on the page body could hide overflow from the scroll-width check.

  Several answer checks also tested only for a city's name, not its number.
- **Checked or changed:**
  - The history test now checks the exact URL, inputs, KPIs and answers after back, back and forward. It passed, so history itself worked.
  - Answer checks now also compare medians, positions and peak months with pandas.
  - Clipping is off during the audit.
  - The stronger checks exposed two real defects. The phone question index ran past the screen (Q8–Q10 were off-screen at 390 px). The results table needed sideways scrolling at 768 and 1024 px; it now uses cards below 1100 px.
- **Round 4 design:** Claude added the US outline, the campus cards, the phone question grid, key figures and the studio upgrades. A new browser check caught the campus card labelling the in-scope count as "Recorded sales". The real fonts and US boundaries were reviewed in my browser through a preview of the branch, which showed the hero map too small at medium widths and the phone wordmark wrapping. Both are fixed.
- **P2 wording:** Claude changed one sentence in P2 that called the site more reproducible than a notebook; it now says the two are reproducible in different ways. The rest of P2 is unchanged, and I am reviewing the final wording.
- **Production audit:** after merging round 4, Claude tested the live site in the desktop app's browser on desktop and phone sizes in dark mode: assets, tiles, fonts, boundaries, a shared URL (values matched pandas), anchors, theme, the filter drawer, slider sync, tap tooltips and the map. It found no new defects. It rewrote `docs/RUBRIC_TRACEABILITY.md` to separate tests run now, live checks, earlier results and untested areas (Firefox, WebKit, physical phones).
