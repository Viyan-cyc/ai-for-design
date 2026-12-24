import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, readFileSync, writeFileSync, cpSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const run = promisify(execFile);
const config = JSON.parse(readFileSync('skills/generate-3d-scene/references/python-runtime.json'));
const platform = process.platform + '-' + process.arch;
const assets = process.env.CAD_TEST_MIRROR_ASSETS;
test('CAD pins three standalone builds and the internal index', () => {
  assert.equal(config.index, 'http://mirrors.tools.huawei.com/pypi/simple');
  assert.equal(new URL(config.mirror).hostname, 'uv.tool.huawei.com');
  for (const key of ['win32-x64', 'darwin-arm64', 'darwin-x64']) {
    const entry = config.platforms[key];
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert(new URL(entry.file, config.mirror).href.startsWith(config.mirror + config.build + '/'));
    assert(entry.file.includes('cpython-' + config.version + '%2B' + config.build));
  }
});

// Supply the matching runtime.tar.gz and wheels/ in CAD_TEST_MIRROR_ASSETS.
test('cold start, integrity rejection, check-only and offline reuse',
  { skip: !assets, timeout: 480000 }, async (t) => {
    const base = mkdtempSync(join(tmpdir(), 'cad-mirror-test-'));
    t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
    t.diagnostic(base);
    const skill = join(base, 'skill');
    cpSync('skills/generate-3d-scene', skill, { recursive: true });
    const entry = config.platforms[platform];
    const tar = readFileSync(join(assets, 'runtime.tar.gz'));
    const wheels = join(assets, 'wheels');
    const files = readdirSync(wheels).filter(f => f.endsWith('.whl'));
    const requests = [];
    let damaged = true;
    const server = createServer((req, res) => {
      const url = req.url;
      requests.push(url);
      if (url === '/' + entry.file) {
        if (damaged) { const copy = Buffer.from(tar); copy[0] ^= 1; return res.end(copy); }
        return res.end(tar);
      }
      if (url.startsWith('/simple/')) {
        const name = url.split('/')[2].replaceAll('-', '_');
        res.setHeader('Content-Type', 'text/html');
        return res.end(files.filter(f => f.startsWith(name + '-')).map(f => '<a href="/' + f + '">' + f + '</a>').join(' '));
      }
      if (files.includes(url.slice(1))) return res.end(readFileSync(join(wheels, url.slice(1))));
      res.writeHead(404).end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const mirror = 'http://127.0.0.1:' + server.address().port + '/';
    writeFileSync(join(skill, 'references/python-runtime.json'), JSON.stringify({ ...config, mirror, index: mirror + 'simple' }));
    const env = { ...process.env, SCENE3D_ENV_DIR: join(base, 'cache') };
    for (const key of Object.keys(env))
      if (/^(path|SCENE3D_CAD_.*|PIP_.*)$/i.test(key)) delete env[key];
    env.PATH = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32') : join(base, 'empty');
    const invoke = (...args) => run(process.execPath, [join(skill,'scripts/ensure-cad-env.mjs'), ...args], { env });
    await assert.rejects(invoke('--check'), /PYTHON_MISSING/);
    await assert.rejects(invoke('--prepare','--offline'), /PYTHON_MISSING/);
    assert.equal(requests.length, 0);
    assert(!existsSync(env.SCENE3D_ENV_DIR));
    await assert.rejects(invoke('--prepare'), /SHA256/);
    damaged = false;
    const prepared = JSON.parse((await invoke('--prepare')).stdout);
    assert.equal(prepared.reused, false);
    assert.equal(prepared.version, config.version);
    assert.equal(requests.filter(url => url.endsWith('.whl')).length, 5);
    const count = requests.length;
    const cached = JSON.parse((await invoke('--prepare','--offline')).stdout);
    assert.equal(cached.reused, true);
    assert.equal(cached.executable, prepared.executable);
    assert.equal(requests.length, count);
  });
