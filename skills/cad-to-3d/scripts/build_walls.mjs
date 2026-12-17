// build_walls.mjs — cad_1F_all.json (metres) -> data/building.json
//
// The DWG puts walls, fixtures and hatching on one layer ('0'), so wall bands are
// found geometrically instead of by layer name:
//   * group collinear lines by coordinate, measure the drawing's wall pitch,
//   * chain lines sitting at that pitch into wall strips (2-3 parallel lines),
//     scored by how much the lines overlap each other (a wall's faces run together),
//   * reject dense hatching (many parallel lines around the strip) and short floats,
//   * band extent / coverage = union of its lines, gaps = openings,
//   * bands touching the outside of the rasterised footprint = exterior (windows),
//     the rest are partitions (doors).
// Every coordinate written to building.json comes from the extracted ink; the only
// hand decisions are the semantic ones in cal.json (excludeBands = furniture strips,
// storey height, door/window heights).
//
// Usage: node cad/build_walls.mjs [--all cad/debug/cad_1F_all.json]
//                                 [--out data/building.json]
//                                 [--cal cad/cal.json]
//                                 [--walls cad/debug/cad_1F.json]

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const ALL_FILE = path.resolve(ROOT, arg('--all', 'cad/debug/cad_1F_all.json'));
const CAL_FILE = path.resolve(ROOT, arg('--cal', 'cad/cal.json'));
const OUT_FILE = path.resolve(ROOT, arg('--out', 'data/building.json'));
const WALL_FILE = path.resolve(ROOT, arg('--walls', 'cad/debug/cad_1F.json'));
const REPORT_FILE = path.resolve(ROOT, arg('--report', 'cad/debug/wall_report.txt'));

const all = JSON.parse(fs.readFileSync(ALL_FILE, 'utf8'));
const cal = JSON.parse(fs.readFileSync(CAL_FILE, 'utf8'));
const levelKey = cal.floor || '1F';
const level = cal.levels[levelKey];
const WALL_H = level.ceil;
const EXCLUDE = new Set(cal.excludeBands || []);
const round = (v) => Math.round(v * 1000) / 1000;
const CLUSTER_TOL = 0.035; // duplicate faces a few cm apart in the DWG are merged

// ---------------- 1. flatten ink ----------------
const EPS = 1e-4;
const ink = [];
for (const [layer, d] of Object.entries(all.layers || {})) {
  for (const s of d.s || []) ink.push({ layer, x0: s[0], z0: s[1], x1: s[2], z1: s[3] });
}
const horiz = [];
const vert = [];
const skew = [];
for (const s of ink) {
  const dx = Math.abs(s.x1 - s.x0), dz = Math.abs(s.z1 - s.z0);
  if (dx < EPS && dz < EPS) continue;
  if (dx < EPS) vert.push({ c: s.x0, a: Math.min(s.z0, s.z1), b: Math.max(s.z0, s.z1), src: s });
  else if (dz < EPS) horiz.push({ c: s.z0, a: Math.min(s.x0, s.x1), b: Math.max(s.x0, s.x1), src: s });
  else skew.push(s);
}
// Filled patterns (carpet / stair hatch) are many parallel lines with one identical
// extent; they are not wall faces, so drop them before any banding.
function dropFilledFamilies(list) {
  const key = (l) => `${Math.round(l.a / 0.01)}:${Math.round(l.b / 0.01)}`;
  const groups = new Map();
  for (const l of list) {
    const k = key(l);
    const g = groups.get(k) || [];
    g.push(l);
    groups.set(k, g);
  }
  const drop = new Set();
  for (const g of groups.values()) {
    // inside one extent only a dense run of parallel lines is a fill pattern; a wall
    // line that happens to share the extent with hatching is not
    const sorted = [...g].sort((p, q) => p.c - q.c);
    let run = [sorted[0]];
    const flush = () => { if (run.length >= 5) run.forEach((l) => drop.add(l)); };
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].c - sorted[i - 1].c <= 0.3) run.push(sorted[i]);
      else { flush(); run = [sorted[i]]; }
    }
    flush();
  }
  return { keep: list.filter((l) => !drop.has(l)), dropped: drop.size };
}
const filledH = dropFilledFamilies(horiz);
const filledV = dropFilledFamilies(vert);
const keptHoriz = filledH.keep;
const keptVert = filledV.keep;

