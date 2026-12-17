// build_vendor.mjs — 把 three + three-bvh-csg + three-mesh-bvh 打包成单个 ES module，
// 供浏览器直接 <script type="module"> 使用，无需打包工具链。
// 产物：templates/vendor/three-bundle.js（完整 re-export three + three-bvh-csg）
//       templates/vendor/orbit-controls.js（OrbitControls，three 标 external）
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..');
const vendorDir = path.join(root, 'templates', 'vendor');
fs.mkdirSync(vendorDir, { recursive: true });

// 临时入口：re-export three 的全部导出 + three-bvh-csg 的导出
// 显式 import + re-export 避免 tree-shake 丢掉 three-bvh-csg 的命名导出
const entryFile = path.join(vendorDir, '_entry.js');
fs.writeFileSync(entryFile, `
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION, ADDITION, INTERSECTION, GridMaterial } from 'three-bvh-csg';
export * from 'three';
export { Brush, Evaluator, SUBTRACTION, ADDITION, INTERSECTION, GridMaterial };
`);

// 1) three + three-bvh-csg → three-bundle.js（完整导出 three 所有命名导出 + csg）
await esbuild.build({
  entryPoints: [entryFile],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(vendorDir, 'three-bundle.js'),
  external: [],
  logLevel: 'info',
});
fs.unlinkSync(entryFile);
console.log('wrote three-bundle.js');

// 2) OrbitControls → orbit-controls.js（three 标为 external，通过 importmap 复用 three-bundle）
await esbuild.build({
  entryPoints: ['three/examples/jsm/controls/OrbitControls.js'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(vendorDir, 'orbit-controls.js'),
  external: ['three'],
  logLevel: 'info',
});
console.log('wrote orbit-controls.js');
