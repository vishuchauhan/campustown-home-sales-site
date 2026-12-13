# Data contract

The single source of truth for every number on CampusAtlas. The site's engine (`js/analytics.js`)
and the independent check (`scripts/verify_analysis.py`) both implement exactly these rules.

## Source

- File: `data/college_town_home_sales.csv`, version 1.0, 35,442 rows, 34 columns. Read as is; never edited.
- Citation: College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte
  Foundation Center for Business Emerging Technologies. Data collected March 2026.
- `listing_id` is unique on all 35,442 rows (checked). It is the row key. Rows are never removed for
  sharing a street address (66 rows share 16 addresses, mostly State College condo units).

## Two datasets, never mixed

| Name | Definition | Rows | Used by |
|---|---|---:|---|
| `rawRows` | Every recorded sale | 35,442 | Q2, Q3 ranking A, Q9, P1 "before" |
| `validPriceRows` (in-scope) | `10,000 ≤ sale_price ≤ 5,000,000`, both ends included | 35,371 | Everything else |

Out of scope: 40 sales below $10,000 (one at $0) and 31 above $5,000,000 (up to $81,510,000).
This is the assignment's **scope rule**, not a claim that every excluded sale is wrong. A $0 sale is a
clear error; some sales over $5M may be genuine luxury homes.

## Definitions

| Concept | Rule |
|---|---|
| City | `city` + ", " + `state` (for example "Champaign, IL"). 18 values. Never city alone. |
| Campus area | The `university` column as recorded. 11 values. Never derived from city names. |
| Days on market | `contract_date − list_date` in whole calendar days, computed from UTC day numbers (no time-zone or daylight-saving shifts). Only rows with **both** dates. Blank is unknown, never zero. `sale_date` is never substituted. No minimum or maximum is applied. Audit: 28,042 rows have both dates, 384 are 0 days, the longest is 677 days, and **no interval is negative**, so nothing needed special handling. |
| Year, month | From `sale_date` only. Parsed from the `YYYY-MM-DD` text, so no time zone can move a sale to a different month. 6 rows have no sale date and are excluded from Q9. |
| Statistic | Median unless a question asks for the mean. Even-sized groups average the two middle values. |
| Missing numbers | Never converted to zero. Each metric uses rows that have the field it needs, and reports that count. |
| Home features | `has_garage`, `has_basement`, `has_fireplace`: `1` = Yes, `0` = No, blank = **Unknown** (never No). Actual encodings: garage has no blanks (25,458 yes, 9,984 no); basement 14,226 blank; fireplace 10,007 blank. |
| Price per sq ft | `sale_price / living_area_sqft`, only where living area is 300–20,000 sq ft (127 rows have 0). Explorer and comparison only; no graded question uses it. |
| Tax burden (Q6) | `100 × Σ tax / Σ price` over in-scope rows with `0 < tax_annual_amount < 10% × sale_price`. Same rows in numerator and denominator. Not an average of individual rates. |
| Ties | Values are compared at full precision. Every key equal to the extreme is reported and highlighted. |
| Ranking (Q3) | Descending mean; competition ranking (rank = 1 + number of cities with a strictly higher mean), so tied cities share a rank. No ties occur in this data. |
| Rounding | Internal values keep full precision. Display: prices whole dollars; percentages, days and miles one decimal. Charts, text and the validation report use the same formatter. |

## Question scopes

| Q | Rows | Group | Measure |
|---|---|---|---|
| Q1 | in-scope | city | median price |
| Q2 | **all rows** | city | mean, median, `100 × (mean − median) / median` |
| Q3 | all rows **and** in-scope | city | mean, two rankings, change = rank A − rank B (positive = moved up) |
| Q4 | in-scope, sale year 2024 and 2025 | campus | `100 × (median 2025 − median 2024) / median 2024` |
| Q5 | in-scope with both dates | campus | median days on market |
| Q6 | in-scope with valid tax | campus | aggregate tax ratio |
| Q7 | in-scope, `beds = n` exactly | city | median price and count; cities with no sales shown as "no sales", never $0 |
| Q8 | in-scope, `lo ≤ price ≤ hi` (inclusive), both dates | city | median days on market and count used. Inputs are not capped; the scope rule still applies. Empty, negative or reversed ranges are reported, not silently corrected. |
| Q9 | **all rows** with a sale date | month of selected city and year | count per month, all 12 months shown |
| Q10 | in-scope, campus = u, `price ≤ budget`, `beds ≥ m` | — | count, and median `miles_to_campus` with its own count |

Q1–Q6 are computed once on the full data. Explorer filters never reach them.

## Data-quality findings used on the site

- **Athens, GA (Q2):** one $81,510,000 sale recorded as a 3-bedroom "single family" home with
  121,392 sq ft. It alone lifts the Athens all-row mean from $462,575 to $491,377.
- **$1,000,000,000 tax bill (Q6):** one Charlottesville, VA row. It fails the "< 10% of price"
  test, so it is excluded from both sums.
- **Unlisted sales:** 6,180 rows have no `list_date` and 6,528 no `contract_date`; days on market
  describes listed homes only.
