// build_data.mjs — CAD extracted JSON → building.json (Wall-compatible data contract).
// Reads debug/cad_<F>.json + data/cal.json, writes data/building.json.
//
// Wall extraction: pair parallel lines in wall layers → centerline path + width.
//   pair conditions: direction aligned (< 8°), normal distance 0.08–0.40 m, projection overlap ≥ 60%.
//
// Usage:
//   node scripts/build_data.mjs debug/cad_1F.json data/cal.json -o data/building.json

import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node build_data.mjs debug/cad_<F>.json data/cal.json -o data/building.json');
  process.exit(1);
}

let cadFile = args[0];
let calFile = args[1];
let outFile = 'data/building.json';

for (let i = 2; i < args.length; i++) {
  if (args[i] === '-o') outFile = args[++i];
}

const cad = JSON.parse(fs.readFileSync(cadFile, 'utf-8'));
const cal = JSON.parse(fs.readFileSync(calFile, 'utf-8'));

const TYP = Math.PI / 180 * 8; // 8° tolerance
const MIN_W = 0.08, MAX_W = 0.40;

// ---- resolve wall layers from cal.json roles ----
const wallLayers = resolveRoles(cal, 'wall', ['墙', 'WALL', 'W-', 'A-WALL']);
const winLayers = resolveRoles(cal, 'window', ['窗', 'WIN', 'WINDOW', 'W-GL']);
const doorLayers = resolveRoles(cal, 'door', ['门', 'DOOR', 'D-', 'M-']);
const furnLayers = resolveRoles(cal, 'furn', ['家具', 'FURN', 'FURN', '家具', '洁具']);
const stairLayers = resolveRoles(cal, 'stair', ['楼梯', 'STAIR', 'S-']);

function resolveRoles(cal, key, patterns) {
  if (cal.roles && cal.roles[key]) {
    return cal.roles[key].map(nameOrRegex => {
      if (typeof nameOrRegex === 'string' && nameOrRegex.startsWith('/') && nameOrRegex.endsWith('/')) {
        return new RegExp(nameOrRegex.slice(1, -1), 'i');
      }
      return nameOrRegex;
    });
  }
  return patterns.map(p => new RegExp(p, 'i'));
}

function layerMatch(layerName, patterns) {
  for (const p of patterns) {
    if (p instanceof RegExp) { if (p.test(layerName)) return true; }
    else if (layerName === p) return true;
  }
  return false;
}

// ---- collect wall segments ----
const wallSegs = [];
const winSegs = [];
for (const [ln, d] of Object.entries(cad.layers || {})) {
  const isWall = layerMatch(ln, wallLayers);
  const isWin = layerMatch(ln, winLayers);
  if (!isWall && !isWin) continue;
  for (const s of (d.s || [])) {
    const seg = { x0: s[0], z0: s[1], x1: s[2], z1: s[3], layer: ln };
    if (isWall) wallSegs.push(seg);
    if (isWin) winSegs.push(seg);
  }
}

// ---- pair parallel lines → wall centerlines ----
const walls = pairWalls(wallSegs);

// ---- detect window openings on walls → wall holes ----
// For each window segment, find the nearest wall, project onto it, create a hole.
const winHoles = [];
for (const wseg of winSegs) {
  const hit = findNearestWall(wseg, walls);
  if (!hit) continue;
  const { wallIdx, segIdx, s } = hit;
  const wall = walls[wallIdx];
  // window opening: from s to s+len along the wall, sill to top
  const wlen = Math.hypot(wseg.x1 - wseg.x0, wseg.z1 - wseg.z0);
  const sill = 0.9; // default sill height (m); refine from CAD if available
  const top = wall.height - 0.2;
  const h0 = Math.max(0, s);
  const h1 = Math.min(segLen(wall, segIdx), s + wlen);
  winHoles.push({
    wallIdx, segment: segIdx,
    path: [[h0, sill], [h1, sill], [h1, top], [h0, top]],
  });
}
// group holes by wall
const holesByWall = {};
for (const h of winHoles) {
  if (!holesByWall[h.wallIdx]) holesByWall[h.wallIdx] = [];
  holesByWall[h.wallIdx].push({ segment: h.segment, path: h.path });
}

// ---- build wall data (Wall.ts WallData format) ----
const wallData = walls.map((w, i) => ({
  path: w.path.map(p => [p[0], 0, p[1]]),
  width: w.width,
  height: cal.levels?.[Object.keys(cal.levels || {})[0]]?.ceil || 2.8,
  close: w.close,
  hole: holesByWall[i] || undefined,
}));

