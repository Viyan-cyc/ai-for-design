import { modules } from './architecture-deps.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const skill = path.join(root, 'skills/generate-3d-scene');
const fixture = path.join(root, 'benchmarks/cad-architecture-p2/visual-restore/fixtures/single.json');
const run = (script, ...args) => execFileSync(process.execPath, [path.join(skill, 'scripts', script), ...args], { stdio: 'pipe' });
const read = file => fs.readFileSync(file, 'utf8');

test('new dark scene uses the unchanged common editor and safely rejects legacy upgrades', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'common-editor-'));
  run('init.mjs', parent, '--name', 'dark', '--profile', 'empty', '--assets', 'referenced', '--deps', 'skip', '--defer-build');
  const source = path.join(parent, 'dark/source');
  fs.symlinkSync(modules, path.join(source, 'node_modules'), 'junction');
  const editor = path.join(source, 'src/editor');
  const files = fs.readdirSync(editor).filter(name => fs.statSync(path.join(editor, name)).isFile());
  const snapshot = () => files.map(name => read(path.join(editor, name)));
  const before = snapshot();
  const panel = path.join(editor, 'ArchitecturePanel.vue');
  assert(!fs.existsSync(panel));
  run('enable-architecture.mjs', source, fixture, 'dark');
  assert.deepEqual(snapshot(), before);
  assert(!fs.existsSync(panel));
  const data = path.join(source, 'public/data/scene.json');
  const original = read(data);
  const scene = JSON.parse(original);
  assert.equal(scene.architecture[0].params.mode, 'night');
  assert(scene.lights.some(l => l.type === 'PointLight' && l.intensity > 0));
  fs.writeFileSync(panel, 'legacy');
  assert.throws(() => run('enable-architecture.mjs', source, fixture), /旧版工程/);
  assert.equal(read(data), original);
  assert.equal(read(panel), 'legacy');
});
