// filletUtils.js — 2D polyline filleting / offset helpers (ported from 3d-components/utils/filletUtils.ts)
// Zero dependencies except THREE (for Vector2). Pure geometry, no Three scene coupling.

import * as THREE from 'three';

export const EPS = 1e-6;
export const MIN_R = 1e-4;
export const DEFAULT_SEG = 8;

/** 2D vector alias */
export const V2 = THREE.Vector2;

/** Vec3Tuple = [x, y, z] */
export const Vec3Tuple = Array;

/** 2D corner solution: tangent entry/exit points + intersection center. */
export class Corner {
  constructor(t1, t2, cx, cy, r) {
    this.t1 = t1;       // V2: tangent-in (start of arc)
    this.t2 = t2;       // V2: tangent-out (end of arc)
    this.cx = cx;       // arc center x
    this.cy = cy;       // arc center y
    this.r = r;         // arc radius (0 = sharp)
  }
}

/** [x,y,z] → V2(x, -z): map world XZ plane to shape 2D space. */
export function toShape2D(p) {
  return new THREE.Vector2(p[0], -p[2]);
}

/** Remove consecutive duplicate points (distance < EPS). */
export function dedupe(pts) {
  if (!pts || pts.length === 0) return [];
  const out = [pts[0].clone ? pts[0].clone() : new V2(pts[0].x, pts[0].y)];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const v = p.clone ? p.clone() : new V2(p.x, p.y);
    if (v.distanceTo(out[out.length - 1]) > EPS) out.push(v);
  }
  return out;
}

/** Signed area of a polygon (CCW > 0). */
export function signedArea(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const j = (i + 1) % n;
    a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return a * 0.5;
}

/** Ensure polygon is CCW (reverse if CW). Mutates in place. */
export function ensureCCW(pts) {
  if (signedArea(pts) < 0) pts.reverse();
  return pts;
}

/** Ensure polygon is CW (reverse if CCW). Mutates in place. */
export function ensureCW(pts) {
  if (signedArea(pts) > 0) pts.reverse();
  return pts;
}

/**
 * Solve the fillet corner at `p` between segments p0→p and p→p2.
 * Returns the two tangent points (t1 = end of in-segment, t2 = start of out-segment)
 * and the arc center/radius. r=0 → sharp corner (t1=t2=p).
 */
export function computeCorner(p0, p, p2, r) {
  const v1 = new V2().subVectors(p0, p);
  const v2 = new V2().subVectors(p2, p);
  const l1 = v1.length();
  const l2 = v2.length();
  if (l1 < EPS || l2 < EPS || r < MIN_R) {
    return new Corner(p.clone(), p.clone(), p.x, p.y, 0);
  }
  const u1 = v1.clone().multiplyScalar(1 / l1);
  const u2 = v2.clone().multiplyScalar(1 / l2);
  const dot = THREE.MathUtils.clamp(u1.x * u2.x + u1.y * u2.y, -1, 1);
  const half = Math.acos(dot) * 0.5;
  if (half < EPS) return new Corner(p.clone(), p.clone(), p.x, p.y, 0); // straight
  // distance from corner along each segment to tangent point
  const t = r / Math.tan(half);
  // If r too big for the shorter segment, clamp to min(l1, l2)/2
  const tmax = Math.min(l1, l2) * 0.48;
  let rr = r;
  if (t > tmax) {
    rr = tmax * Math.tan(half);
    if (rr < MIN_R) return new Corner(p.clone(), p.clone(), p.x, p.y, 0);
  }
  const tt = rr / Math.tan(half);
  const t1 = new V2(p.x + u1.x * tt, p.y + u1.y * tt);
  const t2 = new V2(p.x + u2.x * tt, p.y + u2.y * tt);
  // Bisector direction (points away from corner into the arc center side)
  const bis = new V2().addVectors(u1, u2).multiplyScalar(-1);
  const bisLen = bis.length();
  if (bisLen < EPS) return new Corner(t1, t2, p.x, p.y, rr);
  bis.multiplyScalar(1 / bisLen);
  const d = rr / Math.sin(half);
  const cx = p.x + bis.x * d;
  const cy = p.y + bis.y * d;
  return new Corner(t1, t2, cx, cy, rr);
}

/** Get radius at index i from a number|number[] input with global fallback. */
export function radiusAtWithDefault(rInput, globalR, i) {
  if (typeof rInput === 'number') return rInput;
  if (Array.isArray(rInput)) {
    const r = rInput[i];
    return r === undefined ? globalR : r;
  }
  return globalR;
}

/** Sample a circular arc from a→b (around center c, radius r) into n segments. */
function arcSamples(a, b, c, r, n) {
  const out = [];
  let a0 = Math.atan2(a.y - c.y, a.x - c.x);
  let a1 = Math.atan2(b.y - c.y, b.x - c.x);
  let da = a1 - a0;
  if (da > Math.PI) da -= 2 * Math.PI;
  else if (da < -Math.PI) da += 2 * Math.PI;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const ang = a0 + da * t;
    out.push(new V2(c.x + r * Math.cos(ang), c.y + r * Math.sin(ang)));
  }
  return out;
}

/**
 * Fillet a polyline at each internal vertex, returning a smooth sampled path.
 * Closed polylines fillet every vertex; open ones skip the two endpoints.
 * @param {V2[]} pts  input polyline (already deduped)
 * @param {number|number[]} r  radius (scalar) or per-vertex array
 * @param {number} seg  arc segments per corner
 * @param {boolean} closed  treat as closed loop
 */
export function filletPolyline(pts, r, seg = DEFAULT_SEG, closed = false) {
  const n = pts.length;
  if (n < 2) return pts.map(p => p.clone());
  if (n === 2 && !closed) return [pts[0].clone(), pts[1].clone()];
  const globalR = typeof r === 'number' ? r : 0;
  const out = [];
  const corners = new Array(n).fill(null);

  const start = closed ? 0 : 1;
  const end = closed ? n : n - 1;
  for (let i = start; i < end; i++) {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[i - 1];
    const cur = pts[i];
    const next = closed ? pts[(i + 1) % n] : pts[i + 1];
    const ri = radiusAtWithDefault(r, globalR, i);
    corners[i] = computeCorner(prev, cur, next, ri);
  }

  if (!closed) {
    out.push(pts[0].clone());
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const c = corners[i];
    const next = closed ? corners[(i + 1) % n] : corners[i + 1];
    // Push the segment start: tangent-in point if corner exists, else the vertex itself
    // (skip for i=0 in open polyline since pts[0] already pushed above)
    if (c) {
      out.push(c.t1.clone());
    } else if (i > 0 || closed) {
      out.push(pts[i].clone());
    }
    // If the next vertex has a fillet arc, add arc interior samples
    if (next && next.r > MIN_R) {
      const arcStart = c ? c.t2 : pts[i];
      const samples = arcSamples(arcStart, next.t1, new V2(next.cx, next.cy), next.r, seg);
      for (let k = 1; k < samples.length - 1; k++) out.push(samples[k]);
    }
  }
  // For open polylines, ensure the last vertex is included
  if (!closed && out.length > 0) {
    const last = pts[n - 1];
    const lastOut = out[out.length - 1];
    if (Math.abs(lastOut.x - last.x) > EPS || Math.abs(lastOut.y - last.y) > EPS) {
      out.push(last.clone());
    }
  }
  return out;
}

/** Trace a V2[] loop into a THREE.Shape (or Path) as a closed contour. */
export function traceContour(shape, pts) {
  if (!pts || pts.length < 2) return shape;
  shape.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, pts[i].y);
  shape.closePath();
  return shape;
}
