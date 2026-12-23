import test from 'node:test';
import assert from 'node:assert/strict';
import {
  wallRuns,
  clipContacts,
} from '../../skills/generate-3d-scene/extensions/architecture/wall-runs.ts';

const wall = (id, x, z, u, v, doors = []) => ({
  id,
  kind: 'wall',
  levelId: 'L1',
  path: [
    [x, 0, z],
    [u, 0, v],
  ],
  width: 0.2,
  height: 3,
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  doors,
  close: false,
});
const point = (x, z, y = 3) => ({
  x,
  y,
  z,
  clone() {
    return { ...this };
  },
});
const line = (y = 3) => [point(-1, 0.1, y), point(1, 0.1, y)];

test('straight and reversed segments join through a corner without relocating openings', () => {
  const hole = { segment: 0, offset: 0.2, width: 0.5 };
  const input = [
    wall('a', 0, 0, 1, 0),
    wall('b', 3, 0, 1, 0, [hole]),
    wall('c', 3, 0, 3, 2, [hole]),
  ];
  const original = structuredClone(input);
  const {
    members: [run],
  } = wallRuns(input);
  assert.deepEqual(run.path, [
    [0, 0, 0],
    [3, 0, 0],
    [3, 0, 2],
  ]);
  assert.deepEqual(run.doors, [
    { ...hole, offset: 2.3 },
    { ...hole, segment: 1 },
  ]);
  assert.deepEqual(input, original);
});

test('continuous through wall and trimmed branches remove only the contact span', () => {
  const { members, contacts } = wallRuns([
    wall('l', -1, 0, 0, 0),
    wall('r', 0, 0, 1, 0),
    wall('t', 0, 0, 0, 2, [{ segment: 0, offset: 0.5, width: 0.8 }]),
    wall('b', 0, -1, 0, 0),
  ]);
  assert.equal(members.length, 3);
  assert.equal(members[1].path[0][2], 0.1);
  assert.equal(members[1].doors[0].offset, 0.4);
  assert.deepEqual(
    clipContacts(line(), contacts).map((v) => v.x),
    [-1, -0.1, 0.1, 1],
  );
  assert.equal(
    clipContacts([point(-0.1, 0.1), point(0.1, 0.1)], contacts).length,
    0,
  );
});

test('door at a joint keeps its host and lower reveal', () => {
  const { members, contacts } = wallRuns([
    wall('l', -1, 0, 0, 0),
    wall('r', 0, 0, 1, 0),
    wall('t', 0, 0, 0, 2, [{ segment: 0, offset: 0.05, width: 0.8 }]),
  ]);
  assert.equal(members[1].path[0][2], 0);
  assert.equal(clipContacts(line(2), contacts).length, 2);
  assert.equal(clipContacts(line(), contacts).length, 4);
});

test('closed loop is represented once and authored radii are preserved', () => {
  const round = { ...wall('r', 0, 0, 1, 0), radius: 0.3 };
  const { members } = wallRuns([
    wall('a', 0, 0, 1, 0),
    wall('b', 1, 0, 1, 1),
    wall('c', 1, 1, 0, 1),
    wall('d', 0, 1, 0, 0),
    round,
  ]);
  assert.equal(members[0], round);
  assert.equal(members[1].close, true);
  assert.equal(members[1].path.length, 4);
});