// ---- slab: convex hull of all wall path points (rough) ----
const allPts = [];
for (const w of walls) for (const p of w.path) allPts.push([p[0], p[1]]);
const slab = allPts.length >= 3 ? [convexHull(allPts)] : [];

// ---- furniture from inserts ----
const furniture = (cad.inserts || [])
  .filter(ins => layerMatch(ins.layer, furnLayers))
  .map(ins => {
    if (!ins.corners || ins.corners.length < 2) return null;
    const c = ins.corners;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of c) { if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
                         if (p[1] < minZ) minZ = p[1]; if (p[1] > maxZ) maxZ = p[1]; }
    return { type: 'low', pos: [(minX+maxX)/2, (minZ+maxZ)/2], rot: ins.rot || 0,
             w: maxX - minX, d: maxZ - minZ, h: 0.45 };
  }).filter(Boolean);

// ---- assemble building.json ----
const floorKey = cal.floor || '1F';
const levelCeil = cal.levels?.[floorKey]?.ceil || 2.8;
const building = {
  meta: {
    project: cal.project || '',
    typology: cal.typology || 'flat',
    source: path.basename(cadFile),
  },
  levels: cal.levels || { [floorKey]: { floor: 0, ceil: levelCeil, slab0: -0.12 } },
  floors: {
    [floorKey]: {
      walls: wallData,
      slab: slab,
      doors: [],
      windows: [],
      furniture: furniture,
    },
  },
};

// normalize: drop undefined hole arrays
for (const w of building.floors[floorKey].walls) {
  if (!w.hole) delete w.hole;
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(building, null, 2));
console.log(`wrote ${outFile}: ${wallData.length} walls, ${furniture.length} furniture, ${winHoles.length} window holes`);

// ===================== helpers =====================

function segLen(wall, segIdx) {
  const a = wall.path[segIdx], b = wall.path[(segIdx + 1) % wall.path.length];
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function pairWalls(segs) {
  // Each wall segment is a line [x0,z0,x1,z1].
  // Pair segments that are parallel, close in normal distance, and overlap in projection.
  const used = new Array(segs.length).fill(false);
  const pairs = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    let best = -1, bestScore = Infinity;
    const si = segs[i];
    const li = Math.hypot(si.x1 - si.x0, si.z1 - si.z0);
    if (li < 0.1) continue;
    const di = { x: (si.x1 - si.x0) / li, z: (si.z1 - si.z0) / li };
    for (let j = i + 1; j < segs.length; j++) {
      if (used[j]) continue;
      const sj = segs[j];
      const lj = Math.hypot(sj.x1 - sj.x0, sj.z1 - sj.z0);
      if (lj < 0.1) continue;
      const dj = { x: (sj.x1 - sj.x0) / lj, z: (sj.z1 - sj.z0) / lj };
      const dot = di.x * dj.x + di.z * dj.z;
      if (Math.abs(dot) < Math.cos(TYP)) continue; // not parallel
      // flip j direction if anti-parallel
      let dj2 = dj;
      if (dot < 0) { dj2 = { x: -dj.x, z: -dj.z }; }
      // normal distance
      const mx = (si.x0 + si.x1) / 2, mz = (si.z0 + si.z1) / 2;
      const jx = (sj.x0 + sj.x1) / 2, jz = (sj.z0 + sj.z1) / 2;
      const nx = -di.z, nz = di.x;
      const dist = Math.abs((jx - mx) * nx + (jz - mz) * nz);
      if (dist < MIN_W || dist > MAX_W) continue;
      // projection overlap: project both onto di direction
      const ti0 = 0, ti1 = li;
      const tj0 = ((sj.x0 - si.x0) * di.x + (sj.z0 - si.z0) * di.z);
      const tj1 = ((sj.x1 - si.x0) * di.x + (sj.z1 - si.z0) * di.z);
      const lo = Math.max(Math.min(ti0, ti1), Math.min(tj0, tj1));
      const hi = Math.min(Math.max(ti0, ti1), Math.max(tj0, tj1));
      const overlap = Math.max(0, hi - lo);
      const minLen = Math.min(li, lj);
      if (overlap / minLen < 0.6) continue;
      const score = Math.abs(dist - 0.2) + (1 - overlap / minLen);
      if (score < bestScore) { bestScore = score; best = j; }
    }
    if (best >= 0) {
      used[i] = true; used[best] = true;
      pairs.push([segs[i], segs[best]]);
    }
  }
  // convert pairs → centerline path segments
  const wallPaths = pairs.map(([a, b]) => {
    const la = Math.hypot(a.x1 - a.x0, a.z1 - a.z0);
    const da = { x: (a.x1 - a.x0) / la, z: (a.z1 - a.z0) / la };
    const na = { x: -da.z, z: da.x };
    const ma = { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 };
    const mb = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
    // width = normal distance between the two lines
    const width = Math.abs((mb.x - ma.x) * na.x + (mb.z - ma.z) * na.z);
    // centerline = midpoint, same direction as a
    const center = { x: (ma.x + mb.x) / 2, z: (ma.z + mb.z) / 2 };
    // endpoints: project a's endpoints onto centerline direction
    // Use a's start/end, adjusted to centerline
    const a0s = { x: a.x0 + na.x * width / 2, z: a.z0 + na.z * width / 2 };
    const a1s = { x: a.x1 + na.x * width / 2, z: a.z1 + na.z * width / 2 };
    // But we need to check which side b is on and use the correct normal direction
    const side = (mb.x - ma.x) * na.x + (mb.z - ma.z) * na.z;
    const sign = side > 0 ? 1 : -1;
    const p0 = [a.x0 + sign * na.x * width / 2, a.z0 + sign * na.z * width / 2];
    const p1 = [a.x1 + sign * na.x * width / 2, a.z1 + sign * na.z * width / 2];
    return { path: [p0, p1], width, close: false, height: 2.8 };
  });

  // ---- connect collinear / near-collinear wall segments into longer paths ----
  return mergeWalls(wallPaths);
}

