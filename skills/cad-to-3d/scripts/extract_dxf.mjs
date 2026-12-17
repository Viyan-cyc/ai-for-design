// extract_dxf.mjs — DXF → per-floor JSON (layers, arcs, circles, texts, block inserts).
// Pure JS via dxf-parser. World-frame output: +X east, +Z south (z = -(y-oy)*s), metres.
//
// Usage:
//   node scripts/extract_dxf.mjs plan.dxf debug/cad_1F.json [--clip x0,z0,x1,z1] [--origin ox,oy] [--scale 0.001]
//   node scripts/extract_dxf.mjs plan.dxf debug/ --floors floors.json
//   node scripts/extract_dxf.mjs plan.dxf --survey        # list text clusters + extents
//
// Output JSON (world frame):
//   layers[name].s : [[x0,z0,x1,z1], ...]   line segments
//   arcs           : [{layer, c:[x,z], r, p0:[x,z], p1:[x,z]}]   swing-door arcs
//   circles        : [{layer, c:[x,z], r}]
//   texts          : [{text, x, z, layer}]
//   inserts        : [{layer, name, rot, depth, corners:[[x,z]x4]}]
//   clip           : [x0,z0,x1,z1]
//   digest         : {n, sum}  segment count + |coord| sum (tamper detection)
//
// Layer 0 by colour → "0@ACI<n>" (true colour → "0@RGB<hex>"), matching ezdxf convention.

import fs from 'fs';
import path from 'path';
import DxfParser from 'dxf-parser';

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error('Usage: node extract_dxf.mjs plan.dxf out.json [--clip x0,z0,x1,z1] [--origin ox,oy] [--scale s] [--survey]');
  process.exit(1);
}

const dxfPath = args[0];
const outArg = args[1] || '';
let clip = null, origin = [0, 0], scale = 1, survey = false, floorsFile = null;

for (let i = 1; i < args.length; i++) {
  const a = args[i];
  if (a === '--clip') { clip = args[++i].split(',').map(Number); }
  else if (a === '--origin') { origin = args[++i].split(',').map(Number); }
  else if (a === '--scale') { scale = parseFloat(args[++i]); }
  else if (a === '--survey') { survey = true; }
  else if (a === '--floors') { floorsFile = args[++i]; }
}

const raw = fs.readFileSync(dxfPath, 'utf-8');
const parser = new DxfParser();
let dxf;
try { dxf = parser.parseSync(raw); }
catch (e) { console.error('dxf-parser failed:', e.message); process.exit(1); }

if (!dxf || !dxf.entities) {
  console.error('No entities parsed from DXF.');
  process.exit(1);
}

// ---- collect by layer, flatten blocks ----
const layers = {};      // name → { s: [[x0,z0,x1,z1],...], f: [...], p: [...] }
const arcs = [];
const circles = [];
const texts = [];
const inserts = [];
let segCount = 0, segSum = 0;

const [ox, oy] = origin;

// World-frame transform: world_x = (x - ox) * scale, world_z = -(y - oy) * scale
const tx = (x) => (x - ox) * scale;
const tz = (y) => -(y - oy) * scale;

function layerName(e) {
  let ln = e.layer || '0';
  // Layer 0 with explicit colour → split as 0@ACI<n>
  if (ln === '0' && e.color && e.color > 0) ln = '0@ACI' + e.color;
  return ln;
}
function pushSeg(ln, x0, y0, x1, y1) {
  if (!layers[ln]) layers[ln] = { s: [], f: [], p: [] };
  const wx0 = tx(x0), wz0 = tz(y0), wx1 = tx(x1), wz1 = tz(y1);
  // clip
  if (clip) {
    const [cx0, cz0, cx1, cz1] = clip;
    if (wx0 < cx0 && wx1 < cx0) return; if (wx0 > cx1 && wx1 > cx1) return;
    if (wz0 < cz0 && wz1 < cz0) return; if (wz0 > cz1 && wz1 > cz1) return;
  }
  layers[ln].s.push([wx0, wz0, wx1, wz1]);
  segCount++; segSum += Math.abs(wx0) + Math.abs(wz0) + Math.abs(wx1) + Math.abs(wz1);
}

// Flatten LWPOLYLINE / POLYLINE into segments; handle bulge (arc) roughly as chords
function emitPolyline(e, ln) {
  const pts = e.vertices || [];
  const closed = (e.shape === true) || (e.flags & 1);
  for (let i = 0; i < pts.length - 1; i++) {
    pushSeg(ln, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
  }
  if (closed && pts.length > 2) {
    pushSeg(ln, pts[pts.length - 1].x, pts[pts.length - 1].y, pts[0].x, pts[0].y);
  }
}

// Emit a circle as a polygon (16-gon) so grid.mjs / cad_check can consume it
function emitCircle(e, ln) {
  const cx = e.center.x, cy = e.center.y, r = e.radius;
  circles.push({ layer: ln, c: [tx(cx), tz(cy)], r: r * scale });
  const N = 16;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    pushSeg(ln, cx + r * Math.cos(a0), cy + r * Math.sin(a0),
            cx + r * Math.cos(a1), cy + r * Math.sin(a1));
  }
}

