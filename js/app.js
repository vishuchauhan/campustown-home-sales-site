// CampusAtlas application: loads the dataset, renders every section and keeps the URL in sync.
// All numbers come from js/analytics.js; this file only formats and draws them.
import * as A from "./analytics.js";
import * as C from "./charts.js";
import * as G from "./geo.js";

const { esc } = C;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CSV_URL = "data/college_town_home_sales.csv";

// ---------- formatting (one place, used by charts, text and exports) ----------
const F = {
  usd: (v) => (v == null ? "—" : "$" + Math.round(v).toLocaleString("en-US")),
  usdShort: (v) => (v == null ? "—" : Math.abs(v) >= 1e6 ? `$${+(v / 1e6).toFixed(2)}M` : Math.abs(v) >= 1e3 ? `$${+(v / 1e3).toFixed(0)}K` : `$${v}`),
  int: (v) => (v == null ? "—" : Math.round(v).toLocaleString("en-US")),
  pct: (v, d = 1) => (v == null ? "—" : `${v.toFixed(d)}%`),
  signedPct: (v) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`),
  days: (v) => (v == null ? "—" : `${Number.isInteger(v) ? v : v.toFixed(1)} days`),
  daysN: (v) => (v == null ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(1)),
  mi: (v) => (v == null ? "—" : `${v.toFixed(1)} mi`),
  sqft: (v) => (v == null ? "—" : `${Math.round(v).toLocaleString("en-US")} sq ft`),
};
const SHORT = {
  "Purdue University": "Purdue", "The Pennsylvania State University": "Penn State", "The University of Iowa": "Iowa",
  "The University of North Carolina at Chapel Hill": "UNC Chapel Hill", "University of California, Davis": "UC Davis",
  "University of Florida": "Florida", "University of Georgia": "Georgia", "University of Illinois Urbana-Champaign": "Illinois",
  "University of Michigan": "Michigan", "University of Virginia": "Virginia", "University of Wisconsin-Madison": "Wisconsin",
};
const short = (u) => SHORT[u] || u;
const list = (a) => (a.length <= 1 ? a.join("") : a.length === 2 ? `${a[0]} and ${a[1]}` : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const plural = (n, w) => `${F.int(n)} ${w}${n === 1 ? "" : "s"}`;

let ctx, fixed;
const debounce = (fn, ms = 140) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const charts = new Map(); // element id -> draw function, redrawn on resize

function draw(id, fn) { charts.set(id, fn); fn(); }

// ---------- state & URL ----------
const LAB_DEFAULTS = { q7: "3", q8lo: "200000", q8hi: "400000", q9c: "Champaign, IL", q9y: "2025",
  q10u: "University of Illinois Urbana-Champaign", q10b: "400000", q10m: "3" };
const CMP_DEFAULTS = { cm: "uni", ca: "University of Illinois Urbana-Champaign", cb: "University of Michigan" };
const STUDIO_DEFAULTS = { su: "University of Illinois Urbana-Champaign", sb: "350000", sm: "3", sd: "5" };
const state = { f: { ...A.DEFAULT_FILTERS }, lab: { ...LAB_DEFAULTS }, cmp: { ...CMP_DEFAULTS },
  studio: { ...STUDIO_DEFAULTS }, sort: { key: "price", dir: -1 }, page: 0 };
const FILTER_PARAMS = { uni: "campus", city: "town", year: "year", beds: "beds", pmin: "price_min", pmax: "price_max",
  dmin: "miles_min", dmax: "miles_max", amin: "sqft_min", amax: "sqft_max", garage: "garage", basement: "basement", fireplace: "fireplace" };

function toURL() {
  const p = new URLSearchParams();
  for (const [k, name] of Object.entries(FILTER_PARAMS)) if (state.f[k] !== A.DEFAULT_FILTERS[k]) p.set(name, state.f[k]);
  for (const [k, v] of Object.entries(state.lab)) if (v !== LAB_DEFAULTS[k]) p.set(k, v);
  for (const [k, v] of Object.entries(state.cmp)) if (v !== CMP_DEFAULTS[k]) p.set(k, v);
  for (const [k, v] of Object.entries(state.studio)) if (v !== STUDIO_DEFAULTS[k]) p.set(k, v);
  if (state.sort.key !== "price" || state.sort.dir !== -1) p.set("sort", `${state.sort.key}${state.sort.dir > 0 ? "_asc" : "_desc"}`);
  const q = p.toString();
  return location.pathname + (q ? `?${q}` : "") + location.hash;
}
let pushNext = false;
function syncURL(push = false) {
  const url = toURL();
  if (url === location.pathname + location.search + location.hash) return;
  (push || pushNext ? history.pushState : history.replaceState).call(history, null, "", url);
  pushNext = false;
}
// Read the URL, keeping only values that make sense; anything malformed falls back to the default.
function fromURL() {
  const p = new URLSearchParams(location.search);
  const f = { ...A.DEFAULT_FILTERS };
  const numOk = (v) => v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0;
  for (const [k, name] of Object.entries(FILTER_PARAMS)) {
    const v = p.get(name);
    if (v == null) continue;
    if (k === "uni") { if (ctx.unis.includes(v)) f.uni = v; }
    else if (k === "city") { if (ctx.cities.includes(v)) f.city = v; }
    else if (k === "year") { if (ctx.years.includes(Number(v))) f.year = v; }
    else if (k === "beds") { if (/^\d{1,2}\+?$/.test(v)) f.beds = v; }
    else if (A.FEATURE_KEYS.includes(k)) { if (["any", "yes", "no", "unknown"].includes(v)) f[k] = v; }
    else if (numOk(v)) f[k] = v;
  }
  const lab = { ...LAB_DEFAULTS };
  for (const k of Object.keys(LAB_DEFAULTS)) {
    const v = p.get(k);
    if (v == null) continue;
    if (k === "q9c") { if (ctx.cities.includes(v)) lab[k] = v; }
    else if (k === "q10u") { if (ctx.unis.includes(v)) lab[k] = v; }
    else if (numOk(v)) lab[k] = v;
  }
  const cmp = { ...CMP_DEFAULTS };
  const cm = p.get("cm"); if (cm === "uni" || cm === "city") cmp.cm = cm;
  const pool = cmp.cm === "uni" ? ctx.unis : ctx.cities;
  for (const k of ["ca", "cb"]) { const v = p.get(k); if (v && pool.includes(v)) cmp[k] = v; else if (cmp.cm === "city") cmp[k] = k === "ca" ? "Champaign, IL" : "Ann Arbor, MI"; }
  const studio = { ...STUDIO_DEFAULTS };
  for (const k of Object.keys(STUDIO_DEFAULTS)) {
    const v = p.get(k);
    if (v == null) continue;
    if (k === "su") { if (v === "" || ctx.unis.includes(v)) studio.su = v; } else if (v === "" || numOk(v)) studio[k] = v;
  }
  const sort = { key: "price", dir: -1 };
  const s = /^(\w+)_(asc|desc)$/.exec(p.get("sort") || "");
  if (s && TABLE_COLS.some((c) => c.key === s[1])) { sort.key = s[1]; sort.dir = s[2] === "asc" ? 1 : -1; }
  Object.assign(state, { f, lab, cmp, studio, sort, page: 0 });
}

// ---------- tooltip, toast, theme, menu ----------
function setupTooltip() {
  const tt = $("#tooltip");
  let pinned = null;
  const show = (target, x, y) => {
    tt.textContent = target.getAttribute("data-tip");
    tt.hidden = false;
    const r = tt.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > innerHeight - 8) top = y - r.height - 14;
    tt.style.left = `${Math.max(8, left)}px`; tt.style.top = `${Math.max(8, top)}px`;
  };
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const t = e.target.closest?.("[data-tip]");
    if (t) show(t, e.clientX, e.clientY); else if (!pinned) tt.hidden = true;
  });
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-tip]");
    if (t && (e.pointerType === "touch" || e.pointerType === "pen" || !e.pointerType)) { pinned = t; show(t, e.clientX, e.clientY); }
    else if (!t) { pinned = null; tt.hidden = true; }
  });
  addEventListener("scroll", () => { if (!pinned) tt.hidden = true; }, { passive: true });
  // Keyboard users get the same tooltip when a focusable mark receives focus.
  document.addEventListener("focusin", (e) => {
    const t = e.target.closest?.("[data-tip]");
    if (!t || !e.target.matches(":focus-visible")) return;
    const r = t.getBoundingClientRect(); show(t, r.right, r.top);
  });
  document.addEventListener("focusout", () => { if (!pinned) tt.hidden = true; });
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
}
function setupTheme() {
  const btn = $("#theme-toggle");
  const label = () => btn.setAttribute("aria-label", `Switch to ${document.documentElement.dataset.theme === "dark" ? "light" : "dark"} mode`);
  label();
  btn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.classList.add("theme-anim");
    document.documentElement.dataset.theme = next;
    setTimeout(() => document.documentElement.classList.remove("theme-anim"), 320);
    try { localStorage.setItem("ca-theme", next); } catch (e) {}
    label(); updateMapTheme();
  });
}
function setupQSheet() {
  const btn = $("#q-btn"), sheet = $("#q-sheet");
  const set = (open) => { sheet.hidden = !open; btn.setAttribute("aria-expanded", open); if (open) { $("#menu-sheet").hidden = true; $("#menu-btn").setAttribute("aria-expanded", false); } };
  btn.addEventListener("click", () => set(sheet.hidden));
  sheet.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { set(false); btn.focus(); } });
  document.addEventListener("click", (e) => { if (!sheet.hidden && !sheet.contains(e.target) && !btn.contains(e.target)) set(false); });
}
function setupMenu() {
  const btn = $("#menu-btn"), sheet = $("#menu-sheet");
  const set = (open) => { sheet.hidden = !open; btn.setAttribute("aria-expanded", open); btn.setAttribute("aria-label", open ? "Close menu" : "Open menu"); };
  btn.addEventListener("click", () => { set(sheet.hidden); if (!sheet.hidden) { $("#q-sheet").hidden = true; $("#q-btn").setAttribute("aria-expanded", false); } });
  sheet.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
}

// ---------- Evidence passport ----------
function evidence(o) {
  const d = $("#evidence");
  const rows = (o.table?.rows || []).map((r) => `<tr>${r.map((c, i) => `<${i ? "td" : "th scope=\"row\""}>${esc(c)}</${i ? "td" : "th"}>`).join("")}</tr>`).join("");
  d.innerHTML = `<div class="ev-head"><h2 id="evidence-title">${esc(o.title)}</h2><button class="icon-btn" type="button" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
  <dl class="ev-grid">
    <dt>Result</dt><dd>${esc(o.value)}</dd>
    <dt>Formula</dt><dd>${esc(o.formula)}</dd>
    <dt>Scope</dt><dd>${esc(o.scope)}</dd>
    ${o.filters ? `<dt>Settings</dt><dd>${esc(o.filters)}</dd>` : ""}
    <dt>Observations used</dt><dd>${esc(o.n)}</dd>
    ${o.excluded ? `<dt>Excluded or missing</dt><dd>${esc(o.excluded)}</dd>` : ""}
    ${o.caveat ? `<dt>Caveats</dt><dd>${esc(o.caveat)}</dd>` : ""}
    <dt>Source</dt><dd>College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies.</dd>
  </dl>
  ${rows ? `<div class="table-scroll"><table class="mini"><thead><tr>${o.table.head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>` : ""}
  ${o.table ? `<button class="btn small" type="button" data-dl>Download this table (CSV)</button>` : ""}`;
  d.querySelector("[data-close]").onclick = () => d.close();
  const dl = d.querySelector("[data-dl]");
  if (dl) dl.onclick = () => download(`campusatlas-${o.file || "evidence"}.csv`, [o.table.head, ...o.table.rows]);
  d.showModal();
}
$("#evidence").addEventListener("click", (e) => { if (e.target.id === "evidence") e.target.close(); });

function download(name, arr) {
  const csv = arr.map((r) => r.map((v) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n");
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- plates ----------
// The large key figure above each written answer: the one number a reader should take away.
function keyfig(id, value, caption, tone = "") { const el = $(`#${id}-key`); if (el) el.innerHTML = value == null ? "" : `<span class="kf-value ${tone}">${esc(value)}</span><span class="kf-caption">${esc(caption)}</span>`; }
function plate({ id, q, question, headline, scope, controls = "", wide = false, flip = false }) {
  const head = `<p class="plate-no"><a href="#${id}" aria-label="Link to ${q}">${q}</a></p>
      <h3 id="${id}-h">${esc(headline)}</h3>
      <p class="question">${esc(question)}</p>
      <p class="scope-tag">${esc(scope)}</p>
      ${controls}`;
  const finding = `<div class="keyfig" id="${id}-key" aria-hidden="true"></div>
      <div class="answer" id="${id}-answer" aria-live="polite"></div>
      <div class="plate-actions"><button class="btn small" type="button" id="${id}-ev">View calculation</button></div>
      <details class="method"><summary>How this is calculated</summary><div id="${id}-method"></div></details>`;
  const fig = `<figure class="plate-fig"><figcaption class="fig-title" id="${id}-title"></figcaption><div class="chart-box" id="${id}-chart"></div>
      <details class="data-table"><summary>Show the numbers</summary><div class="table-scroll" id="${id}-table"></div></details></figure>`;
  if (wide) return `<article class="plate wide" id="${id}" aria-labelledby="${id}-h"><div class="plate-text">${head}</div><div class="plate-side">${finding}</div>${fig}</article>`;
  return `<article class="plate${flip ? " flip" : ""}" id="${id}" aria-labelledby="${id}-h"><div class="plate-text">${head}${finding}</div>${fig}</article>`;
}
function smallTable(head, rows) {
  return `<table class="mini"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;
}
const hiMark = (on) => (on ? " ★" : "");

const lead2gap = (d) => d.gap.toFixed(1) + "%";
function renderFixed() {
  const host = $("#plates-fixed");
  host.innerHTML = [
    plate({ id: "q1", q: "Q1", headline: "The price of a college town", question: "Which city has the highest median sale price? Show the median sale price of every city.", scope: "In-scope sales, $10,000–$5,000,000" }),
    plate({ id: "q2", q: "Q2", flip: true, headline: "When averages tell a different story", question: "Using all rows (no price rule), which city's mean sale price is furthest above its median, as a percent of the median? Show the mean and median of every city, and explain what causes the largest gap.", scope: "All recorded sales, no price rule" }),
    plate({ id: "q3", q: "Q3", wide: true, headline: "How analytical scope changes market rankings", question: "Rank the cities by mean sale price twice: once using all rows, and once using only sales from $10,000 to $5,000,000, inclusive. Which cities change rank, and by how many positions? Rank 1 is the highest mean.", scope: "All recorded sales vs in-scope sales",
      controls: `<div class="seg-row q3-mode" role="radiogroup" aria-label="Chart view"><label><input type="radio" name="q3mode" value="rank" checked><span>Show ranks</span></label><label><input type="radio" name="q3mode" value="value"><span>Show mean prices</span></label></div>` }),
    plate({ id: "q4", q: "Q4", headline: "Markets in motion", question: "For each campus area, what was the percent change in median sale price from 2024 to 2025? Which campus area had the largest increase, and which had a decrease?", scope: "In-scope sales, sale year 2024 and 2025" }),
    plate({ id: "q5", q: "Q5", headline: "The speed of selling", question: "For each campus area, what is the median days on market? Which campus area is the slowest (highest median), and which is the fastest (lowest median)?", scope: "In-scope sales with both a list and a contract date" }),
    plate({ id: "q6", q: "Q6", flip: true, headline: "The hidden cost of homeownership", question: "For each campus area, what is the total annual property tax as a percent of the total sale price? Which campus area has the highest tax burden, and which has the lowest?", scope: "In-scope sales with 0 < tax < 10% of price" }),
  ].join("");
  const r1 = fixed.q1, r2 = fixed.q2, r3 = fixed.q3, r4 = fixed.q4, r5 = fixed.q5, r6 = fixed.q6;

  // Q1
  const top1 = r1.items.find((d) => r1.answer.includes(d.key));
  $("#q1-answer").innerHTML = `<p><strong>${esc(list(r1.answer))}</strong> ${r1.answer.length > 1 ? "tie for" : "has"} the highest median sale price, <strong>${F.usd(top1.median)}</strong>, across ${F.int(top1.n)} in-scope sales. The lowest is ${esc(r1.items.at(-1).key)} at ${F.usd(r1.items.at(-1).median)}.</p>`;
  keyfig("q1", F.usd(top1.median), `${list(r1.answer)}, the highest median of 18 cities`);
  $("#q1-title").textContent = "Median sale price by city, in-scope sales";
  draw("q1-chart", () => C.hbar($("#q1-chart"), { title: "Median sale price by city", xLabel: "Median sale price (US dollars)", format: F.usd, tickFormat: F.usdShort,
    items: r1.items.map((d) => ({ label: d.key, value: d.median, valueLabel: F.usd(d.median), hi: r1.answer.includes(d.key), tip: `${d.key}: median ${F.usd(d.median)} from ${plural(d.n, "sale")}` })) }));
  $("#q1-table").innerHTML = smallTable(["City", "Median price", "Sales"], r1.items.map((d) => [d.key + hiMark(r1.answer.includes(d.key)), F.usd(d.median), F.int(d.n)]));
  $("#q1-method").innerHTML = `<p>Sales are grouped by city and state together. For each city, the median of <code>sale_price</code> is taken over in-scope sales. With an even number of sales, the median is the average of the two middle values.</p>`;
  $("#q1-ev").onclick = () => evidence({ title: "Q1 · Highest median sale price", file: "q1", value: `${list(r1.answer)}: ${F.usd(top1.median)}`, formula: "median(sale_price) per city-state", scope: r1.meta.scope, n: `${F.int(r1.meta.n)} in-scope sales`, excluded: `${F.int(ctx.rawRows.length - ctx.validRows.length)} out-of-scope sales`, table: { head: ["City", "Median sale price", "Sales"], rows: r1.items.map((d) => [d.key, Math.round(d.median), d.n]) } });

  // Q2
  const lead = r2.items.find((d) => r2.answer.includes(d.key)), dg = r2.diagnosis;
  $("#q2-answer").innerHTML = `<p><strong>${esc(list(r2.answer))}</strong> has the largest gap: its mean of <strong>${F.usd(lead.mean)}</strong> is <strong>${F.pct(lead.gap)}</strong> above its median of ${F.usd(lead.median)}.</p>
    <p>The cause is a handful of extreme prices pulling the mean up while the median barely moves. The largest is a single ${F.usd(dg.top.price)} sale recorded as a ${dg.top.beds}-bedroom home with ${F.int(dg.top.area)} sq ft, far beyond any other ${esc(lead.key)} sale. Removing that one sale lowers the mean to ${F.usd(dg.meanWithout)} and the gap to ${F.pct(dg.gapWithout)}; applying the price scope (which also drops ${dg.above5m - 1} more sale${dg.above5m - 1 === 1 ? "" : "s"} above $5M and ${dg.below10k} under $10,000) leaves ${F.pct(dg.gapInScope)}.</p>`;
  keyfig("q2", `+${lead2gap(lead)}`, `${list(r2.answer)}: mean above median, all rows`);
  $("#q2-title").textContent = "Mean and median sale price by city, all recorded sales";
  draw("q2-chart", () => C.dumbbell($("#q2-chart"), { title: "Mean vs median sale price by city", xLabel: "Sale price (US dollars)", format: F.usdShort, aLabel: "Mean", bLabel: "Median",
    items: r2.items.map((d) => ({ label: d.key, a: d.mean, b: d.median, hi: r2.answer.includes(d.key), note: F.signedPct(d.gap),
      tip: `${d.key}: mean ${F.usd(d.mean)}, median ${F.usd(d.median)}, gap ${F.pct(d.gap)} (${plural(d.n, "sale")})` })) }));
  $("#q2-table").innerHTML = smallTable(["City", "Mean", "Median", "Gap"], r2.items.map((d) => [d.key + hiMark(r2.answer.includes(d.key)), F.usd(d.mean), F.usd(d.median), F.pct(d.gap)]));
  $("#q2-method").innerHTML = `<p>All ${F.int(ctx.rawRows.length)} recorded sales, with no price rule. Gap = (mean − median) ÷ median × 100. The explanation was checked by recomputing ${esc(lead.key)}'s mean without its largest sale.</p>`;
  $("#q2-ev").onclick = () => evidence({ title: "Q2 · Mean above median", file: "q2", value: `${list(r2.answer)}: ${F.pct(lead.gap)}`, formula: "100 × (mean − median) / median per city", scope: r2.meta.scope, n: `${F.int(r2.meta.n)} recorded sales`, caveat: `Largest ${lead.key} sale: ${F.usd(dg.top.price)} (listing ${dg.top.id}). Without it the gap is ${F.pct(dg.gapWithout)}.`, table: { head: ["City", "Mean", "Median", "Gap %", "Sales"], rows: r2.items.map((d) => [d.key, Math.round(d.mean), Math.round(d.median), d.gap.toFixed(1), d.n]) } });

  // Q3
  const movers = r3.changed;
  $("#q3-answer").innerHTML = `<p><strong>${movers.length} cities change rank.</strong> ${movers.map((d) => `<strong>${esc(d.key)}</strong> ${d.change > 0 ? "rises" : "falls"} ${Math.abs(d.change)} position${Math.abs(d.change) === 1 ? "" : "s"} (${d.rankAll} → ${d.rankValid})`).join("; ")}. The other ${ctx.cities.length - movers.length} keep their rank.</p>
    <p>Applying the scope removes ${F.int(ctx.rawRows.length - ctx.validRows.length)} sales. Athens loses the most from its mean because it held the largest out-of-scope sale.</p>`;
  keyfig("q3", `${movers.length} of ${ctx.cities.length}`, "cities change rank when the price scope is applied");
  $("#q3-title").textContent = "Rank by mean sale price: all recorded sales (left) vs in-scope sales (right)";
  const q3draw = () => C.slope($("#q3-chart"), { title: "City rank by mean sale price, before and after the price scope", leftTitle: "All sales", rightTitle: "In-scope",
    mode: $("input[name=q3mode]:checked").value, format: F.usdShort,
    items: r3.items.map((d) => ({ key: d.key, label: d.key, short: d.key.replace(/, ..$/, ""), left: d.rankAll, right: d.rankValid, leftVal: d.meanAll, rightVal: d.meanValid, hi: d.change !== 0,
      tip: `${d.key}: rank ${d.rankAll} → ${d.rankValid}; mean ${F.usd(d.meanAll)} → ${F.usd(d.meanValid)}` })) });
  draw("q3-chart", q3draw);
  $$("input[name=q3mode]").forEach((r) => (r.onchange = () => { $("#q3-title").textContent = r.value === "rank" ? "Rank by mean sale price: all recorded sales (left) vs in-scope sales (right)" : "Mean sale price: all recorded sales (left) vs in-scope sales (right), one shared scale"; q3draw(); }));
  $("#q3-table").innerHTML = smallTable(["City", "Mean, all", "Rank", "Mean, in-scope", "Rank", "Change"], r3.items.map((d) => [d.key, F.usd(d.meanAll), d.rankAll, F.usd(d.meanValid), d.rankValid, d.change ? (d.change > 0 ? `up ${d.change}` : `down ${-d.change}`) : "—"]));
  $("#q3-method").innerHTML = `<p>Rank 1 is the highest mean. Tied means would share a rank (competition ranking); none tie here. Change = all-sales rank − in-scope rank, so a positive change means the city moved up.</p>`;
  $("#q3-ev").onclick = () => evidence({ title: "Q3 · Rank changes", file: "q3", value: movers.map((d) => `${d.key} ${d.change > 0 ? "+" : ""}${d.change}`).join(", "), formula: "rank = 1 + number of cities with a higher mean", scope: r3.meta.scope, n: `${F.int(ctx.rawRows.length)} recorded / ${F.int(ctx.validRows.length)} in-scope`, table: { head: ["City", "Mean all", "Rank all", "Mean in-scope", "Rank in-scope", "Change"], rows: r3.items.map((d) => [d.key, Math.round(d.meanAll), d.rankAll, Math.round(d.meanValid), d.rankValid, d.change]) } });

  // Q4
  const big = r4.items.find((d) => r4.largest.includes(d.key));
  $("#q4-answer").innerHTML = `<p><strong>${esc(list(r4.largest.map(short)))}</strong> had the largest increase: <strong>${F.signedPct(big.change)}</strong>, from ${F.usd(big.m2024)} in 2024 to ${F.usd(big.m2025)} in 2025.</p>
    <p>${r4.decrease.length ? `<strong>${r4.decrease.length} campus area${r4.decrease.length > 1 ? "s" : ""} decreased:</strong> ${r4.items.filter((d) => d.change < 0).map((d) => `${esc(short(d.key))} (${F.signedPct(d.change)})`).join(" and ")}.` : "No campus area decreased."} These compare the homes that sold in each year, not the same homes revalued.</p>`;
  keyfig("q4", F.signedPct(big.change), `${list(r4.largest.map(short))}, the largest rise; ${r4.decrease.length} campus areas fell`, "pos");
  $("#q4-title").textContent = "Change in median sale price, 2024 to 2025, by campus area";
  draw("q4-chart", () => C.diverging($("#q4-chart"), { title: "Percent change in median sale price 2024–2025", xLabel: "Change in median sale price (%)", format: (v) => `${v}%`,
    items: r4.items.map((d) => ({ label: short(d.key), value: d.change, valueLabel: F.signedPct(d.change), detail: `${F.usdShort(d.m2024)} → ${F.usdShort(d.m2025)}`, hi: r4.largest.includes(d.key) || d.change < 0,
      tip: `${d.key}: ${F.usd(d.m2024)} (2024, ${plural(d.n2024, "sale")}) → ${F.usd(d.m2025)} (2025, ${plural(d.n2025, "sale")}), ${F.signedPct(d.change)}` })) }));
  $("#q4-table").innerHTML = smallTable(["Campus area", "2024 median", "2025 median", "Change"], r4.items.map((d) => [d.key, F.usd(d.m2024), F.usd(d.m2025), F.signedPct(d.change)]));
  $("#q4-method").innerHTML = `<p>The year comes from <code>sale_date</code>. Change = (median 2025 − median 2024) ÷ median 2024 × 100, per <code>university</code>.</p>`;
  $("#q4-ev").onclick = () => evidence({ title: "Q4 · Change in median price", file: "q4", value: `Largest: ${list(r4.largest)} ${F.signedPct(big.change)}; decreases: ${list(r4.decrease) || "none"}`, formula: "100 × (median 2025 − median 2024) / median 2024", scope: r4.meta.scope, n: `${F.int(r4.meta.n)} sales`, caveat: "A change in the median of homes sold, not appreciation of the same homes.", table: { head: ["Campus area", "Median 2024", "Sales 2024", "Median 2025", "Sales 2025", "Change %"], rows: r4.items.map((d) => [d.key, Math.round(d.m2024), d.n2024, Math.round(d.m2025), d.n2025, d.change.toFixed(1)]) } });

  // Q5
  const slow = r5.items.find((d) => r5.slowest.includes(d.key)), fast = r5.items.find((d) => r5.fastest.includes(d.key));
  $("#q5-answer").innerHTML = `<p>The slowest is <strong>${esc(list(r5.slowest.map(short)))}</strong> at a median of <strong>${F.days(slow.median)}</strong>. ${r5.fastest.length > 1 ? `<strong>${r5.fastest.length} campus areas tie for fastest</strong> at <strong>${F.days(fast.median)}</strong>: ${esc(list(r5.fastest.map(short)))}.` : `The fastest is <strong>${esc(short(r5.fastest[0]))}</strong> at <strong>${F.days(fast.median)}</strong>.`}</p>`;
  keyfig("q5", `${F.daysN(slow.median)} vs ${F.daysN(fast.median)} days`, `slowest (${list(r5.slowest.map(short))}) vs fastest (${r5.fastest.length}-way tie)`);
  $("#q5-title").textContent = "Median days on market by campus area";
  draw("q5-chart", () => C.lollipop($("#q5-chart"), { title: "Median days on market by campus area", xLabel: "Median days from listing to contract", format: F.daysN,
    items: r5.items.map((d) => ({ label: short(d.key), value: d.median, valueLabel: F.days(d.median), hi: r5.slowest.includes(d.key) || r5.fastest.includes(d.key),
      tag: r5.slowest.includes(d.key) ? "Slowest:" : r5.fastest.includes(d.key) ? "Fastest:" : "", tip: `${d.key}: median ${F.days(d.median)} from ${plural(d.n, "sale")} with both dates (of ${F.int(d.nScope)} in-scope)` })) }));
  $("#q5-table").innerHTML = smallTable(["Campus area", "Median days", "Sales with both dates", "In-scope sales"], r5.items.map((d) => [d.key, F.daysN(d.median), F.int(d.n), F.int(d.nScope)]));
  $("#q5-method").innerHTML = `<p>Days on market = <code>contract_date − list_date</code> in calendar days. Only sales with both dates count; a blank date is unknown, not zero. ${F.int(r5.meta.n)} of ${F.int(ctx.validRows.length)} in-scope sales qualify. No interval in the data is negative.</p>`;
  $("#q5-ev").onclick = () => evidence({ title: "Q5 · Days on market", file: "q5", value: `Slowest ${list(r5.slowest)} (${F.days(slow.median)}); fastest ${list(r5.fastest)} (${F.days(fast.median)})`, formula: "median(contract_date − list_date) per campus area", scope: r5.meta.scope, n: `${F.int(r5.meta.n)} sales`, excluded: `${F.int(ctx.validRows.length - r5.meta.n)} in-scope sales lack one or both dates`, caveat: "Sales without a listing (often new construction) are not represented.", table: { head: ["Campus area", "Median days", "Sales used", "In-scope sales"], rows: r5.items.map((d) => [d.key, d.median, d.n, d.nScope]) } });

  // Q6
  const hi6 = r6.items.find((d) => r6.highest.includes(d.key)), lo6 = r6.items.find((d) => r6.lowest.includes(d.key));
  const bil = r6.billion[0];
  $("#q6-answer").innerHTML = `<p><strong>${esc(list(r6.highest.map(short)))}</strong> has the highest tax burden: annual property tax equals <strong>${F.pct(hi6.burden, 2)}</strong> of total sale price. <strong>${esc(list(r6.lowest.map(short)))}</strong> has the lowest at <strong>${F.pct(lo6.burden, 2)}</strong>.</p>
    ${bil ? `<p>The ${F.usd(bil.tax)} tax bill on a ${esc(bil.cityKey)} sale fails the under-10%-of-price test, so it is left out of both sums.</p>` : ""}`;
  keyfig("q6", `${F.pct(hi6.burden, 2)} vs ${F.pct(lo6.burden, 2)}`, `highest (${list(r6.highest.map(short))}) vs lowest (${list(r6.lowest.map(short))}) tax burden`);
  $("#q6-title").textContent = "Total annual property tax as a percent of total sale price";
  draw("q6-chart", () => C.lollipop($("#q6-chart"), { title: "Aggregate property tax burden by campus area", xLabel: "Total tax ÷ total sale price (%)", format: (v) => `${v}%`, stem: false,
    items: r6.items.map((d) => ({ label: short(d.key), value: d.burden, valueLabel: F.pct(d.burden, 2), hi: r6.highest.includes(d.key) || r6.lowest.includes(d.key),
      tag: r6.highest.includes(d.key) ? "Highest:" : r6.lowest.includes(d.key) ? "Lowest:" : "", tip: `${d.key}: ${F.usd(d.taxSum)} tax ÷ ${F.usd(d.priceSum)} price = ${F.pct(d.burden, 2)} (${plural(d.n, "sale")})` })) }));
  $("#q6-table").innerHTML = smallTable(["Campus area", "Burden", "Total tax", "Total price", "Sales"], r6.items.map((d) => [d.key, F.pct(d.burden, 2), F.usd(d.taxSum), F.usd(d.priceSum), F.int(d.n)]));
  $("#q6-method").innerHTML = `<p>Rows count when the price is in scope and <code>0 &lt; tax_annual_amount &lt; 10% × sale_price</code>. Burden = Σ tax ÷ Σ price × 100 over exactly those rows. This weights each home by its price, unlike an average of individual tax rates.</p>`;
  $("#q6-ev").onclick = () => evidence({ title: "Q6 · Property tax burden", file: "q6", value: `Highest ${list(r6.highest)} ${F.pct(hi6.burden, 2)}; lowest ${list(r6.lowest)} ${F.pct(lo6.burden, 2)}`, formula: "100 × Σ tax_annual_amount / Σ sale_price, same qualifying rows", scope: r6.meta.scope, n: `${F.int(r6.meta.n)} sales`, excluded: `${F.int(r6.items.reduce((s, d) => s + d.excludedMissing, 0))} missing tax, ${F.int(r6.items.reduce((s, d) => s + d.excludedZero, 0))} zero tax, ${F.int(r6.items.reduce((s, d) => s + d.excludedHigh, 0))} tax ≥ 10% of price`, caveat: bil ? `Includes the exclusion of a ${F.usd(bil.tax)} tax bill (listing ${bil.id}).` : "", table: { head: ["Campus area", "Burden %", "Total tax", "Total price", "Sales"], rows: r6.items.map((d) => [d.key, d.burden.toFixed(2), Math.round(d.taxSum), Math.round(d.priceSum), d.n]) } });
}

// ---------- lab Q7–Q10 ----------
const opt = (v, label, sel) => `<option value="${esc(v)}"${String(v) === String(sel) ? " selected" : ""}>${esc(label)}</option>`;
function renderLabShell() {
  const L = state.lab;
  const bedsOpts = [...new Set(ctx.validRows.map((r) => r.beds))].sort((a, b) => a - b);
  $("#plates-lab").innerHTML = [
    plate({ id: "q7", q: "Q7", headline: "What does your bedroom requirement cost?", question: "For a selected number of bedrooms (exactly that number), which city has the lowest median sale price? Show every city's median sale price and number of sales for that bedroom count.", scope: "In-scope sales with exactly the selected bedrooms",
      controls: `<div class="controls"><label>Bedrooms (exactly)<select id="q7-beds">${bedsOpts.map((b) => opt(b, b, L.q7)).join("")}</select></label></div>` }),
    plate({ id: "q8", q: "Q8", flip: true, headline: "Market speed within your budget", question: "For a selected price range, which city has the shortest median days on market? Show every city's median days on market and the number of sales used.", scope: "In-scope sales in your price range with both dates",
      controls: `<div class="controls"><label>Minimum price ($)<input id="q8-lo" type="number" inputmode="numeric" min="0" step="1000" value="${esc(L.q8lo)}"></label><label>Maximum price ($)<input id="q8-hi" type="number" inputmode="numeric" min="0" step="1000" value="${esc(L.q8hi)}"></label></div>` }),
    plate({ id: "q9", q: "Q9", headline: "The rhythm of real estate", question: "For a selected city and year, how many sales were recorded in each month, January to December? Use all rows with a sale date. Identify the month with the most sales.", scope: "All recorded sales with a sale date, no price rule",
      controls: `<div class="controls"><label>City<select id="q9-city">${ctx.cities.map((c) => opt(c, c, L.q9c)).join("")}</select></label><label>Year<select id="q9-year">${ctx.years.map((y) => opt(y, y, L.q9y)).join("")}</select></label></div>` }),
    plate({ id: "q10", q: "Q10", headline: "How close can your budget take you?", question: "For a selected campus area, maximum budget, and minimum number of bedrooms, what is the median distance to campus, and how many sales meet the conditions?", scope: "In-scope sales in the campus area, price ≤ budget, beds ≥ minimum",
      controls: `<div class="controls"><label>Campus area<select id="q10-uni">${ctx.unis.map((u) => opt(u, u, L.q10u)).join("")}</select></label><label>Maximum budget ($)<input id="q10-budget" type="number" inputmode="numeric" min="0" step="5000" value="${esc(L.q10b)}"></label><label>Minimum bedrooms<input id="q10-beds" type="number" inputmode="numeric" min="0" step="1" value="${esc(L.q10m)}"></label></div>` }),
  ].join("");
  const bind = (sel, key, fn, ev = "input") => {
    const run = ev === "input" ? debounce(() => { fn(); syncURL(); }) : () => { fn(); syncURL(); };
    $(sel).addEventListener(ev, (e) => { state.lab[key] = e.target.value; if (ev === "change") pushNext = true; run(); });
  };
  bind("#q7-beds", "q7", () => { renderQ7(); renderGlance(); }, "change");
  bind("#q8-lo", "q8lo", () => { renderQ8(); renderGlance(); }); bind("#q8-hi", "q8hi", () => { renderQ8(); renderGlance(); });
  bind("#q9-city", "q9c", () => { renderQ9(); renderGlance(); }, "change"); bind("#q9-year", "q9y", () => { renderQ9(); renderGlance(); }, "change");
  bind("#q10-uni", "q10u", () => { renderQ10(); renderGlance(); }, "change"); bind("#q10-budget", "q10b", () => { renderQ10(); renderGlance(); }); bind("#q10-beds", "q10m", () => { renderQ10(); renderGlance(); });
}
function syncLabInputs() {
  const L = state.lab;
  $("#q7-beds").value = L.q7; $("#q8-lo").value = L.q8lo; $("#q8-hi").value = L.q8hi; $("#q9-city").value = L.q9c;
  $("#q9-year").value = L.q9y; $("#q10-uni").value = L.q10u; $("#q10-budget").value = L.q10b; $("#q10-beds").value = L.q10m;
}

function renderQ7() {
  const r = A.q7(ctx, state.lab.q7), withSales = r.items.filter((d) => d.n > 0);
  const best = r.items.find((d) => r.answer.includes(d.key));
  const none = r.items.filter((d) => d.n === 0).map((d) => d.key);
  $("#q7-answer").innerHTML = withSales.length
    ? `<p>For homes with exactly <strong>${r.beds} bedroom${r.beds === 1 ? "" : "s"}</strong>, <strong>${esc(list(r.answer))}</strong> ${r.answer.length > 1 ? "tie for" : "has"} the lowest median sale price: <strong>${F.usd(best.median)}</strong>${r.answer.length === 1 ? `, from ${plural(best.n, "sale")}` : ""}. ${F.int(r.meta.n)} in-scope sales across ${withSales.length} cities match.${none.length ? ` ${none.length} ${none.length === 1 ? "city has" : "cities have"} no such sales.` : ""}</p>${best.n < 5 ? `<p class="warn">This median rests on fewer than five sales.</p>` : ""}`
    : `<p class="empty">No in-scope sale has exactly ${r.beds} bedrooms. Choose another number.</p>`;
  keyfig("q7", withSales.length ? F.usd(best.median) : null, `lowest median for exactly ${r.beds} bedroom${r.beds === 1 ? "" : "s"}: ${list(r.answer)}`);
  $("#q7-title").textContent = `Median sale price by city, homes with exactly ${r.beds} bedroom${r.beds === 1 ? "" : "s"}`;
  draw("q7-chart", () => C.hbar($("#q7-chart"), { title: $("#q7-title").textContent, xLabel: "Median sale price (US dollars)", format: F.usd, tickFormat: F.usdShort,
    countLabel: "Sales",
    items: r.items.map((d) => ({ label: d.key, value: d.median, valueLabel: F.usd(d.median), count: d.n, hi: r.answer.includes(d.key), empty: "No sales", tip: d.n ? `${d.key}: median ${F.usd(d.median)} from ${plural(d.n, "sale")}` : `${d.key}: no sales` })) }));
  $("#q7-table").innerHTML = smallTable(["City", "Median price", "Sales"], r.items.map((d) => [d.key + hiMark(r.answer.includes(d.key)), d.n ? F.usd(d.median) : "No sales", F.int(d.n)]));
  $("#q7-method").innerHTML = `<p>Bedrooms must equal the selected number exactly (not "at least"). The right-hand column is the number of sales behind each median. Cities with no matching sale show "No sales", never $0.</p>`;
  $("#q7-ev").onclick = () => evidence({ title: "Q7 · Lowest median for a bedroom count", file: `q7-${r.beds}-beds`, value: withSales.length ? `${list(r.answer)}: ${F.usd(best.median)}` : "No matching sales", formula: "median(sale_price) per city where beds = selected", scope: r.meta.scope, filters: `beds = ${r.beds}`, n: `${F.int(r.meta.n)} sales`, table: { head: ["City", "Median sale price", "Sales"], rows: r.items.map((d) => [d.key, d.median == null ? "" : Math.round(d.median), d.n]) } });
}
function renderQ8() {
  const r = A.q8(ctx, state.lab.q8lo, state.lab.q8hi);
  const box = $("#q8-answer");
  if (!r.ok) {
    const msg = { empty: "Enter both a minimum and a maximum price.", negative: "Prices can't be negative.", order: "The minimum is higher than the maximum. Swap them or change one to see results." }[r.reason];
    box.innerHTML = `<p class="empty">${msg}</p>`; keyfig("q8", null); $("#q8-chart").innerHTML = ""; $("#q8-table").innerHTML = ""; $("#q8-title").textContent = "Median days on market by city"; charts.delete("q8-chart"); return;
  }
  const best = r.items.find((d) => r.answer.includes(d.key)), used = r.items.filter((d) => d.n > 0);
  const range = `${F.usd(r.lo)}–${F.usd(r.hi)}`;
  const scopeNote = r.hi > A.PRICE_MAX || r.lo < A.PRICE_MIN ? ` The price scope still applies, so only sales from ${F.usd(Math.max(r.lo, A.PRICE_MIN))} to ${F.usd(Math.min(r.hi, A.PRICE_MAX))} can count.` : "";
  box.innerHTML = used.length
    ? `<p>Between <strong>${range}</strong> (inclusive), <strong>${esc(list(r.answer))}</strong> ${r.answer.length > 1 ? "tie for" : "has"} the shortest median days on market: <strong>${F.days(best.median)}</strong>${r.answer.length === 1 ? `, from ${plural(best.n, "sale")}` : ""}. ${F.int(r.meta.n)} sales with both dates are used.${scopeNote}</p>${best.n < 5 ? `<p class="warn">This median rests on fewer than five sales.</p>` : ""}`
    : `<p class="empty">No in-scope sale with both dates falls between ${range}.${scopeNote} Widen the range.</p>`;
  keyfig("q8", used.length ? F.days(best.median) : null, `fastest median in this range: ${list(r.answer)}`);
  $("#q8-title").textContent = `Median days on market by city, sales ${range}`;
  draw("q8-chart", () => C.lollipop($("#q8-chart"), { title: $("#q8-title").textContent, xLabel: "Median days from listing to contract", format: F.daysN,
    countLabel: "Sales used",
    items: r.items.map((d) => ({ label: d.key, value: d.median, valueLabel: F.days(d.median), count: d.n, hi: r.answer.includes(d.key), tag: r.answer.includes(d.key) ? "Fastest:" : "", empty: "No sales",
      tip: d.n ? `${d.key}: median ${F.days(d.median)} from ${plural(d.n, "sale")} with both dates (${F.int(d.nInRange)} in range)` : `${d.key}: no sales with both dates in range` })) }));
  $("#q8-table").innerHTML = smallTable(["City", "Median days", "Sales used"], r.items.map((d) => [d.key + hiMark(r.answer.includes(d.key)), d.n ? F.daysN(d.median) : "No sales", F.int(d.n)]));
  $("#q8-method").innerHTML = `<p>Both ends of the range are included. You can type any amount; the $10,000–$5,000,000 scope still applies. Days on market needs both dates. The right-hand column counts the sales behind each median.</p>`;
  $("#q8-ev").onclick = () => evidence({ title: "Q8 · Fastest market in a price range", file: "q8", value: used.length ? `${list(r.answer)}: ${F.days(best.median)}` : "No matching sales", formula: "median(contract_date − list_date) per city, lo ≤ price ≤ hi", scope: r.meta.scope, filters: `price ${range}`, n: `${F.int(r.meta.n)} sales with both dates`, excluded: `${F.int(r.meta.nInRange - r.meta.n)} in-range sales lack a date`, table: { head: ["City", "Median days", "Sales used", "Sales in range"], rows: r.items.map((d) => [d.key, d.median ?? "", d.n, d.nInRange]) } });
}
function renderQ9() {
  const r = A.q9(ctx, state.lab.q9c, state.lab.q9y);
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const peakNames = r.peak.map((m) => names[m - 1]);
  $("#q9-answer").innerHTML = r.total
    ? `<p>In <strong>${r.year}</strong>, <strong>${esc(r.city)}</strong> recorded <strong>${plural(r.total, "sale")}</strong>. The busiest month ${r.peak.length > 1 ? "was a tie between" : "was"} <strong>${esc(list(peakNames))}</strong>, with <strong>${plural(r.peakVal, "sale")}</strong>${r.peak.length > 1 ? " each" : ""}.${r.outOfScope ? ` This count includes ${plural(r.outOfScope, "sale")} outside the price scope, as the question asks for all rows.` : ""}</p>${r.year === 2026 || r.year === 2023 ? `<p class="warn">${r.year === 2026 ? "The data was collected in March 2026, so 2026 covers only January to March." : "Sale dates start in late March 2023, so early 2023 is not covered."}</p>` : ""}`
    : `<p class="empty">${esc(r.city)} has no recorded sales in ${r.year}. Choose another year.</p>`;
  keyfig("q9", r.total ? `${peakNames.map((n) => n.slice(0, 3)).join(", ")}: ${r.peakVal}` : null, `busiest month${r.peak.length > 1 ? "s (tie)" : ""} of ${F.int(r.total)} sales in ${r.year}`);
  $("#q9-title").textContent = `Recorded sales per month, ${r.city}, ${r.year}`;
  draw("q9-chart", () => C.columns($("#q9-chart"), { title: $("#q9-title").textContent, yLabel: "Sales recorded", xLabel: `Month of sale_date, ${r.year}`, note: `Total ${r.year}: ${plural(r.total, "sale")}`,
    items: r.months.map((m) => ({ label: m.key, value: m.count, hi: r.peak.includes(m.month), tip: `${names[m.month - 1]} ${r.year}: ${plural(m.count, "sale")}` })) }));
  $("#q9-table").innerHTML = smallTable(["Month", "Sales"], r.months.map((m) => [names[m.month - 1] + hiMark(r.peak.includes(m.month)), m.count]).concat([["Total", r.total]]));
  $("#q9-method").innerHTML = `<p>Year and month come from <code>sale_date</code>. Every recorded sale counts, with no price rule; the ${F.int(ctx.rawRows.filter((x) => x.saleYear == null).length)} rows without a sale date cannot be placed in a month. All twelve months are shown, including months with no sales. One year is too short to call a pattern seasonal.</p>`;
  $("#q9-ev").onclick = () => evidence({ title: "Q9 · Sales per month", file: `q9-${r.city.replace(/\W+/g, "-")}-${r.year}`, value: r.total ? `Peak: ${list(peakNames)} (${r.peakVal})` : "No sales", formula: "count of rows per month of sale_date", scope: r.meta.scope, filters: `${r.city}, ${r.year}`, n: `${F.int(r.total)} sales`, table: { head: ["Month", "Sales"], rows: r.months.map((m) => [names[m.month - 1], m.count]) } });
}
function renderQ10() {
  const L = state.lab, r = A.q10(ctx, L.q10u, L.q10b, L.q10m);
  if (!r.ok) { keyfig("q10", null); $("#q10-answer").innerHTML = `<p class="empty">Enter a maximum budget and a minimum number of bedrooms (0 or more).</p>`; $("#q10-chart").innerHTML = ""; charts.delete("q10-chart"); return; }
  const scopeNote = r.budget > A.PRICE_MAX ? ` Sales above $5,000,000 are never counted, even with a higher budget.` : "";
  $("#q10-answer").innerHTML = r.n
    ? `<p>Near <strong>${esc(short(r.uni))}</strong>, <strong>${plural(r.n, "sale")}</strong> cost ${F.usd(r.budget)} or less with ${r.minBeds} or more bedrooms. Their median distance to campus is <strong>${F.mi(r.median)}</strong>${r.nDist !== r.n ? ` (from the ${F.int(r.nDist)} with a recorded distance)` : ""}.${scopeNote}</p>`
    : `<p class="empty">No in-scope sale near ${esc(short(r.uni))} costs ${F.usd(r.budget)} or less with ${r.minBeds}+ bedrooms. Try a higher budget or fewer bedrooms.${scopeNote}</p>`;
  keyfig("q10", r.n ? F.mi(r.median) : null, `median distance across ${plural(r.n, "matching sale")}`);
  $("#q10-title").textContent = `Distance to campus of matching sales, ${short(r.uni)}`;
  const maxMiles = Math.max(...ctx.validRows.filter((x) => x.uni === r.uni).map((x) => x.miles));
  if (r.n) draw("q10-chart", () => C.histogram($("#q10-chart"), { title: $("#q10-title").textContent, values: r.distances, median: r.median, binWidth: 0.5, domain: [0, Math.ceil(maxMiles)], xLabel: "Straight-line miles to campus" }));
  else { $("#q10-chart").innerHTML = ""; charts.delete("q10-chart"); }
  $("#q10-table").innerHTML = smallTable(["Measure", "Value"], [["Matching sales", F.int(r.n)], ["With a distance", F.int(r.nDist)], ["Median distance", F.mi(r.median)], ["25th–75th percentile", r.n ? `${F.mi(quantile(r.distances, 0.25))} – ${F.mi(quantile(r.distances, 0.75))}` : "—"]]);
  $("#q10-method").innerHTML = `<p>Conditions: <code>university</code> = the selected campus, <code>sale_price</code> ≤ budget (inclusive), <code>beds</code> ≥ minimum, inside the price scope. Distance is <code>miles_to_campus</code>, straight-line to the campus landmark; every row has one, so missing distances are never treated as zero.</p>`;
  $("#q10-ev").onclick = () => evidence({ title: "Q10 · Distance within budget", file: "q10", value: r.n ? `${F.mi(r.median)} median, ${F.int(r.n)} sales` : "No matching sales", formula: "median(miles_to_campus) where university = u, price ≤ budget, beds ≥ m", scope: r.meta.scope, filters: `${r.uni}; ≤ ${F.usd(r.budget)}; ≥ ${r.minBeds} beds`, n: `${F.int(r.n)} sales (${F.int(r.nDist)} with distance)` });
}
function quantile(a, q) { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const p = (s.length - 1) * q, b = Math.floor(p); return s[b] + (s[Math.min(b + 1, s.length - 1)] - s[b]) * (p - b); }

// ---------- explorer ----------
const FEATURE_LABEL = { garage: "Garage", basement: "Basement", fireplace: "Fireplace" };
const RANGES = {
  d: { label: "Distance to campus", unit: "mi", min: 0, max: 16, step: 0.1, keys: ["dmin", "dmax"] },
  a: { label: "Living area", unit: "sq ft", min: 0, max: 8000, step: 50, keys: ["amin", "amax"] },
};
function renderFilters() {
  const f = state.f;
  const bedsOpts = ["1", "2", "3", "4", "5", "6+"];
  $("#filters").innerHTML = `
    <div class="filters-head"><h3>Filters</h3><button class="icon-btn close-filters" type="button" aria-label="Close filters"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="filters-body">
    <label>Campus area<select data-f="uni"><option value="">All campus areas</option>${ctx.unis.map((u) => opt(u, u, f.uni)).join("")}</select></label>
    <label>Town<select data-f="city"><option value="">All towns</option>${ctx.cities.filter((c) => !f.uni || ctx.cityUni[c].includes(f.uni)).map((c) => opt(c, c, f.city)).join("")}</select></label>
    <div class="two"><label>Sale year<select data-f="year"><option value="">All years</option>${ctx.years.map((y) => opt(y, y, f.year)).join("")}</select></label>
    <label>Bedrooms<select data-f="beds"><option value="">Any</option>${bedsOpts.map((b) => opt(b, b === "6+" ? "6 or more" : `Exactly ${b}`, f.beds)).join("")}</select></label></div>
    <fieldset><legend>Sale price ($)</legend><div class="two"><label>Minimum<input data-f="pmin" type="number" inputmode="numeric" min="0" step="1000" placeholder="10,000" value="${esc(f.pmin)}"></label><label>Maximum<input data-f="pmax" type="number" inputmode="numeric" min="0" step="1000" placeholder="5,000,000" value="${esc(f.pmax)}"></label></div></fieldset>
    ${Object.entries(RANGES).map(([id, R]) => rangeHTML(id, R)).join("")}
    ${A.FEATURE_KEYS.map((k) => `<fieldset class="seg"><legend>${FEATURE_LABEL[k]}</legend><div class="seg-row" role="radiogroup">${["any", "yes", "no", "unknown"].map((v) => `<label><input type="radio" name="f-${k}" data-f="${k}" value="${v}"${f[k] === v ? " checked" : ""}><span>${v[0].toUpperCase() + v.slice(1)}</span></label>`).join("")}</div></fieldset>`).join("")}
    <p class="fine">Blank feature fields count as Unknown, never as No.</p>
    </div>
    <div class="filters-foot"><button class="btn" type="button" id="reset-filters">Reset all</button><button class="btn primary apply" type="button" id="apply-filters">Show <span id="apply-n"></span> sales</button></div>`;
  const typed = debounce(() => onFilters());
  for (const el of $$("[data-f]", $("#filters"))) {
    const ev = el.tagName === "SELECT" || el.type === "radio" ? "change" : "input";
    el.addEventListener(ev, () => {
      state.f[el.dataset.f] = el.value;
      if (el.dataset.f === "uni" && state.f.city && !ctx.cityUni[state.f.city].includes(el.value) && el.value) state.f.city = "";
      if (ev === "change") { pushNext = true; onFilters(el.dataset.f === "uni"); } else typed();
    });
  }
  for (const [id, R] of Object.entries(RANGES)) bindRange(id, R);
  $("#reset-filters").onclick = () => { state.f = { ...A.DEFAULT_FILTERS }; pushNext = true; onFilters(true); };
  $("#apply-filters").onclick = () => closeDrawer();
  $(".close-filters").onclick = () => closeDrawer();
}
function rangeHTML(id, R) {
  const [kmin, kmax] = R.keys, lo = state.f[kmin], hi = state.f[kmax];
  return `<fieldset class="range" id="range-${id}"><legend>${R.label} (${R.unit})</legend>
    <div class="dual" style="--lo:${((lo === "" ? R.min : Math.min(+lo, R.max)) - R.min) / (R.max - R.min)};--hi:${((hi === "" ? R.max : Math.min(+hi, R.max)) - R.min) / (R.max - R.min)}">
      <input type="range" aria-label="${R.label} minimum" min="${R.min}" max="${R.max}" step="${R.step}" value="${lo === "" ? R.min : Math.min(+lo, R.max)}" data-r="lo">
      <input type="range" aria-label="${R.label} maximum" min="${R.min}" max="${R.max}" step="${R.step}" value="${hi === "" ? R.max : Math.min(+hi, R.max)}" data-r="hi">
    </div>
    <div class="two"><label>Minimum<input type="number" inputmode="decimal" min="0" step="${R.step}" data-n="lo" placeholder="${R.min}" value="${esc(lo)}"></label><label>Maximum<input type="number" inputmode="decimal" min="0" step="${R.step}" data-n="hi" placeholder="Any" value="${esc(hi)}"></label></div>
    <p class="range-msg" aria-live="polite"></p></fieldset>`;
}
const typedRange = debounce(() => onFilters());
function bindRange(id, R) {
  const fs = $(`#range-${id}`), [kmin, kmax] = R.keys;
  const sl = { lo: $("[data-r=lo]", fs), hi: $("[data-r=hi]", fs) }, nb = { lo: $("[data-n=lo]", fs), hi: $("[data-n=hi]", fs) };
  const paint = () => {
    const d = $(".dual", fs);
    d.style.setProperty("--lo", (sl.lo.value - R.min) / (R.max - R.min));
    d.style.setProperty("--hi", (sl.hi.value - R.min) / (R.max - R.min));
  };
  const validate = () => {
    const a = state.f[kmin], b = state.f[kmax];
    $(".range-msg", fs).textContent = a !== "" && b !== "" && +a > +b ? "The minimum is above the maximum, so nothing can match." : "";
  };
  for (const side of ["lo", "hi"]) {
    sl[side].addEventListener("input", () => {
      let v = +sl[side].value;
      if (side === "lo" && v > +sl.hi.value) { v = +sl.hi.value; sl.lo.value = v; }
      if (side === "hi" && v < +sl.lo.value) { v = +sl.lo.value; sl.hi.value = v; }
      const atEdge = side === "lo" ? v <= R.min : v >= R.max;
      const val = atEdge ? "" : String(+v.toFixed(2));
      state.f[side === "lo" ? kmin : kmax] = val; nb[side].value = val;
      paint(); validate(); onFilters();
    });
    nb[side].addEventListener("input", () => {
      const raw = nb[side].value.trim();
      state.f[side === "lo" ? kmin : kmax] = raw === "" || !Number.isFinite(+raw) || +raw < 0 ? "" : raw;
      sl[side].value = raw === "" ? (side === "lo" ? R.min : R.max) : Math.min(Math.max(+raw, R.min), R.max);
      paint(); validate(); typedRange();
    });
  }
  validate();
}
function chipsFor(f) {
  const out = [];
  const add = (keys, label) => out.push({ keys, label });
  if (f.uni) add(["uni"], short(f.uni));
  if (f.city) add(["city"], f.city);
  if (f.year) add(["year"], f.year);
  if (f.beds) add(["beds"], f.beds.endsWith("+") ? `${f.beds} beds` : `${f.beds} bed${f.beds === "1" ? "" : "s"}`);
  if (f.pmin || f.pmax) add(["pmin", "pmax"], `${f.pmin ? F.usdShort(+f.pmin) : "Any"} – ${f.pmax ? F.usdShort(+f.pmax) : "Any"}`);
  if (f.dmin || f.dmax) add(["dmin", "dmax"], `${f.dmin || 0}–${f.dmax || "any"} mi`);
  if (f.amin || f.amax) add(["amin", "amax"], `${f.amin || 0}–${f.amax || "any"} sq ft`);
  for (const k of A.FEATURE_KEYS) if (f[k] !== "any") add([k], `${FEATURE_LABEL[k]}: ${f[k]}`);
  return out;
}
let exResult;
function onFilters(rebuildFilters = false) {
  state.page = 0;
  if (rebuildFilters) renderFilters();
  renderExplorer();
  syncURL();
}
function renderExplorer() {
  exResult = A.explore(ctx, state.f);
  const s = exResult.summary, chips = chipsFor(state.f);
  $("#chips").innerHTML = chips.length
    ? chips.map((c, i) => `<button class="chip" type="button" data-i="${i}" aria-label="Remove filter ${esc(c.label)}">${esc(c.label)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>`).join("") + `<button class="chip clear" type="button" id="chip-reset">Reset all</button>`
    : `<span class="fine">No filters: all ${F.int(ctx.validRows.length)} in-scope sales.</span>`;
  $$(".chip[data-i]").forEach((b) => (b.onclick = () => { for (const k of chips[+b.dataset.i].keys) state.f[k] = A.DEFAULT_FILTERS[k]; pushNext = true; onFilters(true); }));
  const cr = $("#chip-reset"); if (cr) cr.onclick = () => { state.f = { ...A.DEFAULT_FILTERS }; pushNext = true; onFilters(true); };
  $("#filter-count").textContent = chips.length ? chips.length : "";
  $("#fab-count").textContent = chips.length ? chips.length : "";
  const an = $("#apply-n"); if (an) an.textContent = F.int(s.n);
  const prevK = new Map($$("#kpis .kpi").map((e) => [e.dataset.k, e.querySelector("dd").textContent]));
  const k = (label, value, sub) => `<div class="kpi${prevK.size && prevK.get(label) !== value ? " changed" : ""}" data-k="${label}"><dt>${label}</dt><dd>${value}</dd><dd class="kpi-sub">${sub}</dd></div>`;
  $("#kpis").innerHTML = s.n ? `<dl class="kpi-grid">
    ${k("Median sale price", F.usd(s.medianPrice), `${plural(s.n, "sale")}`)}
    ${k("Sales", F.int(s.n), `of ${F.int(ctx.validRows.length)} in scope`)}
    ${k("Median days on market", F.daysN(s.medianDom), `${F.int(s.nDom)} with both dates`)}
    ${k("Median distance", F.mi(s.medianMiles), "straight-line to campus")}
    ${k("Median living area", F.sqft(s.medianArea), `${F.int(s.nArea)} with area`)}
    ${k("Median price per sq ft", F.usd(s.medianPpsf), `${F.int(s.nPpsf)} with 300–20,000 sq ft`)}
  </dl>` : `<div class="empty-state"><p><strong>No sales match these filters.</strong> Remove a filter chip above or reset all filters.</p></div>`;
  renderMapState();
  const byCity = A.groupSummary(exResult.rows, (r) => r.cityKey, ctx.cities).filter((d) => d.n > 0).sort((a, b) => b.medianPrice - a.medianPrice);
  if (byCity.length) {
    draw("ex-chart-city", () => C.hbar($("#ex-chart-city"), { title: "Median sale price by town, filtered", xLabel: "Median sale price (US dollars)", format: F.usd, tickFormat: F.usdShort, rowH: 24, countLabel: "Sales", clickable: true,
      items: byCity.map((d) => ({ key: d.key, label: d.key, value: d.medianPrice, valueLabel: F.usd(d.medianPrice), count: d.n, hi: d.key === state.f.city, sel: d.key === state.f.city, tip: `${d.key}: median ${F.usd(d.medianPrice)} from ${plural(d.n, "sale")}. Select to filter.` })) }));
    const prices = exResult.rows.map((r) => r.price).sort((a, b) => a - b);
    const cap = Math.max(100000, Math.ceil(prices[Math.floor(prices.length * 0.98)] / 100000) * 100000);
    const bw = cap <= 600000 ? 25000 : cap <= 1500000 ? 50000 : 100000;
    draw("ex-chart-dist", () => C.histogram($("#ex-chart-dist"), { title: "Distribution of sale prices, filtered", values: prices.map((p) => Math.min(p, cap - 1)), median: s.medianPrice, binWidth: bw, domain: [0, cap],
      xLabel: `Sale price (last bar: ${F.usdShort(cap)}+)`, tickFormat: F.usdShort, medianLabel: `Median ${F.usd(s.medianPrice)}`,
      tipFormat: (b) => `${F.usd(b.x0)}–${F.usd(b.x1 - 1)}${b.x1 >= cap ? " and above" : ""}: ${plural(b.n, "sale")}` }));
  } else { for (const id of ["ex-chart-city", "ex-chart-dist"]) { $("#" + id).innerHTML = `<p class="empty">No sales to chart.</p>`; charts.delete(id); } }
  for (const g of $$("#ex-chart-city [data-key]")) {
    g.addEventListener("click", () => selectCity(g.dataset.key));
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectCity(g.dataset.key); } });
  }
  renderTable();
}

