import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareCadImport } from '../../skills/generate-3d-scene/scripts/lib/cad-import.mjs';

const text = readFileSync(
  new URL('../../../3d-components/tests/cad/fixtures/L01.dxf', import.meta.url),
  'utf8',
);
const unknown = text.replace('$INSUNITS\n70\n4', '$INSUNITS\n70\n0');
const calibration = {
  points: [
    [0, 0],
    [6000, 0],
  ],
  metres: 6,
};
function run(t, source, settings = {}) {
  const root = mkdtempSync(join(tmpdir(), '标定 样例-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const input = join(root, '图纸 01.dxf');
  writeFileSync(input, source);
  function preview(opts, name) {
    const out = join(root, name),
      optionsPath = join(root, name + '.json');
    writeFileSync(optionsPath, JSON.stringify({ version: 1, ...opts }));
    const result = prepareCadImport(input, { out, optionsPath });
    const report = JSON.parse(readFileSync(result.reportPath));
    const files = readdirSync(out);
    assert(
      files.every((f) =>
        ['report.json', 'sources.json', 'drawing.json', 'overlay.svg', 'summary.txt'].includes(f),
      ),
    );
    assert.notEqual(report.status, 'ready');
    return { ...result, report };
  }
  return { ...preview(settings, '初次'), preview };
}
test('unknown units, two-point correction, previous result protected', (t) => {
  const a = run(t, unknown);
  assert.equal(a.report.issues[0].code, 'UNIT_UNKNOWN');
  assert.equal(a.report.metresPerUnit, null);
  const first = readFileSync(a.overlayPath, 'utf8');
  assert.match(first, /未标定/);
  const b = a.preview(
    { calibration, ignoreLayers: ['DOOR'], levels: [{ id: 'F1', elevation: 3, height: 3, name: '一楼' }] },
    '修正',
  );
  assert.equal(b.exit, 2);
  assert.equal(b.report.entities.ignored, 1);
  assert.match(b.summary, /F1 3 m/);
  assert.match(b.summary, /排除 DOOR/);
  assert.match(readFileSync(b.overlayPath, 'utf8'), /6.000 × 4.000 m/);
  assert.throws(() => a.preview({ calibration }, '初次'), /未使用/);
  assert.equal(readFileSync(a.overlayPath, 'utf8'), first);
});
test('conflict requires explicit confirmation', (t) => {
  const a = run(t, text, { unit: 'm' });
  assert.equal(a.report.issues[0].code, 'UNIT_CONFLICT');
  assert.equal(a.report.metresPerUnit, null);
  const b = a.preview({ unit: 'm', calibration, confirmScale: true }, '确认');
  assert.equal(b.report.metresPerUnit, 0.001);
  assert.equal(b.report.issues[0].severity, 'warning');
});
test('known header, no options', (t) => {
  const a = run(t, text);
  assert.equal(a.report.metresPerUnit, 0.001);
  assert.equal(a.report.status, 'needs-confirmation');
  assert.equal(a.report.issues[0].code, 'PREVIEW_ONLY');
  assert.equal(a.report.entities.used, 4);
});
for (const [name, source, settings, code, exit] of [
  [
    'identical points',
    unknown,
    {
      calibration: {
        points: [
          [0, 0],
          [0, 0],
        ],
        metres: 1,
      },
    },
    'INVALID_CALIBRATION',
    4,
  ],
  ['zero distance', unknown, { calibration: { ...calibration, metres: 0 } }, 'INVALID_CALIBRATION', 4],
  ['truncated', text.slice(0, -8), {}, 'MALFORMED', 4],
  ['binary', 'AutoCAD Binary DXF', {}, 'BINARY_DXF', 3],
  ['version', text.replace('AC1015', 'AC1027'), {}, 'VERSION_UNSUPPORTED', 3],
  ['long line', 'a'.repeat(65537), {}, 'LIMIT_EXCEEDED', 3],
  [
    'cycle',
    text.replace(
      '2\nENTITIES',
      '2\nBLOCKS\n0\nBLOCK\n2\nA\n0\nINSERT\n2\nA\n0\nENDBLK\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nINSERT\n2\nA\n10\n0\n20\n0',
    ),
    {},
    'BLOCK_CYCLE',
    4,
  ],
])
  test(name, (t) => {
    const a = run(t, source, settings);
    assert.equal(a.exit, exit);
    assert.equal(a.report.issues[0].code, code);
    assert(a.report.issues[0].refs.length);
    assert.equal(a.overlayPath, undefined);
  });
