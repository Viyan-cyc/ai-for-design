import { gunzipSync } from 'node:zlib';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { digest, directory, unpack, verifyCad } from './lib/cad-package.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';

import { ensureCadPython } from './lib/cad-python.mjs';
function smoke(root) {
  const cli = verifyCad(root);
  const { executable } = ensureCadPython({ mode: 'prepare', lockFile: process.platform === 'win32' ? join(root, 'win32-x64-cp312.txt') : undefined });
  const temp = mkdtempSync(join(tmpdir(), 'cad-smoke-'));
  try {
    const input = join(temp, 'test.dxf'),
      out = join(temp, 'result'),
      opts = join(temp, 'options.json');
    writeFileSync(
      input,
      [
        0,
        'SECTION',
        2,
        'HEADER',
        9,
        '$ACADVER',
        1,
        'AC1015',
        9,
        '$INSUNITS',
        70,
        4,
        0,
        'ENDSEC',
        0,
        'SECTION',
        2,
        'ENTITIES',
        0,
        'LINE',
        5,
        'A',
        8,
        'WALL',
        10,
        0,
        20,
        0,
        11,
        3000,
        21,
        0,
        0,
        'ENDSEC',
        0,
        'EOF',
      ].join('\n'),
    );
    writeFileSync(
      opts,
      JSON.stringify({
        version: 1,
        id: 'smoke',
        fragment: true,
        levels: [{ id: 'L1', name: 'test', elevation: 0, height: 3 }],
        wallWidth: 0.2,
        layerMap: { WALL: 'wall' },
      }),
    );
    const fixture = readFileSync(input, 'utf8');
    for (const version of ['AC1015', 'AC1032']) {
      const dest = out + version;
      writeFileSync(input, fixture.replace('AC1015', version));
      const r = spawnSync(process.execPath, [cli, 'convert', input, '--out', dest, '--options', opts], {
        cwd: temp,
        env: { ...process.env, SCENE3D_CAD_PYTHON: executable },
        timeout: 30000,
        windowsHide: true,
      });
      if (
        r.status !== 0 ||
        JSON.parse(readFileSync(join(dest, 'building.json'))).elements[0].path[1][0] !== 3
      )
        throw Error('CAD 冒烟测试失败');
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function syncCad(archive, expected, root = directory, postCheck = verifyCad) {
  const bytes = readFileSync(archive),
    { manifest, files } = unpack(bytes, expected);
  rejectLinkedPath(root);
  const parent = dirname(root);
  if (JSON.parse(readFileSync(join(parent, 'components-sync.json'))).package.version !== manifest.components)
    throw Error('组件版本不兼容');
  const lock = join(parent, '.cad-sync'),
    backup = join(parent, '.cad-previous');
  mkdirSync(lock);
  const stage = join(lock, 'next');
  let moved = false,
    installed = false;
  try {
    if (existsSync(backup)) throw Error('请先核对 .cad-previous 备份目录');
    mkdirSync(stage);
    for (const [name, data] of Object.entries(files)) writeFileSync(join(stage, name), data);
    writeFileSync(join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    writeFileSync(join(stage, 'tool.json.gz'), bytes);
    smoke(stage);
    if (existsSync(root)) {
      const old = join(root, 'tool.json.gz');
      const previous = digest(readFileSync(old));
      if (previous === '4ed5427724b5c23e9a208e78c8c8eb750c1ab63118a1e305d549c43f167bc8bc' || previous === 'c3ee0380b805220ca00fbaf575c3fca566286e474f236160b447120c36445cec' || previous === 'b882577c73bb101d81dbc95b576483dd61eed8644d23dbe6ce55fda31f108513') {
        const { files: prior, manifest: priorManifest } = JSON.parse(gunzipSync(readFileSync(old)));
        if (
          readdirSync(root).sort().join('|') !==
            [...Object.keys(prior), 'tool.json.gz', 'manifest.json'].sort().join('|') ||
          Object.entries(prior).some(([key, bytes]) => readFileSync(join(root, key), 'utf8') !== bytes) ||
          readdirSync(root).some((key) => !lstatSync(join(root, key)).isFile()) ||
          JSON.stringify(JSON.parse(readFileSync(join(root, 'manifest.json')))) !==
            JSON.stringify({ ...priorManifest, sha256: previous })
        )
          throw Error('旧版目录已修改');
      } else verifyCad(root);
      renameSync(root, backup);
      moved = true;
    }
    renameSync(stage, root);
    installed = true;
    postCheck(root);
  } catch (e) {
    if (installed) renameSync(root, stage);
    if (moved) renameSync(backup, root);
    throw e;
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
  if (moved) rmSync(backup, { recursive: true, force: true });
  return manifest;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [file, sha] = process.argv.slice(2);
  if (!file || !sha) throw Error('sync-cad.mjs <archive> <sha256>');
  console.log(syncCad(file, sha));
}
