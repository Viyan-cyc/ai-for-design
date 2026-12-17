// wall.js — Wall component (ported from 3d-components/src/core/Wall.ts to plain JS).
// Each wall = centerline path + width + height + holes (CSG-subtracted).
// Extends THREE.Group, directly addable to any Three.js scene.

import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import {
  EPS, V2,
  computeCorner, dedupe, ensureCCW, ensureCW,
  filletPolyline, radiusAtWithDefault, signedArea,
  toShape2D, traceContour,
} from './filletUtils.js';

const MIN_HOLE_PATH_POINTS = 3;
const MIN_CLOSED_PATH_POINTS = 3;
const DEFAULT_RADIUS_SEGMENTS = 8;
const HOLE_OVERSIZE = 1;

// ===================== internal 2D helpers =====================

/** A straight run between (possibly rounded) corners. */
function decomposePath(input, radius, close) {
  const pts = dedupe(input);
  const n = pts.length;
  if (n < 2) return [];
  const nSeg = close ? n : n - 1;
  const cornerAt = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const internal = close ? n >= MIN_CLOSED_PATH_POINTS : i >= 1 && i <= n - 2;
    if (!internal) continue;
    cornerAt[i] = computeCorner(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], radius[i] ?? 0);
  }
  const runs = [];
  for (let i = 0; i < nSeg; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const startC = cornerAt[i];
    const endC = cornerAt[(i + 1) % n];
    const start = startC ? startC.t2.clone() : a.clone();
    const end = endC ? endC.t1.clone() : b.clone();
    runs.push({ start, end, len: start.distanceTo(end) });
  }
  return runs;
}

// ===================== UV recalculation helpers =====================

function computeWallArcLengths(samples, closed) {
  const m = samples.length;
  const segLen = new Float64Array(m);
  for (let i = 0; i < m - 1; i++) segLen[i] = samples[i].distanceTo(samples[i + 1]);
  if (closed) segLen[m - 1] = samples[m - 1].distanceTo(samples[0]);
  const cum = new Float64Array(m);
  for (let i = 1; i < m; i++) cum[i] = cum[i - 1] + segLen[i - 1];
  const totalLen = closed ? cum[m - 1] + segLen[m - 1] : cum[m - 1];
  return { segLen, cum, totalLen };
}

function projectToWallArc(qx, qy, samples, segCount, arcData) {
  const m = samples.length;
  let bestDist = Infinity, bestArc = 0;
  for (let s = 0; s < segCount; s++) {
    const a = samples[s];
    const b = samples[(s + 1) % m];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 > EPS ? ((qx - a.x) * dx + (qy - a.y) * dy) / len2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const px = a.x + dx * t, py = a.y + dy * t;
    const dd = (px - qx) * (px - qx) + (py - qy) * (py - qy);
    if (dd < bestDist) { bestDist = dd; bestArc = arcData.cum[s] + t * arcData.segLen[s]; }
  }
  return bestArc;
}

function applyWallUV(geo, samples, closed) {
  const posAttr = geo.getAttribute('position');
  const normalAttr = geo.getAttribute('normal');
  const uvAttr = geo.getAttribute('uv');
  if (!posAttr || !uvAttr) return;
  const m = samples.length;
  if (m < 2) return;
  const { segLen, cum } = computeWallArcLengths(samples, closed);
  const segCount = closed ? m : m - 1;
  const count = posAttr.count;
  for (let i = 0; i < count; i++) {
    const qx = posAttr.getX(i);
    const qy = -posAttr.getZ(i);
    if (normalAttr && Math.abs(normalAttr.getY(i)) > 0.99) { uvAttr.setXY(i, qx, qy); continue; }
    const bestArc = projectToWallArc(qx, qy, samples, segCount, { segLen, cum });
    uvAttr.setXY(i, bestArc, posAttr.getY(i));
  }
  uvAttr.needsUpdate = true;
}

// ===================== geometry builder helpers =====================

function computeOffsetRails(samples, halfWidth, close) {
  const m = samples.length;
  const left = [], right = [];
  for (let i = 0; i < m; i++) {
    let tx, ty;
    if (close) {
      const p0 = samples[(i - 1 + m) % m];
      const p2 = samples[(i + 1) % m];
      tx = p2.x - p0.x; ty = p2.y - p0.y;
    } else {
      const a = samples[Math.max(0, i - 1)];
      const b = samples[Math.min(m - 1, i + 1)];
      tx = b.x - a.x; ty = b.y - a.y;
    }
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl, ny = tx / tl;
    left.push(new THREE.Vector2(samples[i].x + nx * halfWidth, samples[i].y + ny * halfWidth));
    right.push(new THREE.Vector2(samples[i].x - nx * halfWidth, samples[i].y - ny * halfWidth));
  }
  return { left, right };
}

function buildAnnulusShape(left, right, shape) {
  const outer = Math.abs(signedArea(left)) >= Math.abs(signedArea(right)) ? left : right;
  const inner = outer === left ? right : left;
  ensureCCW(outer); ensureCW(inner);
  traceContour(shape, outer);
  if (inner.length >= MIN_CLOSED_PATH_POINTS) {
    const ip = new THREE.Path();
    traceContour(ip, inner);
    shape.holes.push(ip);
  }
}

function buildOutlineShape(left, right, shape) {
  const outline = [...left, ...right.reverse()];
  ensureCCW(outline);
  traceContour(shape, outline);
}

