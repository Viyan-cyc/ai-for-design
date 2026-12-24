import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { acquireCadGuard, ensureCadPython } from '../../skills/generate-3d-scene/scripts/lib/cad-python.mjs';
const lock = new URL(
  process.platform === 'darwin'
    ? '../../skills/generate-3d-scene/scripts/lib/darwin-' + process.arch + '-cp312.txt'
    : '../../skills/generate-3d-scene/vendor/cad/win32-x64-cp312.txt',
  import.meta.url,
);
const throws = (args, code) => assert.throws(() => ensureCadPython(args), { code });
test('generation-only CAD Python preflight never falls back from invalid explicit path', () => {
  throws({ pythonPath: 'relative.exe' }, 'PYTHON_PATH');
  throws({ pythonPath: join(tmpdir(), 'absent-python-351.exe') }, 'PYTHON_MISSING');
});
test('no network preparation on check or missing offline source', (t) => {
  const envRoot = mkdtempSync(join(tmpdir(), 'CAD 空 格-'));
  t.after(() => rmSync(envRoot, { recursive: true, force: true }));
  const spec = { envRoot, offline: true, wheelhouse: null };
  throws(spec, 'CAD_ENV_MISSING');
  throws({ ...spec, mode: 'prepare' }, 'CAD_WHEELS');
  const lockFile = join(envRoot, 'wrong.txt');
  writeFileSync(lockFile, 'ezdxf>=1');
  throws({ ...spec, lockFile }, 'CAD_LOCK');
});
test(
  'offline wheel cache, process lock, repair, hash rejection',
  { skip: !process.env.SCENE3D_CAD_WHEELHOUSE, timeout: 360000 },
  (t) => {
    const envRoot = mkdtempSync(join(tmpdir(), '离线 CAD-'));
    t.after(() => rmSync(envRoot, { recursive: true, force: true }));
    const opts = { envRoot, mode: 'prepare', offline: true };
    const info = ensureCadPython(opts);
    assert.equal(info.reused, false);
    const warm = ensureCadPython({ ...opts, wheelhouse: null });
    assert.equal(warm.executable, info.executable);
    assert.equal(warm.reused, true);
    const dir = dirname(dirname(dirname(info.executable)));
    const guard = join(dir, 'preparing');
    mkdirSync(guard);
    const pointer = join(dir, 'current.json');
    writeFileSync(pointer, 'broken');
    throws({ ...opts, waitMs: 0 }, 'CAD_BUSY');
    rmSync(guard, { recursive: true });
    const repaired = ensureCadPython(opts);
    assert.notEqual(repaired.executable, info.executable);
    assert(statSync(info.executable).isFile());
    const lockFile = join(envRoot, 'bad-hash.txt');
    writeFileSync(lockFile, readFileSync(lock, 'utf8').replace(/sha256:\w{64}/, 'sha256:' + '0'.repeat(64)));
    throws({ ...opts, lockFile }, 'CAD_WHEELS');
    assert.equal(ensureCadPython(opts).executable, repaired.executable);
  },
);

test('concurrent CAD preparation waits for publication without taking another writer lock', async t => {
  const { Worker } = await import('node:worker_threads');
  const root = mkdtempSync(join(tmpdir(),'cad-lock-test-'));
  const guard = join(root,'preparing');
  mkdirSync(guard);
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  assert.throws(()=>acquireCadGuard(guard,()=>null,5),{code:'CAD_BUSY'});
  assert(statSync(guard).isDirectory());
  const worker = new Worker(`
    const {workerData} = require('node:worker_threads');
    const fs = require('node:fs');
    fs.writeFileSync(workerData.file,'published');
    fs.rmdirSync(workerData.guard);
  `, {eval:true,workerData:{guard,file:join(root,'ready')}});
  t.after(()=>worker.terminate());
  const ready = acquireCadGuard(guard,()=>readFileSync(join(root,'ready'),'utf8'),5000);
  assert.equal(ready,'published');
});
