// CampusAtlas SVG charts. Every chart is drawn from data passed in, sized to its container, and
// coloured only through CSS classes that read the theme tokens, so light and dark modes match.
// Marks carry data-tip text for the shared tooltip (see app.js).

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export { esc };

export function niceTicks(lo, hi, count = 5) {
  if (!(hi > lo)) { hi = lo + 1; }
  const span = hi - lo, step0 = span / count, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const start = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step;
  const out = [];
  for (let v = start; v <= end + step / 2; v += step) out.push(+v.toFixed(10));
  return out;
}
const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);

function frame(el, { height, title, desc }) {
  const w = Math.max(260, Math.round(el.clientWidth || el.parentElement?.clientWidth || 600));
  return { w, h: height, open: `<svg class="chart" viewBox="0 0 ${w} ${height}" width="100%" height="${height}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${desc ? `<desc>${esc(desc)}</desc>` : ""}` };
}
const text = (x, y, s, cls = "", anchor = "start", extra = "") =>
  `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;
const tip = (t) => (t ? ` data-tip="${esc(t)}" tabindex="-1"` : "");

function labelWidth(w, items, max = 210) {
  const longest = Math.max(...items.map((d) => String(d.label).length));
  return Math.min(max, Math.max(70, Math.min(longest * 7.2 + 8, w * 0.38)));
}
function xAxis(x, ticks, y0, y1, fmt, label, w, left) {
  let s = "";
  for (const t of ticks) {
    const px = x(t);
    s += `<line class="grid" x1="${px}" x2="${px}" y1="${y0}" y2="${y1}"/>`;
    s += text(px, y1 + 16, fmt(t), "tick", "middle");
  }
  if (label) s += text(left + (w - left) / 2, y1 + 34, label, "axis-label", "middle");
  return s;
}

// Ranked horizontal bars. items: {label, value|null, valueLabel, hi, sub, tip}
export function hbar(el, o) {
  const items = o.items, rowH = o.rowH || 26, top = 8, bottom = 44;
  const { w, h, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items), right = Math.min(150, w * 0.26);
  const max = Math.max(...items.map((d) => d.value ?? 0), 0) || 1;
  const ticks = niceTicks(0, max, w < 480 ? 3 : 5);
  const x = scale(0, ticks.at(-1), lw, w - right);
  let s = open + xAxis(x, ticks, top, top + items.length * rowH, o.tickFormat || o.format, o.xLabel, w - right, lw);
  items.forEach((d, i) => {
    const y = top + i * rowH, cy = y + rowH / 2;
    s += text(lw - 8, cy + 4, d.label, `cat${d.hi ? " cat-hi" : ""}`, "end");
    if (d.value == null) { s += text(lw + 6, cy + 4, d.empty || "No sales", "note"); return; }
    const bw = Math.max(1.5, x(d.value) - lw);
    s += `<rect class="bar${d.hi ? " hi" : ""}" x="${lw}" y="${y + 4}" width="${bw}" height="${rowH - 8}" rx="2"${tip(d.tip)}/>`;
    s += text(lw + bw + 6, cy + 4, (d.hi ? "★ " : "") + d.valueLabel, `val${d.hi ? " val-hi" : ""}`);
  });
  el.innerHTML = s + "</svg>";
}

// Paired dots (mean vs median). items: {label, a, b, hi, tip, note}
export function dumbbell(el, o) {
  const items = o.items, rowH = 26, top = 30, bottom = 44;
  const { w, h, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items), right = Math.min(70, w * 0.14);
  const all = items.flatMap((d) => [d.a, d.b]);
  const ticks = niceTicks(Math.min(...all) * 0.9, Math.max(...all), w < 480 ? 3 : 5);
  const x = scale(ticks[0], ticks.at(-1), lw, w - right);
  let s = open + xAxis(x, ticks, top, top + items.length * rowH, o.format, o.xLabel, w - right, lw);
  s += `<circle class="dot-b" cx="${lw}" cy="12" r="5"/>` + text(lw + 10, 16, o.bLabel, "legend");
  s += `<circle class="dot-a" cx="${lw + 90}" cy="12" r="5"/>` + text(lw + 100, 16, o.aLabel, "legend");
  items.forEach((d, i) => {
    const cy = top + i * rowH + rowH / 2;
    s += text(lw - 8, cy + 4, d.label, `cat${d.hi ? " cat-hi" : ""}`, "end");
    s += `<line class="stem${d.hi ? " hi" : ""}" x1="${x(d.b)}" x2="${x(d.a)}" y1="${cy}" y2="${cy}"/>`;
    s += `<circle class="dot-b" cx="${x(d.b)}" cy="${cy}" r="5"${tip(d.tip)}/>`;
    s += `<circle class="dot-a${d.hi ? " hi" : ""}" cx="${x(d.a)}" cy="${cy}" r="5.5"${tip(d.tip)}/>`;
    s += text(Math.max(x(d.a), x(d.b)) + 9, cy + 4, d.note, `val${d.hi ? " val-hi" : ""}`);
  });
  el.innerHTML = s + "</svg>";
}

// Slope chart of ranks. items: {key,label, left, right (ranks), leftVal, rightVal, hi, tip}
export function slope(el, o) {
  const items = o.items, n = Math.max(...items.flatMap((d) => [d.left, d.right])), rowH = 24, top = 42, bottom = 16;
  const { w, open } = frame(el, { height: top + n * rowH + bottom, title: o.title, desc: o.desc });
  const narrow = w < 520, pad = narrow ? Math.min(112, w * 0.3) : 170;
  const xL = pad, xR = w - pad, y = (r) => top + (r - 0.5) * rowH;
  let s = open + text(xL, 18, o.leftTitle, "axis-label", "middle") + text(xR, 18, o.rightTitle, "axis-label", "middle");
  const order = [...items].sort((a, b) => (a.hi === b.hi ? 0 : a.hi ? 1 : -1));
  for (const d of order) {
    const cls = d.hi ? (d.right < d.left ? "up" : "down") : "";
    s += `<g class="slope ${cls}" data-key="${esc(d.key)}"${tip(d.tip)}>`;
    s += `<line x1="${xL}" x2="${xR}" y1="${y(d.left)}" y2="${y(d.right)}"/>`;
    s += `<circle cx="${xL}" cy="${y(d.left)}" r="4"/><circle cx="${xR}" cy="${y(d.right)}" r="4"/>`;
    const lab = narrow ? d.short || d.label : d.label;
    s += text(xL - 9, y(d.left) + 4, `${d.left}. ${lab}`, "cat", "end");
    const move = d.hi ? (d.right < d.left ? ` ▲${d.left - d.right}` : ` ▼${d.right - d.left}`) : "";
    s += text(xR + 9, y(d.right) + 4, narrow ? `${d.right}.${move}` : `${d.right}. ${lab}${move}`, `cat${d.hi ? " cat-hi" : ""}`);
    s += `</g>`;
  }
  el.innerHTML = s + "</svg>";
}

// Diverging bars around zero. items: {label, value, hi, tip, valueLabel}
export function diverging(el, o) {
  const items = o.items, rowH = 28, top = 8, bottom = 44;
  const { w, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items, 190), pad = 52;
  const m = Math.max(...items.map((d) => Math.abs(d.value))) || 1;
  const ticks = niceTicks(-m, m, w < 480 ? 4 : 6);
  const x = scale(ticks[0], ticks.at(-1), lw + pad, w - pad);
  let s = open + xAxis(x, ticks, top, top + items.length * rowH, o.format, o.xLabel, w - pad, lw + pad);
  s += `<line class="zero" x1="${x(0)}" x2="${x(0)}" y1="${top}" y2="${top + items.length * rowH}"/>`;
  items.forEach((d, i) => {
    const yy = top + i * rowH, cy = yy + rowH / 2, x0 = x(0), x1 = x(d.value);
    s += text(lw - 8, cy + 4, d.label, `cat${d.hi ? " cat-hi" : ""}`, "end");
    const cls = d.value >= 0 ? "pos" : "neg";
    s += `<rect class="bar ${cls}${d.hi ? " hi" : ""}" x="${Math.min(x0, x1)}" y="${yy + 5}" width="${Math.max(1.5, Math.abs(x1 - x0))}" height="${rowH - 10}" rx="2"${tip(d.tip)}/>`;
    s += text(d.value >= 0 ? x1 + 6 : x1 - 6, cy + 4, d.valueLabel, `val ${cls}-text${d.hi ? " val-hi" : ""}`, d.value >= 0 ? "start" : "end");
  });
  el.innerHTML = s + "</svg>";
}

// Lollipop / dot plot. items: {label, value|null, hi, tag, tip, valueLabel}; o.stem toggles stems
export function lollipop(el, o) {
  const items = o.items, rowH = o.rowH || 26, top = 8, bottom = 44;
  const { w, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items), right = Math.min(170, w * 0.3);
  const vals = items.map((d) => d.value).filter((v) => v != null);
  const ticks = niceTicks(o.zero === false ? Math.min(...vals) * 0.9 : 0, Math.max(...vals, 1), w < 480 ? 3 : 5);
  const x = scale(ticks[0], ticks.at(-1), lw, w - right);
  let s = open + xAxis(x, ticks, top, top + items.length * rowH, o.tickFormat || o.format, o.xLabel, w - right, lw);
  items.forEach((d, i) => {
    const cy = top + i * rowH + rowH / 2;
    s += text(lw - 8, cy + 4, d.label, `cat${d.hi ? " cat-hi" : ""}`, "end");
    if (d.value == null) { s += text(lw + 6, cy + 4, d.empty || "No sales", "note"); return; }
    if (o.stem !== false) s += `<line class="stem${d.hi ? " hi" : ""}" x1="${x(ticks[0])}" x2="${x(d.value)}" y1="${cy}" y2="${cy}"/>`;
    s += `<circle class="dot${d.hi ? " hi" : ""}" cx="${x(d.value)}" cy="${cy}" r="${d.hi ? 6.5 : 5}"${tip(d.tip)}/>`;
    s += text(x(d.value) + 11, cy + 4, (d.tag ? d.tag + " " : "") + d.valueLabel, `val${d.hi ? " val-hi" : ""}`);
  });
  el.innerHTML = s + "</svg>";
}

// Vertical columns. items: {label, value, hi, tip}
export function columns(el, o) {
  const items = o.items, top = 22, bottom = 48, left = 44;
  const { w, open } = frame(el, { height: o.height || 280, title: o.title, desc: o.desc });
  const h = o.height || 280, max = Math.max(...items.map((d) => d.value), 1);
  const ticks = niceTicks(0, max, 4).filter((t) => Number.isInteger(t));
  const y = scale(0, ticks.at(-1), h - bottom, top);
  const bw = (w - left - 8) / items.length;
  let s = open;
  for (const t of ticks) s += `<line class="grid" x1="${left}" x2="${w - 8}" y1="${y(t)}" y2="${y(t)}"/>` + text(left - 6, y(t) + 4, t.toLocaleString("en-US"), "tick", "end");
  s += `<text class="axis-label" transform="translate(12 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
  items.forEach((d, i) => {
    const x0 = left + i * bw + bw * 0.14, ww = bw * 0.72;
    s += `<rect class="bar${d.hi ? " hi" : ""}" x="${x0}" y="${y(d.value)}" width="${ww}" height="${Math.max(0, h - bottom - y(d.value))}" rx="2"${tip(d.tip)}/>`;
    if (bw > 22 || d.hi) s += text(x0 + ww / 2, y(d.value) - 5, d.value, `val${d.hi ? " val-hi" : ""}`, "middle");
    s += text(x0 + ww / 2, h - bottom + 16, w < 420 ? d.label[0] : d.label, "tick", "middle");
  });
  s += text(left + (w - left) / 2, h - 10, o.xLabel, "axis-label", "middle");
  el.innerHTML = s + "</svg>";
}