function buildBodyGeometry(data, radius, radiusSegments, close) {
  const halfWidth = data.width / 2;
  const centerline = data.path.map(toShape2D);
  const samples = filletPolyline(centerline, radius, radiusSegments, close);
  if (samples.length < 2) return null;
  const { left, right } = computeOffsetRails(samples, halfWidth, close);
  const m = samples.length;
  const shape = new THREE.Shape();
  if (close && m >= MIN_CLOSED_PATH_POINTS) buildAnnulusShape(left, right, shape);
  else buildOutlineShape(left, right, shape);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: data.height, bevelEnabled: false, steps: 1 });
  geo.rotateX(-Math.PI / 2);
  applyWallUV(geo, samples, close);
  return geo;
}

function buildHoleGeometry(h, runs, data) {
  if (!Number.isInteger(h.segment) || h.segment < 0 || h.segment >= runs.length) return null;
  if (!Array.isArray(h.path) || h.path.length < MIN_HOLE_PATH_POINTS) return null;
  const run = runs[h.segment];
  if (run.len <= EPS) return null;
  const seg = h.radiusSegments ?? DEFAULT_RADIUS_SEGMENTS;
  const raw = h.path.map(p => new THREE.Vector2(p[0], p[1]));
  const rounded = filletPolyline(raw, h.radius ?? 0, seg, true);
  if (rounded.length < MIN_HOLE_PATH_POINTS) return null;
  const shape = new THREE.Shape();
  traceContour(shape, rounded);
  const acrossDepth = data.width + HOLE_OVERSIZE;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: acrossDepth, bevelEnabled: false, steps: 1 });
  const dx = (run.end.x - run.start.x) / run.len;
  const dy = (run.end.y - run.start.y) / run.len;
  const ax = -dy, ay = dx;
  const mat = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(dx, 0, dy),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(ax, 0, ay),
  );
  const posX = run.start.x - (ax * acrossDepth) / 2;
  const posZ = run.start.y - (ay * acrossDepth) / 2;
  mat.setPosition(new THREE.Vector3(posX, 0, posZ));
  geo.applyMatrix4(mat);
  return geo;
}

function buildWallGeometry(data, evaluator) {
  if (!Array.isArray(data.path) || data.path.length < 2 || data.width <= 0 || data.height <= 0) return null;
  const close = data.close === true && data.path.length >= MIN_CLOSED_PATH_POINTS;
  const radiusSegments = data.radiusSegments ?? DEFAULT_RADIUS_SEGMENTS;
  const halfWidth = data.width / 2;
  const radiusInput = data.radius ?? 0;
  const globalR = typeof radiusInput === 'number' ? radiusInput : 0;
  const radii = data.path.map((_, i) => {
    const r = radiusAtWithDefault(radiusInput, globalR, i);
    return r > halfWidth ? r : 0;
  });
  const body = buildBodyGeometry(data, radii, radiusSegments, close);
  if (!body) return null;
  const holes = Array.isArray(data.hole) ? data.hole : [];
  if (holes.length === 0) return body;
  const runs = decomposePath(
    data.path.map(p => new THREE.Vector2(p[0], p[2])),
    radii, close,
  );
  let current = new Brush(body);
  current.updateMatrixWorld();
  for (const h of holes) {
    const hg = buildHoleGeometry(h, runs, data);
    if (!hg) continue;
    const hb = new Brush(hg);
    hb.updateMatrixWorld();
    current = evaluator.evaluate(current, hb, SUBTRACTION);
  }
  return current.geometry;
}

// ===================== Wall component =====================

/**
 * Wall — 墙体绘制组件。
 *
 * 每面墙先生成一个水密、带圆角的「厚路径挤出」实体，再用 CSG（three-bvh-csg）
 * 从其上减去每个墙洞（窗 / 门）的棱柱——墙洞是真正的实体布尔开口。
 *
 * @example
 * import { Wall } from './wall.js';
 * const wall = new Wall({ walls: [{
 *   path: [[0,0,0],[6,0,0],[6,0,5],[0,0,5]],
 *   width: 0.25, height: 3, close: true,
 *   hole: [{ segment: 0, path: [[2,0],[4,0],[4,2.1],[2,2.1]] }],
 * }]});
 * scene.add(wall);
 */
export class Wall extends THREE.Group {
  constructor(options) {
    super();
    if (options.name) this.name = options.name;
    if (options.visible !== undefined) this.visible = options.visible;
    if (options.userData) this.userData = { ...options.userData };

    this._ownsMaterial = !options.material;
    this._material = options.material ??
      new THREE.MeshStandardMaterial({ color: 0xb0b0b0, roughness: 0.9, metalness: 0.0, side: THREE.FrontSide });
    this._evaluator = new Evaluator();
    this._evaluator.useGroups = false;

    const walls = Array.isArray(options.walls) ? options.walls : [];
    for (const data of walls) {
      const geometry = buildWallGeometry(data, this._evaluator);
      if (!geometry) continue;
      const mesh = new THREE.Mesh(geometry, this._material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.add(mesh);
    }
    if (options.children) for (const child of options.children) this.add(child);
  }

  dispose() {
    this.traverse((child) => {
      const mesh = child;
      if (mesh.isMesh) mesh.geometry?.dispose();
    });
    this.clear();
    if (this._ownsMaterial) this._material.dispose();
  }

  get material() { return this._material; }
}
