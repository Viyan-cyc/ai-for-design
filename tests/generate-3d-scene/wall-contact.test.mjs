import { modules } from './architecture-deps.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const skill = resolve('skills/generate-3d-scene');
const req = createRequire(join(modules, '../package.json'));
const T = req('three');
const source = readFileSync(join(skill, 'extensions/architecture/presentation.ts'), 'utf8');
const module = { exports: {} };
const code = req('esbuild').transformSync(source, { loader: 'ts', format: 'cjs' }).code;
new Function('module', 'exports', 'require', code)(module, module.exports, id => id === 'three' ? T : {});
const { wallContactGeometry } = module.exports;
for (const length of [0.04, 0.24, 1, 4, 6, 50]) {
  test('wall contact stays inside ' + length + ' m along the wall', () => {
    const g = wallContactGeometry(length, 0.2);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const fade = Math.min(0.1, length / 3);
    assert.equal(p.count, 8);
    for (const angle of [0, Math.PI / 2, -0.73, Math.PI]) {
      const along = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const rotation = new T.Euler(-Math.PI / 2, -angle, 0, 'YXZ');
      for (let i = 0; i < p.count; i++) {
        const v = new T.Vector3().fromBufferAttribute(p, i).applyEuler(rotation);
        assert(Math.abs(v.dot(along)) <= length / 2 + 1e-6);
        assert(Math.abs(Math.abs(p.getY(i)) - 0.49 * 1.65 / 2) < 1e-6);
        if (i % 4) assert(uv.getX(i) > uv.getX(i - 1) && p.getX(i) > p.getX(i - 1));
      }
    }
    assert(Math.abs(p.getX(1) - p.getX(0) - fade) < 1e-6);
    assert(Math.abs(p.getX(3) - p.getX(2) - fade) < 1e-6);
    g.dispose();
  });
}
