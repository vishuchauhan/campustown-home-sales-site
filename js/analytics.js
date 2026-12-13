// CampusAtlas analytics engine.
// Pure functions only: no DOM, no globals. Runs in the browser and in Node (tests/compare.mjs),
// so every chart, written answer and test reads the same numbers.

export const PRICE_MIN = 10000;
export const PRICE_MAX = 5000000;
export const PPSF_AREA_MIN = 300;   // living area bounds used for price per sq ft only
export const PPSF_AREA_MAX = 20000;
export const TAX_MAX_SHARE = 0.10;   // Q6: tax must be < 10% of the sale price

// ---------- CSV parsing (RFC 4180: quoted fields, doubled quotes, CRLF) ----------
// Lines without a quote character take a fast split; any line with quotes (or a quoted field that
// spans lines) goes through the full character-by-character parser.
function parseQuoted(text) {
  const rows = [];
  let row = [], field = "", i = 0, inQ = false;
  const n = text.length;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (inQ) {
      if (c === 34) {
        if (text.charCodeAt(i + 1) === 34) { field += '"'; i += 2; continue; }
        inQ = false; i++; continue;
      }
      field += text[i]; i++; continue;
    }
    if (c === 34) { inQ = true; i++; continue; }
    if (c === 44) { row.push(field); field = ""; i++; continue; }
    if (c === 13) { i++; continue; }
    if (c === 10) { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
    field += text[i]; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}
export function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split("\n"), rows = [];
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (line.endsWith("\r")) line = line.slice(0, -1);
    if (line.indexOf('"') === -1) { if (line !== "" || i < lines.length - 1) rows.push(line.split(",")); continue; }
    // Quoted line: extend it while its quotes are unbalanced (a field containing a newline).
    let chunk = line, q = (line.match(/"/g) || []).length;
    while (q % 2 === 1 && i + 1 < lines.length) { i++; chunk += "\n" + lines[i]; q += (lines[i].match(/"/g) || []).length; }
    rows.push(...parseQuoted(chunk));
  }
  while (rows.length && rows.at(-1).length === 1 && rows.at(-1)[0] === "") rows.pop();
  return rows;
}

// ---------- normalization ----------
const num = (s) => {
  if (s == null) return null;
  const t = String(s).trim();
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
};

// Calendar-day number for a YYYY-MM-DD string: days since 1970-01-01, computed with integer
// arithmetic (no Date objects, so no time zones or daylight saving). Returns null for blank or
// impossible dates such as 2024-02-30.
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function dayNumber(s) {
  if (!s || s.length !== 10 || s[4] !== "-" || s[7] !== "-") return null;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1) return null;
  if (d > (m === 2 && leap(y) ? 29 : MDAYS[m - 1])) return null;
  // days_from_civil (H. Hinnant)
  const yy = m <= 2 ? y - 1 : y, era = Math.floor(yy / 400), yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

// 0/1 flag -> "yes" | "no" | "unknown". Only the documented codes count; anything else is unknown.
export function flag(s) {
  const t = s == null ? "" : String(s).trim();
  if (t === "1" || t === "1.0") return "yes";
  if (t === "0" || t === "0.0") return "no";
  return "unknown";
}

export function inPriceScope(price) {
  return price != null && price >= PRICE_MIN && price <= PRICE_MAX;
}

export function normalize(table) {
  const head = table[0].map((h) => h.trim());
  const ix = Object.fromEntries(head.map((h, i) => [h, i]));
  const need = ["listing_id", "city", "state", "university", "sale_price", "sale_date", "list_date",
    "contract_date", "beds", "miles_to_campus", "latitude", "longitude"];
  for (const k of need) if (!(k in ix)) throw new Error(`Missing column: ${k}`);
  const out = [];
  for (let r = 1; r < table.length; r++) {
    const f = table[r];
    if (f.length < 2) continue;
    const g = (k) => (ix[k] == null ? "" : f[ix[k]] ?? "");
    const list = g("list_date"), contract = g("contract_date"), sale = g("sale_date");
    const ld = dayNumber(list), cd = dayNumber(contract), sd = dayNumber(sale);
    const price = num(g("sale_price"));
    const city = g("city").trim(), state = g("state").trim();
    out.push({
      id: g("listing_id"),
      address: g("address_street"),
      city, state,
      cityKey: `${city}, ${state}`,
      uni: g("university").trim(),
      lat: num(g("latitude")), lon: num(g("longitude")),
      miles: num(g("miles_to_campus")),
      listDate: list || null, contractDate: contract || null, saleDate: sale || null,
      // Days on market: contract minus list, only when both dates exist. Never imputed.
      dom: ld != null && cd != null ? cd - ld : null,
      saleYear: sd != null ? +sale.slice(0, 4) : null,
      saleMonth: sd != null ? +sale.slice(5, 7) : null,
      saleDay: sd,
      price,
      beds: num(g("beds")),
      baths: num(g("baths")),
      area: num(g("living_area_sqft")),
      yearBuilt: num(g("year_built")),
      tax: num(g("tax_annual_amount")),
      garage: flag(g("has_garage")),
      basement: flag(g("has_basement")),
      fireplace: flag(g("has_fireplace")),
      valid: inPriceScope(price),
    });
  }
  return out;
}

// ---------- statistics ----------
export function median(values) {
  // Typed-array sort is numeric and native, much faster than a comparator on large groups.
  let n = 0;
  const a = new Float64Array(values.length);
  for (const v of values) if (v != null && Number.isFinite(v)) a[n++] = v;
  if (n < values.length) return medianSorted(a.subarray(0, n).sort());
  return medianSorted(a.sort());
}
function medianSorted(a) {
  const n = a.length;
  if (!n) return null;
  const h = n >> 1;
  return n % 2 ? a[h] : (a[h - 1] + a[h]) / 2;
}
export function mean(values) {
  let s = 0, n = 0;
  for (const v of values) if (v != null && Number.isFinite(v)) { s += v; n++; }
  return n ? s / n : null;
}
export function groupBy(rows, keyFn) {
  const m = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    if (k == null) continue;
    let a = m.get(k);
    if (!a) m.set(k, (a = []));
    a.push(r);
  }
  return m;
}
// Every key whose value equals the extreme (full precision). Ties are all returned.
export function extremes(items, valueKey, dir = "max") {
  const vals = items.map((d) => d[valueKey]).filter((v) => v != null);
  if (!vals.length) return [];
  const best = dir === "max" ? Math.max(...vals) : Math.min(...vals);
  return items.filter((d) => d[valueKey] === best).map((d) => d.key);
}
// Competition ranking, descending: rank = 1 + number of strictly larger values.
export function rankDesc(items, valueKey) {
  const out = new Map();
  for (const d of items) out.set(d.key, 1 + items.filter((o) => o[valueKey] > d[valueKey]).length);
  return out;
}
export const pct = (a, b) => (a == null || b == null || b === 0 ? null : (100 * (a - b)) / b);

// ---------- dataset context ----------
export function buildContext(rows) {
  const validRows = rows.filter((r) => r.valid);
  const cities = [...new Set(rows.map((r) => r.cityKey))].sort();
  const unis = [...new Set(rows.map((r) => r.uni))].sort();
  const years = [...new Set(rows.map((r) => r.saleYear).filter((y) => y != null))].sort();
  const cityUni = {};
  for (const r of rows) (cityUni[r.cityKey] ||= new Set()).add(r.uni);
  return { rawRows: rows, validRows, cities, unis, years,
    cityUni: Object.fromEntries(Object.entries(cityUni).map(([k, s]) => [k, [...s].sort()])) };
}

const scope = (name, n, extra = {}) => ({ scope: name, n, ...extra });

// ---------- Q1: highest median sale price by city (valid prices) ----------
export function q1(ctx) {
  const g = groupBy(ctx.validRows, (r) => r.cityKey);
  const items = ctx.cities.map((c) => {
    const a = g.get(c) || [];
    return { key: c, median: median(a.map((r) => r.price)), n: a.length };
  }).sort((a, b) => b.median - a.median || a.key.localeCompare(b.key));
  return { items, answer: extremes(items, "median", "max"),
    meta: scope("In-scope sales ($10,000–$5,000,000 inclusive)", ctx.validRows.length) };
}

// ---------- Q2: mean vs median gap, all rows ----------
export function q2(ctx) {
  const g = groupBy(ctx.rawRows, (r) => r.cityKey);
  const items = ctx.cities.map((c) => {
    const p = (g.get(c) || []).map((r) => r.price);
    const mn = mean(p), md = median(p);
    const sorted = (g.get(c) || []).slice().sort((a, b) => b.price - a.price);
    return { key: c, mean: mn, median: md, gap: pct(mn, md), n: p.length, top: sorted.slice(0, 3) };
  }).sort((a, b) => b.gap - a.gap || a.key.localeCompare(b.key));
  const answer = extremes(items, "gap", "max");
  // Diagnose the leader: effect of its single largest sale on the mean.
  const lead = items.find((d) => d.key === answer[0]);
  let diagnosis = null;
  if (lead) {
    const rows = g.get(lead.key);
    const top = lead.top[0];
    const rest = rows.filter((r) => r !== top).map((r) => r.price);
    const meanWithout = mean(rest), medWithout = median(rest);
    const inScope = rows.filter((r) => r.valid).map((r) => r.price);
    diagnosis = { top, meanWithout, medianWithout: medWithout, gapWithout: pct(meanWithout, medWithout),
      meanInScope: mean(inScope), medianInScope: median(inScope),
      gapInScope: pct(mean(inScope), median(inScope)),
      above5m: rows.filter((r) => r.price > PRICE_MAX).length,
      below10k: rows.filter((r) => r.price < PRICE_MIN).length };
  }
  return { items, answer, diagnosis, meta: scope("All recorded sales (no price rule)", ctx.rawRows.length) };
}

// ---------- Q3: rank by mean, all rows vs in-scope ----------
export function q3(ctx) {
  const gAll = groupBy(ctx.rawRows, (r) => r.cityKey);
  const gVal = groupBy(ctx.validRows, (r) => r.cityKey);
  const items = ctx.cities.map((c) => ({
    key: c,
    meanAll: mean((gAll.get(c) || []).map((r) => r.price)),
    meanValid: mean((gVal.get(c) || []).map((r) => r.price)),
    nAll: (gAll.get(c) || []).length, nValid: (gVal.get(c) || []).length,
  }));
  const rA = rankDesc(items, "meanAll"), rV = rankDesc(items, "meanValid");
  for (const d of items) { d.rankAll = rA.get(d.key); d.rankValid = rV.get(d.key); d.change = d.rankAll - d.rankValid; }
  items.sort((a, b) => a.rankAll - b.rankAll || a.key.localeCompare(b.key));
  return { items, changed: items.filter((d) => d.change !== 0),
    meta: scope("Ranking A: all recorded sales. Ranking B: in-scope sales.", ctx.rawRows.length,
      { nValid: ctx.validRows.length }) };
}

// ---------- Q4: % change in median price 2024 -> 2025 by campus area ----------
export function q4(ctx) {
  const g = groupBy(ctx.validRows, (r) => r.uni);
  const items = ctx.unis.map((u) => {
    const a = (g.get(u) || []).filter((r) => r.saleYear === 2024).map((r) => r.price);
    const b = (g.get(u) || []).filter((r) => r.saleYear === 2025).map((r) => r.price);
    const m24 = median(a), m25 = median(b);
    return { key: u, m2024: m24, m2025: m25, n2024: a.length, n2025: b.length, change: pct(m25, m24) };
  }).sort((a, b) => b.change - a.change || a.key.localeCompare(b.key));
  return { items, largest: extremes(items, "change", "max"),
    decrease: items.filter((d) => d.change < 0).map((d) => d.key),
    meta: scope("In-scope sales with a 2024 or 2025 sale_date", items.reduce((s, d) => s + d.n2024 + d.n2025, 0)) };
}

// ---------- Q5: median days on market by campus area ----------
export function q5(ctx) {
  const g = groupBy(ctx.validRows.filter((r) => r.dom != null), (r) => r.uni);
  const items = ctx.unis.map((u) => {
    const a = (g.get(u) || []).map((r) => r.dom);
    return { key: u, median: median(a), n: a.length,
      nScope: ctx.validRows.filter((r) => r.uni === u).length };
  }).sort((a, b) => b.median - a.median || a.key.localeCompare(b.key));
  return { items, slowest: extremes(items, "median", "max"), fastest: extremes(items, "median", "min"),
    meta: scope("In-scope sales with both list_date and contract_date", items.reduce((s, d) => s + d.n, 0)) };
}

// ---------- Q6: aggregate tax burden by campus area ----------
export const taxQualifies = (r) => r.valid && r.tax != null && r.tax > 0 && r.tax < TAX_MAX_SHARE * r.price;
export function taxBurden(rows) {
  let t = 0, p = 0, n = 0;
  for (const r of rows) if (taxQualifies(r)) { t += r.tax; p += r.price; n++; }
  return { taxSum: t, priceSum: p, n, burden: p ? (100 * t) / p : null };
}
export function q6(ctx) {
  const g = groupBy(ctx.validRows, (r) => r.uni);
  const items = ctx.unis.map((u) => {
    const rows = g.get(u) || [];
    const b = taxBurden(rows);
    const excluded = rows.filter((r) => !taxQualifies(r));
    return { key: u, ...b, nScope: rows.length,
      excludedMissing: excluded.filter((r) => r.tax == null).length,
      excludedZero: excluded.filter((r) => r.tax === 0).length,
      excludedHigh: excluded.filter((r) => r.tax != null && r.tax >= TAX_MAX_SHARE * r.price).length };
  }).sort((a, b) => b.burden - a.burden || a.key.localeCompare(b.key));
  const billion = ctx.rawRows.filter((r) => r.tax != null && r.tax >= 1e9);
  return { items, highest: extremes(items, "burden", "max"), lowest: extremes(items, "burden", "min"), billion,
    meta: scope("In-scope sales with 0 < tax_annual_amount < 10% of sale_price", items.reduce((s, d) => s + d.n, 0)) };
}

// ---------- Q7: exact bedroom count -> lowest median price by city ----------
export function q7(ctx, beds) {
  const b = Number(beds);
  const sub = Number.isFinite(b) ? ctx.validRows.filter((r) => r.beds === b) : [];
  const g = groupBy(sub, (r) => r.cityKey);
  const items = ctx.cities.map((c) => {
    const a = (g.get(c) || []).map((r) => r.price);
    return { key: c, median: median(a), n: a.length };
  }).sort((x, y) => (x.median == null) - (y.median == null) || x.median - y.median || x.key.localeCompare(y.key));
  return { beds: b, items, answer: extremes(items.filter((d) => d.n > 0), "median", "min"),
    meta: scope(`In-scope sales with exactly ${b} bedroom${b === 1 ? "" : "s"}`, sub.length) };
}

// ---------- Q8: price range -> shortest median days on market by city ----------
export function validateRange(lo, hi) {
  const a = lo === "" || lo == null ? null : Number(lo), b = hi === "" || hi == null ? null : Number(hi);
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return { ok: false, reason: "empty" };
  if (a < 0 || b < 0) return { ok: false, reason: "negative" };
  if (a > b) return { ok: false, reason: "order" };
  return { ok: true, lo: a, hi: b };
}
export function q8(ctx, lo, hi) {
  const v = validateRange(lo, hi);
  if (!v.ok) return { ok: false, reason: v.reason, items: [], answer: [], lo, hi };
  const inRange = ctx.validRows.filter((r) => r.price >= v.lo && r.price <= v.hi);
  const sub = inRange.filter((r) => r.dom != null);
  const g = groupBy(sub, (r) => r.cityKey);
  const gr = groupBy(inRange, (r) => r.cityKey);
  const items = ctx.cities.map((c) => {
    const a = (g.get(c) || []).map((r) => r.dom);
    return { key: c, median: median(a), n: a.length, nInRange: (gr.get(c) || []).length };
  }).sort((x, y) => (x.median == null) - (y.median == null) || x.median - y.median || x.key.localeCompare(y.key));
  const effLo = Math.max(v.lo, PRICE_MIN), effHi = Math.min(v.hi, PRICE_MAX);
  return { ok: true, lo: v.lo, hi: v.hi, effLo, effHi, outsideScope: effLo > effHi, items,
    answer: extremes(items.filter((d) => d.n > 0), "median", "min"),
    meta: scope("In-scope sales in the selected inclusive price range with both dates", sub.length,
      { nInRange: inRange.length }) };
}

// ---------- Q9: monthly sales for a city and year (all rows with a sale date) ----------
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function q9(ctx, city, year) {
  const y = Number(year);
  const sub = ctx.rawRows.filter((r) => r.cityKey === city && r.saleYear === y);
  const counts = Array(12).fill(0);
  for (const r of sub) counts[r.saleMonth - 1]++;
  const peakVal = Math.max(...counts);
  const peak = peakVal > 0 ? counts.map((c, i) => (c === peakVal ? i + 1 : null)).filter(Boolean) : [];
  const months = counts.map((c, i) => ({ key: MONTHS[i], month: i + 1, count: c }));
  return { city, year: y, months, counts, total: sub.length, peak, peakVal,
    outOfScope: sub.filter((r) => !r.valid).length,
    meta: scope("All recorded sales with a sale_date (no price rule)", sub.length) };
}

// ---------- Q10: campus, max budget, min beds -> median distance ----------
export function q10(ctx, uni, budget, minBeds) {
  const b = budget === "" || budget == null ? NaN : Number(budget);
  const mb = minBeds === "" || minBeds == null ? NaN : Number(minBeds);
  if (!Number.isFinite(b) || !Number.isFinite(mb) || b < 0 || mb < 0)
    return { ok: false, reason: "empty", uni, budget, minBeds, n: 0, nDist: 0, median: null, distances: [] };
  const sub = ctx.validRows.filter((r) => r.uni === uni && r.price <= b && r.beds >= mb);
  const distances = sub.map((r) => r.miles).filter((m) => m != null);
  return { ok: true, uni, budget: b, minBeds: mb, n: sub.length, nDist: distances.length,
    median: median(distances), distances, rows: sub,
    meta: scope("In-scope sales in the campus area, price ≤ budget, beds ≥ minimum", sub.length) };
}

// ---------- Explorer ----------
export const FEATURE_KEYS = ["garage", "basement", "fireplace"];
export const DEFAULT_FILTERS = Object.freeze({
  uni: "", city: "", year: "", beds: "", pmin: "", pmax: "",
  dmin: "", dmax: "", amin: "", amax: "", garage: "any", basement: "any", fireplace: "any",
});
const numOrNull = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
export function filterPredicate(f) {
  const pmin = numOrNull(f.pmin), pmax = numOrNull(f.pmax), dmin = numOrNull(f.dmin), dmax = numOrNull(f.dmax);
  const amin = numOrNull(f.amin), amax = numOrNull(f.amax);
  const year = numOrNull(f.year);
  const beds = f.beds === "" || f.beds == null ? null : String(f.beds);
  return (r) => {
    if (f.uni && r.uni !== f.uni) return false;
    if (f.city && r.cityKey !== f.city) return false;
    if (year != null && r.saleYear !== year) return false;
    if (beds != null) {
      if (beds.endsWith("+")) { if (!(r.beds >= Number(beds.slice(0, -1)))) return false; }
      else if (r.beds !== Number(beds)) return false;
    }
    if (pmin != null && !(r.price >= pmin)) return false;
    if (pmax != null && !(r.price <= pmax)) return false;
    if (dmin != null && !(r.miles != null && r.miles >= dmin)) return false;
    if (dmax != null && !(r.miles != null && r.miles <= dmax)) return false;
    if (amin != null && !(r.area != null && r.area >= amin)) return false;
    if (amax != null && !(r.area != null && r.area <= amax)) return false;
    for (const k of FEATURE_KEYS) if (f[k] && f[k] !== "any" && r[k] !== f[k]) return false;
    return true;
  };
}
export const ppsfOf = (r) => (r.area != null && r.area >= PPSF_AREA_MIN && r.area <= PPSF_AREA_MAX ? r.price / r.area : null);
export function summarize(rows) {
  const dom = rows.map((r) => r.dom).filter((v) => v != null);
  const miles = rows.map((r) => r.miles).filter((v) => v != null);
  const area = rows.map((r) => r.area).filter((v) => v != null && v > 0);
  const ppsf = rows.map(ppsfOf).filter((v) => v != null);
  const tax = taxBurden(rows);
  return {
    n: rows.length,
    medianPrice: median(rows.map((r) => r.price)),
    medianDom: median(dom), nDom: dom.length,
    medianMiles: median(miles), nMiles: miles.length,
    medianArea: median(area), nArea: area.length,
    medianPpsf: median(ppsf), nPpsf: ppsf.length,
    taxBurden: tax.burden, nTax: tax.n,
  };
}
export function explore(ctx, f) {
  const rows = ctx.validRows.filter(filterPredicate(f));
  return { rows, summary: summarize(rows) };
}
export function groupSummary(rows, keyFn, keys) {
  const g = groupBy(rows, keyFn);
  return keys.map((k) => ({ key: k, ...summarize(g.get(k) || []) }));
}

// ---------- Decision Studio ----------
// Housing Decision Lab: historical match rate per market.
export function decisionLab(ctx, req, level = "uni") {
  const keyFn = level === "uni" ? (r) => r.uni : (r) => r.cityKey;
  const keys = level === "uni" ? ctx.unis : ctx.cities;
  const budget = numOrNull(req.budget), minBeds = numOrNull(req.minBeds), maxMiles = numOrNull(req.maxMiles);
  const match = (r) => (budget == null || r.price <= budget) && (minBeds == null || r.beds >= minBeds)
    && (maxMiles == null || (r.miles != null && r.miles <= maxMiles))
    && FEATURE_KEYS.every((k) => !req[k] || req[k] === "any" || r[k] === req[k]);
  const g = groupBy(ctx.validRows, keyFn);
  return keys.map((k) => {
    const all = g.get(k) || [];
    const m = all.filter(match);
    return { key: k, eligible: all.length, matches: m.length,
      rate: all.length ? (100 * m.length) / all.length : null,
      medianPrice: median(m.map((r) => r.price)), medianMiles: median(m.map((r) => r.miles)),
      medianDom: median(m.map((r) => r.dom).filter((v) => v != null)) };
  }).sort((a, b) => b.matches - a.matches || a.key.localeCompare(b.key));
}

// Budget Unlock Curve: cumulative matching sales as the budget rises (actual sale prices).
export function unlockCurve(ctx, uni, minBeds, maxMiles) {
  const mb = numOrNull(minBeds), mm = numOrNull(maxMiles);
  const prices = ctx.validRows.filter((r) => (!uni || r.uni === uni) && (mb == null || r.beds >= mb)
    && (mm == null || (r.miles != null && r.miles <= mm))).map((r) => r.price).sort((a, b) => a - b);
  return { prices, total: prices.length };
}
export function countAtOrBelow(sorted, x) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= x) lo = m + 1; else hi = m; }
  return lo;
}
export function nextThreshold(sorted, x) {
  const i = countAtOrBelow(sorted, x);
  return i < sorted.length ? sorted[i] : null;
}

// Pareto frontier for two objectives to minimise (or maximise, per sense).
export function pareto(points, ax, bx, senseA = "min", senseB = "min") {
  const better = (u, v, s) => (s === "min" ? u <= v : u >= v);
  const strictly = (u, v, s) => (s === "min" ? u < v : u > v);
  return points.map((p) => {
    const dominatedBy = points.filter((q) => q !== p && q[ax] != null && q[bx] != null && p[ax] != null && p[bx] != null
      && better(q[ax], p[ax], senseA) && better(q[bx], p[bx], senseB)
      && (strictly(q[ax], p[ax], senseA) || strictly(q[bx], p[bx], senseB))).map((q) => q.key);
    return { ...p, efficient: p[ax] != null && p[bx] != null && dominatedBy.length === 0, dominatedBy };
  });
}

// ---------- CSV export ----------
export function toCSV(rows, cols) {
  const esc = (v) => {
    if (v == null) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.map((c) => esc(c.label)).join(","), ...rows.map((r) => cols.map((c) => esc(c.get(r))).join(","))].join("\n");
}
