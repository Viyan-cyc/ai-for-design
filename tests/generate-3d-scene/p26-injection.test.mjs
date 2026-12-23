import { modules } from './architecture-deps.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
const skill = path.resolve('skills/generate-3d-scene');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'injection-'));
const run = (name, ...args) =>
  execFileSync(process.execPath, [path.join(skill, 'scripts', name + '.mjs'), ...args], { stdio: 'pipe' });
const fixture = path.resolve('benchmarks/cad-architecture-p2/visual-restore/fixtures/single.json');
const make = (name) => {
  run('init', root, '--name', name, '--profile', 'empty', '--assets', 'referenced', '--deps', 'skip', '--defer-build');
  const dir = path.join(root, name, 'source');
  fs.symlinkSync(
    modules,
    path.join(dir, 'node_modules'),
    'junction',
  );
  return dir;
};
test('empty profile accepts architecture and repeat preserves edits', () => {
  const dir = make('building');
  run('enable-architecture', dir, fixture);
  const scene = path.join(dir, 'public/data/scene.json');
  const data = JSON.parse(fs.readFileSync(scene));
  assert(data.architecture.length);
  data.meta.name = 'edited';
  fs.writeFileSync(scene, JSON.stringify(data));
  run('enable-architecture', dir, fixture);
  assert.equal(JSON.parse(fs.readFileSync(scene)).meta.name, 'edited');
});

import {
  commitInjection,
  planInjection,
  plannedFile,
} from '../../skills/generate-3d-scene/scripts/lib/template-injection.mjs';
const read = (p) => fs.readFileSync(p, 'utf8');
const files = Object.fromEntries(
  [
    'src/3d/scene-profile.ts',
    'src/3d/create-scene.ts',
    'src/editor/edit-main.ts',
    'src/editor/EditApp.vue',
    'src/editor/LayoutGizmo.ts',
    'src/editor/Bridge.ts',
    'src/editor/SaveService.ts',
    'vite.config.ts',
  ].map((p) => [
    p,
    read(path.join(skill, p.endsWith('scene-profile.ts') ? 'scripts/scaffolds/empty-profile.ts' : 'template/' + p)),
  ]),
);
test('missing and duplicate registration, editor, save and map hooks fail before writing', () => {
  const plan = planInjection(files, 'architecture');
  assert.deepEqual(plan.changes.map(c => c.path),['src/3d/scene-profile.ts','src/3d/create-scene.ts']);
  for (const p of Object.keys(files).filter(name=>name.startsWith('src/editor/'))) {
    assert.throws(()=>planInjection({...files,[p]:''},'architecture'),new RegExp(p));
    assert.throws(()=>planInjection({...files,[p]:files[p]+files[p]},'architecture'),new RegExp(p));
  }
  for (const { path: p } of plan.changes) {
    assert.throws(() => planInjection({ ...files, [p]: '' }, 'architecture'), new RegExp(p));
    assert.throws(() => planInjection({ ...files, [p]: files[p] + '\n' + files[p] }, 'architecture'), new RegExp(p));
  }
  const entry = 'src/3d/create-scene.ts';
  for (const key of [entry, 'vite.config.ts']) {
    assert.throws(() => planInjection({ ...files, [key]: '' }, 'map'));
    assert.throws(() => planInjection({ ...files, [key]: files[key] + '\n' + files[key] }, 'map'));
  }
  const legacy = files[entry].replace(
    /if \(data\.map\) \{\s*throw new Error\('地图能力未启用，请先运行 enable-map\.mjs'\);\s*\}/,
    "if (data.map) throw new Error('地图能力未启用，请先运行 enable-map.mjs');",
  );
  assert(planInjection({ ...files, [entry]: legacy }, 'map').changes[0].contents.includes('await createMapScene'));
});
test('preflight and rollback protect unrelated edits', () => {
  const a = path.join(root, 'first.txt'),
    b = path.join(root, 'last.txt');
  fs.writeFileSync(a, 'a');
  fs.writeFileSync(b, 'changed');
  assert.throws(() => commitInjection([plannedFile(a, 'a', 'x'), plannedFile(b, 'b', 'y')]), /文件已变化/);
  assert.equal(read(a), 'a');
  assert.equal(read(b), 'changed');
  assert.throws(() =>
    commitInjection([plannedFile(a, 'a', 'x'), plannedFile(path.join(root, 'rollback', 'bad'), null, undefined)]),
  );
  assert.equal(read(a), 'a');
  assert(!fs.existsSync(path.join(root, 'rollback')));
});
test('incompatible save target never writes partial architecture', () => {
  const dir = make('conflict'),
    save = path.join(dir, 'src/editor/SaveService.ts');
  fs.appendFileSync(save, '\nthis.bridge.restoreSnapshot(scene);\n');
  const snap = (folder=dir) => fs.readdirSync(folder,{withFileTypes:true}).flatMap(item=>{
    const file=path.join(folder,item.name);
    if(item.isSymbolicLink())return [[file,fs.readlinkSync(file)]];
    return item.isDirectory()?[[file],...snap(file)]:[[file,fs.readFileSync(file)]];
  });
  const before = snap();
  assert.throws(() => run('enable-architecture', dir, fixture), /SaveService/);
  assert.deepEqual(snap(), before);
});
