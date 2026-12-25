import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, mkdir, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseObjects, makeRecords, verifyCatalog } from '../../tools/3d-component-studio/intake/objects.mjs';
import { renderObjects, renderDocs } from '../../tools/3d-component-studio/intake/docs.mjs';
import { planIntake, validateIntake, hash } from '../../tools/3d-component-studio/intake/core.mjs';

const names = ['Palette', 'Swatch', 'makeKey'];
const input = {
  version: 1,
  objects: [
    { name: 'makeKey', role: 'visual', dependsOn: ['Palette'], examples: ['makeKey()'] },
    { name: 'Palette', role: 'dependency' },
    { name: 'Swatch', role: 'visual', dependsOn: ['Palette'], controls: ['width'] },
  ],
};
const items = parseObjects(input, names);
assert.deepEqual(
  items.map((x) => x.name),
  names,
);
for (const change of [
  (a) => a.objects.pop(),
  (a) => a.objects.push(a.objects[0]),
  (a) => (a.objects[1].role = 'other'),
  (a) => (a.objects[2].dependsOn = ['none']),
  (a) => (a.objects[1].dependsOn = ['Palette']),
  (a) => (a.objects[1].dependsOn = ['makeKey']),
  (a) => (a.objects[1].extra = true),
  (a) => (a.objects[1].controls = ['width']),
  (a) => (a.objects[2].examples = ['']),
  (a) => (a.version = 2),
]) {
  const copy = structuredClone(input);
  change(copy);
  assert.throws(() => parseObjects(copy, names));
}
const params = { controls: [{ key: 'width', label: 'Width', unit: 'px' }], defaults: { width: 3 } };
const api = names.map((name, n) => ({
  name,
  kind: n === 2 ? 'factory' : 'class',
  signatures: ['(): void'],
  description: name,
  parameterTypes: [],
  properties: [],
  methods: n === 2 ? [] : [{ signature: 'reset(): void', description: name }],
  examples: [],
  extendsName: n === 1 ? 'Group' : '',
}));
const plan = { id: 'colors', category: 'style', names, objects: { items }, demo: true };
const records = makeRecords(plan, api, params);
const bad = structuredClone(plan);
bad.objects.items[0].controls = ['absent'];
assert.throws(() => makeRecords(bad, api, params));
const html = renderObjects(plan, api, params, records);
assert.equal(html.match(/<canvas/g).length, 1);
assert.equal(html.match(/<section /g).length, 3);
assert.ok(renderDocs(plan, api, params).includes(names.join(', ')));
const [support, ...views] = records.objects;
const rows = views.map((v) => ({ ...v, support: [support] }));
verifyCatalog(records, rows);
for (const mutate of [
  (a) => a.pop(),
  (a) => a.push(support),
  (a) => a[0].methods.pop(),
  (a) => (a[0].support = []),
  (a) => (a[0].options = []),
  (a) => (a[0].extends = ''),
  (a) => (a[0].name = names.join(', ')),
  (a) => (a[1].examples = []),
  (a) => (a[0].methods[0].description = 'other'),
  (a) => a.push(a[1]),
]) {
  const copy = structuredClone(rows);
  mutate(copy);
  assert.throws(() => verifyCatalog(records, copy));
}
console.log('PASS role, dependency, ownership, collision and compatibility assertions');

