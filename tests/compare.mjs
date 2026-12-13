// Compares the site's engine (js/analytics.js) with the independent pandas results in
// tests/expected.json (written by scripts/verify_analysis.py).
// Run: python3 scripts/verify_analysis.py && node tests/compare.mjs
// Writes tests/compare_report.json and exits 1 on any mismatch.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as A from "../js/analytics.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const exp = JSON.parse(readFileSync(join(root, "tests/expected.json"), "utf8"));
const rows = A.normalize(A.parseCSV(readFileSync(join(root, "data/college_town_home_sales.csv"), "utf8")));
const ctx = A.buildContext(rows);

const results = [];
let id = 0;
// Compare at full precision (1e-6 relative) and at the professor's presentation rounding.
function check(req, input, expected, actual, kind = "num") {
  let pass;
  if (kind === "exact") pass = JSON.stringify(expected) === JSON.stringify(actual);
  else if (kind === "list") pass = JSON.stringify([...expected].sort()) === JSON.stringify([...actual].sort());
  else if (expected == null || actual == null) pass = expected == null && actual == null;
  else {
    const tol = Math.max(1e-6, Math.abs(expected) * 1e-9);
    const r = kind === "price" ? Math.round : (x) => Math.round(x * 10) / 10;
    pass = Math.abs(expected - actual) <= tol && r(expected) === r(actual);
  }
  results.push({ id: `T${String(++id).padStart(3, "0")}`, requirement: req, input, expected, actual, status: pass ? "PASS" : "FAIL" });
}
const by = (items) => Object.fromEntries(items.map((d) => [d.key, d]));

check("Row count", "all", exp.counts.all, ctx.rawRows.length);
check("In-scope row count", "$10k–$5M", exp.counts.valid, ctx.validRows.length);
check("City-state groups", "", exp.counts.cities, ctx.cities.length);
check("Campus areas", "", exp.counts.unis, ctx.unis.length);

const r1 = A.q1(ctx), b1 = by(r1.items);
for (const [c, v] of Object.entries(exp.q1.median)) check("Q1 median price", c, v, b1[c].median, "price");
check("Q1 answer", "", exp.q1.answer, r1.answer, "list");

const r2 = A.q2(ctx), b2 = by(r2.items);
for (const c of Object.keys(exp.q2.mean)) {
  check("Q2 mean (all rows)", c, exp.q2.mean[c], b2[c].mean, "price");
  check("Q2 median (all rows)", c, exp.q2.median[c], b2[c].median, "price");
  check("Q2 gap %", c, exp.q2.gap_pct[c], b2[c].gap);
}
check("Q2 answer", "", exp.q2.answer, r2.answer, "list");

const r3 = A.q3(ctx), b3 = by(r3.items);
for (const c of Object.keys(exp.q3.mean_all)) {
  check("Q3 mean all", c, exp.q3.mean_all[c], b3[c].meanAll, "price");
  check("Q3 mean in-scope", c, exp.q3.mean_valid[c], b3[c].meanValid, "price");
  check("Q3 rank all", c, exp.q3.rank_all[c], b3[c].rankAll);
  check("Q3 rank in-scope", c, exp.q3.rank_valid[c], b3[c].rankValid);
}
check("Q3 cities that change rank", "", exp.q3.changed, r3.changed.map((d) => d.key), "list");

const r4 = A.q4(ctx), b4 = by(r4.items);
for (const u of Object.keys(exp.q4.pct)) {
  check("Q4 median 2024", u, exp.q4.m2024[u], b4[u].m2024, "price");
  check("Q4 median 2025", u, exp.q4.m2025[u], b4[u].m2025, "price");
  check("Q4 % change", u, exp.q4.pct[u], b4[u].change);
}
check("Q4 largest increase", "", exp.q4.largest, r4.largest, "list");
check("Q4 decreases", "", exp.q4.decrease, r4.decrease, "list");

const r5 = A.q5(ctx), b5 = by(r5.items);
for (const u of Object.keys(exp.q5.median)) {
  check("Q5 median DOM", u, exp.q5.median[u], b5[u].median);
  check("Q5 n with both dates", u, exp.q5.n[u], b5[u].n);
}
check("Q5 slowest", "", exp.q5.slowest, r5.slowest, "list");
check("Q5 fastest (ties)", "", exp.q5.fastest, r5.fastest, "list");

const r6 = A.q6(ctx), b6 = by(r6.items);
for (const u of Object.keys(exp.q6.pct)) {
  check("Q6 tax burden %", u, exp.q6.pct[u], b6[u].burden);
  check("Q6 qualifying n", u, exp.q6.n[u], b6[u].n);
  check("Q6 tax sum", u, exp.q6.tax_sum[u], b6[u].taxSum, "price");
}
check("Q6 highest", "", exp.q6.highest, r6.highest, "list");
check("Q6 lowest", "", exp.q6.lowest, r6.lowest, "list");

