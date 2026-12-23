import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync, renameSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { rejectLinkedPath } from './plain-path.mjs';
const digest = (data) => (data === null ? null : createHash('sha256').update(data).digest('hex'));
export function planInjection(files, feature) {
  const changes = [];
  function amend(path, replacements) {
    const original = files[path];
    if (typeof original !== 'string') throw Error('缺少模板 ' + path);
    let text = original.replaceAll('\r\n', '\n');
    for (const [before, after] of replacements) {
      const lines = text.split('\n');
      if (before.includes('\n')) {
        if (text.split(before).length !== 2) throw Error('模板锚点缺失或重复 ' + path);
        text = text.replace(before, () => after);
        continue;
      }
      const hits = lines.flatMap((line, i) =>
        line.trimStart().startsWith(before.trimStart()) && line.includes(before) ? [i] : [],
      );
      if (hits.length !== 1 || text.split(before).length !== 2)
        throw Error('模板锚点缺失或重复 ' + path + ' ' + before);
      text = text.replace(before, () => after);
    }
    if (original.includes('\r\n')) text = text.replaceAll('\n', '\r\n');
    changes.push({ path, originalHash: digest(original), contents: text });
  }
  if (feature === 'architecture') {
    // These files are capability checks only. The editor itself is shared.
    for (const [path, marker] of Object.entries({
      'src/editor/EditApp.vue':'<PropertyPanel',
      'src/editor/Bridge.ts':'getEditCapabilities(ids = this.selectedIds)',
      'src/editor/LayoutGizmo.ts':'const { fixed, planar } = this.bridge.getEditCapabilities(ids);',
      'src/editor/SaveService.ts':'this.bridge.restoreSnapshot(scene);',
      'src/editor/edit-main.ts':'new LightHelperService(handle)',
    })) {
      if (files[path]?.split(marker).length !== 2) throw Error('通用编辑器接口缺失或重复 '+path);
    }
    for (const [file, token] of Object.entries({
      'src/3d/create-scene.ts': 'installPresentation(',
      'src/3d/scene-profile.ts': 'registerArchitectureHandler(',
      'src/editor/EditApp.vue': 'ArchitecturePanel',
      'src/editor/SaveService.ts': 'const incoming=scene.architecture',
    }))
      if (files[file]?.includes(token)) throw Error('注入冲突 ' + file);
    amend('src/3d/scene-profile.ts', [
      [
        'export const BUSINESS_REGISTRARS: Record<string, (ctx: BusinessRegistrarContext) => void> = {};',
        "import {registerArchitectureHandler} from './components/architecture/handler';\nexport const BUSINESS_REGISTRARS: Record<string, (ctx: BusinessRegistrarContext) => void> = { architecture: ({sceneEngine})=>registerArchitectureHandler(sceneEngine) };",
      ],
    ]);
    amend('src/3d/create-scene.ts', [
      [
        'export interface Scene3DOptions',
        "import {installPresentation} from './components/architecture/presentation';\nexport interface Scene3DOptions",
      ],
      ['    return handle;', '    installPresentation(handle);\n    return handle;'],
    ]);
  } else if (feature === 'map') {
    const path = 'src/3d/create-scene.ts',
      code = files[path],
      vite = files['vite.config.ts'];
    if (
      !code ||
      !vite ||
      vite.split('await mapRenderer(').length !== 2 ||
      vite.split("from './scripts/map-renderer.mjs'").length !== 2
    )
      throw Error('vite.config.ts mapRenderer 不兼容');
    const legacy = "  if (data.map) throw new Error('地图能力未启用，请先运行 enable-map.mjs');";
    const guard = code.includes(legacy)
      ? legacy
      : "  if (data.map) {\n    throw new Error('地图能力未启用，请先运行 enable-map.mjs');\n  }";
    const marker = "  const canvas = document.createElement('canvas');";
    const imp = "import { createMapScene } from './map/create-map-scene';";
    if (code.split('地图能力未启用').length > 2) throw Error(path + ' 重复守卫');
    if (code.includes('createMapScene')) {
      if (
        code.includes('地图能力未启用') ||
        [imp, 'await createMapScene(', marker].some((x) => code.split(x).length !== 2) ||
        code.split('createMapScene').length !== 3
      )
        throw Error(path + ' 地图注入冲突');
    } else {
      amend(path, [
        [guard, ''],
        [
          marker,
          '  if (data.map) {\n    const handle = await createMapScene(host, structuredClone(data), options.cards ?? {}, {\n      profile: registerBusinessFactories, cardContext: options.cardContext, externalCardHost: options.externalCardHost, assetBaseUrl, assetManifest: manifest,\n    });\n    try {\n      applyCompiledAppearance(handle, data, { visuals: compiledVisuals, materialLib: compiledMaterialLib });\n      if (offlineData()) void handle.whenReady({ timeoutMs: 60000 }).catch(showSceneError);\n      return handle;\n    } catch (error) { handle.dispose(); throw error; }\n  }\n' +
            marker,
        ],
      ]);
      changes[0].contents = imp + (code.includes('\r\n') ? '\r\n' : '\n') + changes[0].contents;
    }
  } else if (feature !== 'components') throw Error('未知能力 ' + feature);
  if (files['package.json'] !== undefined) {
    const path = 'package.json',
      original = files[path];
    const pkg = JSON.parse(original);
    if (!pkg || Array.isArray(pkg) || typeof pkg !== 'object') throw Error(path);
    changes.push({ path, originalHash: digest(original), contents: JSON.stringify(pkg, null, 2) + '\n' });
  }
  return { changes, diagnostics: changes.map(({ path }) => ({ path, feature, status: 'validated' })) };
}
export function snapshot(path) {
  rejectLinkedPath(path);
  return existsSync(path) ? readFileSync(path) : null;
}
// Preflight every path before creating folders. Roll back only bytes we installed.
export function commitInjection(entries) {
  const done = [],
    folders = [],
    seen = new Set();
  function verify(entry) {
    const old = snapshot(entry.path);
    if (digest(old) !== entry.originalHash) throw Error('文件已变化 ' + entry.path);
    return old;
  }
  for (const entry of entries) {
    if (seen.has(entry.path)) throw Error('重复写入 ' + entry.path);
    seen.add(entry.path);
    verify(entry);
  }
  try {
    for (const entry of entries) {
      const old = verify(entry);
      if (old?.equals(Buffer.from(entry.contents))) continue;
      const folder = dirname(entry.path);
      const first = mkdirSync(folder, { recursive: true });
      if (first)
        for (let dir = folder; ; dir = dirname(dir)) {
          folders.push(dir);
          if (dir === first || dirname(dir) === dir) break;
        }
      const temp = entry.path + '.' + randomUUID();
      try {
        writeFileSync(temp, entry.contents, { flag: 'wx' });
        verify(entry);
        renameSync(temp, entry.path);
        done.push({ entry, old });
      } finally {
        if (existsSync(temp)) unlinkSync(temp);
      }
    }
  } catch (error) {
    for (const { entry, old } of done.reverse()) {
      if (digest(snapshot(entry.path)) === digest(entry.contents)) {
        if (old === null) unlinkSync(entry.path);
        else writeFileSync(entry.path, old);
      }
    }
    for (const dir of folders)
      try {
        rmdirSync(dir);
      } catch (failure) {
        if (!['ENOTEMPTY', 'ENOENT'].includes(failure.code)) throw failure;
      }
    throw error;
  }
}
export function plannedFile(path, before, contents) {
  return { path, originalHash: digest(before), contents };
}
export function readPlan(root, paths, feature) {
  const plan = planInjection(Object.fromEntries(paths.map((p) => [p, snapshot(join(root, p))?.toString()])), feature);
  return plan.changes.map((change) => ({ ...change, path: join(root, change.path) }));
}
