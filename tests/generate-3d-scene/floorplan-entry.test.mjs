import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { planImageInfo } from '../../skills/generate-3d-scene/scripts/lib/plan-image-info.mjs';

const cli = 'skills/generate-3d-scene/scripts/prepare-floorplan.mjs';
const inputs = 'benchmarks/floorplan-to-3d/inputs';
const image = join(inputs, 'home.png');
const env = { ...process.env, PATH: '' };
const run = (...args) =>
  execFileSync(process.execPath, [cli, image, ...args], {
    env,
    encoding: 'utf8',
  });

test('multimodal study uses the supplied walls without invoking Python', () => {
  const info = JSON.parse(run('--info'));
  const dir = mkdtempSync(join(tmpdir(), 'plan-reading-'));
  const reading = join(dir, 'reading.json');
  const out = join(dir, 'project');
  const walls = [{ a: [50, 50], b: [200, 50], width: 8, openings: [] }];
  writeFileSync(
    reading,
    JSON.stringify({ ...info, reason: 'wall test', walls }),
  );
  run('--reading', reading, '--study', '--out', out);
  const data = JSON.parse(readFileSync(join(out, 'review/evidence.json')));
  assert.deepEqual(data.walls, walls);
  assert.equal(data.mpp, 0.02);
  assert.equal(data.method, 'reading');
  assert(!existsSync(join(out, 'source')));
});

test('missing reading never silently switches to Python', () => {
  const out = join(tmpdir(), 'missing-reading-' + process.pid);
  const r = spawnSync(process.execPath, [cli, image, '--out', out], {
    env,
    encoding: 'utf8',
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /多模态.*--reading/);
  assert(!existsSync(out));
});

test('JPEG EXIF orientation and PNG image limits are checked without decoding', () => {
  const jpg = readFileSync(join(inputs, 'recess.jpg'));
  const {
    size: [w, h],
  } = planImageInfo(jpg);
  const app1 = Buffer.from(
    'ffe1002245786966000049492a0008000000010012010300010000000600000000000000',
    'hex',
  );
  assert.deepEqual(
    planImageInfo(Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]))
      .size,
    [h, w],
  );
  const png = readFileSync(image);
  png.writeUInt32BE(10001, 16);
  assert.throws(() => planImageInfo(png));
  assert.throws(() => planImageInfo(Buffer.from('bad')));
});

test('removed detector and unbound study cannot produce projects', () => {
  for (const flag of ['--python', '--study']) {
    const out = join(tmpdir(), 'rejected-' + process.pid + flag);
    const result = spawnSync(process.execPath, [cli, image, flag, '--out', out], { env });
    assert.notEqual(result.status, 0);
    assert(!existsSync(out));
  }
});