// ---------- results table ----------
const TABLE_COLS = [
  { key: "city", label: "Town", get: (r) => r.cityKey, type: "text" },
  { key: "uni", label: "Campus area", get: (r) => short(r.uni), type: "text" },
  { key: "price", label: "Sale price", get: (r) => r.price, fmt: F.usd, type: "num" },
  { key: "date", label: "Sale date", get: (r) => r.saleDate, type: "text" },
  { key: "beds", label: "Beds", get: (r) => r.beds, fmt: (v) => v ?? "—", type: "num" },
  { key: "area", label: "Living area", get: (r) => r.area, fmt: (v) => (v == null ? "—" : F.int(v)), type: "num" },
  { key: "built", label: "Built", get: (r) => r.yearBuilt, fmt: (v) => v ?? "—", type: "num" },
  { key: "miles", label: "Miles", get: (r) => r.miles, fmt: (v) => (v == null ? "—" : v.toFixed(1)), type: "num" },
  { key: "dom", label: "Days on market", get: (r) => r.dom, fmt: (v) => v ?? "—", type: "num" },
];
const PAGE = 25;
const SORT_ICON = {
  none: `<svg class="sort-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9l4-4 4 4M8 15l4 4 4-4"/></svg>`,
  asc: `<svg class="sort-i on" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 14l4-4 4 4"/></svg>`,
  desc: `<svg class="sort-i on" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4 4 4-4"/></svg>`,
};
function sortedRows() {
  const col = TABLE_COLS.find((c) => c.key === state.sort.key), dir = state.sort.dir;
  return [...exResult.rows].sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    if (x == null && y == null) return a.id < b.id ? -1 : 1;
    if (x == null) return 1; if (y == null) return -1; // missing always last
    const c = col.type === "num" ? x - y : String(x).localeCompare(String(y));
    return c * dir || (a.id < b.id ? -1 : 1);
  });
}
function renderTable() {
  const rows = sortedRows(), pages = Math.max(1, Math.ceil(rows.length / PAGE));
  state.page = Math.min(state.page, pages - 1);
  const slice = rows.slice(state.page * PAGE, state.page * PAGE + PAGE);
  $("#sort-select").innerHTML = TABLE_COLS.flatMap((c) => [[`${c.key}_desc`, `${c.label}, ${c.type === "num" ? "high to low" : "Z to A"}`], [`${c.key}_asc`, `${c.label}, ${c.type === "num" ? "low to high" : "A to Z"}`]])
    .map(([v, l]) => opt(v, l, `${state.sort.key}_${state.sort.dir > 0 ? "asc" : "desc"}`)).join("");
  if (!rows.length) { $("#results").innerHTML = `<p class="empty">No sales match these filters.</p>`; $("#pager").innerHTML = ""; return; }
  const th = TABLE_COLS.map((c) => {
    const on = state.sort.key === c.key, dirName = on ? (state.sort.dir > 0 ? "ascending" : "descending") : "none";
    return `<th scope="col" aria-sort="${dirName}"${c.type === "num" ? ' class="num"' : ""}><button type="button" data-sort="${c.key}">${c.label}${on ? SORT_ICON[state.sort.dir > 0 ? "asc" : "desc"] : SORT_ICON.none}</button></th>`;
  }).join("");
  const body = slice.map((r) => `<tr>${TABLE_COLS.map((c) => { const v = c.get(r); return `<td data-label="${c.label}"${c.type === "num" ? ' class="num"' : ""}>${esc(c.fmt ? c.fmt(v) : v ?? "—")}</td>`; }).join("")}</tr>`).join("");
  $("#results").innerHTML = `<table class="results-table"><caption class="sr-only">Filtered sales, sorted by ${esc(TABLE_COLS.find((c) => c.key === state.sort.key).label)}</caption><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
  $$("[data-sort]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.sort;
    if (state.sort.key === k) state.sort.dir *= -1; else state.sort = { key: k, dir: TABLE_COLS.find((c) => c.key === k).type === "num" ? -1 : 1 };
    state.page = 0; pushNext = true; renderTable(); syncURL();
    $(`[data-sort="${k}"]`)?.focus();
  }));
  $("#pager").innerHTML = `<p>${F.int(state.page * PAGE + 1)}–${F.int(state.page * PAGE + slice.length)} of ${plural(rows.length, "sale")}</p><div><button class="btn small" type="button" data-p="-1"${state.page === 0 ? " disabled" : ""}>Previous</button><span>Page ${state.page + 1} of ${F.int(pages)}</span><button class="btn small" type="button" data-p="1"${state.page >= pages - 1 ? " disabled" : ""}>Next</button></div>`;
  $$("[data-p]").forEach((b) => (b.onclick = () => { state.page += +b.dataset.p; renderTable(); $("#results").scrollIntoView({ block: "nearest" }); }));
}

// ---------- map ----------
let map = null, mapLayer = null, tiles = null;
const cityPoints = () => ctx.cities.map((c) => {
  const rows = ctx.rawRows.filter((r) => r.cityKey === c);
  return { key: c, lat: A.median(rows.map((r) => r.lat)), lon: A.median(rows.map((r) => r.lon)), n: rows.length,
    nValid: rows.filter((r) => r.valid).length, uni: ctx.cityUni[c][0], medianPrice: A.median(rows.filter((r) => r.valid).map((r) => r.price)) };
});
let POINTS;
function selectCity(key) {
  state.f.city = state.f.city === key ? "" : key;
  if (state.f.city && state.f.uni && !ctx.cityUni[key].includes(state.f.uni)) state.f.uni = "";
  pushNext = true; onFilters(true);
}
// OpenStreetMap's standard tiles need no API key. Dark mode reuses them with a CSS filter.
function tileURL() { return "https://tile.openstreetmap.org/{z}/{x}/{y}.png"; }
function initMap() {
  POINTS = cityPoints();
  $("#map-legend").innerHTML = `<p class="fine">Circle area shows the number of recorded sales. Select a town on the map or in this list to filter; select it again to clear.</p><div class="town-list" role="group" aria-label="Choose a town">${POINTS.map((p) => `<button type="button" class="town" data-town="${esc(p.key)}">${esc(p.key)}</button>`).join("")}</div>`;
  $$("[data-town]").forEach((b) => (b.onclick = () => selectCity(b.dataset.town)));
  if (!window.L) return fallbackMap();
  try {
    map = L.map("map", { scrollWheelZoom: false, zoomSnap: 0.25, attributionControl: true }).setView([38.5, -96], 4);
    tiles = L.tileLayer(tileURL(), { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
    let failed = 0; tiles.on("tileerror", () => { if (++failed > 8 && !tiles._loadedOnce) fallbackMap(); }); tiles.on("tileload", () => (tiles._loadedOnce = true));
    mapLayer = L.layerGroup().addTo(map);
    const Reset = L.Control.extend({ onAdd() { const b = L.DomUtil.create("button", "map-reset"); b.type = "button"; b.textContent = "Reset map"; b.onclick = (e) => { e.stopPropagation(); state.f.city = ""; pushNext = true; onFilters(true); map.setView([38.5, -96], 4); }; return b; } });
    new Reset({ position: "topright" }).addTo(map);
    renderMapState();
  } catch (e) { fallbackMap(); }
}
function updateMapTheme() { if (tiles) tiles.setUrl(tileURL()); }
function renderMapState() {
  if (!POINTS) return;
  $$("[data-town]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.town === state.f.city));
  const counts = new Map(); for (const r of exResult.rows) counts.set(r.cityKey, (counts.get(r.cityKey) || 0) + 1);
  if (map && mapLayer) {
    mapLayer.clearLayers();
    const max = Math.max(...POINTS.map((p) => p.n));
    for (const p of POINTS) {
      const sel = p.key === state.f.city, n = counts.get(p.key) || 0;
      const m = L.circleMarker([p.lat, p.lon], { radius: 5 + 17 * Math.sqrt(p.n / max), className: `town-marker${sel ? " sel" : ""}${n ? "" : " off"}`, weight: sel ? 3 : 1.5 })
        .bindTooltip(`<strong>${esc(p.key)}</strong><br>${F.int(n)} filtered sales of ${F.int(p.n)} recorded<br>Median ${F.usd(p.medianPrice)} (in scope)`, { direction: "top" })
        .on("click", () => selectCity(p.key));
      m.addTo(mapLayer);
    }
    if (state.f.city) { const p = POINTS.find((q) => q.key === state.f.city); map.flyTo([p.lat, p.lon], 10, { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.6 }); }
  } else if (!$("#map-fallback").hidden) drawLocator($("#map-fallback"), counts, true);
}
function fallbackMap() {
  if (map) { map.remove(); map = null; }
  $("#map").hidden = true; const fb = $("#map-fallback"); fb.hidden = false;
  drawLocator(fb, null, true);
}
// Projection shared by the SVG maps: longitude scaled by cos(38°) so distances look right at these
// latitudes, then fitted to the box with padding. Positions are the median coordinates of sales.
function fitProjection(pts, w, h, pad) {
  const k = Math.cos((38 * Math.PI) / 180);
  const xs = pts.map((p) => p.lon * k), ys = pts.map((p) => p.lat);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sc = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
  const ox = (w - sc * (x1 - x0)) / 2, oy = (h - sc * (y1 - y0)) / 2;
  return { x: (lon) => ox + (lon * k - x0) * sc, y: (lat) => h - oy - (lat - y0) * sc, sc, k };
}
function graticule(pr, w, h) {
  let s = "";
  for (let lon = -125; lon <= -65; lon += 5) { const x = pr.x(lon); if (x > 0 && x < w) s += `<line class="grat" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="0" y2="${h}"/>`; }
  for (let lat = 25; lat <= 50; lat += 5) { const y = pr.y(lat); if (y > 0 && y < h) s += `<line class="grat" x1="0" x2="${w}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="grat-label" x="6" y="${(y - 4).toFixed(1)}">${lat}°N</text>`; }
  return s;
}
// Explorer fallback map: one circle per town, used when the tiled map can't load.
function drawLocator(el, counts, interactive) {
  const P = POINTS || cityPoints();
  const w = Math.max(280, el.clientWidth || 600), h = Math.round(w * (w < 500 ? 0.75 : 0.5));
  const pr = fitProjection(P, w, h, 30), max = Math.max(...P.map((p) => p.n));
  let s = `<svg viewBox="0 0 ${w} ${h}" class="locator-svg" role="group" aria-label="Locator map of the 18 towns">` + graticule(pr, w, h);
  for (const p of [...P].sort((a, b) => b.n - a.n)) {
    const sel = state.f.city === p.key, n = counts ? counts.get(p.key) || 0 : p.n;
    const r = 3 + 13 * Math.sqrt(p.n / max);
    s += `<g class="loc${sel ? " sel" : ""}${counts && !n ? " off" : ""}" data-loc="${esc(p.key)}" tabindex="0" role="button" aria-pressed="${sel}" aria-label="${esc(p.key)}, ${F.int(p.n)} recorded sales" data-tip="${esc(`${p.key}: ${F.int(n)} filtered of ${F.int(p.n)} recorded sales, median ${F.usd(p.medianPrice)} in scope`)}"><circle cx="${pr.x(p.lon).toFixed(1)}" cy="${pr.y(p.lat).toFixed(1)}" r="${r.toFixed(1)}"/></g>`;
  }
  el.innerHTML = s + `</svg><p class="fine">Simplified locator map: the street map could not load.</p>`;
  for (const g of $$("[data-loc]", el)) {
    g.addEventListener("click", () => selectCity(g.dataset.loc));
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectCity(g.dataset.loc); } });
  }
}
// Hero atlas. US state boundaries (us-atlas, ISC licence, US Census Bureau data) drawn in an Albers
// equal-area projection, with one station per campus area at the median coordinates of its sales.
// Boundaries load in the background; without them the projected graticule and stations still work.
const US_ATLAS_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";
let usTopo = null, usTopoTried = false;
function loadUSAtlas() {
  if (usTopoTried) return; usTopoTried = true;
  fetch(US_ATLAS_URL).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((t) => { usTopo = t; if (charts.has("hero-map")) charts.get("hero-map")(); }).catch(() => {});
}
let campusStats = null;
function getCampusStats() {
  if (campusStats) return campusStats;
  const P = POINTS || (POINTS = cityPoints());
  campusStats = ctx.unis.map((u) => {
    const rows = ctx.rawRows.filter((r) => r.uni === u), v = rows.filter((r) => r.valid), sm = A.summarize(v);
    const q4 = fixed.q4.items.find((d) => d.key === u);
    return { key: u, ...sm, nScope: sm.n, lat: A.median(rows.map((r) => r.lat)), lon: A.median(rows.map((r) => r.lon)), n: rows.length,
      change: q4?.change, towns: P.filter((p) => ctx.cityUni[p.key].includes(u)) };
  });
  return campusStats;
}
function drawHeroAtlas(el) {
  const camp = getCampusStats();
  const w = Math.max(300, el.clientWidth || 640), narrow = w < 560;
  const h = Math.round(w * (narrow ? 0.78 : 0.62)), col = narrow ? 104 : 140, pad = narrow ? 8 : 16;
  const { project } = G.fitAlbers(w - col, h, pad);
  const max = Math.max(...camp.map((c) => c.n));
  const rad = (c) => (narrow ? 3.5 : 5) + (narrow ? 8 : 12) * Math.sqrt(c.n / max);
  let s = `<svg viewBox="0 0 ${w} ${h}" class="atlas-svg" role="group" aria-label="Map of the United States with the 11 campus areas">`;
  // Graticule: projected parallels and meridians, every 5 degrees.
  let g = "";
  for (let lat = 25; lat <= 50; lat += 5) g += G.pathData([Array.from({ length: 61 }, (_, i) => [-130 + i, lat])], project, 1).replace(/Z/g, "");
  for (let lon = -125; lon <= -65; lon += 5) g += G.pathData([Array.from({ length: 31 }, (_, i) => [lon, 22 + i])], project, 1).replace(/Z/g, "");
  s += `<path class="grat-line" d="${g}"/>`;
  if (usTopo) {
    const arcs = G.decodeArcs(usTopo), geoms = usTopo.objects.states.geometries.filter((st) => G.isLower48(st.id));
    const states = geoms.map((st) => G.pathData(G.rings(st, arcs), project, narrow ? 1.2 : 0.8)).join("");
    s += `<path class="land" d="${states}"/>`;
  }
  for (const c of camp) { const [cx, cy] = project(c.lon, c.lat); s += `<g class="contour" aria-hidden="true">${[1.8, 2.6].map((m) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(rad(c) * m).toFixed(1)}"/>`).join("")}</g>`; }
  // Labels in a column on the right, ordered by latitude, joined to stations by leader lines.
  const gap = narrow ? 17 : 21, lx = w - col + (narrow ? 10 : 16);
  const lab = camp.filter((c) => c.lon > -100).map((c) => ({ c, y: project(c.lon, c.lat)[1] })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < lab.length; i++) lab[i].y = Math.max(lab[i].y, lab[i - 1].y + gap);
  const over = lab.at(-1).y - (h - 10); if (over > 0) for (const l of lab) l.y -= over;
  for (let i = lab.length - 2; i >= 0; i--) lab[i].y = Math.min(lab[i].y, lab[i + 1].y - gap);
  const ly = new Map(lab.map((l) => [l.c.key, l.y]));
  camp.forEach((c, i) => {
    const [cx, cy] = project(c.lon, c.lat), r = rad(c), y = ly.get(c.key);
    const label = y != null
      ? `<path class="leader" d="M${(cx + r).toFixed(1)},${cy.toFixed(1)} L${(lx - 14).toFixed(1)},${y.toFixed(1)} H${(lx - 4).toFixed(1)}"/><text class="station-label" x="${lx}" y="${(y + 4).toFixed(1)}">${esc(short(c.key))}</text>`
      : `<text class="station-label" x="${(cx + r + 6).toFixed(1)}" y="${(cy + 4).toFixed(1)}">${esc(short(c.key))}</text>`;
    s += `<g class="station" data-campus="${esc(c.key)}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="${esc(c.key)}: ${F.int(c.n)} recorded sales. Show details" style="--i:${i}">
      ${label}
      <circle class="station-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}"/>
      ${c.towns.map((t) => { const [tx, ty] = project(t.lon, t.lat); return `<circle class="town-pt" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${narrow ? 1.4 : 1.8}"/>`; }).join("")}</g>`;
  });
  el.innerHTML = s + `</svg><div class="atlas-card" id="atlas-card" role="dialog" aria-live="polite" hidden></div>`;
  if (!usTopo) loadUSAtlas();
  const card = $("#atlas-card", el);
  let pinned = null;
  const show = (g, pin) => {
    const c = camp.find((x) => x.key === g.dataset.campus);
    const st = el.querySelector(`[data-campus="${CSS.escape(c.key)}"] .station-ring`).getBoundingClientRect(), box = el.getBoundingClientRect();
    card.innerHTML = `<p class="ac-name">${esc(c.key)}</p><p class="ac-towns">${esc(list(c.towns.map((t) => t.key)))}</p>
      <dl class="ac-grid"><div><dt>Median price</dt><dd>${F.usd(c.medianPrice)}</dd></div><div><dt>2024→25</dt><dd class="${c.change >= 0 ? "pos" : "neg"}">${F.signedPct(c.change)}</dd></div>
      <div><dt>Days on market</dt><dd>${F.daysN(c.medianDom)}</dd></div><div><dt>Miles to campus</dt><dd>${F.mi(c.medianMiles)}</dd></div>
      <div><dt>Tax burden</dt><dd>${F.pct(c.taxBurden, 2)}</dd></div><div><dt>Recorded sales</dt><dd>${F.int(c.n)}</dd></div></dl>
      <p class="fine">Medians of in-scope sales.</p>
      <button class="btn small primary" type="button" data-go>Explore ${esc(short(c.key))} sales</button>${pin ? `<button class="icon-btn ac-close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : ""}`;
    card.hidden = false;
    const cw = card.offsetWidth, chh = card.offsetHeight;
    let left = st.left - box.left + st.width / 2 - cw / 2, top = st.top - box.top - chh - 10;
    if (top < 0) top = st.bottom - box.top + 10;
    left = Math.max(0, Math.min(left, box.width - cw));
    card.style.left = `${left}px`; card.style.top = `${top}px`;
    card.querySelector("[data-go]").onclick = () => { state.f = { ...A.DEFAULT_FILTERS, uni: c.key }; pushNext = true; onFilters(true); card.hidden = true; pinned = null; $("#explorer").scrollIntoView(); };
    const cl = card.querySelector(".ac-close"); if (cl) cl.onclick = () => { card.hidden = true; pinned = null; g.focus(); };
    $$(".station", el).forEach((x) => x.classList.toggle("on", x === g));
  };
  const hide = () => { if (!pinned) { card.hidden = true; $$(".station", el).forEach((x) => x.classList.remove("on")); } };
  for (const g of $$("[data-campus]", el)) {
    g.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !pinned) show(g, false); });
    g.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") setTimeout(() => { if (!card.matches(":hover")) hide(); }, 120); });
    g.addEventListener("click", () => { pinned = g; show(g, true); card.querySelector("[data-go]").focus({ preventScroll: true }); });
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pinned = g; show(g, true); card.querySelector("[data-go]").focus(); } });
  }
  card.addEventListener("pointerleave", () => setTimeout(hide, 120));
  el.addEventListener("keydown", (e) => { if (e.key === "Escape" && !card.hidden) { const g = pinned; pinned = null; hide(); g?.focus(); } });
  document.addEventListener("click", (e) => { if (pinned && !el.contains(e.target)) { pinned = null; hide(); } });
}