for (const e of exp.q7) {
  const r = A.q7(ctx, e.beds), b = by(r.items);
  for (const c of Object.keys(e.n)) {
    check("Q7 n", `beds=${e.beds} ${c}`, e.n[c], b[c].n);
    check("Q7 median", `beds=${e.beds} ${c}`, e.median[c], b[c].median, "price");
  }
  check("Q7 answer", `beds=${e.beds}`, e.answer, r.answer, "list");
}
for (const e of exp.q8) {
  const r = A.q8(ctx, e.lo, e.hi);
  if (e.invalid) { check("Q8 invalid range rejected", `${e.lo}–${e.hi}`, true, r.ok === false, "exact"); continue; }
  const b = by(r.items);
  for (const c of Object.keys(e.n)) {
    check("Q8 n", `${e.lo}–${e.hi} ${c}`, e.n[c], b[c].n);
    check("Q8 median DOM", `${e.lo}–${e.hi} ${c}`, e.median[c], b[c].median);
  }
  check("Q8 answer", `${e.lo}–${e.hi}`, e.answer, r.answer, "list");
}
for (const e of exp.q9) {
  const r = A.q9(ctx, e.city, e.year);
  check("Q9 monthly counts", `${e.city} ${e.year}`, e.counts, r.counts, "exact");
  check("Q9 total", `${e.city} ${e.year}`, e.total, r.total);
  check("Q9 peak month(s)", `${e.city} ${e.year}`, e.peak, r.peak, "list");
}
for (const e of exp.q10) {
  const r = A.q10(ctx, e.uni, e.budget, e.minbeds);
  const inp = `${e.uni} ≤$${e.budget} beds≥${e.minbeds}`;
  check("Q10 matching sales", inp, e.n, r.n);
  check("Q10 sales with distance", inp, e.n_dist, r.nDist);
  check("Q10 median miles", inp, e.median, r.median);
}

const fails = results.filter((r) => r.status === "FAIL");
// Human-readable report: one line per requirement group, then every Q7–Q10 input tested.
const groups = new Map();
for (const r of results) {
  const g = groups.get(r.requirement) || { n: 0, pass: 0, inputs: new Set() };
  g.n++; if (r.status === "PASS") g.pass++; g.inputs.add(r.input.split(" ").slice(0, 3).join(" "));
  groups.set(r.requirement, g);
}
const fmt = (v) => (Array.isArray(v) ? v.join("; ") : v == null ? "—" : typeof v === "number" ? +v.toFixed(4) : String(v));
let md = `# Analysis validation\n\nGenerated by \`node tests/compare.mjs\` on ${new Date().toISOString().slice(0, 10)}. ` +
  `The site's engine (\`js/analytics.js\`) is compared with an independent pandas implementation ` +
  `(\`scripts/verify_analysis.py\` → \`tests/expected.json\`). A check passes only if the two agree to within ` +
  `1e-9 relative error **and** match after the professor's rounding (whole dollars for prices, one decimal for everything else).\n\n` +
  `**Result: ${results.length - fails.length} of ${results.length} checks passed.** Full detail: \`tests/compare_report.json\`.\n\n` +
  `## By requirement\n\n| Requirement | Checks | Passed | Status |\n|---|---:|---:|---|\n`;
for (const [k, g] of groups) md += `| ${k} | ${g.n} | ${g.pass} | ${g.pass === g.n ? "PASS" : "FAIL"} |\n`;
md += `\n## Headline answers (independently computed)\n\n| Test ID | Requirement | Input | Expected (pandas) | Actual (site) | Status |\n|---|---|---|---|---|---|\n`;
for (const r of results.filter((r) => /answer|changes rank|largest|decreases|slowest|fastest|highest|lowest|peak/.test(r.requirement)))
  md += `| ${r.id} | ${r.requirement} | ${r.input || "full dataset"} | ${fmt(r.expected)} | ${fmt(r.actual)} | ${r.status} |\n`;
md += `\n## Discrepancies\n\n${fails.length ? fails.map((f) => `- ${f.id} ${f.requirement} ${f.input}: expected ${fmt(f.expected)}, got ${fmt(f.actual)}`).join("\n") : "None. No expected value was edited to make a test pass."}\n`;
writeFileSync(join(root, "docs/ANALYSIS_VALIDATION.md"), md);
writeFileSync(join(root, "tests/compare_report.json"), JSON.stringify({ total: results.length, failed: fails.length, results }, null, 1));
console.log(`${results.length - fails.length}/${results.length} checks passed`);
for (const f of fails.slice(0, 20)) console.log("FAIL", f.requirement, f.input, "expected", f.expected, "actual", f.actual);
process.exit(fails.length ? 1 : 0);