// ---------------- 2. helpers ----------------
function clusterLines(lines, tol) {
  const sorted = [...lines].sort((p, q) => p.c - q.c);
  const out = [];
  for (const l of sorted) {
    const last = out[out.length - 1];
    if (last && Math.abs(l.c - last.c) <= tol) last.members.push(l);
    else out.push({ c: l.c, members: [l] });
  }
  for (const cl of out) {
    // duplicate/misplaced faces: keep the coordinate of the longest member
    let best = cl.members[0], bestLen = -1;
    for (const m of cl.members) {
      const len = m.b - m.a;
      if (len > bestLen) { bestLen = len; best = m; }
      cl.c = best.c;
    }
    cl.intervals = mergeIntervals(cl.members.map((i) => [i.a, i.b]), 0.02);
  }
  return out;
}
function mergeIntervals(list, tol) {
  const s = [...list].sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const iv of s) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1] + tol) last[1] = Math.max(last[1], iv[1]);
    else out.push([iv[0], iv[1]]);
  }
  return out;
}
function complement(cover, extent) {
  const gaps = [];
  let cursor = extent[0];
  for (const [a, b] of cover) {
    if (a - cursor > 1e-6) gaps.push([cursor, Math.min(a, extent[1])]);
    cursor = Math.max(cursor, b);
    if (cursor >= extent[1]) break;
  }
  if (extent[1] - cursor > 1e-6) gaps.push([cursor, extent[1]]);
  return gaps;
}
function overlapRatio(a, b) {
  const A = mergeIntervals(a.intervals, 0.02), B = mergeIntervals(b.intervals, 0.02);
  const lenA = A.reduce((s, iv) => s + iv[1] - iv[0], 0);
  const lenB = B.reduce((s, iv) => s + iv[1] - iv[0], 0);
  let ov = 0;
  for (const [a0, a1] of A) for (const [b0, b1] of B) ov += Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  // symmetric: a face that is much shorter than its partner is not the same wall
  return ov / Math.max(1e-6, Math.max(lenA, lenB));
}
function detectPitch(clusters) {
  const cs = [...new Set(clusters.map((c) => Math.round(c.c * 1000) / 1000))].sort((a, b) => a - b);
  const bin = 0.005;
  const hist = new Map();
  for (let i = 1; i < cs.length; i++) {
    const d = cs[i] - cs[i - 1];
    if (d < 0.08 || d > 0.45) continue;
    const k = Math.round(d / bin);
    const e = hist.get(k) || { n: 0, sum: 0 };
    e.n += 1;
    e.sum += d;
    hist.set(k, e);
  }
  let best = null;
  for (const e of hist.values()) {
    if (!best || e.n > best.n) best = { n: e.n, sum: e.sum };
  }
  return best ? best.sum / best.n : 0.18;
}
function makeBand(chain, orientation) {
  const cover = mergeIntervals(chain.flatMap((c) => c.intervals), 0.02);
  const extent = [Math.min(...cover.map((c) => c[0])), Math.max(...cover.map((c) => c[1]))];
  return {
    orientation,
    lines: chain,
    count: chain.length,
    cMin: chain[0].c,
    cMax: chain[chain.length - 1].c,
    cMid: (chain[0].c + chain[chain.length - 1].c) / 2,
    thickness: chain[chain.length - 1].c - chain[0].c,
    cover,
    extent,
    length: extent[1] - extent[0],
    neighbourCount: 0,
  };
}
function buildBands(clusters, pitch, pitchTol, orientation) {
  // Bands are 3-line strips (face / centreline / face) at one wall pitch, or 2-line
  // strips. A cluster is accepted as a strip centre only when both flanking faces
  // exist at exactly one pitch and run alongside each other.
  const sorted = [...clusters].sort((p, q) => p.c - q.c);
  const near = (a, b) => Math.abs(b.c - a.c - pitch) <= pitchTol;
  const cands = [];
  for (let i = 1; i < sorted.length - 1; i++) {
    const left = sorted[i - 1], mid = sorted[i], right = sorted[i + 1];
    if (!near(left, mid) || !near(mid, right)) continue;
    const ov = Math.min(overlapRatio(left, mid), overlapRatio(mid, right), overlapRatio(left, right));
    if (ov < 0.55) continue;
    cands.push({ chain: [left, mid, right], size: 3, ov });
  }
  const bands = [];
  cands
    .sort((a, b) => b.ov - a.ov)
    .forEach((c) => {
      if (c.chain.some((cl) => cl.taken)) return;
      c.chain.forEach((cl) => { cl.taken = true; });
      const band = makeBand(c.chain, orientation);
      band.overlap = c.ov;
      bands.push(band);
    });
  // leftover 2-line strips (a face whose partner centreline is missing in the DWG)
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (a.taken || b.taken) continue;
    if (!near(a, b)) continue;
    const ov = overlapRatio(a, b);
    if (ov < 0.6) continue;
    a.taken = true;
    b.taken = true;
    const band = makeBand([a, b], orientation);
    band.overlap = ov;
    bands.push(band);
  }
  for (const band of bands) {
    let n = 0;
    for (const cl of sorted) if (!band.lines.includes(cl) && Math.abs(cl.c - band.cMid) <= 0.45) n += 1;
    band.neighbourCount = n;
  }
  return bands;
}

