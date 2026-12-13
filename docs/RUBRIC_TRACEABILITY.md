# Rubric traceability and independent audit (140 points)

Self-audit after design round 4 and the production check (2026-12-13). The estimated points are my
judgement as a grader would apply the rubric. They are not a guaranteed grade, and they are lower
where the evidence is thinner.

## Evidence tiers

| Tier | What it means | Source |
|---|---|---|
| **A: executed now** | Run during this audit, with results recorded | `node tests/compare.mjs` 1,335/1,335; `node --test tests/analytics.test.mjs` 22/22; `python3 scripts/verify_analysis.py` (regenerated); `tests/browser_qa.py` 93 pass, 0 fail, 2 not tested (Chromium, localhost) |
| **B: live production** | Checked on https://vishuchauhan.github.io/campustown-home-sales-site/ in a real browser (Claude desktop app's built-in browser, Chromium-based), desktop and 375×812 phone emulation with touch | See "Production check" below |
| **C: repository tests** | Earlier runs recorded in `docs/ANALYSIS_VALIDATION.md` and commit messages | Re-run in tier A |
| **Not tested** | Firefox, Safari/WebKit (not installed in the build environment); physical phones and tablets; real touch gestures (pinch and drag) on the map; screen readers | — |

An earlier version of this file overstated the evidence. The browser-back check passed
unconditionally (`or True`), and the layout check skipped the header, the question index and the
results table. All three are fixed. The stronger checks exposed two real defects: the phone question
index ran off-screen, and the results table needed sideways scrolling on tablets. Both are fixed.

## Production check (tier B), live site after merging round 4

| Check | Result |
|---|---|
| JS modules, CSS, dataset | All served 200 by GitHub Pages |
| Leaflet + OpenStreetMap tiles | Loaded; dark mode darkens the tiles. (CARTO tiles required an API key; replaced) |
| Fonts | Source Serif 4 and Manrope loaded |
| US boundaries (us-atlas) | Loaded; 11 campus stations drawn |
| Charts | One chart in each of Q1–Q10 |
| Answers | Q1 $889,000 Davis; Q5 four-way tie, both as pandas |
| Shared URL | `?campus=…&beds=3&miles_min=1&miles_max=4&basement=unknown&q7=2&q8lo=300000&q8hi=450000#q8`: chips, slider, Unknown option, Q7 and Q8 restored; KPIs 1,329 sales / $275,000 and the Q7/Q8 answers match pandas; landed on Q8 |
| Theme | Follows system on first visit; toggle saved to localStorage |
| Phone (375 px, dark) | No overflow, nothing past the edge; Q1–Q10 grid all on screen and jumps correctly; filter drawer opens as a modal dialog; slider ↔ number sync both ways; results as cards with a sort menu; tap tooltip; map selection filters (`docs/design/r4-after/live-phone-dark-map.jpg`) |
| Console errors | None |
| Load time (desktop, real network) | Fully rendered in about 1.3 s |

## Part 1: graded questions (50)

| ID | Max | Est. | Evidence | Status |
|---|---:|---:|---|---|
| Q1 | 5 | 5 | A: 18 medians and the answer match pandas. B: live | PASS |
| Q2 | 5 | 5 | A: 54 values and the answer; cause checked by recomputing without the top sale | PASS |
| Q3 | 5 | 5 | A: means, both rankings, and movers *with positions* checked in the browser | PASS |
| Q4 | 5 | 5 | A: 33 values, largest and decreases | PASS |
| Q5 | 5 | 5 | A: 22 values; four-way fastest tie reported. B: live | PASS |
| Q6 | 5 | 5 | A: 33 values; aggregate ratio unit test; evidence count checked exactly | PASS |
| Q7 | 5 | 5 | A: 15 bedroom counts × 18 cities; browser checks answer *and* median. B: Q7 = 2 live | PASS |
| Q8 | 5 | 5 | A: 13 ranges incl. above $5M, equal, reversed; browser checks the median. B: live tie | PASS |
| Q9 | 5 | 5 | A: 19 city-years incl. empty; browser checks total, peak month and 12 bars | PASS |
| Q10 | 5 | 5 | A: 11 settings; browser checks count and median | PASS |

Q1–Q6 never change with Explorer filters (browser check). Chart types: ranked bars, dumbbell, slope,
diverging bars, lollipop, dot plot, columns, histogram.

