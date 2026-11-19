# College-Town Home Sales: Price, Pace and Proximity

## What this site is for

An interactive dashboard that compares home prices and selling speed across 18 college towns near 11 university campuses, and asks whether homes closer to campus cost more. It is for students, families and anyone comparing housing markets in college towns, with Champaign and Urbana highlighted. You can filter by state or university, switch between measures (median price, price per square foot, days on market, number of sales), and sort a city-level table.

## Live site

https://vishuchauhan.github.io/campustown-home-sales-site/

## Data notes

- **Rows left out:** Sales below $10,000 (including one recorded at $0) and above $5,000,000 are treated as implausible and removed. This drops 71 of the 35,442 rows, leaving 35,371 sales.
- **One row = one sale:** Sales are identified by `listing_id`. Repeated street addresses, mostly condo units in shared buildings, are kept as separate sales and are not treated as a building's unit count.
- **Median sale price:** The median of `sale_price` after the price rule above.
- **Price per square foot:** Sale price divided by `living_area_sqft`, using only homes with 300 to 20,000 sq ft of living area. Zero or implausible areas are skipped (34,868 sales qualify).
- **Days on market:** `contract_date` minus `list_date`. A blank date counts as unknown, not zero, and negative gaps are dropped (28,028 sales have both dates). Medians are used because a few listings stay on the market for a very long time.
- **Distance to campus:** The straight-line `miles_to_campus` value, grouped into bands (under 1, 1–3, 3–5, 5–10, and 10+ miles). The 10+ band has only 245 sales, so read it with caution.
- **Not used:** `home_type`, because the description sheet notes that many condos are mislabeled as single-family.

## Tools we used

- Claude (Anthropic), used through claude.ai as the AI coding agent
- Plain HTML, CSS and JavaScript, with no external libraries; the page reads the CSV directly in the browser
- GitHub Pages for hosting, published by the template's GitHub Actions workflow

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

## Who did what

_For teams: replace this line with each member's name and what they did. If you worked alone, delete this section._
