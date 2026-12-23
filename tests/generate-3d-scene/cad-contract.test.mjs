// P3.1 protocol rehearsal only. No DXF parser or production import.
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { componentArchiveEntries } from '../../skills/generate-3d-scene/scripts/lib/component-archive.mjs';
import { toArchitectureNodes } from '../../skills/generate-3d-scene/extensions/architecture/adapter.mjs';

const skill = new URL('../../skills/generate-3d-scene/', import.meta.url);
const lib = new URL('../../../3d-components/', import.meta.url);
const root = new URL('tests/cad/fixtures/', lib);
const read = (name, dir = root) => readFileSync(new URL(name, dir));
const json = (name, dir) => JSON.parse(read(name, dir));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = json('vendor/components-sync.json', skill).package;
const archive = read(manifest.path, skill);
assert.equal(sha(archive), manifest.sha256);
const entries = componentArchiveEntries(archive);
const entry = 'dist/cjs/architecture.cjs';
assert.equal(sha(read(entry, lib)), sha(entries.get('package/' + entry)));
const api = createRequire(import.meta.url)(fileURLToPath(new URL(entry, lib)));

function fixture(status, exit) {
  const file = name => status + '/' + name;
  const has = name => existsSync(new URL(file(name), root));
  return {
    exit,
    report: json(file('report.json')),
    building: has('building.json') ? json(file('building.json')) : undefined,
    sources: has('sources.json') ? json(file('sources.json')) : undefined,
    overlay: has('overlay.svg') ? read(file('overlay.svg')).toString() : undefined,
  };
}

// The only sink is an in-memory spy. All rejection checks precede it.
function consume({ exit, report: r, building, sources, overlay }, sink) {
  assert.equal(r?.version, 1, 'protocol');
  assert.equal(r.inputSha256, sha(read('L01.dxf')), 'input');
  assert.equal(r.optionsSha256, sha(read('options.json')), 'options');
  const status = new Map([[0, 'ready'], [2, 'needs-confirmation'], [3, 'unsupported'], [4, 'failed']]);
  assert(status.has(exit) && r.status === status.get(exit), 'exit');
  const { total, used, ignored, unresolved } = r.entities;
  assert.equal(used + ignored + unresolved, total);
  if (exit !== 0) {
    assert.equal(building, undefined, 'unexpected building');
    assert(r.issues.some(i => i.severity === 'blocking' && i.reason && i.action));
    return r.status;
  }
  assert(!r.issues.some(i => i.severity === 'blocking'), 'blocked');
  assert.equal(r.unit, 'mm');
  assert(overlay?.includes('id="original"') && overlay.includes('id="expected"'), 'overlay');
  assert(api.validateBuilding(building).ok, 'building');
  assert.deepEqual(Object.keys(sources).sort(), building.elements.map(e => e.id).sort(), 'sources');
  const project = ([a,b,c,d,e,f], [x,y]) => [a*x+b*y+c,d*x+e*y+f];
  for (const item of building.elements) {
    const { forward, inverse } = r.transforms[item.levelId];
    const [source] = sources[item.id];
    assert(source.handle && source.layer);
    const points = source.points.map(p => {
      const result = project(forward, p);
      assert.deepEqual(project(inverse, result), p);
      return result;
    });
    if (item.kind === 'wall') {
      assert.deepEqual(item.path.map(([x,,z]) => [x+item.position[0], z+item.position[2]]), points);
    } else {
      const [[x,z],[u,v]] = points;
      const part = api.resolveParts(building).find(p => p.id === item.id);
      assert.deepEqual(part.position, [(x+u)/2, item.sill, (z+v)/2]);
      assert.equal(item.width, Math.hypot(x-u,z-v));
    }
  }
  sink(toArchitectureNodes(building, {}, api));
  return r.status;
}

test('four manually authored LINE records agree with source references', () => {
  const drawing = read('L01.dxf').toString();
  assert.equal(drawing.split('\nLINE\n').length, 5);
  for (const [source] of Object.values(json('ready/sources.json'))) {
    const [[x,y],[u,v]] = source.points;
    const record = [0,'LINE',5,source.handle,100,'AcDbEntity',8,source.layer,
      100,'AcDbLine',10,x,20,y,30,0,11,u,21,v,31,0];
    assert(drawing.includes(record.join('\n')));
  }
});

test('L01 matches independent dimensions and resolves via the existing adapter', () => {
  const result = fixture('ready', 0);
  const truth = json('../../benchmarks/cad-architecture-p3/samples/L01.json', skill);
  assert.deepEqual(api.resolveParts(result.building).map(p => p.position), truth.positions);
  assert.deepEqual(result.building.elements.map(p => p.id), truth.ids);
  const [south,east,door,window] = result.building.elements;
  assert.deepEqual([south,east].map(w => w.path.map(([x,,z]) =>
    [x+w.position[0], z+w.position[2]])), truth.wallsXZ);
  assert.deepEqual([door,window].map(o => [o.wallId,o.offset,o.offset+o.width]), truth.openingSpans);
  assert.deepEqual([door.kind,window.kind], truth.openingKinds);
  assert.deepEqual(result.building.levels, json('options.json').levels);
  const writes = [];
  assert.equal(consume(result, nodes => writes.push(nodes)), 'ready');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].length, 6);
});

for (const [name, exit] of [['needs-confirmation',2], ['unsupported',3], ['failed',4]]) {
  test(name + ' stops before handoff', () => {
    assert.equal(consume(fixture(name, exit), () => assert.fail('unexpected handoff')), name);
  });
}

for (const [reason, change] of [
  ['protocol', x => x.report.version++],
  ['input', x => x.report.inputSha256 = '0'.repeat(64)],
  ['options', x => x.report.optionsSha256 = '0'.repeat(64)],
  ['exit', x => x.exit = 2],
  ['blocked', x => x.report.issues.push({ severity: 'blocking' })],
  ['building', x => x.building.elements[2].wallId = 'absent'],
  ['sources', x => delete x.sources.window],
  ['overlay', x => delete x.overlay],
  ['unexpected building', x => Object.assign(x, {exit:4, report:fixture('failed',4).report})],
]) {
  test('reject ' + reason, () => {
    const result = fixture('ready', 0);
    change(result);
    let writes = 0;
    assert.throws(() => consume(result, () => writes++), new RegExp(reason));
    assert.equal(writes, 0);
  });
}