// ---------- compare ----------
const CMP_METRICS = [
  { k: "medianPrice", label: "Median sale price", fmt: F.usd, n: "n", def: "Median of in-scope sale prices" },
  { k: "n", label: "Number of sales", fmt: F.int, def: "In-scope recorded sales" },
  { k: "medianDom", label: "Median days on market", fmt: F.daysN, n: "nDom", def: "Contract date − list date, sales with both dates" },
  { k: "medianMiles", label: "Median distance to campus", fmt: F.mi, n: "nMiles", def: "Straight-line miles to the campus landmark" },
  { k: "medianArea", label: "Median living area", fmt: F.sqft, n: "nArea", def: "Sales with a living area above 0" },
  { k: "medianPpsf", label: "Median price per sq ft", fmt: F.usd, n: "nPpsf", def: "Living area 300–20,000 sq ft" },
  { k: "taxBurden", label: "Property tax burden", fmt: (v) => F.pct(v, 2), n: "nTax", def: "Σ tax ÷ Σ price, Q6 rule" },
];
function renderCompare() {
  const c = state.cmp, pool = c.cm === "uni" ? ctx.unis : ctx.cities;
  const keyFn = c.cm === "uni" ? (r) => r.uni : (r) => r.cityKey;
  const sa = A.summarize(ctx.validRows.filter((r) => keyFn(r) === c.ca)), sb = A.summarize(ctx.validRows.filter((r) => keyFn(r) === c.cb));
  const all = A.summarize(ctx.validRows);
  const name = (k) => (c.cm === "uni" ? short(k) : k);
  $("#compare-body").innerHTML = `
    <div class="cmp-controls">
      <div class="seg-row" role="radiogroup" aria-label="Compare by"><label><input type="radio" name="cm" value="uni"${c.cm === "uni" ? " checked" : ""}><span>Campus areas</span></label><label><input type="radio" name="cm" value="city"${c.cm === "city" ? " checked" : ""}><span>Towns</span></label></div>
      <label>First<select id="cmp-a">${pool.map((k) => opt(k, k, c.ca)).join("")}</select></label>
      <label>Second<select id="cmp-b">${pool.map((k) => opt(k, k, c.cb)).join("")}</select></label>
      <button class="btn small" type="button" id="cmp-dl">Download comparison (CSV)</button>
    </div>
    <div class="cmp-grid" role="table" aria-label="Comparison of ${esc(name(c.ca))} and ${esc(name(c.cb))}">
      <div class="cmp-row cmp-headrow" role="row"><span role="columnheader">Measure</span><span role="columnheader" class="a">${esc(name(c.ca))}</span><span role="columnheader" class="b">${esc(name(c.cb))}</span><span role="columnheader">Difference</span></div>
      ${CMP_METRICS.map((m) => {
        const a = sa[m.k], b = sb[m.k], d = a != null && b != null ? a - b : null, rel = A.pct(a, b);
        const max = Math.max(a ?? 0, b ?? 0, all[m.k] ?? 0) || 1;
        const diffTxt = d == null ? "—" : m.k === "taxBurden" ? `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toFixed(2)} pts` : `${d > 0 ? "+" : d < 0 ? "−" : ""}${m.fmt(Math.abs(d)).replace(/^\$-/, "$")}${rel != null && m.k !== "n" ? ` (${F.signedPct(rel)})` : rel != null ? ` (${F.signedPct(rel)})` : ""}`;
        const bar = (v, cls) => `<span class="cmp-bar ${cls}"><i style="width:${v == null ? 0 : (100 * v) / max}%"></i><b style="left:${(100 * (all[m.k] ?? 0)) / max}%" title="All in-scope sales: ${m.fmt(all[m.k])}"></b></span>`;
        return `<div class="cmp-row" role="row"><span role="rowheader"><strong>${m.label}</strong><small>${m.def}</small></span>
          <span role="cell" class="a"><em>${m.fmt(a)}</em>${bar(a, "a")}${m.n ? `<small>${plural(sa[m.n], "sale")}</small>` : ""}</span>
          <span role="cell" class="b"><em>${m.fmt(b)}</em>${bar(b, "b")}${m.n ? `<small>${plural(sb[m.n], "sale")}</small>` : ""}</span>
          <span role="cell" class="diff">${diffTxt}<small>first minus second</small></span></div>`;
      }).join("")}
    </div>
    <p class="fine">The thin mark on each bar is the value for all ${F.int(ctx.validRows.length)} in-scope sales (${F.usd(all.medianPrice)} median). No overall winner is declared: which market is better depends on what you need.</p>`;
  $$("input[name=cm]").forEach((r) => (r.onchange = () => { c.cm = r.value; const p = c.cm === "uni" ? ctx.unis : ctx.cities; c.ca = c.cm === "uni" ? CMP_DEFAULTS.ca : "Champaign, IL"; c.cb = c.cm === "uni" ? CMP_DEFAULTS.cb : "Ann Arbor, MI"; if (!p.includes(c.ca)) c.ca = p[0]; pushNext = true; renderCompare(); syncURL(); }));
  $("#cmp-a").onchange = (e) => { c.ca = e.target.value; pushNext = true; renderCompare(); syncURL(); };
  $("#cmp-b").onchange = (e) => { c.cb = e.target.value; pushNext = true; renderCompare(); syncURL(); };
  $("#cmp-dl").onclick = () => download(`campusatlas-compare-${slug(c.ca)}-vs-${slug(c.cb)}.csv`, [["Measure", "Definition", c.ca, `${c.ca} sales used`, c.cb, `${c.cb} sales used`],
    ...CMP_METRICS.map((m) => [m.label, m.def, sa[m.k] ?? "", m.n ? sa[m.n] : sa.n, sb[m.k] ?? "", m.n ? sb[m.n] : sb.n])]);
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// ---------- decision studio ----------
function renderStudioShell() {
  const S = state.studio;
  $("#studio-body").innerHTML = `
  <article class="tool" id="unlock">
    <div class="tool-text">
      <p class="tool-q">How much more choice would a bigger budget have bought?</p>
      <h3>Budget unlock curve</h3>
      <p>The curve climbs one step for every past sale that met your needs, at its actual price. Point at or tap the chart to read any budget.</p>
      <div class="controls">
        <label>Campus area<select id="s-uni"><option value="">All campus areas</option>${ctx.unis.map((u) => opt(u, short(u), S.su)).join("")}</select></label>
        <label>Maximum budget ($)<input id="s-budget" type="number" inputmode="numeric" min="0" step="5000" value="${esc(S.sb)}"></label>
        <label>Minimum bedrooms<input id="s-beds" type="number" inputmode="numeric" min="0" step="1" value="${esc(S.sm)}"></label>
        <label>Maximum miles to campus<input id="s-miles" type="number" inputmode="decimal" min="0" step="0.5" value="${esc(S.sd)}" placeholder="Any"></label>
      </div>
      <div id="unlock-answer" class="answer" aria-live="polite"></div>
    </div>
    <figure class="tool-fig"><figcaption class="fig-title">Matching historical sales at or below each budget</figcaption><div id="unlock-chart" class="chart-box"></div><p class="fine" id="unlock-note"></p>
      <figcaption class="fig-title sub">What each extra $50,000 above your budget would have added</figcaption><div id="unlock-steps" class="chart-box"></div></figure>
  </article>
  <article class="tool" id="match">
    <div class="tool-text"><p class="tool-q">Where do my requirements fit the market best?</p><h3>Housing decision lab</h3><p>The same requirements, applied to every campus area. Match rate = matching sales ÷ all in-scope sales in that area.</p><button class="btn small" type="button" id="match-dl">Download (CSV)</button></div>
    <div id="match-table" class="table-scroll"></div>
  </article>
  <article class="tool" id="frontier">
    <div class="tool-text"><p class="tool-q">Which towns are not beaten on both things I care about?</p><h3>Market trade-off frontier</h3>
      <p>Each bubble is a town, sized by its number of sales. Highlighted towns are <em>efficient</em>: no other town is at least as good on both measures and better on one. Several can be efficient at once, because each offers a different trade.</p>
      <div class="controls"><label>Horizontal measure<select id="fx">${FRONT_METRICS.map((m) => opt(m.k, m.label, "medianPrice")).join("")}</select></label><label>Vertical measure<select id="fy">${FRONT_METRICS.map((m) => opt(m.k, m.label, "medianMiles")).join("")}</select></label></div>
      <div id="frontier-answer" class="answer" aria-live="polite"></div>
    </div>
    <figure class="tool-fig"><figcaption class="fig-title" id="frontier-title"></figcaption><div id="frontier-chart" class="chart-box"></div></figure>
  </article>`;
  const later = debounce(() => { renderStudio(); syncURL(); });
  const bind = (sel, key) => $(sel).addEventListener(sel === "#s-uni" ? "change" : "input", (e) => { state.studio[key] = e.target.value; if (sel === "#s-uni") { renderStudio(); syncURL(); } else later(); });
  bind("#s-uni", "su"); bind("#s-budget", "sb"); bind("#s-beds", "sm"); bind("#s-miles", "sd");
  $("#fx").onchange = renderFrontier; $("#fy").onchange = renderFrontier;
}
const FRONT_METRICS = [
  { k: "medianPrice", label: "Median sale price", short: "Median sale price (US dollars)", fmt: F.usdShort, full: F.usd, why: "lower costs a buyer less" },
  { k: "medianMiles", label: "Median miles to campus", short: "Median miles to campus", fmt: (v) => v.toFixed(1), full: F.mi, why: "lower is closer to campus" },
  { k: "medianDom", label: "Median days on market", short: "Median days on market", fmt: (v) => v, full: F.days, why: "lower means homes sell faster, which suits a seller; a buyer may prefer more time" },
  { k: "taxBurden", label: "Property tax burden", short: "Property tax burden (%)", fmt: (v) => `${v.toFixed(1)}%`, full: (v) => F.pct(v, 2), why: "lower costs less each year" },
];
function renderStudio() {
  const S = state.studio;
  const curve = A.unlockCurve(ctx, S.su, S.sm, S.sd);
  const budget = S.sb === "" ? null : Number(S.sb);
  const at = budget == null ? curve.total : A.countAtOrBelow(curve.prices, budget);
  const next = budget == null ? null : A.nextThreshold(curve.prices, budget);
  const plus50 = budget == null ? 0 : A.countAtOrBelow(curve.prices, budget + 50000) - at;
  const where = S.su ? `near ${short(S.su)}` : "across all campus areas";
  $("#unlock-answer").innerHTML = curve.total
    ? `<p><strong>${F.int(at)} of ${F.int(curve.total)}</strong> past sales ${where} with ${S.sm || 0}+ bedrooms${S.sd ? ` within ${S.sd} miles` : ""} sold at or below ${budget == null ? "any price" : F.usd(budget)}.${next != null ? ` The next one up sold for ${F.usd(next)}. Another $50,000 of budget would have covered ${plural(plus50, "more sale")}.` : budget != null ? " That is every matching sale." : ""}</p><p class="fine">Historical recorded sales, not homes available today.</p>`
    : `<p class="empty">No past sale matches these requirements. Lower the bedrooms or raise the distance.</p>`;
  if (curve.total) {
    // Show the budget range that matters: up to 2.5× the budget or the 97th-percentile price, whichever is
    // larger. Sales above the axis are counted in the note, never dropped from the totals.
    const p97 = curve.prices[Math.floor((curve.prices.length - 1) * 0.97)];
    const xmax = C.niceTicks(0, Math.min(curve.prices.at(-1), Math.max(p97, (budget || 0) * 2.5)), innerWidth < 480 ? 3 : 6).at(-1);
    const beyond = curve.total - A.countAtOrBelow(curve.prices, xmax);
    $("#unlock-note").textContent = beyond ? `The axis stops at ${F.usd(xmax)}; ${plural(beyond, "matching sale")} sold above it.` : "";
    draw("unlock-chart", () => C.stepCurve($("#unlock-chart"), { title: "Budget unlock curve", prices: curve.prices, budget, atBudget: at, format: F.usdShort, xLabel: "Maximum budget (US dollars)", yLabel: "Matching sales", xmax: Math.max(xmax, budget || 0) - 1e-6 }));
    const base = budget ?? 0, steps = Array.from({ length: 6 }, (_, i) => {
      const lo = base + i * 50000, hi = lo + 50000, n = A.countAtOrBelow(curve.prices, hi) - A.countAtOrBelow(curve.prices, lo);
      return { label: `+${(i + 1) * 50}K`, value: n, tip: `${F.usd(lo + 1)}–${F.usd(hi)}: ${plural(n, "more sale")}` };
    });
    draw("unlock-steps", () => C.miniBars($("#unlock-steps"), { title: "Sales added by each extra $50,000", caption: "Sales added per extra $50K", items: steps }));
  } else { for (const id of ["unlock-chart", "unlock-steps"]) { $("#" + id).innerHTML = ""; charts.delete(id); } }
  const lab = A.decisionLab(ctx, { budget: S.sb, minBeds: S.sm, maxMiles: S.sd }, "uni");
  const maxRate = Math.max(...lab.map((d) => d.rate || 0), 1);
  $("#match-table").innerHTML = `<table class="mini match"><thead><tr><th scope="col">Campus area</th><th scope="col">Historical match rate</th><th scope="col">Matches / eligible</th><th scope="col">Median price</th><th scope="col">Median miles</th><th scope="col">Median days on market</th></tr></thead><tbody>${lab.map((d) => `<tr${d.key === S.su ? ' class="sel"' : ""}><th scope="row">${esc(short(d.key))}</th><td><span class="rate"><i style="width:${(100 * (d.rate || 0)) / maxRate}%"></i></span>${F.pct(d.rate)}</td><td>${F.int(d.matches)} / ${F.int(d.eligible)}</td><td>${F.usd(d.medianPrice)}</td><td>${F.mi(d.medianMiles)}</td><td>${F.daysN(d.medianDom)}</td></tr>`).join("")}</tbody></table>
  <p class="fine">Read a row as "your requirements matched X of Y historical in-scope sales in this area". It is not current availability or a chance of buying.</p>`;
  $("#match-dl").onclick = () => download("campusatlas-decision-lab.csv", [["Campus area", "Matching sales", "Eligible in-scope sales", "Match rate %", "Median price", "Median miles", "Median days on market", "Budget", "Min beds", "Max miles"],
    ...lab.map((d) => [d.key, d.matches, d.eligible, d.rate?.toFixed(1), d.medianPrice ?? "", d.medianMiles ?? "", d.medianDom ?? "", S.sb, S.sm, S.sd])]);
  renderFrontier();
}
function renderFrontier() {
  const fx = $("#fx").value, fy = $("#fy").value;
  const mx = FRONT_METRICS.find((m) => m.k === fx), my = FRONT_METRICS.find((m) => m.k === fy);
  const pts = A.groupSummary(ctx.validRows, (r) => r.cityKey, ctx.cities).map((d) => ({ ...d }));
  const res = A.pareto(pts, fx, fy, "min", "min");
  const eff = res.filter((p) => p.efficient);
  $("#frontier-title").textContent = `${mx.short} vs ${my.short} by town, in-scope sales`;
  $("#frontier-answer").innerHTML = fx === fy ? `<p class="empty">Choose two different measures.</p>` : `<p><strong>${eff.length} efficient town${eff.length === 1 ? "" : "s"}:</strong> ${esc(list(eff.sort((a, b) => a[fx] - b[fx]).map((p) => p.key)))}. Every other town is beaten on both measures by at least one of these.</p><p class="fine">Lower is treated as better on both axes: for ${mx.label.toLowerCase()}, ${mx.why}; for ${my.label.toLowerCase()}, ${my.why}.</p>`;
  if (fx !== fy) draw("frontier-chart", () => C.scatter($("#frontier-chart"), { title: $("#frontier-title").textContent, xLabel: mx.short, yLabel: my.short, xFormat: mx.fmt, yFormat: my.fmt,
    points: res.map((p) => ({ label: p.key, short: p.key.replace(/, ..$/, ""), x: p[fx], y: p[fy], size: p.n, hi: p.efficient, tip: `${p.key}: ${mx.full(p[fx])}, ${my.full(p[fy])}, ${plural(p.n, "sale")}${p.efficient ? " (efficient)" : `; beaten by ${p.dominatedBy.slice(0, 3).join(", ")}`}` })) }));
}