// An isolated copy of the target parser and a resolvable TypeScript installation enable integration tests.
if (process.argv[2]) {
  const root = await mkdtemp(join(tmpdir(), 'objects-test-'));
  try {
    const target = join(root, 'target'),
      candidate = join(root, 'candidate'),
      objects = join(root, 'objects.json');
    async function put(file, value) {
      await mkdir(resolve(file, '..'), { recursive: true });
      await writeFile(file, typeof value === 'string' ? value : JSON.stringify(value));
    }
    const peerDependencies = { three: '>=0.183.0 <0.190.0' };
    await put(join(target, 'package.json'), {
      name: '@a3d/a3d-components',
      exports: { './style': './style.js' },
      peerDependencies,
    });
    await put(join(target, 'src/style/index.ts'), 'export {};');
    await put(
      join(target, 'docs/index.html'),
      '<div class="nav-group" data-group="style"><div class="nav-children"></div></div>',
    );
    await cp(
      join(resolve(process.argv[2]), 'scripts/gen-component-docs.mjs'),
      join(target, 'scripts/gen-component-docs.mjs'),
    );
    await put(join(candidate, 'package.json'), {
      component: {
        formatVersion: 1,
        id: 'colors',
        host: 'object3d',
        entry: 'src/index.ts',
        parameters: 'src/parameters.ts',
        assets: [],
      },
      peerDependencies,
    });
    for (const f of ['design.md', 'engineering.md', 'src/parameters.ts'])
      await put(join(candidate, f), '// fixture');
    await put(
      join(candidate, 'src/index.ts'),
      'export class Palette {reset(){}} class Base {} export class Swatch extends Base { reset(n:number):void; reset(n:string):void; reset(n:unknown){} } export function makeKey(){return new Swatch()}',
    );
    await put(objects, input);
    const args = { target, candidate, category: 'style', names, objects };
    const draft = await planIntake(args);
    const legacy = await planIntake({ ...args, objects: undefined });
    assert.ok(!legacy.objects);
    const record = makeRecords(draft, draft.api, params);
    assert.equal(record.objects[2].kind, 'factory');
    assert.equal(record.objects[1].methods.length, 2);
    assert.equal(record.objects[1].extends, 'Base');
    const doc = join(target, draft.doc);
    await put(objects, { ...input, objects: [...input.objects].reverse() });
    await assert.rejects(validateIntake(draft, join(root, 'invalid')), /描述已变化/);
    await put(objects, input);
    const owned = {};
    async function stage(rel, content) {
      await put(join(target, rel), content);
      owned[rel] = hash(await readFile(join(target, rel)));
    }
    for (const [rel, raw] of Object.entries(draft.operations))
      await stage(rel, Buffer.from(raw, 'base64').toString());
    await stage(draft.doc + '/objects.json', JSON.stringify(record));
    await stage(draft.doc + '/index.html', renderObjects(draft, draft.api, params, record));
    await put(join(doc, 'notes.md'), 'manual');
    const run = () =>
      spawnSync(process.execPath, ['scripts/gen-component-docs.mjs'], { cwd: target, encoding: 'utf8' });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    const catalog = JSON.parse(await readFile(join(target, 'docs/components.json')));
    verifyCatalog(record, catalog);
    await put(join(target, draft.registry), {
      names,
      category: 'style',
      owned,
      barrelLine: draft.barrelLine,
      navLine: draft.navLine,
      objects: draft.objects,
    });
    const update = await planIntake({ ...args, update: true });
    assert.equal(update.prior, true);
    assert.equal(await readFile(join(doc, 'notes.md'), 'utf8'), 'manual');
    assert.ok(!Object.hasOwn(update.operations, draft.doc + '/notes.md'));
    await assert.rejects(planIntake({ ...args, update: true, objects: undefined }), /多对象模式/);
    await put(join(doc, 'objects.json'), '{}');
    await assert.rejects(planIntake({ ...args, update: true }), /生成文件已被修改/);
    assert.notEqual(run().status, 0);
    delete owned[draft.doc + '/objects.json'];
    await put(join(target, draft.registry), {
      names,
      category: 'style',
      owned,
      barrelLine: draft.barrelLine,
      navLine: draft.navLine,
      objects: draft.objects,
    });
    await assert.rejects(planIntake({ ...args, update: true }), /拒绝接管/);
    console.log(
      'PASS TypeScript class/factory extraction, generated catalog, stale descriptor, ownership, update, manual notes',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