const vClusters = clusterLines(keptVert, CLUSTER_TOL);
const hClusters = clusterLines(keptHoriz, CLUSTER_TOL);
const pitch = detectPitch([...vClusters, ...hClusters]);
const pitchTol = Math.max(0.012, pitch * 0.08);
let bands = [
  ...buildBands(vClusters, pitch, pitchTol, 'V'),
  ...buildBands(hClusters, pitch, pitchTol, 'H'),
];

const MIN_WALL_LEN = 0.7;
if (process.argv.includes('--dump')) {
  console.log(`filled families dropped: H=${filledH.dropped} V=${filledV.dropped}`);
  const dump = (name, cls) => {
    console.log(`=== ${name} clusters (${cls.length})`);
    for (const cl of cls) {
      const total = cl.intervals.reduce((s, iv) => s + iv[1] - iv[0], 0);
      console.log(`  c=${cl.c.toFixed(3)} len=${total.toFixed(2)} n=${cl.members.length} ${cl.intervals.map((iv) => `[${iv[0].toFixed(2)},${iv[1].toFixed(2)}]`).join(' ')}`);
      if (process.argv.includes('--members')) console.log(`      ${cl.members.map((m) => `${m.c.toFixed(3)}[${m.a.toFixed(2)},${m.b.toFixed(2)}]`).join(' ')}`);
    }
  };
  dump('V', vClusters);
  dump('H', hClusters);
  console.log('=== candidate triples/pairs');
  for (const b of bands) {
    console.log(`  ${b.orientation} ${b.cMin.toFixed(3)}..${b.cMax.toFixed(3)} lines=${b.count} ov=${(b.overlap || 0).toFixed(2)} len=${b.length.toFixed(2)} nb=${b.neighbourCount}`);
  }
  console.log(`pitch=${pitch.toFixed(4)} tol=${pitchTol.toFixed(4)}`);
  process.exit(0);
}
const rejected = [];
bands = bands.filter((b) => {
  if (EXCLUDE.has(`${b.orientation}@${b.cMid.toFixed(3)}`)) { rejected.push([b, 'excluded by cal.excludeBands']); return false; }
  if (b.length < MIN_WALL_LEN) { rejected.push([b, 'short']); return false; }
  return true;
});

