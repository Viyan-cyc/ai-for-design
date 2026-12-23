import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { componentArchiveEntries } from '../../skills/generate-3d-scene/scripts/lib/component-archive.mjs';
import { toArchitectureNodes } from '../../skills/generate-3d-scene/extensions/architecture/adapter.mjs';
import { readDxf } from '../../../3d-components/src/cad/read-dxf.ts';
import { normalizeDrawing } from '../../../3d-components/src/cad/normalize.ts';
import { reconstruct } from '../../../3d-components/src/cad/reconstruct.ts';
import { evaluate } from '../../../3d-components/tools/cad/evaluate.mjs';

const lib = new URL('../../../3d-components/', import.meta.url);
const skill = new URL('../../skills/generate-3d-scene/', import.meta.url);
const samples = new URL('../../benchmarks/cad-architecture-p3/p33/', import.meta.url);
const read = (file, root = samples) => readFileSync(new URL(file, root));
const load = (file, root) => JSON.parse(read(file, root));
const hash = (data) => createHash('sha256').update(data).digest('hex');
const manifest = load('vendor/components-sync.json', skill).package;
const archive = read(manifest.path, skill);
assert.equal(hash(archive), manifest.sha256);
const entries = componentArchiveEntries(archive);
for (const [path, bytes] of entries)
  if (path.startsWith('package/dist/cjs/')) assert.equal(hash(read(path.slice(8), lib)), hash(bytes), path);
const api = createRequire(import.meta.url)(fileURLToPath(new URL('dist/cjs/architecture.cjs', lib)));
function run(id, settings = 'options', adjust = () => {}) {
  const bytes = id === 'L01' ? read('tests/cad/fixtures/L01.dxf', lib) : read(id + '/input.dxf');
  const config = read(id + '/' + settings + '.json');
  const options = JSON.parse(config);
  const plan = normalizeDrawing(readDxf(bytes), options);
  adjust(plan, options);
  return reconstruct(plan, { ...options, inputSha256: hash(bytes), optionsSha256: hash(config) });
}
for (const id of ['L01', 'R02', 'M03'])
  test(id + ' deterministic DXF -> validated nodes -> source handles', () => {
    const answer = run(id);
    assert.equal(answer.exit, 0);
    assert.deepEqual(answer, run(id));
    for (const key of ['report', 'sources', 'building'])
      assert.deepEqual(JSON.parse(JSON.stringify(answer[key])), load(id + '/result/' + key + '.json'));
    const { building, sources } = answer;
    assert(api.validateBuilding(building).ok);
    const metrics = evaluate(building, load(id + '/truth.json'));
    assert(metrics.pass);
    assert.deepEqual(metrics, load(id + '/metrics.json'));
    const nodes = toArchitectureNodes(building, {}, api);
    const picks = load(id + '/picks.json');
    assert.equal(Object.keys(picks).length, building.elements.length);
    for (const n of nodes.filter((n) => n.params.part)) {
      assert.deepEqual(picks[n.id], sources[n.params.part.id]);
      assert(picks[n.id].every((s) => s.handle && s.points.length >= 2));
      assert(
        nodes.some(
          (row) =>
            row.id === n.parentId &&
            row.position[1] === building.levels.find((l) => l.id === n.params.part.levelId).elevation,
        ),
      );
    }
  });
test('R02 unknown layer requires explicit mapping, preserves double-edge and duplicate references', () => {
  const initial = run('R02', 'initial');
  assert.equal(initial.exit, 2);
  assert.equal(initial.building, undefined);
  assert.deepEqual(initial.report.issues, load('R02/before/report.json').issues);
  assert.deepEqual(initial.report.issues[0].refs, ['A8']);
  const final = run('R02');
  assert.deepEqual(
    final.sources['L1-wall-A5'].map((s) => s.handle),
    ['A5', 'A6'],
  );
  assert.deepEqual(
    final.sources['L1-wall-A0'].map((s) => s.handle),
    ['A0', 'A7'],
  );
  assert.equal(final.report.entities.unresolved, 0);
});
test('missing exterior wall and shifted floor are blocked', () => {
  const missing = run('R02', 'options', (p) => {
    p.shapes = p.shapes.filter((s) => s.handle !== 'A1');
  });
  assert.equal(missing.report.issues[0].code, 'MISSING_WALL');
  const bad = run('M03', 'options', (_, o) => {
    for (const frame of Object.values(o.frames)) if (frame.levelId === 'L2') frame.origin[0] += 0.2;
  });
  assert.equal(bad.report.issues[0].code, 'LEVEL_UNALIGNED');
  assert.equal(bad.building, undefined);
});
