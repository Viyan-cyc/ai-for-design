import { clipContacts } from './wall-runs';
import { BufferGeometry, Triangle, Vector3 } from "three";

// A Boolean cut can leave a long triangle edge opposite several shorter
// edges. On a closed wall only a crease between two faces warrants ink.
export function wallEdges(
  geometry: BufferGeometry,
  degrees = 34, contacts: Parameters<typeof clipContacts>[1] = [],
): BufferGeometry {
  const pos = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const tolerance = 1e-5; // metres
  const limit = Math.cos((degrees * Math.PI) / 180);
  const points: Vector3[] = [];
  const ids = new Map<string, number>();
  const vertices = Array.from({ length: pos.count }, (_, i) => {
    const p = new Vector3().fromBufferAttribute(pos, i);
    const key = p
      .toArray()
      .map((v) => Math.round(v / tolerance))
      .join(",");
    let id = ids.get(key);
    if (id === undefined) {
      id = points.length;
      points.push(p);
      ids.set(key, id);
    }
    return id;
  });
  const sorted = ([0, 1, 2] as const).map((axis) =>
    points
      .map((_, i) => i)
      .sort(
        (a, b) => points[a]!.getComponent(axis) - points[b]!.getComponent(axis),
      ),
  );
  const sides = new Map<string, { normal: Vector3; drawn: boolean }>();
  const output: Vector3[] = [];
  function segment(a: number, b: number, normal: Vector3) {
    const key = a < b ? a + ":" + b : b + ":" + a;
    const side = sides.get(key);
    if (!side) {
      sides.set(key, { normal, drawn: false });
      return;
    }
    // At a flush sill the cutter can leave opposite-facing coplanar fragments.
    const dot = side.normal.dot(normal);
    if (!side.drawn && dot > -1 + 1e-6 && dot < limit) {
      output.push(points[a]!, points[b]!);
      side.drawn = true;
    }
  }
  function edge(a: number, b: number, normal: Vector3) {
    const start = points[a]!,
      end = points[b]!;
    const dir = end.clone().sub(start);
    const length = dir.length();
    if (length <= tolerance) return;
    dir.divideScalar(length);
    const abs = dir.toArray().map(Math.abs);
    const axis = abs.indexOf(Math.max(...abs));
    const order = sorted[axis]!;
    const lo = Math.min(start.getComponent(axis), end.getComponent(axis));
    const hi = Math.max(start.getComponent(axis), end.getComponent(axis));
    let left = 0,
      right = order.length;
    while (left < right) {
      const mid = (left + right) >>> 1;
      if (points[order[mid]!]!.getComponent(axis) < lo - tolerance)
        left = mid + 1;
      else right = mid;
    }
    const cuts: { id: number; t: number }[] = [];
    const offset = new Vector3();
    for (let i = left; i < order.length; i++) {
      const id = order[i]!,
        p = points[id]!;
      if (p.getComponent(axis) > hi + tolerance) break;
      if (id === a || id === b) continue;
      offset.subVectors(p, start);
      const t = offset.dot(dir);
      if (
        t > tolerance &&
        t < length - tolerance &&
        offset.addScaledVector(dir, -t).lengthSq() <= tolerance ** 2
      )
        cuts.push({ id, t });
    }
    let previous = a;
    for (const cut of cuts.sort((u, v) => u.t - v.t)) {
      segment(previous, cut.id, normal);
      previous = cut.id;
    }
    segment(previous, b, normal);
  }
  const id = (i: number) => vertices[index ? index.getX(i) : i]!;
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    const a = id(i),
      b = id(i + 1),
      c = id(i + 2);
    const normal = Triangle.getNormal(
      points[a]!,
      points[b]!,
      points[c]!,
      new Vector3(),
    );
    if (!normal.lengthSq()) continue;
    edge(a, b, normal);
    edge(b, c, normal);
    edge(c, a, normal);
  }
  return new BufferGeometry().setFromPoints(clipContacts(output, contacts));
}