// ---------------- 3. solid runs and wall pieces ----------------
const DOOR_H = 2.1, WIN_SILL = 0.9, WIN_TOP = 2.4;
const GAP_NOISE = 0.12;   // below this a gap is coordinate jitter
const DOOR_MIN = 0.55;    // a gap this wide reads as a doorway
const DOOR_MAX = 1.2;     // wider than this it is an open passage, not a door
const MAX_VOID = 3.0;     // wider than this the strip is certainly two walls
// A wall face only counts where at least two faces of the strip run together; a single
// stray face belongs to a junction or a piece of furniture, not to the wall itself.
function solidRuns(band) {
  const lines = band.lines;
  const need = Math.min(2, lines.length);
  const bounds = [];
  for (const l of lines) for (const [a, c] of l.intervals) bounds.push(a, c);
  const xs = [...new Set(bounds.map((v) => Math.round(v * 1000) / 1000))].sort((p, q) => p - q);
  const runs = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], c = xs[i + 1];
    if (c - a < 1e-6) continue;
    const mid = (a + c) / 2;
    let count = 0;
    for (const l of lines) if (l.intervals.some(([p, q]) => p <= mid + 1e-9 && q >= mid - 1e-9)) count += 1;
    if (count >= need) runs.push([a, c]);
  }
  return mergeIntervals(runs, 0.02);
}
// A gap in one strip's own ink is often just the notch where a perpendicular wall crosses:
// its faces stop, but the crossing wall covers that stretch. Those must stay solid.
function isJunctionNotch(host, gap) {
  return bands.some((other) => {
    if (other === host || other.orientation === host.orientation) return false;
    if (gap.from < other.cMin - 0.06 || gap.to > other.cMax + 0.06) return false;
    return other.extent[1] >= host.cMin - 0.06 && other.extent[0] <= host.cMax + 0.06;
  });
}
for (const b of bands) {
  b.runs = solidRuns(b);
  if (!b.runs.length) { b.empty = true; continue; }
  const span = [b.runs[0][0], b.runs[b.runs.length - 1][1]];
  b.extent = span;
  // classify every place where this strip's own ink stops
  b.gaps = complement(b.cover, span).map(([a, c]) => {
    const width = c - a;
    let kind;
    if (width < GAP_NOISE) kind = 'noise';
    else if (isJunctionNotch(b, { from: a, to: c })) kind = 'junction';
    else if (width >= DOOR_MIN && width <= DOOR_MAX) kind = 'door';
    else kind = 'break';
    return { from: a, to: c, width, kind };
  });
  const voidGaps = b.gaps.filter((g) => g.kind === 'break').map((g) => [g.from, g.to]);
  let wallsIvl = complement(mergeIntervals(voidGaps, 0), span).filter(([a, c]) => c - a >= 0.3);
  // a door that swallows its own wall's midpoint is really a break in the run
  for (let guard = 0; guard < 6; guard++) {
    let changed = false;
    for (const [a, c] of wallsIvl) {
      const mid = (a + c) / 2;
      const door = b.gaps.find((g) => g.kind === 'door' && mid > g.from && mid < g.to);
      if (door) {
        door.kind = 'break';
        voidGaps.push([door.from, door.to]);
        changed = true;
      }
    }
    if (!changed) break;
    wallsIvl = complement(mergeIntervals(voidGaps, 0), span).filter(([a, c]) => c - a >= 0.3);
  }
  b.pieces = wallsIvl.map(([a, c]) => ({
    from: a,
    to: c,
    holes: b.gaps.filter((g) => g.kind === 'door' && g.from >= a - 1e-6 && g.to <= c + 1e-6).map((g) => [g.from, g.to]),
  }));
}
bands = bands.filter((b) => !b.empty && b.pieces && b.pieces.length > 0);

