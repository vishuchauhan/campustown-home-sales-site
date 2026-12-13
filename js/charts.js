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

// Ranked horizontal bars. items: {key, label, value|null, valueLabel, hi, count, tip}
// o.countLabel adds a right-hand column of sales counts; o.clickable makes rows selectable.
export function hbar(el, o) {
  const prevW = el.__barW || new Map(), nextW = new Map();
  const items = o.items, rowH = o.rowH || 26, top = o.countLabel ? 22 : 8, bottom = 44;
  const { w, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items), cc = o.countLabel ? (w < 480 ? 46 : 64) : 0;
  const right = Math.min(118, w * 0.24) + cc;
  const max = Math.max(...items.map((d) => d.value ?? 0), 0) || 1;
  const ticks = niceTicks(0, max, w < 480 ? 3 : 5);
  const x = scale(0, ticks.at(-1), lw, w - right);
  let s = open + xAxis(x, ticks, top, top + items.length * rowH, o.tickFormat || o.format, o.xLabel, w - right, lw);
  if (cc) s += text(w - 4, 12, o.countLabel, "axis-label", "end");
  items.forEach((d, i) => {
    const y = top + i * rowH, cy = y + rowH / 2, k = d.key ? ` data-key="${esc(d.key)}"` : "";
    s += `<g class="row${o.clickable ? " pick" : ""}${d.sel ? " sel" : ""}"${k}${o.clickable ? ` tabindex="0" role="button" aria-pressed="${!!d.sel}" aria-label="${esc(d.label)}: ${esc(d.valueLabel || "no sales")}"` : ""}>`;
    if (o.clickable) s += `<rect class="hit" x="0" y="${y}" width="${w}" height="${rowH}"/>`;
    s += text(lw - 8, cy + 4, d.label, `cat${d.hi ? " cat-hi" : ""}`, "end");
    if (cc) s += text(w - 4, cy + 4, d.count == null ? "" : d.count.toLocaleString("en-US"), `count${d.count === 0 ? " zero" : ""}`, "end");
    if (d.value == null) { s += text(lw + 6, cy + 4, d.empty || "No sales", "note") + "</g>"; return; }
    const bw = Math.max(1.5, x(d.value) - lw), key = d.key || d.label;
    nextW.set(key, bw);
    const from = prevW.get(key);
    s += `<rect class="bar${d.hi ? " hi" : ""}" x="${lw}" y="${y + 4}" width="${bw}" height="${rowH - 8}" rx="2"${from != null && from !== bw ? ` data-from="${from}"` : ""}${tip(d.tip)}/>`;
    s += text(lw + bw + 6, cy + 4, (d.hi ? "★ " : "") + d.valueLabel, `val${d.hi ? " val-hi" : ""}`) + "</g>";
  });
  el.innerHTML = s + "</svg>";
  // Bars whose value changed grow or shrink from their previous width (CSS transition on width).
  el.__barW = nextW;
  if (prevW.w === w && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const moving = el.querySelectorAll("rect[data-from]");
    for (const r of moving) r.style.width = `${r.dataset.from}px`;
    if (moving.length) requestAnimationFrame(() => requestAnimationFrame(() => { for (const r of moving) r.style.width = `${r.getAttribute("width")}px`; }));
  }
  nextW.w = w;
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

// Spread label positions so neighbours are at least `gap` apart, staying inside [lo, hi].
function spread(ys, gap, lo, hi) {
  const idx = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]), out = Array(ys.length);
  let pos = idx.map(([y]) => y);
  for (let i = 1; i < pos.length; i++) pos[i] = Math.max(pos[i], pos[i - 1] + gap);
  const over = pos.at(-1) - hi; if (over > 0) pos = pos.map((p) => p - over);
  for (let i = pos.length - 2; i >= 0; i--) pos[i] = Math.min(pos[i], pos[i + 1] - gap);
  if (pos[0] < lo) { const d = lo - pos[0]; pos = pos.map((p) => p + d); }
  idx.forEach(([, i], k) => (out[i] = pos[k]));
  return out;
}

