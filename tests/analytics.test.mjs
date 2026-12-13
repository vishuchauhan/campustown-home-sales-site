// Unit tests on small synthetic fixtures. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "../js/analytics.js";

const HEAD = "listing_id,address_street,city,state,university,miles_to_campus,latitude,longitude,list_date,contract_date,sale_date,sale_price,beds,living_area_sqft,year_built,tax_annual_amount,has_garage,has_basement,has_fireplace";
const row = (o) => [o.id, o.addr ?? "1 Main St", o.city ?? "Alpha", o.state ?? "IL", o.uni ?? "U1", o.miles ?? "1.0", "40", "-88",
  o.list ?? "", o.contract ?? "", o.sale ?? "2024-05-01", o.price, o.beds ?? 3, o.area ?? "1500", "2000", o.tax ?? "", o.garage ?? "1", o.basement ?? "", o.fireplace ?? ""].join(",");
const ctxOf = (rows) => A.buildContext(A.normalize(A.parseCSV([HEAD, ...rows.map(row)].join("\n"))));

test("median handles odd and even sizes", () => {
  assert.equal(A.median([3, 1, 2]), 2);
  assert.equal(A.median([4, 1, 3, 2]), 2.5);
  assert.equal(A.median([]), null);
  assert.equal(A.median([null, 5]), 5);
});
test("mean ignores missing values instead of treating them as zero", () => {
  assert.equal(A.mean([2, null, 4]), 3);
});
test("price scope includes both endpoints and excludes values just outside", () => {
  assert.equal(A.inPriceScope(10000), true);
  assert.equal(A.inPriceScope(5000000), true);
  assert.equal(A.inPriceScope(9999), false);
  assert.equal(A.inPriceScope(5000001), false);
  assert.equal(A.inPriceScope(0), false);
});
test("calendar-day subtraction is exact across DST and leap days", () => {
  assert.equal(A.dayNumber("2024-03-11") - A.dayNumber("2024-03-09"), 2); // US DST start
  assert.equal(A.dayNumber("2024-03-01") - A.dayNumber("2024-02-28"), 2); // leap year
  assert.equal(A.dayNumber("2024-02-30"), null);
  assert.equal(A.dayNumber(""), null);
});
test("days on market needs both dates; blank is not zero", () => {
  const c = ctxOf([{ id: "a", price: 100000, list: "2024-01-01", contract: "2024-01-11" }, { id: "b", price: 100000, list: "", contract: "2024-01-11" }]);
  assert.equal(c.rawRows[0].dom, 10);
  assert.equal(c.rawRows[1].dom, null);
});
test("feature flags: blank is unknown, not no", () => {
  assert.equal(A.flag("1"), "yes");
  assert.equal(A.flag("0"), "no");
  assert.equal(A.flag(""), "unknown");
  assert.equal(A.flag("yes"), "unknown");
  const c = ctxOf([{ id: "a", price: 100000, basement: "0" }, { id: "b", price: 100000, basement: "" }]);
  const f = { ...A.DEFAULT_FILTERS, basement: "no" };
  assert.deepEqual(A.explore(c, f).rows.map((r) => r.id), ["a"]);
  assert.deepEqual(A.explore(c, { ...f, basement: "unknown" }).rows.map((r) => r.id), ["b"]);
});
test("city groups by city and state together", () => {
  const c = ctxOf([{ id: "a", city: "Athens", state: "GA", price: 100000 }, { id: "b", city: "Athens", state: "OH", price: 300000 }]);
  assert.deepEqual(c.cities, ["Athens, GA", "Athens, OH"]);
  const r = A.q1(c);
  assert.deepEqual(r.answer, ["Athens, OH"]);
});
test("repeated street addresses are kept as separate sales", () => {
  const c = ctxOf([{ id: "a", addr: "456 E Beaver Ave", price: 200000 }, { id: "b", addr: "456 E Beaver Ave", price: 210000 }]);
  assert.equal(c.rawRows.length, 2);
});
test("ties: every tied city is reported", () => {
  const c = ctxOf([{ id: "a", city: "A", price: 200000 }, { id: "b", city: "B", price: 200000 }, { id: "c", city: "C", price: 100000 }]);
  assert.deepEqual(A.q1(c).answer.sort(), ["A, IL", "B, IL"]);
});
test("Q2 uses all rows; Q1 uses in-scope rows", () => {
  const c = ctxOf([{ id: "a", price: 0 }, { id: "b", price: 100000 }, { id: "c", price: 200000 }]);
  assert.equal(A.q2(c).items[0].n, 3);
  assert.equal(A.q1(c).items[0].n, 2);
});
test("Q3 ranks with rank 1 as the highest mean and reports movers", () => {
  const c = ctxOf([{ id: "a", city: "A", price: 9000000 }, { id: "a2", city: "A", price: 100000 }, { id: "b", city: "B", price: 500000 }]);
  const r = A.q3(c);
  const a = r.items.find((d) => d.key === "A, IL");
  assert.equal(a.rankAll, 1); assert.equal(a.rankValid, 2); assert.equal(a.change, -1);
});
test("Q6 tax rule: > 0, strictly < 10%, aggregate ratio not mean of ratios", () => {
  const c = ctxOf([
    { id: "a", price: 100000, tax: "10000" }, // exactly 10%: excluded
    { id: "b", price: 100000, tax: "0" },     // zero: excluded
    { id: "c", price: 100000, tax: "" },      // missing: excluded
    { id: "d", price: 100000, tax: "1000" },  // 1%
    { id: "e", price: 300000, tax: "9000" },  // 3%
  ]);
  const r = A.q6(c).items[0];
  assert.equal(r.n, 2);
  assert.equal(r.burden, (100 * 10000) / 400000); // 2.5, not mean(1%, 3%) = 2
});
test("Q7 uses exact bedroom equality and never reports $0 for empty cities", () => {
  const c = ctxOf([{ id: "a", city: "A", beds: 3, price: 100000 }, { id: "b", city: "A", beds: 4, price: 50000 }, { id: "c", city: "B", beds: 4, price: 90000 }]);
  const r = A.q7(c, 3);
  assert.deepEqual(r.answer, ["A, IL"]);
  const b = r.items.find((d) => d.key === "B, IL");
  assert.equal(b.n, 0); assert.equal(b.median, null);
});
test("Q8 includes both ends, rejects reversed and empty ranges, and keeps the scope above $5M", () => {
  const c = ctxOf([{ id: "a", price: 250000, list: "2024-01-01", contract: "2024-01-05" }, { id: "b", price: 6000000, list: "2024-01-01", contract: "2024-01-02" }]);
  assert.equal(A.q8(c, 250000, 250000).items[0].n, 1);
  assert.equal(A.q8(c, 0, 99999999).items[0].n, 1);
  assert.equal(A.q8(c, 300000, 200000).ok, false);
  assert.equal(A.q8(c, "", 200000).ok, false);
});
test("Q9 uses all rows, shows zero months, and reports tied peaks", () => {
  const c = ctxOf([{ id: "a", price: 0, sale: "2024-02-03" }, { id: "b", price: 100000, sale: "2024-05-01" }, { id: "c", price: 100000, sale: "2023-05-01" }]);
  const r = A.q9(c, "Alpha, IL", 2024);
  assert.equal(r.counts.length, 12);
  assert.equal(r.counts[0], 0);
  assert.equal(r.total, 2);
  assert.deepEqual(r.peak, [2, 5]);
  assert.deepEqual(A.q9(c, "Alpha, IL", 2022).peak, []);
});
test("Q10 uses minimum bedrooms, inclusive budget, and the scope even for huge budgets", () => {
  const c = ctxOf([{ id: "a", beds: 3, price: 400000, miles: "1.0" }, { id: "b", beds: 2, price: 100000, miles: "2.0" }, { id: "c", beds: 5, price: 6000000, miles: "3.0" }]);
  const r = A.q10(c, "U1", 400000, 3);
  assert.equal(r.n, 1); assert.equal(r.median, 1);
  assert.equal(A.q10(c, "U1", 99999999, 0).n, 2);
});
test("Pareto frontier: dominated markets are flagged", () => {
  const pts = [{ key: "a", x: 1, y: 1 }, { key: "b", x: 2, y: 2 }, { key: "c", x: 0.5, y: 3 }];
  const r = A.pareto(pts, "x", "y");
  assert.deepEqual(r.filter((p) => p.efficient).map((p) => p.key).sort(), ["a", "c"]);
});
test("unlock curve counts sales at or below a budget", () => {
  const s = [100, 200, 200, 300];
  assert.equal(A.countAtOrBelow(s, 200), 3);
  assert.equal(A.nextThreshold(s, 200), 300);
  assert.equal(A.nextThreshold(s, 300), null);
});
test("CSV parser handles quotes, commas and doubled quotes", () => {
  assert.deepEqual(A.parseCSV('a,b\n"x, y","he said ""hi"""\n'), [["a", "b"], ["x, y", 'he said "hi"']]);
});