if (process.argv.includes('--audit')) {
  console.log('=== gap audit: every place where a wall strip\'s own ink stops');
  for (const b of bands) {
    const label = b.orientation === 'V' ? 'z' : 'x';
    console.log(
      `${b.orientation}@${b.cMid.toFixed(3)} t=${b.thickness.toFixed(3)} span ${b.extent[0].toFixed(2)}..${b.extent[1].toFixed(2)} ` +
        `pieces=${b.pieces.map((p) => `[${p.from.toFixed(2)}..${p.to.toFixed(2)}]`).join(' ')}`
    );
    for (const g of b.gaps) {
      console.log(`    ${label}=${g.from.toFixed(2)}..${g.to.toFixed(2)}  w=${g.width.toFixed(2)}  ${g.kind.toUpperCase()}`);
    }
  }
  process.exit(0);
}

// ---------------- 4. raster: outside / interior / exterior bands ----------------
const CELL = 0.05;
let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
for (const b of bands) {
  if (b.orientation === 'V') {
    minX = Math.min(minX, b.cMin); maxX = Math.max(maxX, b.cMax);
    minZ = Math.min(minZ, b.extent[0]); maxZ = Math.max(maxZ, b.extent[1]);
  } else {
    minZ = Math.min(minZ, b.cMin); maxZ = Math.max(maxZ, b.cMax);
    minX = Math.min(minX, b.extent[0]); maxX = Math.max(maxX, b.extent[1]);
  }
}
const PAD = 0.6;
const ox = Math.floor((minX - PAD) / CELL) * CELL;
const oz = Math.floor((minZ - PAD) / CELL) * CELL;
const nx = Math.ceil((maxX + PAD - ox) / CELL);
const nz = Math.ceil((maxZ + PAD - oz) / CELL);
const gi = (x) => Math.floor((x - ox) / CELL);
const gj = (z) => Math.floor((z - oz) / CELL);
const gx = (i) => ox + i * CELL;
const gz = (j) => oz + j * CELL;
const idx = (i, j) => j * nx + i;
const wallCell = new Uint8Array(nx * nz);
for (const b of bands) {
  if (b.orientation === 'V') {
    for (let i = Math.max(0, gi(b.cMin)); i <= Math.min(nx - 1, gi(b.cMax)); i++)
      for (let j = Math.max(0, gj(b.extent[0])); j <= Math.min(nz - 1, gj(b.extent[1])); j++) wallCell[idx(i, j)] = 1;
  } else {
    for (let j = Math.max(0, gj(b.cMin)); j <= Math.min(nz - 1, gj(b.cMax)); j++)
      for (let i = Math.max(0, gi(b.extent[0])); i <= Math.min(nx - 1, gi(b.extent[1])); i++) wallCell[idx(i, j)] = 1;
  }
}
const outside = new Uint8Array(nx * nz);
{
  // The flood runs over the slightly dilated wall mass, so slivers a few cm wide where
  // two wall bands almost meet do not let the outside leak into the flat.
  const block = new Uint8Array(nx * nz);
  const R = 2;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      if (!wallCell[idx(i, j)]) continue;
      for (let dj = -R; dj <= R; dj++)
        for (let di = -R; di <= R; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          block[idx(ii, jj)] = 1;
        }
    }
  }
  const queue = [];
  const push = (i, j) => {
    if (i < 0 || j < 0 || i >= nx || j >= nz) return;
    const k = idx(i, j);
    if (outside[k] || block[k]) return;
    outside[k] = 1;
    queue.push(k);
  };
  for (let i = 0; i < nx; i++) { push(i, 0); push(i, nz - 1); }
  for (let j = 0; j < nz; j++) { push(0, j); push(nx - 1, j); }
  while (queue.length) {
    const k = queue.pop();
    const i = k % nx, j = (k - i) / nx;
    push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
  }
}
const isOutsidePoint = (x, z) => {
  const i = gi(x), j = gj(z);
  if (i < 0 || j < 0 || i >= nx || j >= nz) return true;
  return outside[idx(i, j)] === 1;
};
for (const b of bands) {
  let ext = 0, tot = 0;
  const off = 0.2;
  for (let t = b.extent[0] + 0.05; t <= b.extent[1] - 0.05; t += 0.1) {
    for (const face of [b.cMin - off, b.cMax + off]) {
      const x = b.orientation === 'V' ? face : t;
      const z = b.orientation === 'V' ? t : face;
      tot += 1;
      if (isOutsidePoint(x, z)) ext += 1;
    }
  }
  b.exteriorRatio = tot ? ext / tot : 0;
  b.exterior = b.exteriorRatio > 0.35;
}

