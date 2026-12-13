"""Independent reference implementation of the CampusAtlas graded answers.

Written with pandas, separately from the site's JavaScript (js/analytics.js), so the two can be
compared. It reads the raw CSV and never modifies it.

Usage:
    python3 scripts/verify_analysis.py            # prints a summary and writes tests/expected.json

tests/expected.json holds Q1-Q6 for the full dataset plus Q7-Q10 at a fixed list of grader-style
settings (including random ones drawn with a fixed seed). tests/compare.mjs runs the site's engine
on the same inputs and checks every value.
"""
import json
import random
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
CSV = ROOT / "data" / "college_town_home_sales.csv"
OUT = ROOT / "tests" / "expected.json"
LO, HI = 10_000, 5_000_000


def load():
    df = pd.read_csv(
        CSV,
        dtype={"listing_id": str, "zipcode": str, "county_fips": str, "parcel_number": str},
        keep_default_na=False,
        na_values=[""],
    )
    df["city_key"] = df["city"] + ", " + df["state"]
    for c in ("list_date", "contract_date", "sale_date"):
        df[c + "_dt"] = pd.to_datetime(df[c], format="%Y-%m-%d", errors="coerce")
    df["dom"] = (df["contract_date_dt"] - df["list_date_dt"]).dt.days  # NaN when either is blank
    df["sale_year"] = df["sale_date_dt"].dt.year
    df["sale_month"] = df["sale_date_dt"].dt.month
    df["valid"] = df["sale_price"].between(LO, HI, inclusive="both")
    return df


def ties(series, best):
    """All index labels whose value equals the extreme value (full precision)."""
    return sorted(series[series == best].index.tolist())


def q1(v):
    med = v.groupby("city_key")["sale_price"].median()
    n = v.groupby("city_key").size()
    return {"median": med.to_dict(), "n": n.to_dict(), "answer": ties(med, med.max())}


def q2(df):
    g = df.groupby("city_key")["sale_price"]
    mean, med = g.mean(), g.median()
    gap = 100 * (mean - med) / med
    return {"mean": mean.to_dict(), "median": med.to_dict(), "gap_pct": gap.to_dict(),
            "answer": ties(gap, gap.max())}


def rank_desc(s):
    # competition ranking ("1224"): tied means share the best rank
    return s.rank(ascending=False, method="min").astype(int)


def q3(df, v):
    m_all = df.groupby("city_key")["sale_price"].mean()
    m_val = v.groupby("city_key")["sale_price"].mean()
    r_all, r_val = rank_desc(m_all), rank_desc(m_val)
    change = (r_all - r_val)  # positive = moved up
    return {"mean_all": m_all.to_dict(), "mean_valid": m_val.to_dict(),
            "rank_all": r_all.to_dict(), "rank_valid": r_val.to_dict(),
            "change": change.to_dict(),
            "changed": sorted(change[change != 0].index.tolist())}


def q4(v):
    a = v[v.sale_year == 2024].groupby("university")["sale_price"].median()
    b = v[v.sale_year == 2025].groupby("university")["sale_price"].median()
    pct = 100 * (b - a) / a
    return {"m2024": a.to_dict(), "m2025": b.to_dict(), "pct": pct.to_dict(),
            "largest": ties(pct, pct.max()), "decrease": sorted(pct[pct < 0].index.tolist())}


def q5(v):
    d = v.dropna(subset=["dom"])
    med = d.groupby("university")["dom"].median()
    return {"median": med.to_dict(), "n": d.groupby("university").size().to_dict(),
            "slowest": ties(med, med.max()), "fastest": ties(med, med.min())}


def q6(v):
    t = v[(v.tax_annual_amount > 0) & (v.tax_annual_amount < 0.10 * v.sale_price)]
    g = t.groupby("university")
    pct = 100 * g["tax_annual_amount"].sum() / g["sale_price"].sum()
    return {"pct": pct.to_dict(), "tax_sum": g["tax_annual_amount"].sum().to_dict(),
            "price_sum": g["sale_price"].sum().astype(float).to_dict(), "n": g.size().to_dict(),
            "highest": ties(pct, pct.max()), "lowest": ties(pct, pct.min())}


def q7(v, cities, beds):
    s = v[v.beds == beds]
    med = s.groupby("city_key")["sale_price"].median()
    n = s.groupby("city_key").size()
    return {"beds": beds, "median": {c: (float(med[c]) if c in med else None) for c in cities},
            "n": {c: int(n.get(c, 0)) for c in cities},
            "answer": ties(med, med.min()) if len(med) else []}