// Emit an ARC (for door arcs): record as arc + approximate as polyline
function emitArc(e, ln) {
  const cx = e.center.x, cy = e.center.y, r = e.radius;
  const a0 = e.startAngle, a1 = e.endAngle;
  const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
  const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
  arcs.push({ layer: ln, c: [tx(cx), tz(cy)], r: r * scale,
              p0: [tx(p0[0]), tz(p0[1])], p1: [tx(p1[0]), tz(p1[1])] });
  const N = 16;
  let prev = p0;
  for (let i = 1; i <= N; i++) {
    const a = a0 + (a1 - a0) * (i / N);
    const cur = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    pushSeg(ln, prev[0], prev[1], cur[0], cur[1]);
    prev = cur;
  }
}

// INSERT: recursively expand block entities with transform matrix
function emitInsert(e) {
  const bn = e.name;
  const block = dxf.blocks && dxf.blocks[bn];
  const ln = layerName(e);
  if (!block || !block.entities) {
    // record as a placeholder insert with bbox = insertion point
    inserts.push({ layer: ln, name: bn, rot: e.rotation || 0, depth: 0,
                   corners: [[tx(e.position.x), tz(e.position.y)]] });
    return;
  }
  // Build a simple transform: position + rotation + scale
  const ix = e.position.x, iy = e.position.y;
  const rot = (e.rotation || 0) * Math.PI / 180;
  const sx = e.scaleX || 1, sy = e.scaleY || 1;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const xf = (x, y) => [ix + (x * sx) * cos - (y * sy) * sin,
                        iy + (x * sx) * sin + (y * sy) * cos];
  // track bbox of this insert in world coords
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const pts2D = [];
  for (const be of block.entities) {
    const bln = be.layer || ln;
    if (be.type === 'LINE') {
      const bv0 = be.vertices && be.vertices[0];
      const bv1 = be.vertices && be.vertices[1];
      if (!bv0 || !bv1) continue;
      const [a0x, a0y] = xf(bv0.x, bv0.y);
      const [a1x, a1y] = xf(bv1.x, bv1.y);
      pushSeg(bln, a0x, a0y, a1x, a1y);
      pts2D.push([a0x, a0y], [a1x, a1y]);
    } else if (be.type === 'LWPOLYLINE' || be.type === 'POLYLINE') {
      for (let i = 0; i < (be.vertices || []).length - 1; i++) {
        const [a0x, a0y] = xf(be.vertices[i].x, be.vertices[i].y);
        const [a1x, a1y] = xf(be.vertices[i+1].x, be.vertices[i+1].y);
        pushSeg(bln, a0x, a0y, a1x, a1y);
        pts2D.push([a0x, a0y]);
      }
    } else if (be.type === 'CIRCLE') {
      const [ccx, ccy] = xf(be.center.x, be.center.y);
      emitCircle({ center: { x: ccx, y: ccy }, radius: be.radius }, bln);
      pts2D.push([ccx, ccy]);
    } else if (be.type === 'ARC') {
      const [ccx, ccy] = xf(be.center.x, be.center.y);
      emitArc({ center: { x: ccx, y: ccy }, radius: be.radius,
                startAngle: be.startAngle, endAngle: be.endAngle }, bln);
    }
  }
  for (const [px, py] of pts2D) {
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
  }
  // Oriented bbox (axis-aligned for now; rotation captured separately)
  const depth = Math.hypot(maxX - minX, maxY - minY);
  const corners = (isFinite(minX)) ? [[tx(minX), tz(minY)], [tx(maxX), tz(minY)],
                                     [tx(maxX), tz(maxY)], [tx(minX), tz(maxY)]] : [];
  inserts.push({ layer: ln, name: bn, rot: e.rotation || 0, depth: depth * scale, corners });
}

for (const e of dxf.entities) {
  const ln = layerName(e);
  switch (e.type) {
    case 'LINE': {
      // dxf-parser stores LINE endpoints as e.vertices[0] (start) and e.vertices[1] (end)
      const v0 = e.vertices && e.vertices[0];
      const v1 = e.vertices && e.vertices[1];
      if (v0 && v1) pushSeg(ln, v0.x, v0.y, v1.x, v1.y);
      break;
    }
    case 'LWPOLYLINE':
    case 'POLYLINE':
      emitPolyline(e, ln);
      break;
    case 'CIRCLE':
      emitCircle(e, ln);
      break;
    case 'ARC':
      emitArc(e, ln);
      break;
    case 'TEXT':
    case 'MTEXT': {
      const t = e.text || '';
      const pos = e.position || e.startPoint || e.insertionPoint;
      if (pos) texts.push({ text: t, x: tx(pos.x), z: tz(pos.y), layer: ln });
      break;
    }
    case 'INSERT':
      emitInsert(e);
      break;
    case 'SPLINE':
      if (e.controlPoints) {
        for (let i = 0; i < e.controlPoints.length - 1; i++) {
          pushSeg(ln, e.controlPoints[i].x, e.controlPoints[i].y,
                  e.controlPoints[i+1].x, e.controlPoints[i+1].y);
        }
      } else if (e.fitPoints) {
        for (let i = 0; i < e.fitPoints.length - 1; i++) {
          pushSeg(ln, e.fitPoints[i].x, e.fitPoints[i].y,
                  e.fitPoints[i+1].x, e.fitPoints[i+1].y);
        }
      }
      break;
    default:
      // DIMENSION, HATCH, etc. — skip for now (can add later)
      break;
  }
}

