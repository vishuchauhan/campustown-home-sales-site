"""Browser QA for CampusAtlas (Playwright, Python).

Serves nothing itself: point BASE at a running copy of the site, for example
    python3 -m http.server 8765 &   then   python3 tests/browser_qa.py http://localhost:8765/
or the live site:  python3 tests/browser_qa.py https://vishuchauhan.github.io/campustown-home-sales-site/

Checks graded behaviour in a real browser (Chromium; Firefox and WebKit too when installed) and
writes screenshots to tests/screenshots/ and a report to tests/browser_qa_report.json.
"""
import asyncio, json, sys
from pathlib import Path
from urllib.parse import quote
import pandas as pd
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/"
SHOTS = ROOT / "tests" / "screenshots"
EXP = json.loads((ROOT / "tests" / "expected.json").read_text())
VIEWPORTS = [(320, 568), (360, 800), (375, 812), (390, 844), (430, 932), (768, 1024), (1024, 768), (1440, 900), (1920, 1080)]
results = []


def rec(test, ok, detail=""):
    results.append({"test": test, "status": "PASS" if ok else "FAIL", "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + test + (f" — {detail}" if detail and not ok else ""))


def pandas_filter_count():
    df = pd.read_csv(ROOT / "data/college_town_home_sales.csv", dtype=str, keep_default_na=False)
    p = df.sale_price.astype(int)
    m = df.miles_to_campus.astype(float)
    s = df[(p >= 10000) & (p <= 5000000) & (df.university == "University of Florida") & (df.beds == "3")
           & (m >= 1) & (m <= 4) & (df.has_basement == "")]
    return len(s), int(s.sale_price.astype(int).median())


async def settle(pg):
    await pg.wait_for_timeout(350)  # typed inputs are debounced by 140 ms


async def ready(pg, url):
    await pg.goto(url, wait_until="domcontentloaded")
    await pg.wait_for_selector("#app:not([hidden])", timeout=45000)
    await pg.wait_for_timeout(300)


async def functional(browser):
    pg = await browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "net::" not in m.text and "Failed to load resource" not in m.text else None)
    await ready(pg, BASE)
    rec("Loading message hidden after load", await pg.is_hidden("#status"))
    rec("Page title", (await pg.title()) == "CampusAtlas — College Town Real Estate Intelligence", await pg.title())
    for i in range(1, 11):
        rec(f"Q{i} section, answer and chart present", await pg.locator(f"#q{i} svg.chart, #q{i} .chart-box svg").count() > 0 and len((await pg.inner_text(f"#q{i}-answer")).strip()) > 20)

    # Fixed answers match pandas
    a1 = await pg.inner_text("#q1-answer"); rec("Q1 answer matches pandas", EXP["q1"]["answer"][0] in a1 and "$889,000" in a1, a1)
    a2 = await pg.inner_text("#q2-answer"); rec("Q2 answer matches pandas", EXP["q2"]["answer"][0] in a2 and f"{EXP['q2']['gap_pct'][EXP['q2']['answer'][0]]:.1f}%" in a2, a2)
    a3 = await pg.inner_text("#q3-answer")
    want3 = [f"{c} {'rises' if EXP['q3']['change'][c] > 0 else 'falls'} {abs(EXP['q3']['change'][c])} position" for c in EXP["q3"]["changed"]]
    rec("Q3 movers and positions match pandas", all(w in a3 for w in want3) and f"{len(want3)} cities change rank" in a3, a3)
    a5 = await pg.inner_text("#q5-answer"); rec("Q5 reports all four tied fastest", all(s in a5 for s in ["Illinois", "Michigan", "Virginia", "Wisconsin"]), a5)
    fixed_before = [await pg.inner_text(f"#q{i}-answer") for i in range(1, 7)]

    # Q7
    await pg.select_option("#q7-beds", "2")
    e7 = next(e for e in EXP["q7"] if e["beds"] == 2)
    a7 = await pg.inner_text("#q7-answer")
    rec("Q7 updates for 2 bedrooms (pandas answer and median)", all(c in a7 for c in e7["answer"]) and f"${round(e7['median'][e7['answer'][0]]):,}" in a7, a7)
    # Q8 arbitrary range
    await pg.fill("#q8-lo", "300000"); await pg.fill("#q8-hi", "450000"); await settle(pg)
    e8 = next(e for e in EXP["q8"] if e.get("lo") == 300000 and e.get("hi") == 450000)
    a8 = await pg.inner_text("#q8-answer")
    m8 = e8["median"][e8["answer"][0]]; d8 = f"{int(m8)} days" if float(m8).is_integer() else f"{m8:.1f} days"
    rec("Q8 updates for $300,000–$450,000 (pandas answer and median)", all(c in a8 for c in e8["answer"]) and d8 in a8, a8)
    await pg.fill("#q8-lo", "600000"); await pg.fill("#q8-hi", "400000"); await settle(pg)
    rec("Q8 reports a reversed range instead of correcting it", "higher than the maximum" in await pg.inner_text("#q8-answer"))
    await pg.fill("#q8-lo", "5000000"); await pg.fill("#q8-hi", "9000000"); await settle(pg)
    e8b = next(e for e in EXP["q8"] if e.get("lo") == 5000000 and e.get("hi") == 9000000)
    a8b = await pg.inner_text("#q8-answer"); rec("Q8 budget above $5M keeps the scope", all(c in a8b for c in e8b["answer"]) and "scope still applies" in a8b, a8b)
    # Q9
    await pg.select_option("#q9-city", "Davis, CA"); await pg.select_option("#q9-year", "2024")
    e9 = next(e for e in EXP["q9"] if e["city"] == "Davis, CA" and e["year"] == 2024)
    a9 = await pg.inner_text("#q9-answer")
    names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    rec("Q9 Davis 2024 total and peak month match pandas", f"{e9['total']:,} sales" in a9 and all(names[m - 1] in a9 for m in e9["peak"]) and f"{max(e9['counts'])} sales" in a9, a9)
    bars = await pg.eval_on_selector_all("#q9-chart rect.bar", "els => els.length")
    rec("Q9 chart always shows 12 months", bars == 12, bars)
    # Q10
    await pg.select_option("#q10-uni", "University of California, Davis"); await pg.fill("#q10-budget", "500000"); await pg.fill("#q10-beds", "2"); await settle(pg)
    e10 = next(e for e in EXP["q10"] if e["uni"] == "University of California, Davis" and e["budget"] == 500000)
    a10 = await pg.inner_text("#q10-answer"); rec("Q10 UC Davis ≤$500k, 2+ beds matches pandas", f"{e10['n']:,} sales" in a10 and f"{e10['median']:.1f} mi" in a10, a10)


    # Browser back/forward restore exact earlier states (inputs, URL and displayed answers)
    hp = await browser.new_page(viewport={"width": 1440, "height": 900})
    await ready(hp, BASE)
    s0 = {"url": hp.url, "q7": await hp.input_value("#q7-beds"), "a7": await hp.inner_text("#q7-answer"), "kpi": await hp.inner_text("#kpis")}
    await hp.select_option("#q7-beds", "4"); await settle(hp)
    s1 = {"url": hp.url, "q7": await hp.input_value("#q7-beds"), "a7": await hp.inner_text("#q7-answer"), "kpi": await hp.inner_text("#kpis")}
    await hp.click("[data-town='Davis, CA']"); await settle(hp)
    s2 = {"url": hp.url, "chips": await hp.inner_text("#chips"), "kpi": await hp.inner_text("#kpis")}
    rec("History: each change produced a new URL", s0["url"] != s1["url"] != s2["url"] and "q7=4" in s1["url"] and "town=" in s2["url"], [s0["url"], s1["url"], s2["url"]])
    await hp.go_back(); await settle(hp)
    rec("Back once: town filter removed, Q7 still 4 bedrooms, KPIs and URL as before",
        hp.url == s1["url"] and await hp.input_value("#q7-beds") == "4" and await hp.inner_text("#kpis") == s1["kpi"] and await hp.inner_text("#q7-answer") == s1["a7"], hp.url)
    await hp.go_back(); await settle(hp)
    rec("Back twice: Q7 back to 3 bedrooms with the original answer",
        hp.url == s0["url"] and await hp.input_value("#q7-beds") == s0["q7"] and await hp.inner_text("#q7-answer") == s0["a7"], hp.url)
    await hp.go_forward(); await hp.go_forward(); await settle(hp)
    rec("Forward twice: Davis filter and its KPIs restored",
        hp.url == s2["url"] and await hp.inner_text("#chips") == s2["chips"] and await hp.inner_text("#kpis") == s2["kpi"], hp.url)
    await hp.close()

    # Explorer filters do not change Q1–Q6
    await pg.goto(BASE + "?town=" + quote("Davis, CA") + "&beds=3", wait_until="domcontentloaded")
    await pg.wait_for_selector("#app:not([hidden])")
    fixed_after = [await pg.inner_text(f"#q{i}-answer") for i in range(1, 7)]
    rec("Explorer filters never change Q1–Q6", fixed_before == fixed_after)

    # Shareable URL restores filters in a fresh context
    n, med = pandas_filter_count()
    url = BASE + "?campus=" + quote("University of Florida") + "&beds=3&miles_min=1&miles_max=4&basement=unknown"
    ctx2 = await browser.new_context(viewport={"width": 1440, "height": 900}); pg2 = await ctx2.new_page()
    await ready(pg2, url)
    k = await pg2.inner_text("#kpis")
    rec("Shared link restores filters in a fresh browser context (count and median match pandas)", f"{n:,}" in k and f"${med:,}" in k, k[:160])
    rec("Range inputs restored from the URL", (await pg2.input_value("#range-d [data-n=lo]")) == "1" and (await pg2.input_value("#range-d [data-n=hi]")) == "4")
    rec("Unknown basement restored", await pg2.is_checked("input[name=f-basement][value=unknown]"))
    # Slider <-> number sync
    await pg2.fill("#range-d [data-n=hi]", "4.5"); await settle(pg2)
    rec("Typing a number moves the slider", (await pg2.input_value("#range-d [data-r=hi]")) == "4.5")
    await pg2.focus("#range-d [data-r=hi]"); await pg2.keyboard.press("ArrowLeft")
    rec("Moving the slider updates the number input", (await pg2.input_value("#range-d [data-n=hi]")) == "4.4", await pg2.input_value("#range-d [data-n=hi]"))
    rec("URL keeps the slider value", "miles_max=4.4" in pg2.url, pg2.url)
    # Chips and reset
    chips = await pg2.locator(".chip[data-i]").count(); rec("Active filter chips shown", chips >= 4, chips)
    await pg2.click(".chip[data-i] >> nth=0")
    rec("Removing a chip removes that filter", await pg2.locator(".chip[data-i]").count() == chips - 1)
    await pg2.click("#chip-reset"); await pg2.wait_for_timeout(200)
    rec("Reset all clears the filters", await pg2.locator(".chip[data-i]").count() == 0 and "35,371" in await pg2.inner_text("#kpis"))
    # Map / town selection
    await pg2.click("[data-town='Ann Arbor, MI']"); await pg2.wait_for_timeout(300)
    rec("Selecting a town on the map filters the KPIs", "Ann Arbor, MI" in await pg2.inner_text("#chips") and "3,007" in await pg2.inner_text("#kpis"))
    # Table sort
    await pg2.click("[data-town='Ann Arbor, MI']")
    await pg2.click("button[data-sort=price]")
    rec("Sort header toggles to ascending with aria-sort", await pg2.get_attribute("th:has(button[data-sort=price])", "aria-sort") == "ascending")
    first = await pg2.inner_text(".results-table tbody tr:first-child td:nth-child(3)")
    rec("Ascending price sort starts at the scope minimum", first == "$10,000", first)
    await pg2.click("button[data-sort=dom]")
    last_page = await pg2.inner_text("#pager"); rec("Pagination shows totals", "of 35,371 sales" in last_page, last_page)
    # Compare
    await pg2.select_option("#cmp-b", "University of Georgia")
    c = await pg2.inner_text("#compare-body"); rec("Comparison shows both areas' median price and sales", "$245,000" in c and "Georgia" in c, c[:200])
    # Theme
    t0 = await pg2.get_attribute("html", "data-theme")
    await pg2.click("#theme-toggle"); t1 = await pg2.get_attribute("html", "data-theme")
    await pg2.reload(); await pg2.wait_for_selector("#app:not([hidden])")
    rec("Theme toggle switches and persists after reload", t0 != t1 and (await pg2.get_attribute("html", "data-theme")) == t1)
    # Malformed URL
    await ready(pg2, BASE + "?campus=Nowhere&beds=abc&miles_min=-3&q7=x&sort=zzz")
    rec("Malformed URL parameters fall back safely", "No filters" in await pg2.inner_text("#chips"))
    # Evidence passport
    await pg2.click("#q6-ev"); ev = await pg2.inner_text("#evidence")
    nq6 = sum(EXP["q6"]["n"].values())
    rec("Evidence passport shows formula and the exact Q6 observation count", "Σ tax" in ev and f"{nq6:,} sales" in ev, ev[:200])
    await pg2.keyboard.press("Escape")
    # Insights word counts
    for pid in ("p1", "p2"):
        wc = len((await pg2.inner_text(f"#{pid}-text")).split())
        rec(f"{pid.upper()} is 150–300 words", 150 <= wc <= 300, wc)
    # Direct links and scrolling on a phone
    ph = await browser.new_page(viewport={"width": 375, "height": 812})
    for h in ("q3", "q7", "q10", "methods"):
        await ready(ph, BASE + "#" + h); await ph.wait_for_timeout(1500)
        top = await ph.evaluate(f"document.getElementById('{h}').getBoundingClientRect().top")
        rec(f"Direct link #{h} lands at the section on a phone", 60 <= top <= 160, round(top))
    # Phone question grid: all ten questions reachable without sideways scrolling
    await ready(ph, BASE)
    await ph.click("#q-btn"); await ph.wait_for_timeout(250)
    vis = await ph.evaluate("[...document.querySelectorAll('.q-grid a')].filter(a => { const r = a.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 0; }).length")
    rec("Phone question grid shows all of Q1–Q10 on screen", vis == 10, vis)
    await ph.click(".q-grid a[href='#q10']"); await ph.wait_for_timeout(2500)
    top10 = await ph.evaluate("document.getElementById('q10').getBoundingClientRect().top")
    rec("Phone question grid jumps to Q10", 40 <= top10 <= 140 and await ph.is_hidden("#q-sheet"), round(top10))
    # Hero campus card by tap
    await ready(ph, BASE)
    await ph.click("[data-campus='University of Florida'] .station-ring", force=True); await ph.wait_for_timeout(300)
    card = await ph.inner_text("#atlas-card")
    rec("Tapping a campus shows its figures and an Explore button", "University of Florida" in card and "$355,000" in card and "Explore Florida sales" in card and "5,629" in card, card[:120])
    await ph.click("#atlas-card [data-go]"); await ph.wait_for_timeout(400)
    rec("Explore button filters the Explorer to that campus", "Florida" in await ph.inner_text("#chips"))
    await ready(ph, BASE); ys = []
    for _ in range(30):
        await ph.mouse.wheel(0, 600); await ph.wait_for_timeout(100); ys.append(await ph.evaluate("scrollY"))
    rec("Scrolling down on a phone never jumps back up", all(b >= a for a, b in zip(ys, ys[1:])), ys[-5:])
    await ph.close()
    rec("No JavaScript errors", not errors, errors[:3])
    await ctx2.close(); await pg.close()


async def viewports(browser, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    for w, h in VIEWPORTS:
        for theme in ("light", "dark"):
            ctx = await browser.new_context(viewport={"width": w, "height": h}, color_scheme=theme)
            pg = await ctx.new_page()
            await ready(pg, BASE)
            await pg.add_style_tag(content="body { overflow-x: visible !important; }")  # never let clipping hide overflow
            ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            rec(f"[{name}] {w}x{h} {theme}: no horizontal page overflow", ov <= 0, ov)
            clipped = await pg.evaluate("""() => [...document.querySelectorAll('body *')].filter(e => !e.closest('#tooltip,#toast,.menu-sheet[hidden],dialog:not([open])')).filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.table-scroll,.leaflet-container') && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden],.filters:not(.open)'); }).length""")
            rec(f"[{name}] {w}x{h} {theme}: no element past the right edge", clipped == 0, clipped)
            if name == "chromium" and (w, theme) in {(390, "light"), (390, "dark"), (1440, "light"), (1440, "dark"), (768, "light")}:
                await pg.screenshot(path=str(SHOTS / f"{w}-{theme}.png"))
            await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await functional(b)
        await viewports(b, "chromium")
        await b.close()
        for engine in ("firefox", "webkit"):
            try:
                bb = await getattr(p, engine).launch()
            except Exception as e:  # browser not installed here
                results.append({"test": f"{engine} run", "status": "NOT TESTED", "detail": str(e).splitlines()[0][:160]})
                print(f"NOT TESTED {engine}: not installed"); continue
            await viewports(bb, engine); await bb.close()
    fails = [r for r in results if r["status"] == "FAIL"]
    (ROOT / "tests" / "browser_qa_report.json").write_text(json.dumps({"base": BASE, "results": results}, indent=1))
    print(f"\n{sum(r['status'] == 'PASS' for r in results)} passed, {len(fails)} failed, {sum(r['status'] == 'NOT TESTED' for r in results)} not tested")
    sys.exit(1 if fails else 0)

asyncio.run(main())