def q8(v, cities, lo, hi):
    s = v[(v.sale_price >= lo) & (v.sale_price <= hi)].dropna(subset=["dom"])
    med = s.groupby("city_key")["dom"].median()
    n = s.groupby("city_key").size()
    return {"lo": lo, "hi": hi, "median": {c: (float(med[c]) if c in med else None) for c in cities},
            "n": {c: int(n.get(c, 0)) for c in cities},
            "answer": ties(med, med.min()) if len(med) else []}


def q9(df, city, year):
    s = df[(df.city_key == city) & (df.sale_year == year)]
    counts = [int((s.sale_month == m).sum()) for m in range(1, 13)]
    peak = max(counts)
    return {"city": city, "year": year, "counts": counts, "total": int(sum(counts)),
            "peak": [i + 1 for i, c in enumerate(counts) if c == peak and peak > 0]}


def q10(v, uni, budget, minbeds):
    s = v[(v.university == uni) & (v.sale_price <= budget) & (v.beds >= minbeds)]
    d = s.miles_to_campus.dropna()
    return {"uni": uni, "budget": budget, "minbeds": minbeds, "n": int(len(s)),
            "n_dist": int(len(d)), "median": (float(d.median()) if len(d) else None)}


def clean(o):
    if isinstance(o, dict):
        return {str(k): clean(x) for k, x in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(x) for x in o]
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating, float)):
        return None if np.isnan(o) else float(o)
    return o


def main():
    df = load()
    v = df[df.valid]
    cities = sorted(df.city_key.unique())
    unis = sorted(df.university.unique())
    rng = random.Random(20261213)

    q7_cases = [1, 2, 3, 4, 5, 6, 8, 12, 30, 99] + [rng.randint(1, 7) for _ in range(5)]
    q8_cases = [(10_000, 5_000_000), (0, 100_000_000), (250_000, 250_000), (300_000, 450_000),
                (5_000_000, 9_000_000), (1, 9_999), (600_000, 400_000)]
    q8_cases += [tuple(sorted((rng.randint(10_000, 1_500_000), rng.randint(10_000, 1_500_000)))) for _ in range(6)]
    q9_cases = [(c, y) for c in ("Champaign, IL", "Davis, CA", "Pittsboro, NC") for y in (2023, 2024, 2025, 2026)]
    q9_cases += [(rng.choice(cities), rng.choice([2023, 2024, 2025, 2026])) for _ in range(6)] + [("Savoy, IL", 2022)]
    q10_cases = [("University of Illinois Urbana-Champaign", 400_000, 3), ("University of California, Davis", 500_000, 2),
                 ("University of Florida", 10_000_000, 1), ("University of Michigan", 9_999, 1),
                 ("The Pennsylvania State University", 300_000, 0)]
    q10_cases += [(rng.choice(unis), rng.randint(50_000, 2_000_000), rng.randint(0, 6)) for _ in range(6)]

    q8_out = []
    for lo, hi in q8_cases:
        q8_out.append(q8(v, cities, lo, hi) if lo <= hi else {"lo": lo, "hi": hi, "invalid": True})

    res = {
        "counts": {"all": len(df), "valid": int(df.valid.sum()), "below": int((df.sale_price < LO).sum()),
                   "above": int((df.sale_price > HI).sum()), "cities": len(cities), "unis": len(unis),
                   "dom_rows_valid": int(v.dom.notna().sum())},
        "q1": q1(v), "q2": q2(df), "q3": q3(df, v), "q4": q4(v), "q5": q5(v), "q6": q6(v),
        "q7": [q7(v, cities, b) for b in q7_cases],
        "q8": q8_out,
        "q9": [q9(df, c, y) for c, y in q9_cases],
        "q10": [q10(v, u, b, m) for u, b, m in q10_cases],
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(clean(res), indent=1, sort_keys=True))

    r = res
    print("Rows:", r["counts"])
    print("Q1 highest median:", r["q1"]["answer"], r["q1"]["median"][r["q1"]["answer"][0]])
    print("Q2 largest gap:", r["q2"]["answer"], round(r["q2"]["gap_pct"][r["q2"]["answer"][0]], 1))
    print("Q3 changed:", {c: int(r["q3"]["change"][c]) for c in r["q3"]["changed"]})
    print("Q4 largest:", r["q4"]["largest"], "decrease:", r["q4"]["decrease"])
    print("Q5 slowest:", r["q5"]["slowest"], "fastest:", r["q5"]["fastest"])
    print("Q6 highest:", r["q6"]["highest"], "lowest:", r["q6"]["lowest"])
    print(f"Wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
