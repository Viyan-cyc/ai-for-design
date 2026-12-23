import type { Vector3 } from 'three';
import type { ResolvedPart } from '@a3d/a3d-components/architecture';

type Wall = Extract<ResolvedPart, { kind: 'wall' }>;
type Point = Wall['path'][number];
type End = { wall: Wall; side: 0 | 1; axis: 0 | 2; sign: number; next?: End };
type Contact = {
  axis: 0 | 2;
  plane: number;
  lo: number;
  hi: number;
  height: number;
  topOnly?: boolean;
};
const other = (axis: 0 | 2) => (axis === 0 ? 2 : 0);
const length = (w: Wall) =>
  Math.hypot(w.path[1]![0] - w.path[0]![0], w.path[1]![2] - w.path[0]![2]);

// Work on render copies only. Door/window nodes retain their original world transforms.
export function wallRuns(parts: ResolvedPart[]) {
  const joints = new Map<string, End[]>();
  const ends = new Map<Wall, End[]>();
  const contacts: Contact[] = [];
  const members: ResolvedPart[] = [];
  for (const p of parts) {
    if (
      p.kind !== 'wall' ||
      p.close ||
      p.radius ||
      p.path.length !== 2 ||
      p.rotation.some(Boolean) ||
      p.position.some(Boolean) ||
      p.path.some((v) => v[1] !== 0) ||
      p.id.includes('-cavity-') ||
      length(p) <= p.width ||
      (p.path[0]![0] !== p.path[1]![0] && p.path[0]![2] !== p.path[1]![2])
    ) {
      members.push(p);
      continue;
    }
    const wall: Wall = {
      ...p,
      path: p.path.map((v) => [...v]),
      doors: p.doors.map((d) => ({ ...d })),
    };
    const axis = wall.path[0]![0] === wall.path[1]![0] ? 2 : 0;
    ends.set(
      wall,
      ([0, 1] as const).map((side) => {
        const at = wall.path[side]!;
        const end: End = {
          wall,
          side,
          axis,
          sign: Math.sign(wall.path[1 - side]![axis] - at[axis]),
        };
        const key = [p.levelId, p.height, ...at].join('/');
        const list = joints.get(key) ?? [];
        list.push(end);
        joints.set(key, list);
        return end;
      }),
    );
  }
  function link(a: End, b: End) {
    a.next = b;
    b.next = a;
  }
  function shift(e: End, distance: number) {
    e.wall.path[e.side]![e.axis] += e.sign * distance;
    if (!e.side) for (const d of e.wall.doors) d.offset -= distance;
  }
  for (const list of joints.values()) {
    if (list.length < 2 || list.length > 4) continue;
    const [a, b] = [list[0]!, list[1]!] as const;
    const opposite = (e: End) =>
      list.find(
        (f) =>
          f.axis === e.axis &&
          f.sign === -e.sign &&
          f.wall.width === e.wall.width,
      );
    if (
      list.length === 2 &&
      a.axis !== b.axis &&
      a.wall.width === b.wall.width
    ) {
      link(a, b);
      continue;
    }
    const through = list.find((e) => opposite(e));
    const main = through ?? (a.wall.width >= b.wall.width ? a : b);
    if (!through && (list.length !== 2 || a.axis === b.axis)) continue;
    const mate = opposite(main);
    if (mate) link(main, mate);
    for (const e of list) {
      if (e.axis === main.axis) continue;
      const half = main.wall.width / 2,
        span = e.wall.width / 2;
      const len = length(e.wall);
      const clearance = (end: End, cut: number) =>
        end.wall.doors.every(
          (d) =>
            (end.side ? length(end.wall) - d.offset - d.width : d.offset) >=
            cut - 1e-6,
        );
      if (
        len <= half + 0.01 ||
        !clearance(main, span) ||
        (mate && !clearance(mate, span))
      )
        continue;
      // A butt joint ends at the face, not at the centre of the through wall.
      const at = e.wall.path[e.side]!,
        centre = at[main.axis];
      const trim = clearance(e, half);
      if (!trim && !mate) continue;
      if (!mate) shift(main, -span);
      const face = at[e.axis] + e.sign * half;
      if (trim) shift(e, half);
      else {
        // The reveal reaches into the junction. Keep its full host and
        // suppress only the perimeter of the overlap on the solid crown.
        const plane = at[e.axis],
          height = e.wall.height;
        contacts.push({
          axis: e.axis,
          plane,
          lo: centre - span,
          hi: centre + span,
          height,
          topOnly: true,
        });
        for (const side of [centre - span, centre + span]) {
          contacts.push({
            axis: main.axis,
            plane: side,
            lo: Math.min(plane, face),
            hi: Math.max(plane, face),
            height,
            topOnly: true,
          });
        }
      }
      contacts.push({
        axis: e.axis,
        plane: face,
        topOnly: !trim,
        lo: centre - span,
        hi: centre + span,
        height: e.wall.height,
      });
    }
  }

  const used = new Set<Wall>();
  function walk(start: End) {
    const path: Point[] = [],
      doors: Wall['doors'] = [];
    let e: End | undefined = start,
      previous: End | undefined;
    let offset = 0;
    while (e && !used.has(e.wall)) {
      const w: Wall = e.wall;
      used.add(w);
      const exit: End = ends.get(w)![1 - e.side]!;
      if (!previous) path.push(w.path[e.side]!);
      if (previous && previous.axis === e.axis) path.pop();
      else offset = 0;
      const len = length(w);
      for (const d of w.doors)
        doors.push({
          ...d,
          segment: path.length - 1,
          offset: offset + (e.side ? len - d.offset - d.width : d.offset),
        });
      path.push(w.path[exit.side]!);
      offset += len;
      previous = e;
      e = exit.next;
    }
    const close = e === start;
    if (close) path.pop();
    members.push({ ...start.wall, path, doors, close });
  }
  for (const pair of ends.values())
    for (const e of pair) if (!e.next && !used.has(e.wall)) walk(e);
  for (const pair of ends.values())
    if (!used.has(pair[0]!.wall)) walk(pair[0]!);
  return { members, contacts };
}

