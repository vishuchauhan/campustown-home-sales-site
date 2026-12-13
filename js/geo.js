// Geography helpers for the hero atlas: an Albers equal-area conic projection for the lower 48
// states, and a small TopoJSON decoder for the US Census-derived "us-atlas" boundaries
// (https://github.com/topojson/us-atlas, ISC licence; boundary data from the US Census Bureau).

const RAD = Math.PI / 180;
// Albers conic equal-area, standard parallels 29.5°N and 45.5°N, centred on 96°W, 37.5°N
// (the usual parameters for maps of the contiguous United States). Returns unscaled x, y (y up).
export function albers(lon, lat) {
  const p1 = 29.5 * RAD, p2 = 45.5 * RAD, p0 = 37.5 * RAD, l0 = -96 * RAD;
  const n = (Math.sin(p1) + Math.sin(p2)) / 2, C = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  const r0 = Math.sqrt(C - 2 * n * Math.sin(p0)) / n, r = Math.sqrt(C - 2 * n * Math.sin(lat * RAD)) / n;
  const t = n * (lon * RAD - l0);
  return [r * Math.sin(t), r0 - r * Math.cos(t)];
}

// Fit the projected lower-48 extent (or the given points) into a w×h box with padding.
export function fitAlbers(w, h, pad, extraPoints = []) {
  const pts = [];
  for (let lon = -125; lon <= -66.5; lon += 0.5) { pts.push(albers(lon, 24.5), albers(lon, 49.4)); }
  for (const [lon, lat] of extraPoints) pts.push(albers(lon, lat));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
  const ox = (w - k * (x1 - x0)) / 2, oy = (h - k * (y1 - y0)) / 2;
  const project = (lon, lat) => { const [x, y] = albers(lon, lat); return [ox + (x - x0) * k, h - oy - (y - y0) * k]; };
  return { project, k };
}

// Decode the arcs of a quantized TopoJSON topology into lon/lat point lists.
export function decodeArcs(topo) {
  const [sx, sy] = topo.transform ? topo.transform.scale : [1, 1];
  const [tx, ty] = topo.transform ? topo.transform.translate : [0, 0];
  return topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => (topo.transform ? (x += dx, y += dy, [x * sx + tx, y * sy + ty]) : [dx, dy]));
  });
}
// Rings of a (Multi)Polygon geometry as lists of lon/lat points.
export function rings(geom, arcs) {
  const ring = (ids) => {
    const out = [];
    for (const id of ids) {
      const a = id < 0 ? arcs[~id].slice().reverse() : arcs[id];
      out.push(...(out.length ? a.slice(1) : a));
    }
    return out;
  };
  if (geom.type === "Polygon") return geom.arcs.map(ring);
  if (geom.type === "MultiPolygon") return geom.arcs.flatMap((poly) => poly.map(ring));
  return [];
}
// Lower-48 state FIPS codes exclude Alaska (02), Hawaii (15) and territories (60+).
export const isLower48 = (id) => { const n = Number(id); return n !== 2 && n !== 15 && n < 60; };

// SVG path data for the given rings, dropping points closer than `minPx` to keep paths small.
export function pathData(ringsLonLat, project, minPx = 0.6) {
  let d = "";
  for (const r of ringsLonLat) {
    let px = null, py = null, seg = "";
    for (const [lon, lat] of r) {
      const [x, y] = project(lon, lat);
      if (px != null && Math.abs(x - px) < minPx && Math.abs(y - py) < minPx) continue;
      seg += (seg ? "L" : "M") + x.toFixed(1) + "," + y.toFixed(1);
      px = x; py = y;
    }
    if (seg) d += seg + "Z";
  }
  return d;
}