function mergeWalls(walls) {
  // Greedily connect walls whose endpoint matches another's startpoint (within 0.05 m)
  // and direction is aligned (< 15°). Wall path items are [x, z] arrays.
  const used = new Array(walls.length).fill(false);
  const result = [];
  for (let i = 0; i < walls.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    let path = walls[i].path.map(p => [p[0], p[1]]);
    let width = walls[i].width;
    let changed = true;
    while (changed) {
      changed = false;
      const last = path[path.length - 1];
      const prev = path[path.length - 2];
      const dLast = { x: last[0] - prev[0], z: last[1] - prev[1] };
      const lLast = Math.hypot(dLast.x, dLast.z) || 1;
      dLast.x /= lLast; dLast.z /= lLast;
      for (let j = 0; j < walls.length; j++) {
        if (used[j] || j === i) continue;
        const w = walls[j];
        if (Math.abs(w.width - width) > 0.02) continue;
        const start = w.path[0], end = w.path[1];
        const dStart = { x: end[0] - start[0], z: end[1] - start[1] };
        const lStart = Math.hypot(dStart.x, dStart.z) || 1;
        dStart.x /= lStart; dStart.z /= lStart;
        const dist = Math.hypot(last[0] - start[0], last[1] - start[1]);
        if (dist > 0.05) continue;
        const dot = dLast.x * dStart.x + dLast.z * dStart.z;
        if (dot < Math.cos(Math.PI / 180 * 15)) continue;
        path.push([end[0], end[1]]);
        used[j] = true;
        changed = true;
        break;
      }
    }
    result.push({ path, width, close: false, height: walls[i].height });
  }
  // detect closed loops (first point == last point)
  for (const w of result) {
    if (w.path.length >= 3) {
      const a = w.path[0], b = w.path[w.path.length - 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1) {
        w.path.pop();
        w.close = true;
      }
    }
  }
  return result;
}

function findNearestWall(seg, walls) {
  // Find the wall whose centerline is closest to the segment midpoint,
  // and return the wall index, the segment index within that wall, and the
  // parameter s along that wall segment where the window sits.
  let best = null, bestDist = 0.3; // max 0.3 m from wall centerline
  const mx = (seg.x0 + seg.x1) / 2, mz = (seg.z0 + seg.z1) / 2;
  for (let wi = 0; wi < walls.length; wi++) {
    const w = walls[wi];
    for (let si = 0; si < w.path.length - (w.close ? 0 : 1); si++) {
      const a = w.path[si], b = w.path[(si + 1) % w.path.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const t = Math.max(0, Math.min(1, ((mx - a[0]) * dx + (mz - a[1]) * dz) / (len * len)));
      const px = a[0] + dx * t, pz = a[1] + dz * t;
      const d = Math.hypot(mx - px, mz - pz);
      if (d < bestDist) {
        bestDist = d;
        best = { wallIdx: wi, segIdx: si, s: t * len };
      }
    }
  }
  return best;
}

function convexHull(pts) {
  // Andrew's monotone chain
  const points = pts.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const n = points.length;
  if (n < 3) return points;
  const cross = (O, A, B) => (A[0] - O[0]) * (B[1] - O[1]) - (A[1] - O[1]) * (B[0] - O[0]);
  const lower = [];
  for (const p of points) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = points[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop(); upper.pop();
  return lower.concat(upper);
}