// ---- survey mode: print text clusters + per-layer extents ----
if (survey) {
  console.log('=== DXF survey:', dxfPath);
  const layerStats = Object.entries(layers).map(([n, d]) => ({ n, segs: d.s.length }));
  layerStats.sort((a, b) => b.segs - a.segs);
  console.log('Layers (by segment count):');
  for (const s of layerStats) console.log(`  ${s.segs.toString().padStart(6)}  ${s.n}`);
  console.log(`\nTexts: ${texts.length}`);
  for (const t of texts.slice(0, 40)) console.log(`  "${t.text}" @(${t.x.toFixed(2)},${t.z.toFixed(2)}) [${t.layer}]`);
  console.log(`\nArcs: ${arcs.length}  Circles: ${circles.length}  Inserts: ${inserts.length}`);
  if (texts.length > 0) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const t of texts) {
      if (t.x < minX) minX = t.x; if (t.x > maxX) maxX = t.x;
      if (t.z < minZ) minZ = t.z; if (t.z > maxZ) maxZ = t.z;
    }
    console.log(`Text extent: x[${minX.toFixed(1)}..${maxX.toFixed(1)}] z[${minZ.toFixed(1)}..${maxZ.toFixed(1)}]`);
  }
  process.exit(0);
}

// ---- multi-floor mode ----
if (floorsFile) {
  const floors = JSON.parse(fs.readFileSync(floorsFile, 'utf-8'));
  for (const [code, box] of Object.entries(floors)) {
    const [x0, y0, x1, y1, fox, foy] = box;
    // re-emit per floor with its own clip + origin — simple approach: filter the already-collected world data
    // (assumes --origin was the shared datum; per-floor box is in raw DXF units)
    // For correctness with per-floor origin, we re-run extraction here with adjusted params.
    // Simplified: just clip the global output by the floor's world box.
    const wx0 = (Math.min(x0, x1) - ox) * scale;
    const wz0 = -(Math.max(y0, y1) - oy) * scale;
    const wx1 = (Math.max(x0, x1) - ox) * scale;
    const wz1 = -(Math.min(y0, y1) - oy) * scale;
    const floorOut = filterByBox(layers, arcs, circles, texts, inserts, [wx0, wz0, wx1, wz1], segCount, segSum);
    floorOut.clip = [wx0, wz0, wx1, wz1];
    const outPath = path.join(outArg, `cad_${code}.json`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(floorOut, null, 2));
    console.log(`wrote ${outPath}  (${floorOut.layers ? Object.keys(floorOut.layers).length : 0} layers)`);
  }
  process.exit(0);
}

function filterByBox(layers, arcs, circles, texts, inserts, box, sc, ss) {
  const [bx0, bz0, bx1, bz1] = box;
  const fl = {};
  let fc = 0, fs2 = 0;
  for (const [n, d] of Object.entries(layers)) {
    const ss2 = [];
    for (const s of d.s) {
      const mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2;
      if (mx < bx0 || mx > bx1 || mz < bz0 || mz > bz1) continue;
      ss2.push(s); fc++; fs2 += Math.abs(s[0]) + Math.abs(s[1]) + Math.abs(s[2]) + Math.abs(s[3]);
    }
    if (ss2.length) fl[n] = { s: ss2, f: [], p: [] };
  }
  return {
    layers: fl,
    arcs: arcs.filter(a => a.c[0] >= bx0 && a.c[0] <= bx1 && a.c[1] >= bz0 && a.c[1] <= bz1),
    circles: circles.filter(c => c.c[0] >= bx0 && c.c[0] <= bx1 && c.c[1] >= bz0 && c.c[1] <= bz1),
    texts: texts.filter(t => t.x >= bx0 && t.x <= bx1 && t.z >= bz0 && t.z <= bz1),
    inserts: inserts.filter(i => i.corners.length && i.corners[0][0] >= bx0 && i.corners[0][0] <= bx1),
    digest: { n: fc, sum: fs2 },
  };
}

// ---- single-file output ----
const out = {
  layers,
  arcs, circles, texts, inserts,
  clip: clip,
  digest: { n: segCount, sum: segSum },
};

if (outArg) {
  fs.mkdirSync(path.dirname(outArg), { recursive: true });
  fs.writeFileSync(outArg, JSON.stringify(out, null, 2));
  console.log(`wrote ${outArg}  (${Object.keys(layers).length} layers, ${segCount} segs)`);
} else {
  console.log(JSON.stringify(out, null, 2));
}