// Histogram with a median line. o.values (numbers), o.median, o.binWidth, o.domain [lo,hi]
export function histogram(el, o) {
  const h = o.height || 280, top = 26, bottom = 48, left = 48;
  const { w, open } = frame(el, { height: h, title: o.title, desc: o.desc });
  const bw = o.binWidth, lo = o.domain[0], hi = o.domain[1];
  const nb = Math.max(1, Math.ceil((hi - lo) / bw));
  const bins = Array.from({ length: nb }, (_, i) => ({ x0: lo + i * bw, x1: lo + (i + 1) * bw, n: 0 }));
  for (const v of o.values) bins[Math.min(nb - 1, Math.max(0, Math.floor((v - lo) / bw)))].n++;
  const max = Math.max(...bins.map((b) => b.n), 1);
  const x = scale(lo, hi, left, w - 12), yt = niceTicks(0, max, 4).filter(Number.isInteger), y = scale(0, yt.at(-1), h - bottom, top);
  let s = open;
  for (const t of yt) s += `<line class="grid" x1="${left}" x2="${w - 12}" y1="${y(t)}" y2="${y(t)}"/>` + text(left - 6, y(t) + 4, t.toLocaleString("en-US"), "tick", "end");
  for (const b of bins) {
    if (!b.n) continue;
    s += `<rect class="bar soft" x="${x(b.x0) + 0.5}" y="${y(b.n)}" width="${Math.max(1, x(b.x1) - x(b.x0) - 1)}" height="${h - bottom - y(b.n)}"${tip(`${b.x0.toFixed(1)}–${b.x1.toFixed(1)} mi: ${b.n.toLocaleString("en-US")} sale${b.n === 1 ? "" : "s"}`)}/>`;
  }
  for (const t of niceTicks(lo, hi, w < 480 ? 4 : 8).filter((t) => t >= lo && t <= hi)) s += text(x(t), h - bottom + 16, t, "tick", "middle");
  if (o.median != null) {
    const mx = x(o.median);
    s += `<line class="ref" x1="${mx}" x2="${mx}" y1="${top - 8}" y2="${h - bottom}"/>`;
    s += text(Math.min(mx + 6, w - 110), top + 2, `Median ${o.median.toFixed(1)} mi`, "val val-hi");
  }
  s += `<text class="axis-label" transform="translate(12 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">Sales</text>`;
  s += text(left + (w - left) / 2, h - 10, o.xLabel, "axis-label", "middle");
  el.innerHTML = s + "</svg>";
}