// ---------- insights ----------
function renderInsights() {
  const r3 = fixed.q3, r2 = fixed.q2;
  const out = ctx.rawRows.filter((r) => !r.valid);
  const below = out.filter((r) => r.price < A.PRICE_MIN), above = out.filter((r) => r.price > A.PRICE_MAX);
  const zero = out.filter((r) => r.price === 0).length;
  const affected = ctx.cities.map((c) => {
    const all = ctx.rawRows.filter((r) => r.cityKey === c), v = all.filter((r) => r.valid);
    const q3i = r3.items.find((d) => d.key === c);
    return { key: c, out: all.length - v.length, meanAll: A.mean(all.map((r) => r.price)), meanV: A.mean(v.map((r) => r.price)),
      medAll: A.median(all.map((r) => r.price)), medV: A.median(v.map((r) => r.price)), rankAll: q3i.rankAll, rankV: q3i.rankValid };
  }).filter((d) => d.out > 0).sort((a, b) => (b.meanAll - b.meanV) - (a.meanAll - a.meanV));
  const ath = affected.find((d) => d.key === "Athens, GA") || affected[0];
  const medMove = Math.max(...affected.map((d) => Math.abs(d.medAll - d.medV)));
  const dg = r2.diagnosis;
  const p1 = `<p>I chose problem 3 from the description sheet: some sale prices are impossible or extreme. Of ${F.int(ctx.rawRows.length)} recorded sales, ${F.int(below.length)} are under $10,000 (${zero} at exactly $0) and ${F.int(above.length)} are over $5,000,000, the largest ${F.usd(Math.max(...above.map((r) => r.price)))}. I handled them with the assignment's inclusive $10,000–$5,000,000 scope, which keeps ${F.int(ctx.validRows.length)} sales, and I kept the excluded rows for the questions that ask for all rows. The scope is a rule, not a verdict: a $0 sale is clearly an error, but some sales above $5M may be real luxury homes.</p>
  <p>The effect is concentrated in means. ${esc(ath.key)}'s mean falls from ${F.usd(ath.meanAll)} to ${F.usd(ath.meanV)} once its ${ath.out} out-of-scope sales are removed, while its median moves only from ${F.usd(ath.medAll)} to ${F.usd(ath.medV)}. Across all ${affected.length} affected cities, no median moves by more than ${F.usd(medMove)}. One ${F.usd(dg.top.price)} record, a "3-bedroom" home of ${F.int(dg.top.area)} sq ft, is enough to lift Athens's mean by ${F.usd(fixed.q2.items.find((d) => d.key === ath.key).mean - dg.meanWithout)} on its own. Rankings shift too: by mean price, ${esc(list(r3.changed.map((d) => `${d.key} ${d.change > 0 ? "rises" : "falls"} ${Math.abs(d.change)}`)))}.</p>
  <p>For a business analyst this matters because a single bad row can reorder a market ranking that someone might act on. A league table of average prices built on all rows would place Athens ${ordinal(ath.rankAll)}, ahead of Madison and State College; on in-scope sales it is ${ordinal(ath.rankV)}. Medians are robust to these rows, so I report medians wherever a question allows, and when a mean is required I say which scope it uses.</p>`;
  $("#insights-body").innerHTML = `
  <article class="insight" id="p1"><h3><span class="plate-no">P1</span> Data quality: extreme sale prices</h3>
    <div class="insight-grid"><div class="prose" id="p1-text">${p1}</div>
    <figure class="fig"><figcaption class="fig-title">Mean and median before and after the price scope, cities with excluded sales</figcaption>
      <p class="tool-q">Data quality lens: what happens to averages if every recorded sale is kept?</p>
      <div class="seg-row lens" role="radiogroup" aria-label="Scope"><label><input type="radio" name="lens" value="all" checked><span>All recorded sales</span></label><label><input type="radio" name="lens" value="valid"><span>In-scope sales</span></label></div>
      <div id="p1-chart" class="chart-box"></div>
      <div class="table-scroll">${smallTable(["City", "Excluded", "Mean, all", "Mean, in-scope", "Median, all", "Median, in-scope", "Mean rank"], affected.map((d) => [d.key, d.out, F.usd(d.meanAll), F.usd(d.meanV), F.usd(d.medAll), F.usd(d.medV), d.rankAll === d.rankV ? `${d.rankAll}` : `${d.rankAll} → ${d.rankV}`]))}</div>
    </figure></div>
    <p class="fine" id="p1-count"></p>
  </article>
  <article class="insight" id="p2"><h3><span class="plate-no">P2</span> Working with a coding agent</h3><div class="prose" id="p2-text">${P2_TEXT}</div><p class="fine" id="p2-count"></p></article>`;
  const drawLens = () => {
    const mode = $("input[name=lens]:checked").value;
    draw("p1-chart", () => C.dumbbell($("#p1-chart"), { title: "Mean vs median by city", xLabel: "Sale price (US dollars)", format: F.usdShort, aLabel: "Mean", bLabel: "Median",
      items: affected.map((d) => { const a = mode === "all" ? d.meanAll : d.meanV, b = mode === "all" ? d.medAll : d.medV; return { label: d.key, a, b, hi: d.key === ath.key, note: F.signedPct(A.pct(a, b)), tip: `${d.key} (${mode === "all" ? "all sales" : "in-scope"}): mean ${F.usd(a)}, median ${F.usd(b)}` }; }) }));
  };
  $$("input[name=lens]").forEach((r) => (r.onchange = drawLens));
  drawLens();
  const wc = (id) => $(id).textContent.trim().split(/\s+/).length;
  $("#p1-count").textContent = `${wc("#p1-text")} words. Every number in this answer is computed live from the data.`;
  $("#p2-count").textContent = `${wc("#p2-text")} words.`;
}
const ordinal = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
// P2 describes what actually happened in this project's agent sessions (see AGENT_LOG.md).
const P2_TEXT = `<p>I built CampusAtlas with Claude as a coding agent instead of a Jupyter notebook. The agent was far faster at the tedious parts: CSV loading, ten question sections, filters, URL sharing and the phone layout, all on one shared calculation engine so every chart and written answer agree.</p>
  <p>Judgment still had to come from me. The rules (an inclusive $10,000–$5,000,000 scope, city plus state, contract minus list date, report every tie) had to be stated precisely before any output could be trusted. To check the agent, I had it write a separate pandas script that recomputes every answer, then compare the two: 1,335 checks, all in agreement. That check surfaced things a quick notebook glance can hide. In Q5, four campus areas tie for the fastest median at 7 days, while pandas' <code>idxmin()</code> would return only one.</p>
  <p>The agent also made mistakes I had to catch. In Part 1 it wrote my page without testing it on the real data, and its city table overflowed the screen; I only saw that on the live site. In Part 2, screenshots and automated layout checks caught overlapping chart labels and text running off phone screens. In a notebook every intermediate table is in front of me, so errors surface sooner; with an agent I have to ask for evidence.</p>
  <p>I prefer to split the work by task. I would explore the data and verify numbers in a notebook, where I can see each step, and use the agent to build and polish the site around those verified results. Reproducibility differs rather than improves: the site recomputes every result from the raw CSV on each visit, and a notebook is just as reproducible when its cells are run in order from a clean start.</p>`;