// Remove only horizontal ink shared by touching faces. Leave reveals and vertical corners intact.
export function clipContacts(lines: Vector3[], contacts: Contact[]) {
  if (!contacts.length) return lines;
  const out: typeof lines = [];
  for (let i = 0; i < lines.length; i += 2) {
    const a = lines[i]!,
      b = lines[i + 1]!;
    const axis = Math.abs(a.x - b.x) < 1e-5 ? 0 : 2;
    const fixed = axis === 0 ? 'x' : 'z',
      along = other(axis) === 0 ? 'x' : 'z';
    if (Math.abs(a.y - b.y) > 1e-5 || Math.abs(a[fixed] - b[fixed]) > 1e-5) {
      out.push(a, b);
      continue;
    }
    let spans = [
      [Math.min(a[along], b[along]), Math.max(a[along], b[along])] as [
        number,
        number,
      ],
    ];
    for (const c of contacts) {
      if (
        c.axis !== axis ||
        (c.topOnly && a.y < c.height - 0.0006) ||
        Math.abs(c.plane - a[fixed]) > 0.0006 ||
        a.y > c.height + 0.027
      )
        continue;
      const next: typeof spans = [];
      for (const [lo, hi] of spans) {
        if (lo < c.lo - 0.0006) next.push([lo, Math.min(hi, c.lo)]);
        if (hi > c.hi + 0.0006) next.push([Math.max(lo, c.hi), hi]);
      }
      spans = next;
    }
    for (const [lo, hi] of spans) {
      const u = a.clone(),
        v = a.clone();
      u[along] = lo;
      v[along] = hi;
      out.push(u, v);
    }
  }
  return out;
}