// Slope chart. items: {key, label, short, left, right (ranks), leftVal, rightVal, hi, tip}
// o.mode "rank" positions by rank; "value" positions by the two values on one shared scale.
// Switching mode tweens positions from the previous layout (final labels only, never interpolated).
export function slope(el, o) {
  const items = o.items, n = Math.max(...items.flatMap((d) => [d.left, d.right])), rowH = 24, top = 42, bottom = 16;
  const { w, open } = frame(el, { height: top + n * rowH + bottom, title: o.title, desc: o.desc });
  const h = top + n * rowH + bottom, narrow = w < 520, pad = narrow ? Math.min(112, w * 0.3) : 170;
  const xL = pad, xR = w - pad;
  let yL, yR;
  if (o.mode === "value") {
    const vals = items.flatMap((d) => [d.leftVal, d.rightVal]), lo = Math.min(...vals), hi = Math.max(...vals);
    const sc = scale(lo, hi, h - bottom - rowH / 2, top + rowH / 2);
    yL = (d) => sc(d.leftVal); yR = (d) => sc(d.rightVal);
  } else { yL = (d) => top + (d.left - 0.5) * rowH; yR = (d) => top + (d.right - 0.5) * rowH; }
  let s = open + text(xL, 18, o.leftTitle, "axis-label", "middle") + text(xR, 18, o.rightTitle, "axis-label", "middle");
  const order = [...items].sort((a, b) => (a.hi === b.hi ? 0 : a.hi ? 1 : -1));
  const showLab = (d) => o.mode !== "value" || d.hi || !narrow;
  // In value mode, labels are spread apart and joined to their points by short leaders.
  const labY = new Map();
  if (o.mode === "value") {
    const shown = order.filter(showLab);
    const L = spread(shown.map(yL), 14, top, h - bottom), R = spread(shown.map(yR), 14, top, h - bottom);
    shown.forEach((d, i) => labY.set(d.key, [L[i], R[i]]));
  }
  for (const d of order) {
    const cls = d.hi ? (d.right < d.left ? "up" : "down") : "";
    const lab = narrow ? d.short || d.label : d.label;
    const move = d.hi ? (d.right < d.left ? ` ▲${d.left - d.right}` : ` ▼${d.right - d.left}`) : "";
    const lt = o.mode === "value" ? `${lab} ${o.format(d.leftVal)}` : `${d.left}. ${lab}`;
    const rt = o.mode === "value" ? (narrow ? `${o.format(d.rightVal)}${move}` : `${o.format(d.rightVal)} ${lab}${move}`) : narrow ? `${d.right}.${move}` : `${d.right}. ${lab}${move}`;
    s += `<g class="slope ${cls}" data-key="${esc(d.key)}" tabindex="0"${tip(d.tip)}>`;
    s += `<line x1="${xL}" x2="${xR}" y1="${yL(d)}" y2="${yR(d)}"/><line class="hit" x1="${xL}" x2="${xR}" y1="${yL(d)}" y2="${yR(d)}"/>`;
    s += `<circle cx="${xL}" cy="${yL(d)}" r="4"/><circle cx="${xR}" cy="${yR(d)}" r="4"/>`;
    if (showLab(d)) {
      const [ll, rr] = labY.get(d.key) || [yL(d), yR(d)];
      if (o.mode === "value") s += `<path class="lead" d="M${xL - 5},${yL(d)} L${xL - 14},${ll}"/><path class="lead" d="M${xR + 5},${yR(d)} L${xR + 14},${rr}"/>`;
      const off = o.mode === "value" ? 17 : 9;
      s += text(xL - off, ll + 4, lt, "cat lab-l", "end") + text(xR + off, rr + 4, rt, `cat lab-r${d.hi ? " cat-hi" : ""}`);
    }
    s += `</g>`;
  }
  const prev = el.__slopePos;
  el.innerHTML = s + "</svg>";
  el.firstElementChild.classList.add("slope-chart");
  const next = new Map(items.map((d) => [d.key, [yL(d), yR(d)]]));
  el.__slopePos = next;
  if (!prev || prev.w !== w || matchMedia("(prefers-reduced-motion: reduce)").matches) { next.w = w; return; }
  next.w = w;
  const t0 = performance.now(), dur = 450, ease = (t) => 1 - (1 - t) ** 3;
  const frameFn = (now) => {
    const k = ease(Math.min(1, (now - t0) / dur));
    for (const g of el.querySelectorAll("g.slope")) {
      const a = prev.get(g.dataset.key), b = next.get(g.dataset.key);
      if (!a || !b) continue;
      const l = a[0] + (b[0] - a[0]) * k, r = a[1] + (b[1] - a[1]) * k;
      const cs = g.querySelectorAll("circle"), ts = g.querySelectorAll("text");
      for (const ln of g.querySelectorAll("line")) { ln.setAttribute("y1", l); ln.setAttribute("y2", r); } cs[0].setAttribute("cy", l); cs[1].setAttribute("cy", r);
      if (o.mode !== "value") { if (ts[0]) ts[0].setAttribute("y", l + 4); if (ts[1]) ts[1].setAttribute("y", r + 4); }
    }
    if (k < 1) requestAnimationFrame(frameFn);
  };
  requestAnimationFrame(frameFn);
}