// ---------------- 5. openings (needs the exterior flag from the raster) ----------------
if (process.argv.includes('--grid')) {
  const cols = 120;
  const stepI = Math.max(1, Math.floor(nx / cols));
  const stepJ = Math.max(1, Math.round((stepI * nx) / nx));
  for (let j = 0; j < nz; j += 2) {
    let row = '';
    for (let i = 0; i < nx; i += stepI) {
      const k = idx(i, j);
      row += wallCell[k] ? '#' : outside[k] ? ' ' : '.';
    }
    console.log(String(Math.round(gz(j))).padStart(6) + ' ' + row);
  }
}
for (const b of bands) {
  b.openings = [];
  for (const p of b.pieces)
    for (const [a, c] of p.holes)
      b.openings.push({ from: a, to: c, width: c - a, kind: b.exterior ? 'window' : 'door', piece: p });
}

// ---------------- 5. polygon tracing (footprint + rooms) ----------------
function traceRings(predicate) {
  const edges = new Map();
  const key = (i, j) => i + ':' + j;
  const add = (a, b) => {
    const arr = edges.get(key(a[0], a[1])) || [];
    arr.push(b);
    edges.set(key(a[0], a[1]), arr);
  };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      if (!predicate(i, j)) continue;
      if (!predicate(i - 1, j)) add([i, j + 1], [i, j]);
      if (!predicate(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
      if (!predicate(i, j - 1)) add([i, j], [i + 1, j]);
      if (!predicate(i, j + 1)) add([i + 1, j + 1], [i, j + 1]);
    }
  }
  const rings = [];
  const used = new Set();
  for (const [startKey, ends] of edges) {
    for (const firstEnd of ends) {
      if (used.has(startKey + '>' + key(firstEnd[0], firstEnd[1]))) continue;
      const ring = [];
      let cur = startKey.split(':').map(Number);
      let next = firstEnd;
      let guard = 0;
      const origin = [cur[0], cur[1]];
      while (guard++ < 400000) {
        used.add(key(cur[0], cur[1]) + '>' + key(next[0], next[1]));
        ring.push([cur[0], cur[1]]);
        cur = next;
        if (cur[0] === origin[0] && cur[1] === origin[1]) break;
        const opts = (edges.get(key(cur[0], cur[1])) || []).filter(
          (e) => !used.has(key(cur[0], cur[1]) + '>' + key(e[0], e[1])));
        if (opts.length === 0) break;
        next = opts[0];
      }
      if (ring.length > 3) rings.push(ring);
    }
  }
  return rings.map((r) => {
    const pts = r.map(([i, j]) => [round(gx(i)), round(gz(j))]);
    const dedup = pts.filter((p, k) => k === 0 || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > 1e-6);
    if (dedup.length > 1 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) < 1e-6) dedup.pop();
    const simple = [];
    for (let k = 0; k < dedup.length; k++) {
      const a = dedup[(k - 1 + dedup.length) % dedup.length];
      const b = dedup[k];
      const c = dedup[(k + 1) % dedup.length];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cross) > 1e-9) simple.push(b);
    }
    return simple.length >= 4 ? simple : dedup;
  });
}
const ringArea = (r) => {
  let s = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
};
const insideCell = (i, j) => wallCell[idx(i, j)] === 1 || outside[idx(i, j)] === 0;
const footprint = traceRings(insideCell).sort((a, b) => ringArea(b) - ringArea(a))[0] || [];