// ---------- methods ----------
function renderMethods() {
  const c = fixed.counts;
  $("#methods-body").innerHTML = `
  <div class="methods-grid">
  <section><h3>Source</h3><p>College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026. The site reads <code>data/college_town_home_sales.csv</code> (${F.int(c.all)} rows) directly in your browser and computes every number on load. Nothing is hard-coded and the file is never changed.</p>
  <p>These are historical recorded sales from ${esc(c.first)} to ${esc(c.last)}, not current listings.</p></section>
  <section><h3>Price scope</h3><p>Unless a question says otherwise, analysis uses sales with <code>sale_price</code> from $10,000 to $5,000,000, both ends included: ${F.int(c.valid)} in-scope sales. ${F.int(c.below)} sales below $10,000 and ${F.int(c.above)} above $5,000,000 are out of scope. This is a scope rule, not a claim that each excluded price is wrong. <strong>Q2, Q3 (first ranking) and Q9 use all rows</strong>, as they ask.</p></section>
  <section><h3>Places</h3><p><strong>City</strong> means city and state together, for example "Champaign, IL" (${c.cities} values). <strong>Campus area</strong> means the <code>university</code> column (${c.unis} values), the nearest campus as recorded in the data, never inferred from city names.</p></section>
  <section><h3>Days on market</h3><p><code>contract_date − list_date</code> in calendar days, from the dates' UTC day numbers, so time zones and daylight saving cannot shift a result. Only sales with both dates count (${F.int(c.domRows)} of ${F.int(c.all)}). A blank date is unknown, never zero, and <code>sale_date</code> is never used instead. No interval in the data is negative, and no cap is applied.</p></section>
  <section><h3>Dates</h3><p>Year and month come from <code>sale_date</code>, read from its YYYY-MM-DD text. ${F.int(c.noSale)} rows have no sale date and are left out of Q9 only.</p></section>
  <section><h3>Statistics, rounding and ties</h3><p>Medians unless a question asks for the mean; even-sized groups average the two middle values. Values keep full precision until display: prices in whole dollars, percentages, days and miles to one decimal (tax burden to two). When two or more places tie, all are reported and highlighted. Q3 uses competition ranking: tied means share a rank.</p></section>
  <section><h3>Missing values</h3><p>Never converted to zero. Each measure uses the sales that have the field it needs, and the count is shown next to it. Garage, basement and fireplace are Yes for 1, No for 0, and <strong>Unknown</strong> when blank (basement: ${F.int(c.basementUnknown)} unknown; fireplace: ${F.int(c.fireplaceUnknown)}; garage: ${F.int(c.garageUnknown)}).</p></section>
  <section><h3>Property tax (Q6)</h3><p>Rows count when the price is in scope and <code>0 &lt; tax_annual_amount &lt; 10% × sale_price</code>. Burden = total tax ÷ total price of exactly those rows. The $1,000,000,000 tax bill fails this test and is excluded.</p></section>
  <section><h3>Listings and addresses</h3><p><code>listing_id</code> is the key and is unique on every row. Rows that share a street address (66 rows at 16 addresses, mostly separate condo units in State College) are all kept.</p></section>
  <section><h3>Map</h3><p>Each town is placed at the median latitude and longitude of its recorded sales, and sized by its number of sales. Base map: © OpenStreetMap contributors (standard tiles, no API key; darkened with a filter in dark mode). If the base map cannot load, a simple locator map with the same towns and controls replaces it.</p></section>
  <section><h3>Explorer measures</h3><p>Explorer, Compare and the Decision Studio use in-scope sales. Price per square foot uses homes with 300–20,000 sq ft of living area (${F.int(c.areaZero)} rows have 0 sq ft).</p></section>
  <section><h3>Limitations</h3><p>Values are as reported by one source in March 2026, not verified against county records. Days on market describes listed homes only; unlisted sales lean toward new construction. A change in a median compares the homes that sold in each year, not the same homes revalued. <code>home_type</code> is unreliable and is not used.</p></section>
  <section><h3>Chart types used for Q1–Q10</h3><p>Ranked bar chart (Q1, Q7), dumbbell chart (Q2), slope chart (Q3), diverging bar chart (Q4), lollipop chart (Q5, Q8), dot plot (Q6), column chart (Q9) and histogram (Q10).</p></section>
  <section><h3>Verification</h3><p>An independent pandas script (<code>scripts/verify_analysis.py</code>) recomputes Q1–Q10, including many Q7–Q10 settings, and <code>tests/compare.mjs</code> checks this site's engine against it. See <code>docs/ANALYSIS_VALIDATION.md</code> in the repository.</p></section>
  </div>
  <div class="exports"><h3>Downloads</h3><p>Summaries computed from the current data.</p><button class="btn small" type="button" id="dl-city">Town summary (CSV)</button><button class="btn small" type="button" id="dl-uni">Campus area summary (CSV)</button></div>`;
  const sumRows = (keyFn, keys) => A.groupSummary(ctx.validRows, keyFn, keys).map((d) => [d.key, d.n, Math.round(d.medianPrice), d.medianDom, d.nDom, d.medianMiles, d.medianArea, d.medianPpsf == null ? "" : Math.round(d.medianPpsf), d.taxBurden?.toFixed(3), d.nTax]);
  const head = ["Name", "In-scope sales", "Median price", "Median days on market", "Sales with both dates", "Median miles", "Median living area", "Median $/sq ft", "Tax burden %", "Sales in tax ratio"];
  $("#dl-city").onclick = () => download("campusatlas-town-summary.csv", [head, ...sumRows((r) => r.cityKey, ctx.cities)]);
  $("#dl-uni").onclick = () => download("campusatlas-campus-summary.csv", [head, ...sumRows((r) => r.uni, ctx.unis)]);
}