// Diverging bars around zero. items: {label, value, hi, tip, valueLabel}
export function diverging(el, o) {
  const items = o.items, rowH = 28, top = 8, bottom = 44;
  const { w, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items, 190), pad = w > 620 ? 150 : 52;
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
    const lab = w > 620 && d.detail ? `${d.valueLabel}  ${d.detail}` : d.valueLabel;
    s += text(d.value >= 0 ? x1 + 6 : x1 - 6, cy + 4, lab, `val ${cls}-text${d.hi ? " val-hi" : ""}`, d.value >= 0 ? "start" : "end");
  });
  el.innerHTML = s + "</svg>";
}

// Lollipop / dot plot. items: {label, value|null, hi, tag, tip, valueLabel}; o.stem toggles stems
export function lollipop(el, o) {
  const items = o.items, rowH = o.rowH || 26, top = o.countLabel ? 22 : 8, bottom = 44;
  const { w, open } = frame(el, { height: top + items.length * rowH + bottom, title: o.title, desc: o.desc });
  const lw = labelWidth(w, items), cc = o.countLabel ? (w < 480 ? 46 : 64) : 0, right = Math.min(150, w * 0.3) + cc;
  const vals = items.map((d) => d.value).filter((v) => v != null);
  const ticks = niceTicks(o.zero === false ? Math.min(...vals) * 0.9 : 0, Math.max(...vals, 1), w < 480 ? 3 : 5);
  const x = scale(ticks[0], ticks.at(-1), lw, w - right);
  let s = open + xAxis(x, ticks, top, top + items.length * rowH, o.tickFormat || o.format, o.xLabel, w - right, lw);
  if (cc) s += text(w - 4, 12, o.countLabel, "axis-label", "end");
  items.forEach((d, i) => {
    const cy = top + i * rowH + rowH / 2;
    s += text(lw - 8, cy + 4, d.label, `cat${d.hi ? " cat-hi" : ""}`, "end");
    if (cc) s += text(w - 4, cy + 4, d.count == null ? "" : d.count.toLocaleString("en-US"), `count${d.count === 0 ? " zero" : ""}`, "end");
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
  if (o.note) s += text(w - 8, 12, o.note, "legend", "end");
  el.innerHTML = s + "</svg>";
}

// Histogram with a median line. o.values (numbers), o.median, o.binWidth, o.domain [lo,hi]
export function histogram(el, o) {
  const h = o.height || 280, top = 26, bottom = 48, left = 62;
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
    const tipTxt = o.tipFormat ? o.tipFormat(b) : `${b.x0.toFixed(1)}–${b.x1.toFixed(1)} mi: ${b.n.toLocaleString("en-US")} sale${b.n === 1 ? "" : "s"}`;
    s += `<rect class="bar soft${o.median != null && b.x1 <= o.median ? " below" : ""}" x="${x(b.x0) + 0.5}" y="${y(b.n)}" width="${Math.max(1, x(b.x1) - x(b.x0) - 1)}" height="${h - bottom - y(b.n)}"${tip(tipTxt)}/>`;
  }
  for (const t of niceTicks(lo, hi, w < 480 ? 4 : 8).filter((t) => t >= lo && t <= hi)) s += text(x(t), h - bottom + 16, o.tickFormat ? o.tickFormat(t) : t, "tick", "middle");
  if (o.median != null) {
    const mx = x(Math.min(o.median, hi)), lab = o.medianLabel || `Median ${o.median.toFixed(1)} mi`;
    s += `<line class="ref" x1="${mx}" x2="${mx}" y1="${top - 8}" y2="${h - bottom}"/>`;
    s += text(mx > w * 0.6 ? mx - 6 : mx + 6, top + 2, lab, "val val-hi", mx > w * 0.6 ? "end" : "start");
  }
  s += `<text class="axis-label" transform="translate(13 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">Sales</text>`;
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
    if (p[i] > xt.at(-1)) break; // sales above the axis are reported in a note, not drawn off-chart
    const px = x(p[i]);
    if (px - lastPx < 0.75 && i < n - 1 && p[i + 1] === p[i]) continue;
    d += `H${px.toFixed(1)}V${y(i + 1).toFixed(1)}`; lastPx = px;
  }
  d += `H${x(xt.at(-1))}`;
  s += `<path class="step draw" pathLength="1" d="${d}"/>`;
  if (o.budget != null) {
    const bx = x(Math.min(o.budget, xt.at(-1)));
    s += `<line class="ref" x1="${bx}" x2="${bx}" y1="${top}" y2="${h - bottom}"/>`;
    s += `<circle class="dot hi" cx="${bx}" cy="${y(o.atBudget)}" r="5"/>`;
    s += text(bx + (bx > w * 0.7 ? -8 : 8), top + 12, `${o.atBudget.toLocaleString("en-US")} sales at ${o.format(o.budget)}`, "val val-hi", bx > w * 0.7 ? "end" : "start");
  }
  s += `<text class="axis-label" transform="translate(12 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
  s += text(left + (w - left) / 2, h - 10, o.xLabel, "axis-label", "middle");
  // Readout: pointing at (or tapping) any budget shows how many past sales sold at or below it.
  s += `<g class="probe" hidden><line class="probe-line" y1="${top}" y2="${h - bottom}"/><circle class="dot" r="4"/><text class="val probe-text"></text></g>`;
  s += `<rect class="probe-hit" x="${left}" y="${top}" width="${w - right - left}" height="${h - bottom - top}"/>`;
  el.innerHTML = s + "</svg>";
  const svg = el.querySelector("svg"), probe = svg.querySelector(".probe"), hit = svg.querySelector(".probe-hit");
  const move = (e) => {
    const pt = svg.getBoundingClientRect(), px = ((e.clientX - pt.left) / pt.width) * w;
    const price = ((px - left) / (w - right - left)) * xt.at(-1);
    if (!(price >= 0)) return;
    let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (p[m] <= price) lo = m + 1; else hi = m; }
    probe.hidden = false;
    const ln = probe.querySelector("line"), c = probe.querySelector("circle"), t = probe.querySelector("text");
    ln.setAttribute("x1", px); ln.setAttribute("x2", px); c.setAttribute("cx", px); c.setAttribute("cy", y(lo));
    t.textContent = `${lo.toLocaleString("en-US")} at ${o.format(Math.round(price / 1000) * 1000)}`;
    const right2 = px > w * 0.62;
    t.setAttribute("x", right2 ? px - 8 : px + 8); t.setAttribute("y", Math.max(top + 28, y(lo) - 10)); t.setAttribute("text-anchor", right2 ? "end" : "start");
  };
  hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
  hit.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") probe.hidden = true; });
}

// Small marginal bar chart: items {label, value, tip}; used for "what more budget buys".
export function miniBars(el, o) {
  const items = o.items, h = 160, top = 40, bottom = 34, left = 8;
  const { w, open } = frame(el, { height: h, title: o.title, desc: o.desc });
  const max = Math.max(...items.map((d) => d.value), 1), bw = (w - left * 2) / items.length;
  let s = open + text(left, 12, o.caption || "", "legend");
  items.forEach((d, i) => {
    const bh = ((h - top - bottom) * d.value) / max, x0 = left + i * bw + bw * 0.15, ww = bw * 0.7;
    s += `<rect class="bar soft" x="${x0}" y="${h - bottom - bh}" width="${ww}" height="${Math.max(0, bh)}" rx="2"${tip(d.tip)}/>`;
    s += text(x0 + ww / 2, h - bottom - bh - 5, d.value.toLocaleString("en-US"), "val", "middle");
    s += text(x0 + ww / 2, h - bottom + 15, d.label, "tick", "middle");
  });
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
  // Greedy labels: efficient points first, then larger markets; skip any label that would overlap.
  const placed = [];
  for (const p of [...pts].sort((a, b) => (b.hi - a.hi) || b.size - a.size)) {
    const t = p.short || p.label, lw = t.length * 6.4, lx = x(p.x) + 7, ly = y(p.y) - 8;
    const box = { x0: lx - 2, x1: lx + lw, y0: ly - 11, y1: ly + 3 };
    if (box.x1 > w || placed.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) continue;
    placed.push(box);
    s += text(lx, ly, t, `tick${p.hi ? " val-hi" : ""}`);
  }
  s += `<text class="axis-label" transform="translate(12 ${(top + h - bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
  s += text(left + (w - left) / 2, h - 10, o.xLabel, "axis-label", "middle");
  el.innerHTML = s + "</svg>";
}