// ---- geography helpers (hero atlas) ----
import * as G from "../js/geo.js";
test("Albers projection: centre maps to origin; west is left, north is up", () => {
  const [x0, y0] = G.albers(-96, 37.5);
  assert.ok(Math.abs(x0) < 1e-12 && Math.abs(y0) < 1e-12);
  assert.ok(G.albers(-120, 38)[0] < G.albers(-80, 38)[0]);
  assert.ok(G.albers(-96, 45)[1] > G.albers(-96, 30)[1]);
});
test("TopoJSON decoding: delta-quantized arcs, reversed arcs and lower-48 filter", () => {
  const topo = { transform: { scale: [1, 1], translate: [-100, 30] }, arcs: [[[0, 0], [2, 0], [0, 2]], [[2, 2], [-2, 0], [0, -2]]] };
  const arcs = G.decodeArcs(topo);
  assert.deepEqual(arcs[0], [[-100, 30], [-98, 30], [-98, 32]]);
  const r = G.rings({ type: "Polygon", arcs: [[0, 1]] }, arcs)[0];
  assert.deepEqual(r[0], [-100, 30]); assert.deepEqual(r.at(-1), [-100, 30]);
  assert.equal(G.rings({ type: "Polygon", arcs: [[~0]] }, arcs)[0][0][0], -98);
  assert.equal(G.isLower48("17"), true); assert.equal(G.isLower48("02"), false); assert.equal(G.isLower48("72"), false);
});
test("fitAlbers keeps the lower 48 inside the box", () => {
  const { project } = G.fitAlbers(600, 380, 20);
  for (const [lon, lat] of [[-124.7, 48.4], [-67, 44.8], [-80.2, 25.8], [-97.4, 25.9], [-121.7, 38.5]]) {
    const [x, y] = project(lon, lat);
    assert.ok(x >= 19 && x <= 581 && y >= 19 && y <= 361, `${lon},${lat} -> ${x},${y}`);
  }
});