const rooms = [];
const roomLabel = new Int32Array(nx * nz).fill(-1);
{
  const comp = new Int32Array(nx * nz).fill(-1);
  let cid = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = idx(i, j);
      if (wallCell[k] || outside[k] || comp[k] !== -1) continue;
      const stack = [k];
      comp[k] = cid;
      const cells = [];
      while (stack.length) {
        const cur = stack.pop();
        cells.push(cur);
        const ci = cur % nx, cj = (cur - ci) / nx;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ii = ci + di, jj = cj + dj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          const kk = idx(ii, jj);
          if (wallCell[kk] || outside[kk] || comp[kk] !== -1) continue;
          comp[kk] = cid;
          stack.push(kk);
        }
      }
      const area = cells.length * CELL * CELL;
      if (area >= 1.0) {
        const thisCid = cid;
        const rings = traceRings((i2, j2) => i2 >= 0 && j2 >= 0 && i2 < nx && j2 < nz && comp[idx(i2, j2)] === thisCid)
          .sort((a, b) => ringArea(b) - ringArea(a));
        let sx = 0, sz = 0;
        for (const cell of cells) {
          sx += gx(cell % nx) + CELL / 2;
          sz += gz((cell - (cell % nx)) / nx) + CELL / 2;
        }
        rooms.push({
          id: rooms.length,
          area: round(area),
          center: [round(sx / cells.length), round(sz / cells.length)],
          polygon: rings[0] || [],
          name: '',
        });
        for (const cell of cells) roomLabel[cell] = rooms.length - 1;
      }
      cid += 1;
    }
  }
}
for (const t of all.texts || []) {
  const i = gi(t.x), j = gj(t.z);
  if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
  const r = roomLabel[idx(i, j)];
  if (r >= 0 && rooms[r] && !rooms[r].name) rooms[r].name = (t.text || '').trim();
}
for (const r of rooms) if (!r.name) r.name = 'Room';