// ---------- hero ----------
function renderHero() {
  const c = fixed.counts, s = A.summarize(ctx.validRows);
  $("#hero-stats").innerHTML = `
    <div class="hs-lead"><dt>Median sale price, in-scope sales</dt><dd>${F.usd(s.medianPrice)}</dd></div>
    <div><dt>Recorded sales</dt><dd>${F.int(c.all)}</dd></div>
    <div><dt>In scope ($10K–$5M)</dt><dd>${F.int(c.valid)}</dd></div>
    <div><dt>Median days to contract</dt><dd>${F.daysN(s.medianDom)}</dd></div>
    <div><dt>Towns / campus areas</dt><dd>${c.cities} / ${c.unis}</dd></div>`;
  $("#hero-coverage").textContent = `Historical recorded sales that closed between ${longDate(c.first)} and ${longDate(c.last)}. Not current listings.`;
  draw("hero-map", () => drawHeroAtlas($("#hero-map")));
}
const longDate = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// ---------- answers at a glance ----------
function renderGlance() {
  const r = fixed;
  const q7 = A.q7(ctx, state.lab.q7), q8 = A.q8(ctx, state.lab.q8lo, state.lab.q8hi), q9 = A.q9(ctx, state.lab.q9c, state.lab.q9y), q10 = A.q10(ctx, state.lab.q10u, state.lab.q10b, state.lab.q10m);
  const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const g = (q, t) => `<li><a href="#${q.toLowerCase()}"><span class="g-q">${q}</span><span class="g-a">${t}</span></a></li>`;
  const top1 = r.q1.items.find((d) => r.q1.answer.includes(d.key)), lead2 = r.q2.items.find((d) => r.q2.answer.includes(d.key));
  const big4 = r.q4.items.find((d) => r.q4.largest.includes(d.key)), slow5 = r.q5.items.find((d) => r.q5.slowest.includes(d.key)), fast5 = r.q5.items.find((d) => r.q5.fastest.includes(d.key));
  const hi6 = r.q6.items.find((d) => r.q6.highest.includes(d.key)), lo6 = r.q6.items.find((d) => r.q6.lowest.includes(d.key));
  const b7 = q7.items.find((d) => q7.answer.includes(d.key)), b8 = q8.ok ? q8.items.find((d) => q8.answer.includes(d.key)) : null;
  $("#glance").innerHTML = `<h3 class="glance-title">Answers at a glance</h3><ol class="glance-list">
    ${g("Q1", `<b>${esc(list(r.q1.answer))}</b> has the highest median price, ${F.usd(top1.median)}.`)}
    ${g("Q2", `<b>${esc(list(r.q2.answer))}</b>: mean ${F.pct(lead2.gap)} above median, driven by one ${F.usdShort(r.q2.diagnosis.top.price)} record.`)}
    ${g("Q3", `${esc(list(r.q3.changed.map((d) => `${d.key} ${d.change > 0 ? "+" : "−"}${Math.abs(d.change)}`)))} change rank.`)}
    ${g("Q4", `<b>${esc(list(r.q4.largest.map(short)))}</b> rose most, ${F.signedPct(big4.change)}; ${esc(list(r.q4.decrease.map(short)))} fell.`)}
    ${g("Q5", `Slowest <b>${esc(list(r.q5.slowest.map(short)))}</b> (${F.days(slow5.median)}); fastest tie: ${esc(list(r.q5.fastest.map(short)))} (${F.days(fast5.median)}).`)}
    ${g("Q6", `Highest tax burden <b>${esc(list(r.q6.highest.map(short)))}</b> ${F.pct(hi6.burden, 2)}; lowest ${esc(list(r.q6.lowest.map(short)))} ${F.pct(lo6.burden, 2)}.`)}
    ${g("Q7", b7 ? `${q7.beds} beds: <b>${esc(list(q7.answer))}</b> is cheapest, ${F.usd(b7.median)}.` : `${q7.beds} beds: no matching sales.`)}
    ${g("Q8", b8 ? `${F.usdShort(q8.lo)}–${F.usdShort(q8.hi)}: <b>${esc(list(q8.answer))}</b> is fastest, ${F.days(b8.median)}.` : "Set a valid price range.")}
    ${g("Q9", q9.total ? `${esc(q9.city)} ${q9.year}: peak in <b>${q9.peak.map((m) => MN[m - 1]).join(", ")}</b> (${q9.peakVal} sales).` : `${esc(q9.city)} ${q9.year}: no sales.`)}
    ${g("Q10", q10.ok && q10.n ? `${esc(short(q10.uni))}, ≤${F.usdShort(q10.budget)}, ${q10.minBeds}+ beds: <b>${F.mi(q10.median)}</b> median, ${F.int(q10.n)} sales.` : "No matching sales at these settings.")}
  </ol><p class="fine">Q7–Q10 summaries follow the settings in the Research lab below.</p>`;
}

