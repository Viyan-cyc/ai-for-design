import { commitInjection, plannedFile, readPlan, snapshot } from './lib/template-injection.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveWorkspace } from './lib/workspace.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';
import { prepareProjectEnvironment } from './lib/project-environment.mjs';
import { checkComponentVersion } from './lib/component-version.mjs';
import { createRequire } from 'node:module';
import { toArchitectureNodes } from '../extensions/architecture/adapter.mjs';
import { presentation } from '../extensions/architecture/lighting.ts';

const [target, documentPath] = process.argv.slice(2);
if (!target || !documentPath) throw Error('用法: enable-architecture.mjs <空工程> <建筑 JSON>');
const w = resolveWorkspace(target),
  ext = fileURLToPath(new URL('../extensions/architecture/', import.meta.url));
const read = (f) => readFileSync(f, 'utf8');
const file = (rel) => join(w, rel);
const pending = new Map();
function put(rel, content) {
  const path = file(rel);
  rejectLinkedPath(path);
  const old = snapshot(path);
  if (old && rel !== 'public/data/scene.json' && !old.equals(Buffer.from(content))) throw Error('已有文件冲突 ' + rel);
  pending.set(path, plannedFile(path, rel === 'public/data/scene.json' ? sceneText : old, content));
}
const sceneText = snapshot(file('public/data/scene.json')).toString();
const scene = JSON.parse(sceneText);
if (scene.map) throw Error('地图组合请使用局部节点接口');
// A declared bundle must resolve from its own content-keyed compiler cache.
// Keep the existing host-supplied module path for standalone adapters.
const version = checkComponentVersion(w, fileURLToPath(new URL('../', import.meta.url)));
const env = version.status === 'current' ? prepareProjectEnvironment(w) : null;
if (env?.dispose) process.once('exit', env.dispose);
const req = createRequire(env ? join(env.compiler, 'package.json') : file('package.json'));
const pkg = req('@a3d/a3d-components/architecture');
function verifyDetail() {
  const sofa = {
    id: 'probe',
    levelId: 'test',
    kind: 'furniture',
    model: 'sofa',
    width: 2,
    height: 1,
    depth: 1,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
  };
  function vertices(detail) {
    const part = pkg.createPart(sofa, { detail });
    try {
      let count = 0;
      part.root.traverse((m) => {
        if (m.isMesh) count += m.geometry.attributes.position.count;
      });
      return count;
    } finally {
      part.dispose();
    }
  }
  if (vertices('refined') <= vertices('basic'))
    throw Error('当前组件包不支持精细建筑构件，请更新匹配的 architecture 子入口');
}
const brief = /\.txt$/i.test(documentPath)
  ? (await import('../extensions/architecture/brief.mjs')).parseBrief(read(documentPath))
  : null;
const input = brief?.document ?? JSON.parse(read(documentPath));
if (brief) {
  console.log('以下为补充假设', brief.assumptions);
  put('scripts/architecture-assumptions.json', JSON.stringify(brief.assumptions, null, 2));
}
const validation = pkg.validateBuilding(input);
if (!validation.ok) throw Error(JSON.stringify(validation.diagnostics));
const adapter = read(join(ext, 'adapter.mjs'));
const nodes = toArchitectureNodes(input, {}, pkg);
if (snapshot(file('src/editor/ArchitecturePanel.vue')) || !read(file('src/3d/scene/systems/SceneEngine.ts')).includes('registerEditPolicy(')) throw Error('旧版工程请保留原文件并从新版模板重新生成');
if (scene.architecture) {
  if (read(file('scripts/architecture-input.json')) !== JSON.stringify(input))
    throw Error('已有建筑，需先审阅重新导入差异');
  console.log('已启用，保留现有编辑');
  process.exit(0);
}
if (scene.map || Object.values(scene).some((x) => Array.isArray(x) && x !== scene.lights && x.length))
  throw Error('建筑独立场景仅允许空工程，地图组合请使用局部节点接口');

const rawPreset = read(join(ext, '../../styles/architectural-white/presets.json'));
verifyDetail();
const theme = process.argv[4] ?? 'light';
if(!['light','dark'].includes(theme)) throw Error('主题参数应为 light 或 dark');
const mode = theme === 'dark' ? 'night' : 'day';
nodes[0].params.mode=mode;
const day = presentation(mode, 'high', nodes, JSON.parse(rawPreset));
put('src/3d/components/architecture/presets.json', rawPreset);
Object.assign(scene, {
  meta: { ...scene.meta, name: input.id, description: '建筑白模' },
  architecture: nodes,
  scene: { ...scene.scene, ...day.scene },
  lights: day.lights,
});
Object.assign(scene.renderer, { ...day.renderer, antialias: true });
Object.assign(scene.camera, {
  position: [5.5, 7, 11.5],
  lookAt: [0, 0.92, 0],
  fov: 36,
});
scene.controls.target = scene.camera.lookAt;
put('public/data/scene.json', JSON.stringify(scene, null, 2) + '\n');
put('scripts/architecture-input.json', JSON.stringify(input));
put('scripts/architecture-adapter.mjs', adapter);
for (const name of ['handler.ts', 'lighting.ts', 'presentation.ts', 'wall-edges.ts', 'wall-runs.ts', 'shadow-cache.ts', 'cad-occlusion.ts', 'cad-playback.ts', 'cad-route.ts'])
  put('src/3d/components/architecture/' + name, read(join(ext, name)));

const edits = readPlan(
  w,
  [
    'src/3d/scene-profile.ts',
    'src/3d/create-scene.ts',
    'src/editor/edit-main.ts',
    'src/editor/EditApp.vue',
    'src/editor/LayoutGizmo.ts',
    'src/editor/Bridge.ts',
    'src/editor/SaveService.ts',
  ],
  'architecture',
);
commitInjection([...edits, ...pending.values()]);
console.log('已启用建筑组件', nodes.length);