// Cumulative step chart of sorted prices with a budget marker.
export function stepCurve(el, o) {
  const h = o.height || 300, top = 20, bottom = 48, left = 56, right = 16;
  const { w, open } = frame(el, { height: h, title: o.title, desc: o.desc });
  const p = o.prices, n = p.length;
  const xmax = o.xmax || (n ? p[n - 1] : 1);
  const xt = niceTicks(0, xmax, w < 480 ? 3 : 6), yt = niceTicks(0, Math.max(n, 1), 4).filter(Number.isInteger);
  const x = scale(0, xt.at(-1), left, w - right), y = scale(0, yt.at(-1), h - bottom, top);
  let s = open;
  for (const t of yt) s += `<line class="grid" x1="${left}" x2="${w - right}" y1="${y(t)}" y2="${y(t)}"/>` + text(left - 6, y(t) + 4, t.toLocaleString("en-US"), "tick", "end");
  for (const t of xt) s += text(x(t), h - bottom + 16, o.format(t), "tick", "middle");
  // Downsample to at most ~one vertex per pixel; each vertex is a real (price, count) pair.
  let d = `M${x(0)},${y(0)}`, lastPx = -1;
  for (let i = 0; i < n; i++) {
    const px = x(p[i]);
    if (px - lastPx < 0.75 && i < n - 1 && p[i + 1] === p[i]) continue;
    d += `H${px.toFixed(1)}V${y(i + 1).toFixed(1)}`; lastPx = px;
  }
  d += `H${x(xt.at(-1))}`;
  s += `<path class="step" d="${d}"/>`;
  if (o.budget != null) {
    const bx = x(Math.min(o.budget, xt.at(-1)));
    s += `<line class="ref" x1="${bx}" x2="${bx}" y1="${top}" y2="${h - bottom}"/>`;
    s += `<circle class="dot hi" cx="${bx}" cy="${y(o.atBudget)}" r="5"/>`;
    s += text(bx + (bx > w * 0.7 ? -8 : 8), top + 12, `${o.atBudget.toLocaleString("en-US")} sales at ${o.format(o.budget)}`, "val val-hi", bx > w * 0.7 ? "end" : "start");
  }
  s += `<text class="axis-label" transform="translate(12 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
  s += text(left + (w - left) / 2, h - 10, o.xLabel, "axis-label", "middle");
  el.innerHTML = s + "</svg>";
}

// Scatter with bubble size and efficient-frontier highlight. points: {label,x,y,size,hi,tip}
export function scatter(el, o) {
  const h = o.height || 340, top = 20, bottom = 50, left = 62, right = 24;
  const { w, open } = frame(el, { height: h, title: o.title, desc: o.desc });
  const pts = o.points.filter((p) => p.x != null && p.y != null);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const xt = niceTicks(Math.min(...xs) * 0.9, Math.max(...xs) * 1.04, w < 480 ? 3 : 5);
  const yt = niceTicks(Math.min(...ys) * 0.9, Math.max(...ys) * 1.04, 4);
  const x = scale(xt[0], xt.at(-1), left, w - right), y = scale(yt[0], yt.at(-1), h - bottom, top);
  const smax = Math.max(...pts.map((p) => p.size), 1);
  let s = open;
  for (const t of yt) s += `<line class="grid" x1="${left}" x2="${w - right}" y1="${y(t)}" y2="${y(t)}"/>` + text(left - 6, y(t) + 4, o.yFormat(t), "tick", "end");
  for (const t of xt) s += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${h - bottom}"/>` + text(x(t), h - bottom + 16, o.xFormat(t), "tick", "middle");
  const front = pts.filter((p) => p.hi).sort((a, b) => a.x - b.x);
  if (front.length > 1) s += `<path class="frontier" d="${front.map((p, i) => `${i ? "L" : "M"}${x(p.x)},${y(p.y)}`).join("")}"/>`;
  for (const p of [...pts].sort((a, b) => b.size - a.size)) {
    const r = 4 + 14 * Math.sqrt(p.size / smax);
    s += `<circle class="bubble${p.hi ? " hi" : ""}" cx="${x(p.x)}" cy="${y(p.y)}" r="${r.toFixed(1)}"${tip(p.tip)}/>`;
  }
  for (const p of pts) if (p.hi || w > 640) s += text(x(p.x) + 7, y(p.y) - 8, p.short || p.label, `tick${p.hi ? " val-hi" : ""}`);
  s += `<text class="axis-label" transform="translate(12 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
  s += text(left + (w - left) / 2, h - 10, o.xLabel, "axis-label", "middle");
  el.innerHTML = s + "</svg>";
}