// ---------- boot ----------
async function load() {
  const status = $("#status");
  try {
    const res = await fetch(CSV_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    let text;
    const prog = $("#load-progress");
    if (res.body && "TextDecoderStream" in window) {
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(), parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value); got += value.length;
        if (prog) prog.textContent = `${(got / 1e6).toFixed(1)} MB read`;
      }
      text = parts.join("");
    } else text = await res.text();
    performance.mark("ca-fetched");
    if (prog) prog.textContent = "Calculating…";
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
    const table = A.parseCSV(text); performance.mark("ca-parsed");
    const rows = A.normalize(table); performance.mark("ca-normalized");
    ctx = A.buildContext(rows);
  } catch (e) {
    status.innerHTML = `<p><strong>The sales data didn't load.</strong> (${esc(e.message)}) Check your connection, then try again.</p><button class="btn primary" type="button" id="retry">Try again</button>`;
    $("#retry").onclick = () => { status.innerHTML = `<div class="loader" aria-hidden="true"></div><p>Loading the recorded sales… <span id="load-progress"></span></p>`; load(); };
    return;
  }
  const dates = ctx.rawRows.map((r) => r.saleDate).filter(Boolean).sort();
  fixed = { q1: A.q1(ctx), q2: A.q2(ctx), q3: A.q3(ctx), q4: A.q4(ctx), q5: A.q5(ctx), q6: A.q6(ctx),
    counts: { all: ctx.rawRows.length, valid: ctx.validRows.length, below: ctx.rawRows.filter((r) => r.price < A.PRICE_MIN).length,
      above: ctx.rawRows.filter((r) => r.price > A.PRICE_MAX).length, cities: ctx.cities.length, unis: ctx.unis.length,
      domRows: ctx.rawRows.filter((r) => r.dom != null).length, noSale: ctx.rawRows.filter((r) => r.saleYear == null).length,
      first: dates[0], last: dates.at(-1), areaZero: ctx.rawRows.filter((r) => r.area === 0).length,
      basementUnknown: ctx.rawRows.filter((r) => r.basement === "unknown").length, fireplaceUnknown: ctx.rawRows.filter((r) => r.fireplace === "unknown").length,
      garageUnknown: ctx.rawRows.filter((r) => r.garage === "unknown").length } };
  performance.mark("ca-computed");
  fromURL();
  status.hidden = true; $("#app").hidden = false;
  renderHero(); renderFixed(); renderGlance();
  renderLabShell(); renderQ7(); renderQ8(); renderQ9(); renderQ10();
  performance.mark("ca-first-screen");
  // Sections further down render after the first screen has painted.
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  await nextFrame();
  renderFilters(); renderExplorer(); initMap();
  await nextFrame();
  renderCompare(); renderStudioShell(); renderStudio(); renderInsights(); renderMethods();
  performance.mark("ca-done");
  $("#copy-link").onclick = async () => { syncURL(); try { await navigator.clipboard.writeText(location.href); toast("Link copied. It opens this exact view."); } catch (e) { toast("Copy the address bar to share this view."); } };
  $("#export-rows").onclick = () => download(`campusatlas-sales${chipsFor(state.f).length ? "-filtered" : ""}.csv`, [
    ["listing_id", "town", "campus_area", "sale_price", "sale_date", "beds", "living_area_sqft", "year_built", "miles_to_campus", "days_on_market", "garage", "basement", "fireplace"],
    ...sortedRows().map((r) => [r.id, r.cityKey, r.uni, r.price, r.saleDate, r.beds, r.area, r.yearBuilt, r.miles, r.dom, r.garage, r.basement, r.fireplace]),
    [], ["Filters", chipsFor(state.f).map((c) => c.label).join("; ") || "none"], ["Scope", "In-scope sales, $10,000–$5,000,000 inclusive"]]);
  $("#sort-select").onchange = (e) => { const [k, d] = e.target.value.split("_"); state.sort = { key: k, dir: d === "asc" ? 1 : -1 }; state.page = 0; renderTable(); syncURL(true); };
  $("#open-filters").onclick = openDrawer;
  $("#fab-filters").onclick = openDrawer;
  new IntersectionObserver(([e]) => $("#fab-filters").classList.toggle("show", e.isIntersecting && isDrawer()), { rootMargin: "-40% 0px -20% 0px" }).observe($(".explorer"));
  setupScrollSpy();
  if (!location.hash) setupReveal();
  addEventListener("popstate", () => { fromURL(); syncLabInputs(); renderQ7(); renderQ8(); renderQ9(); renderQ10(); renderGlance(); renderFilters(); renderExplorer(); renderCompare(); renderStudioShell(); renderStudio(); });
  // Direct links (#q7 etc.): scroll once everything has rendered, and again after web fonts load,
  // because the font swap changes the height of everything above the target.
  const toHash = () => { const t = location.hash && document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView({ behavior: "instant" }); };
  if (location.hash) {
    requestAnimationFrame(toHash);
    document.fonts?.ready.then(() => requestAnimationFrame(toHash));
    let moved = false; const stop = () => (moved = true);
    addEventListener("wheel", stop, { once: true, passive: true }); addEventListener("touchstart", stop, { once: true, passive: true });
    setTimeout(() => { if (!moved) toHash(); }, 1200);
  }
  let rw = innerWidth;
  new ResizeObserver(() => { if (Math.abs(innerWidth - rw) < 2) return; rw = innerWidth; for (const fn of charts.values()) fn(); if (map) map.invalidateSize(); }).observe(document.body);
}
// Highlight the current section and question in the navigation as the reader scrolls.
// Subtle entry motion: sections below the fold start slightly lowered and faded (never hidden)
// and settle when they scroll into view. Skipped entirely under prefers-reduced-motion.
function setupReveal() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const els = $$(".plate, .tool, .band-head, .insight, .glance").filter((e) => e.getBoundingClientRect().top > innerHeight);
  const io = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { e.target.classList.remove("pending"); io.unobserve(e.target); } }, { rootMargin: "0px 0px -8% 0px" });
  for (const e of els) { e.classList.add("pending"); io.observe(e); }
  document.body.classList.add("reveal");
}
function setupScrollSpy() {
  const navLinks = new Map($$(".mainnav a, .qindex a, .q-grid a").map((a) => [a, a.getAttribute("href").slice(1)]));
  const seen = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) seen.set(e.target.id, e.isIntersecting);
    const sections = ["research", "lab", "explorer", "compare", "studio", "insights", "methods"];
    const qs = Array.from({ length: 10 }, (_, i) => `q${i + 1}`);
    const curS = sections.filter((id) => seen.get(id)).at(0), curQ = qs.filter((id) => seen.get(id)).at(0);
    for (const [a, id] of navLinks) a.classList.toggle("active", id === curS || id === curQ);
    $("#q-btn-label").textContent = curQ ? `${curQ.toUpperCase()} of 10` : "Q1–Q10";
    // Keep the active chip visible by scrolling only the index sideways. (scrollIntoView on an element
    // inside the sticky header can scroll the whole page, which yanked readers back up on phones.)
    const act = $(".qindex a.active"), qi = $(".qindex");
    if (act && qi.scrollWidth > qi.clientWidth) qi.scrollTo({ left: act.offsetLeft - qi.clientWidth / 2 + act.offsetWidth / 2, behavior: "smooth" });
  }, { rootMargin: matchMedia("(max-width: 760px)").matches ? "-72px 0px -60% 0px" : "-120px 0px -55% 0px" });
  for (const id of [...new Set(navLinks.values())]) { const el = document.getElementById(id); if (el) io.observe(el); }
}
const isDrawer = () => matchMedia("(max-width: 900px)").matches;
let drawerReturn = null;
function openDrawer() {
  const f = $("#filters");
  drawerReturn = document.activeElement;
  f.classList.add("open"); f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true"); f.setAttribute("aria-label", "Filters");
  document.body.classList.add("drawer-open");
  $("#main").inert = false; $(".topbar").inert = true;
  $("select, input", f)?.focus();
}
function closeDrawer() {
  const f = $("#filters");
  f.classList.remove("open"); f.removeAttribute("role"); f.removeAttribute("aria-modal");
  document.body.classList.remove("drawer-open"); $(".topbar").inert = false;
  (drawerReturn && document.contains(drawerReturn) ? drawerReturn : $("#open-filters")).focus();
}
document.addEventListener("keydown", (e) => {
  const f = $("#filters");
  if (!f.classList.contains("open")) return;
  if (e.key === "Escape") closeDrawer();
  if (e.key === "Tab") { // keep focus inside the open drawer
    const items = $$("button, select, input:not([type=radio]), input[type=radio]:checked", f).filter((x) => !x.disabled && x.offsetParent);
    if (!items.length) return;
    if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0].focus(); }
  }
});
document.addEventListener("click", (e) => { if (document.body.classList.contains("drawer-open") && e.target === document.body) closeDrawer(); });

setupTheme(); setupMenu(); setupQSheet(); setupTooltip();
load();