// ---------------- 6. assemble building.json ----------------
const walls = [];
const doors = [];
const windows = [];
const report = [];
bands.forEach((b, n) => {
  b.pieces.forEach((piece, k) => {
    const id = `${b.orientation}${n}${b.pieces.length > 1 ? String.fromCharCode(97 + k) : ''}`;
    const a = piece.from, c = piece.to;
    const start = b.orientation === 'V' ? [round(b.cMid), 0, round(a)] : [round(a), 0, round(b.cMid)];
    const end = b.orientation === 'V' ? [round(b.cMid), 0, round(c)] : [round(c), 0, round(b.cMid)];
    const hole = [];
    const localOpenings = b.openings.filter((op) => op.piece === piece);
    for (const op of localOpenings) {
      const u0 = round(op.from - a), u1 = round(op.to - a);
      const v0 = op.kind === 'window' ? WIN_SILL : 0;
      const v1 = op.kind === 'window' ? WIN_TOP : DOOR_H;
      hole.push({ segment: 0, path: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
      const p0 = b.orientation === 'V' ? [round(b.cMid), round(op.from)] : [round(op.from), round(b.cMid)];
      const p1 = b.orientation === 'V' ? [round(b.cMid), round(op.to)] : [round(op.to), round(b.cMid)];
      const rec = { a: p0, b: p1, w: round(op.width), wall: id, exterior: b.exterior };
      if (op.kind === 'window') windows.push({ ...rec, sill: WIN_SILL, top: WIN_TOP });
      else doors.push({ ...rec, h: DOOR_H });
    }
    walls.push({
      id,
      path: [start, end],
      width: round(b.thickness),
      height: WALL_H,
      close: false,
      ...(hole.length ? { hole } : {}),
    });
    report.push(
      `${id.padEnd(5)} ${b.orientation} key=${b.orientation}@${b.cMid.toFixed(3)} ` +
        `face ${b.cMin.toFixed(3)}..${b.cMax.toFixed(3)} t=${b.thickness.toFixed(3)} ` +
        `run ${a.toFixed(2)}..${c.toFixed(2)} len=${(c - a).toFixed(2)} ${b.exterior ? 'EXTERIOR' : 'interior'} ` +
        `open=${localOpenings.length} ` +
        localOpenings.map((o) => `${o.kind}:${o.width.toFixed(2)}@${o.from.toFixed(2)}`).join(' ')
    );
  });
});

const building = {
  meta: {
    project: cal.project || 'residential_floor_plan',
    kicker: 'residential_floor_plan.dwg 1F',
    subtitle: '户型还原 — 墙体 / 门窗洞口 / 楼板',
    typology: cal.typology || 'flat',
    source: 'residential_floor_plan.dwg',
    units: cal.units,
    assumptions: cal.assumptions || [],
    openings: { wallPitch: round(pitch), bands: bands.length, doors: doors.length, windows: windows.length },
  },
  levels: cal.levels,
  floors: {
    [levelKey]: {
      walls,
      slab: footprint.length >= 4 ? [footprint] : [],
      rooms: rooms.map((r) => ({ name: r.name, area: r.area, center: r.center, polygon: r.polygon })),
      doors,
      windows,
      texts: (all.texts || []).map((t) => ({ text: (t.text || '').trim(), at: [round(t.x), round(t.z)] })),
      furniture: [],
    },
  },
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(building, null, 2));

const wallSegs = new Set();
for (const b of bands)
  for (const line of b.lines)
    for (const m of line.members) {
      // only the ink that really carries the wall (inside a solid run) counts as wall ink;
      // stray faces of fixtures stay in cad_1F_all.json
      const len = m.b - m.a;
      let ov = 0;
      for (const [ra, rb] of b.runs) ov += Math.max(0, Math.min(m.b, rb) - Math.max(m.a, ra));
      if (len > 0 && ov / len >= 0.5) wallSegs.add(m.src);
    }
const kept = [];
let n2 = 0, sum2 = 0;
for (const s of ink) {
  if (!wallSegs.has(s)) continue;
  const r = [round(s.x0), round(s.z0), round(s.x1), round(s.z1)];
  kept.push(r);
  n2 += 1;
  sum2 += Math.abs(r[0]) + Math.abs(r[1]) + Math.abs(r[2]) + Math.abs(r[3]);
}
fs.writeFileSync(
  WALL_FILE,
  JSON.stringify(
    {
      layers: { '0': { s: kept, f: [], p: [] } },
      arcs: [], circles: [], texts: all.texts || [], inserts: [],
      clip: all.clip || null,
      digest: { n: n2, sum: Math.round(sum2 * 1000) / 1000 },
      derivedFrom: path.basename(ALL_FILE),
      note: 'wall bands only (build_walls.mjs); unfiltered ink in cad_1F_all.json',
    },
    null,
    2
  )
);

const header = [
  `pitch=${pitch.toFixed(3)} m  bands=${bands.length}  walls=${walls.length}  doors=${doors.length}  windows=${windows.length}`,
  `footprint = ${footprint.length} pts, area≈${footprint.length ? ringArea(footprint).toFixed(1) : 0} m2`,
  `rooms: ${rooms.map((r) => `${r.name}(${r.area.toFixed(1)})`).join(', ')}`,
  `skew segments ignored: ${skew.length}`, `rejected strips: ${rejected.map(([b, why]) => `${b.orientation}@${b.cMid.toFixed(2)}(${why})`).join(', ')}`,
  '',
];
fs.writeFileSync(REPORT_FILE, header.concat(report).join('\n') + '\n');
console.log(header.join('\n'));
console.log(report.join('\n'));
console.log(`wrote ${OUT_FILE} and ${WALL_FILE}`);
