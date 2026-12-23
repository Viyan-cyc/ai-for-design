import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  mkdirSync,
  cpSync,
  existsSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  readdirSync,
} from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { syncCad } from '../../skills/generate-3d-scene/scripts/sync-cad.mjs';
import { digest, verifyCad } from '../../skills/generate-3d-scene/scripts/lib/cad-package.mjs';
import { importDxf } from '../../skills/generate-3d-scene/scripts/import-dxf.mjs';
const skill = fileURLToPath(new URL('../../skills/generate-3d-scene/', import.meta.url));
const sample = fileURLToPath(new URL('../../benchmarks/cad-architecture-p3/p33/R02/', import.meta.url));
const input = join(sample, 'input.dxf');
const opts = join(sample, 'options.json');
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'CAD 独立 校验-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('damaged archive, bad version, invalid smoke and post-swap failure retain working group', (t) => {
  const dir = temporary(t),
    root = join(dir, 'cad'),
    file = join(dir, 'test.gz');
  cpSync(join(skill, 'vendor/components-sync.json'), join(dir, 'components-sync.json'));
  const bytes = readFileSync(join(skill, 'vendor/cad/tool.json.gz'));
  const sha = digest(bytes);
  writeFileSync(file, bytes);
  syncCad(file, sha, root);
  const probe = () => digest(readFileSync(verifyCad(root)));
  const original = probe();
  assert.throws(
    () =>
      syncCad(file, sha, root, () => {
        throw Error('rollback');
      }),
    /rollback/,
  );
  assert.equal(probe(), original);
  writeFileSync(file, bytes.subarray(1));
  assert.throws(() => syncCad(file, sha, root), /摘要/);
  for (const [edit, msg] of [
    [(m) => (m.manifest.version = '9'), /版本/],
    [(m) => (m.files['cli.mjs'] = 'broken'), /损坏/],
    [
      (m) => {
        m.files['cli.mjs'] = 'process.exit(4)';
        m.manifest.files['cli.mjs'] = digest(m.files['cli.mjs']);
      },
      /冒烟/,
    ],
  ]) {
    const obj = JSON.parse(gunzipSync(bytes));
    edit(obj);
    const data = gzipSync(JSON.stringify(obj));
    writeFileSync(file, data);
    assert.throws(() => syncCad(file, digest(data), root), msg);
    assert.equal(probe(), original);
  }
  assert(!readdirSync(dir).some((n) => n.startsWith('.cad-')));
});
test('non-ready import and repeat leave edits untouched', (t) => {
  const dir = temporary(t),
    out = join(dir, '第一次 审阅');
  const result = importDxf(input, { options: join(sample, 'initial.json'), out });
  assert.equal(result.exit, 2);
  assert.match(result.summary, /SWING/);
  assert(!existsSync(join(out, 'light')));
  const note = join(out, 'user.txt');
  writeFileSync(note, 'manual');
  assert.throws(() => importDxf(input, { out, options: opts }), /覆盖/);
  assert.throws(() => importDxf(input, { out: join(out, 'nested'), previous: out, options: opts }), /上版/);
  assert.equal(readFileSync(note, 'utf8'), 'manual');
});
test('build failure cleans staging without overwriting previous files', (t) => {
  const dir = temporary(t),
    scripts = join(dir, 'scripts'),
    out = join(dir, 'output');
  mkdirSync(join(scripts, 'lib'), { recursive: true });
  for (const file of ['import-dxf.mjs', 'lib/plain-path.mjs', 'lib/cad-import.mjs', 'lib/cad-review.mjs', 'lib/cad-geometry.mjs', 'lib/cad-audit.mjs', 'lib/cad-package.mjs', 'lib/cad-python.mjs'])
    cpSync(join(skill, 'scripts', file), join(scripts, file));
  cpSync(join(skill, 'vendor/cad'), join(dir, 'vendor/cad'), { recursive: true });
  writeFileSync(join(scripts, 'init.mjs'), 'throw Error("fixture build failure")');
  const result = spawnSync(
    process.execPath,
    [join(scripts, 'import-dxf.mjs'), input, '--options', opts, '--out', out],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 4);
  assert.match(result.stderr, /fixture build failure/);
  assert(!existsSync(out));
  assert(!readdirSync(dir).some((n) => n.startsWith('.cad-')));
});