**Estimate: 50/50.** The risk is the grader's own judgement of chart suitability, not the numbers.

## Part 2: insights (10)

| ID | Max | Est. | Evidence | Status |
|---|---:|---:|---|---|
| P1 | 5 | 5 | Live-computed figures before and after the scope; chart with a scope toggle and a table; 150–300 words (browser check) | PASS |
| P2 | 5 | 4–5 | 291 words; examples come from the agent log; the owner confirmed the wording and the split-by-task preference; the reproducibility claim is corrected | PASS (owner-confirmed) |

**Estimate: 9–10/10.**

## Part 3: required features (50)

| ID | Max | Est. | Evidence | Status |
|---|---:|---:|---|---|
| F1 filters + key numbers | 5 | 5 | A, B: KPIs match pandas for a filtered URL | PASS |
| F2 map filter | 5 | 5 | B: tiles load; selecting a town filters charts, KPIs and table; keyboard list alternative. Real touch gestures not tested | PASS |
| F3 slider + number inputs | 5 | 5 | A, B: sync both ways; URL keeps the value | PASS |
| F4 feature filter | 5 | 5 | A: blank = Unknown unit test; URL restore. B: live | PASS |
| F5 shareable filters | 5 | 5 | A: fresh browser context, back/back/forward with exact state. B: live | PASS |
| F6 comparison | 5 | 5 | A: both medians and counts | PASS |
| F7 sortable table | 5 | 5 | A: aria-sort, SVG icons, correct sort, pagination; mobile sort menu | PASS |
| F8 responsive | 5 | 4–5 | A: 9 widths × 2 themes, whole page, clipping off. B: phone. Emulation only; no physical devices or WebKit | PASS (emulated) |
| F9 light and dark | 5 | 5 | A: toggle and persistence. B: live, including map tiles | PASS |
| F10 data and methods | 5 | 5 | Section with all rules, citation, chart-type list | PASS |

**Estimate: 49–50/50.**

## Part 4: design and polish (20)

| Item | Self-rating | Evidence |
|---|---|---|
| Typography | Polished | Source Serif 4 and Manrope confirmed loading live; distinct heading, body and caption styles |
| Colour palette | Polished | One token set; answers in the accent; WCAG AA contrast measured (light min 4.86:1 after fixes; dark min 6.79:1) |
| Layout and spacing | Polished | Varied plate layouts; checks at 9 widths |
| Controls | Polished | Styled controls, SVG sort icons, visible focus, 44 px touch targets |
| Chart finish | Polished | Titles, axes, formatting, no clipped labels (edge check), theme-aware |
| Finishing touches | Polished | Streamed loading message, error and retry, empty states, real title, favicon |
| Design rounds | Done | `design:` commits for rounds 1–4 with before/after screenshots (`docs/DESIGN_CHANGELOG.md`) |

**Estimate: 18–20/20.** Overall impression is the grader's call.

## Part 5: repository and submission (10)

| Requirement | Status |
|---|---|
| Public repository, site URL in About | PASS: GitHub API shows `visibility: public` and `homepage: https://vishuchauhan.github.io/campustown-home-sales-site/` |
| Commit history in rounds | PASS: audit → initial version → rounds 1–3 → verification → fixes → test fixes → round 4 |
| README for visitors | PASS |
| Canvas submission with agent session links | USER ACTION: share the session and verify it in a private window |

**Estimate: 8–10/10**, depending on the owner's submission steps.

## Overall

**Estimated 134–140 of 140.** Verified functionality is strong. The uncertainty is in the
subjectively graded items and the owner's submission steps.

## Remaining defects and limits

1. Not tested in Firefox, Safari/WebKit, on physical phones or with a screen reader.
2. Map touch gestures (pinch, drag) are not tested; Leaflet supports them, but this wasn't verified here.
3. Fonts, Leaflet, map tiles and US boundaries come from external CDNs and couldn't be self-hosted, because the build environment can't download from them. If they fail, the site falls back to system fonts, the SVG locator map and the graticule-only atlas. Everything stays usable, but this fallback was tested only locally.
4. Browsers may keep an older copy of the site for up to 10 minutes after a deploy (GitHub Pages caching).
5. The first visit downloads the 9 MB CSV (2.2 MB compressed).

## Remaining owner actions

1. Share the agent session and check it in a private window.
2. Submit on Canvas, then leave `main` unchanged until grades are released.
