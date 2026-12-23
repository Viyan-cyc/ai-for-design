import { enableSceneComponents } from './lib/scene-component-deps.mjs';
import { reserveProject } from './project-directory.mjs';
/**
 * init.mjs — 工程脚手架（母版复制 → 场景选择 → 资产库注入 → 占位替换 → 首次构建校验）
 *
 * 场景生成：把 skill 的母版工程（template/）复制成目标工程，
 * 按 profile/--scene 决定起步场景，经资产目录（manifests 真相源）注入
 * 本次要用到的资产，替换占位，然后跑构建门禁做首次校验。
 *
 * 做六件事：
 *   ① 复制 template/ → <target>/（剔除 node_modules / dist / .smoke-* / .git 等残留）
 *   ② 场景选择：--profile empty（默认，空起步）/ --profile demo（示例场景）/
 *      --scene <file>（业务场景数据：资产闭包按其引用注入）
 *   ③ 占位替换：package.json name → 工程名（kebab）
 *   ④ 资产注入：经 asset-catalog（manifests）解析真实 modelPath 与依赖闭包
 *      （glTF 多文件整目录、多状态贴图集），按场景引用（默认）/全部/指定 id
 *   ⑤ --with-components：拷 vendor/*.tgz 进产物工程 + package.json 写 file: 依赖
 *      （多 tgz 时 --components-version 显式选择；缺省报错列出可选版本，不猜字典序）
 *   ⑥ 首次构建校验：跑 build.mjs 结构门禁，外部准备依赖，场景完成后统一离线构建
 *
 * CLI：
 *   node init.mjs [artifact-folder] --name <proj-name> [--project-dir] [--profile empty|demo] [--scene <file>]
 *        [--assets referenced|all|<id,id>] [--with-components [--components-version <ver>]]
 *        [--deps external|skip] [--json]
 *   退出码：0 成功 / 1 校验失败 / 2 用法错误
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, cpSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { inject } from './lib/designer-assets.mjs';
import { checkProject } from './build.mjs';
import { checkRuntime } from './lib/environment.mjs';
import { prepareProjectEnvironment } from './lib/project-environment.mjs';
import { validateSceneData } from './lib/scene-schema.mjs';
import { buildAssetCatalog, resolveAsset, referencedAssetIds } from './lib/asset-catalog.mjs';

const SKILL_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE_DIR = join(SKILL_ROOT, 'template');
const ASSETS_DIR = join(SKILL_ROOT, 'assets');
const VENDOR_DIR = join(SKILL_ROOT, 'vendor');

const EXCLUDE = new Set(['node_modules', '.cache', 'dist', 'offline', '.git', '.smoke-r', '.smoke-vendor', '.tmp-a3d-verify']);
const publicAssetPath = rel => '/' + rel.replace(/^assets\/textures\//, 'images/').replace(/^assets\//, '');
const copyFilter = (src) => !EXCLUDE.has(basename(src)) && !basename(src).startsWith('.offline-')
  && !/^smoke.*\.png$/.test(basename(src)); // 冒烟上传产物不进生成工程

/**
 * 清理母版残留的 demo 模型：最终场景未引用的 public/models/<id>.glb|gltf 删除。
 * 母版自带 demo 资产是为母版自身冒烟；生成工程按最终场景保留闭包（F09：空工程不带 Demo）。
 * draco/（解码器）与 textures 顶层贴图（materials 状态视觉常驻）不属模型闭包，保留。
 */
const pruneUnreferencedModels = (out, data) => {
  const referenced = new Set(referencedAssetIds(data));
  const modelsDir = join(out, 'public', 'models');
  if (!existsSync(modelsDir)) {
    return { removed: [], kept: [] };
  }
  const removed = [];
  const kept = [];
  // 多文件 glTF 目录（models/<id>/）按目录名判定引用
  const entries = readdirSync(modelsDir, { withFileTypes: true });
  const dirIds = new Set(entries.filter((e) => e.isDirectory()).map((e) => e.name));
  for (const ent of entries) {
    if (ent.isDirectory()) {
      if (!referenced.has(ent.name)) {
        rmSync(join(modelsDir, ent.name), { recursive: true, force: true });
        removed.push(`${ent.name}/`);
      } else {
        kept.push(ent.name);
      }
    } else {
      const id = ent.name.replace(/\.(glb|gltf)$/i, '');
      if (!referenced.has(id)) {
        rmSync(join(modelsDir, ent.name));
        removed.push(ent.name);
      } else {
        kept.push(ent.name);
      }
    }
  }
  return { removed, kept };
};

const GITIGNORE = `node_modules/
.cache/
offline/
dist/
.smoke*/
*.local
*.log
`;

/** 工程名 sanitize → kebab-case ascii。 */
const toSlug = (s) => s
  .trim().toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 60) || '3d-scene';

/**
 * 初始化工程。
 * @param {string} target 目标目录
 * @param {object} opts { name, profile, scene, assets, withComponents, componentsVersion, deps }
 */
export const initProject = (target, opts = {}) => {
  const started = performance.now();
  const timings = {};
  const out = resolve(target);
  const errors = [];
  const warnings = [];
  const deps = opts.deps ?? 'skip';
  if (!['external', 'skip'].includes(deps)) return { ok: false, out, errors: [`Unknown deps mode: ${deps}`], warnings };
  let env;
  try { env = checkRuntime(); }
  catch (e) { return { ok: false, out, errors: [`${e.code}: ${e.message}`, `HINT: ${e.hint}`], warnings }; }


  if (!existsSync(TEMPLATE_DIR)) {
    return { ok: false, out, errors: [`skill 母版缺失：${TEMPLATE_DIR}`], warnings };
  }
  timings.environment = Math.round(performance.now() - started);
  if (existsSync(out) && readdirSync(out).length > 0) {
    return { ok: false, out, errors: [`目标目录已存在且非空，请继续修改已有工程：${out}`], warnings };
  }
  mkdirSync(out, { recursive: true });

  /* ① 复制母版 */
  cpSync(TEMPLATE_DIR, out, { recursive: true, filter: src => src !== join(TEMPLATE_DIR, 'scenes') && copyFilter(src) });

  if (!opts.scene && (opts.profile ?? 'empty') === 'empty') {
    cpSync(join(SKILL_ROOT, 'scripts/scaffolds/empty-profile.ts'), join(out, 'src/3d/scene-profile.ts'));
    writeFileSync(join(out, 'src/business/cards/index.ts'), "import type { Component } from 'vue';\nexport const cards: Record<string, Component> = {};\n");
    const materialsPath = join(out, 'src/3d/materials/appearance.ts');
    const materials = readFileSync(materialsPath, 'utf8');
    const begin = materials.indexOf('export const stateMaterials:');
    const end = materials.indexOf('\n};', begin);
    if (begin < 0 || end < 0 || begin !== materials.lastIndexOf('export const stateMaterials:')) throw new Error('Template stateMaterials shape changed');
    writeFileSync(materialsPath, materials.slice(0, begin) + 'export const stateMaterials: Record<string, Record<string, StateVisual>> = {};'
      + materials.slice(end + 3), 'utf8');
    // Only remove known files in this freshly copied template, never user source.
    const demoFiles = ['example', 'tree', 'car', 'worker', 'rack', 'index'].map(name => `src/3d/components/objects/${name}.ts`);
    for (const rel of [...demoFiles, 'src/business/cards/ExampleCard.vue', 'public/images/example.jpg']) {
      rmSync(join(out, rel), { force: true });
    }
  }

  /* ② 场景选择：--scene > --profile（empty 默认 / demo） */
  const profile = opts.profile ?? 'empty';
  let sceneSource = null;
  if (opts.scene) {
    sceneSource = resolve(opts.scene);
    if (!existsSync(sceneSource)) {
      return { ok: false, out, errors: [`--scene 文件不存在：${sceneSource}`], warnings };
    }
  } else if (profile === 'demo') {
    sceneSource = join(TEMPLATE_DIR, 'scenes', 'demo.json');
  } else if (profile !== 'empty') {
    return { ok: false, out, errors: [`未知 profile：${profile}（empty|demo，或用 --scene <file>）`], warnings };
  }

  let data = {};
  const dataPath = join(out, 'public', 'data', 'scene.json');
  if (sceneSource) {
    try {
      data = JSON.parse(readFileSync(sceneSource, 'utf8'));
    } catch (err) {
      return { ok: false, out, errors: [`场景数据解析失败（${sceneSource}）：${err.message}`], warnings };
    }
    writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);
  } else {
    // empty profile：母版自带 scenes/empty.json 装配（模板已含，public 里已是空场景则保持）
    try {
      data = JSON.parse(readFileSync(join(TEMPLATE_DIR, 'scenes', 'empty.json'), 'utf8'));
    } catch (err) {
      return { ok: false, out, errors: [`母版 scenes/empty.json 解析失败：${err.message}`], warnings };
    }
    writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);
  }

  // 母版 demo 资产按最终场景闭包清理（F09：空工程不带未引用 Demo 模型）
  const pruned = pruneUnreferencedModels(out, data);

  // 场景 schema 校验（P2.3/V08）：确定性结构错误在脚手架期拦截，不带病进工程
  const validateLevel = opts.validate ?? 'preview';
  if (!['preview', 'standard', 'off'].includes(validateLevel)) {
    return { ok: false, out, errors: [`--validate 取值非法：${validateLevel}（preview|standard|off）`], warnings };
  }
  // General JSON structure is dependency-free; factory AST checks run at build.
  if (validateLevel !== 'off') {
    for (const e of validateSceneData(data).errors) {
      errors.push(`场景 schema 违规 [${e.code}] ${e.path}: ${e.message}`);
    }
  }

  /* ③ 占位替换 + .gitignore */
  const name = toSlug(opts.name ?? basename(out));
  const pkgPath = join(out, 'package.json');
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  } catch (err) {
    return { ok: false, out, errors: [`母版 package.json 解析失败：${err.message}`], warnings };
  }
  pkg.name = name;
  writeFileSync(join(out, '.gitignore'), GITIGNORE);

  /* ④ 资产注入（manifests 真相源：真实 modelPath + glTF 依赖闭包 + 状态贴图）
     assetsRoot 测试缝：gates 用假资产库验证目录闭包，生产恒为 SKILL_ROOT */
  const assetsRoot = opts.assetsRoot ?? process.env.SCENE3D_LEGACY_ASSET_ROOT ?? SKILL_ROOT;
  const catalog = buildAssetCatalog(assetsRoot);
  const selector = opts.assets ?? 'referenced';
  let wanted;
  if (selector === 'all') {
    wanted = [...catalog.byId.keys()];
  } else if (selector === 'referenced') {
    wanted = referencedAssetIds(data);
  } else {
    wanted = selector.split(',').map((s) => s.trim()).filter(Boolean);
  }

  const copied = [];
  const missingAssets = [];
  const manifestOut = {}; // id → { model, format, textures? }（运行时/构建共用的资产映射）
  for (const id of wanted) {
    const resolved = resolveAsset(id, catalog);
    if (!resolved.ok) {
      missingAssets.push(`${id}（${resolved.error}）`);
      continue;
    }
    for (const rel of resolved.files) {
      // catalog files 相对 skill 根，形态恒为 assets/…；越出 assets/ 的解析结果拒绝落盘
      if (!rel.startsWith('assets/')) {
        missingAssets.push(`${id}（解析文件越出资产目录：${rel}）`);
        continue;
      }
      const dest = join(out, 'public', publicAssetPath(rel).slice(1));
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(join(assetsRoot, rel), dest);
    }
    // 映射条目：前导斜杠表示相对 public 根目录；glTF 目录资产指到 .gltf 文件
    manifestOut[id] = {
      model: publicAssetPath(resolved.entry.modelPath),
      format: resolved.format,
      ...(resolved.textures
        ? {
          textures: Object.fromEntries(
            Object.entries(resolved.textures).map(([k, rel]) => [k, publicAssetPath(rel)]),
          ),
        }
        : {}),
    };
    copied.push(id);
  }
  if (opts.assetPackage) {
    // New packages are copied below after the legacy manifest is written.
    missingAssets.length = 0;
  }
  if (missingAssets.length) {
    errors.push(`skill 资产库无法解析以下资产（catalog manifests 为真相源）：${missingAssets.join('; ')}`);
  }

  // 母版残留且被最终场景引用的资产也进映射（prune 保留的文件需要可解析）
  const referencedIds = new Set(referencedAssetIds(data));
  const modelsDir = join(out, 'public', 'models');
  if (existsSync(modelsDir)) {
    for (const ent of readdirSync(modelsDir, { withFileTypes: true })) {
      const id = ent.isDirectory() ? ent.name : ent.name.replace(/\.(glb|gltf)$/i, '');
      if (manifestOut[id] || !referencedIds.has(id)) {
        continue;
      }
      if (ent.isDirectory()) {
        // glTF 目录：找 .gltf 主文件
        const main = readdirSync(join(modelsDir, ent.name)).find((f) => /\.gltf$/i.test(f));
        if (main) {
          manifestOut[id] = { model: `/models/${ent.name}/${main}`, format: 'gltf' };
        }
      } else {
        manifestOut[id] = {
          model: `/models/${ent.name}`,
          format: /\.gltf$/i.test(ent.name) ? 'gltf' : 'glb',
        };
      }
    }
  }
  // 落资产映射（P2-R1：build 与运行时 loader 的同一真相源；旧工程无此文件走 legacy）
  mkdirSync(join(out, 'public', 'data'), { recursive: true });
  writeFileSync(join(out, 'public', 'data', 'model-manifest.json'), `${JSON.stringify(manifestOut, null, 2)}\n`);

  if (opts.assetPackage) {
    try { if(selector === 'all' || wanted.length) inject(opts.assetPackage, out, selector === 'all' ? undefined : wanted); }
    catch(e) { errors.push(`Package injection: ${e.message}`); }
  }

  /* ⑤ 组件库（可选；多 tgz 须显式选版本，不按字典序猜最新） */
  const components = { included: false };
  if (opts.withComponents) {
    const available = existsSync(VENDOR_DIR)
      ? readdirSync(VENDOR_DIR).filter((f) => f.endsWith('.tgz'))
      : [];
    let tgz = null;
    if (available.length === 0) {
      warnings.push('--with-components 但 skill vendor/ 无 tgz（跳过组件库注入）');
    } else if (available.length === 1) {
      tgz = available[0];
    } else if (opts.componentsVersion) {
      const hit = available.filter((f) => f.includes(opts.componentsVersion));
      if (hit.length !== 1) {
        errors.push(`--components-version "${opts.componentsVersion}" 匹配 ${hit.length} 个 tgz（须唯一）：${available.join(', ')}`);
      } else {
        tgz = hit[0];
      }
    } else {
      errors.push(`vendor/ 有多个 tgz，须 --components-version 显式选择：${available.join(', ')}`);
    }
    if (tgz) {
      enableSceneComponents(out, join(VENDOR_DIR, tgz), pkg);
      components.included = true;
      components.tgz = tgz;
    }
  }
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  /* ⑥ 完整门禁需要项目依赖；初始化不预装基础编译器。 */
  let check = { ok: true, errors: [], warnings: ['完整校验待依赖准备后在 build-offline 中执行。'], report: { status: 'deferred' } };

  /* ⑥b 工程外依赖准备与可选离线构建 */
  timings.scaffold = Math.round(performance.now() - started) - timings.environment;
  const depsStarted = performance.now();
  let buildRun = null;
  if (deps !== 'skip') {
    let projectEnv;
    try {
      projectEnv = prepareProjectEnvironment(out, env);
      check = checkProject(out, { modules: projectEnv.modules });
      if (opts.deferBuild === false) {
        const r = spawnSync(env.node, [join(SKILL_ROOT, 'scripts/build-offline.mjs'), out], { stdio: 'inherit' });
        buildRun = { ok: r.status === 0, status: r.status };
      }
    } catch (e) { errors.push(e.message); }
    finally { projectEnv?.dispose?.(); }
  }

  timings.dependenciesAndOptionalBuild = Math.round(performance.now() - depsStarted);
  const ok = check.ok && buildRun?.ok !== false && errors.length === 0;
  return {
    ok,
    out,
    name,
    profile: opts.scene ? 'scene' : profile,
    scene: opts.scene ? resolve(opts.scene) : null,
    errors: [...errors, ...check.errors],
    warnings: [...warnings, ...check.warnings],
    assets: { copied, missing: missingAssets, prunedDemo: pruned.removed },
    components,
    gate: check.report,
    buildRun,
    timings,
  };
};

/* ── CLI ─────────────────────────────────────────────────────────────────── */

const USAGE = `用法: node init.mjs [target-dir] [选项]（省略目录时使用当前工作目录）

选项:
  --name <proj>            必填：按需求命名的新场景（kebab）
  --project-dir            target-dir 是完整新工程路径，已存在则拒绝
  --profile empty          空起步场景（默认：舞台配置齐备，零业务节点）
  --profile demo           示例场景（trees/cars/examples 业务分组）
  --scene <file>           业务场景数据 JSON（优先于 profile；资产按其引用注入）
  --assets referenced      只注入场景引用的资产（默认）
  --assets all             注入 skill 资产库全部模型
  --assets id1,id2         注入指定资产
  --no-components          显式跳过组件库注入（默认）
  --with-components        注入 3d-components（vendor tgz + file: 依赖）
  --components-version <v> 多 tgz 时显式选择版本（含 v 的文件名须唯一匹配）
  --deps external          立即在工程外准备依赖
  --deps skip              仅初始化文件；完整校验在构建时执行（默认）
  --defer-build            场景完成后统一离线构建（默认）
  --validate preview       场景 schema 校验档位（默认 preview；standard 同级严格；off 跳过）
  --json / --quiet`;

const parseArgs = (argv) => {
  const opts = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--name') {
      opts.name = next();
    } else if (a === '--project-dir') {
      opts.projectDir = true;
    } else if (a === '--profile') {
      opts.profile = next();
    } else if (a === '--scene') {
      opts.scene = next();
    } else if (a === '--asset-package') {
      opts.assetPackage = next();
    } else if (a === '--assets-root') {
      opts.assetsRoot = next();
    } else if (a === '--assets') {
      opts.assets = next();
    } else if (a === '--no-components') {
      opts.withComponents = false;
    } else if (a === '--with-components') {
      opts.withComponents = true;
    } else if (a === '--components-version') {
      opts.componentsVersion = next();
    } else if (a === '--defer-build') {
      opts.deferBuild = true;
    } else if (a === '--deps') {
      opts.deps = next();
    } else if (a === '--validate') {
      opts.validate = next();
    } else if (a === '--json') {
      opts.json = true;
    } else if (a === '--quiet') {
      opts.quiet = true;
    } else if (a === '--help' || a === '-h') {
      opts.help = true;
    } else if (!a.startsWith('--')) {
      positional.push(a);
    } else {
      throw new Error(`未知选项: ${a}`);
    }
  }
  return { opts, positional };
};

const main = () => {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[init] ${err.message}`);
    process.exit(2);
  }
  const { opts, positional } = parsed;
  if (opts.help || positional.length > 1) {
    console.log(USAGE);
    process.exit(opts.help ? 0 : 2);
  }
  if (!opts.name) { console.error('--name is required for a new scene'); process.exit(2); }
  const deliveryPath = reserveProject(positional[0] ?? process.cwd(), opts.name, opts.projectDir);
  if (existsSync(deliveryPath) && readdirSync(deliveryPath).length) {
    console.error('目标项目目录非空；修改已有项目请直接使用其中的 source，不要重新初始化。');
    process.exit(1);
  }
  const workspace = join(deliveryPath, 'source');
  const result = initProject(workspace, { ...opts, name: opts.name ?? basename(deliveryPath) });
  result.deliveryPath = deliveryPath;
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (!opts.quiet) {
    console.log(`RESULT: ${result.ok ? 'OK' : 'FAIL'}`);
    console.log(`WORKSPACE_PATH: ${result.out}\nDELIVERY_PATH: ${deliveryPath}`);
    if (result.timings) console.log(`INIT_TIMING_MS: ${JSON.stringify(result.timings)}`);
    const mark = result.ok ? 'PASS' : 'FAIL';
    console.log(`[init/${mark}] ${result.out}  (name=${result.name ?? '-'}, profile=${result.profile})`);
    if (result.assets) {
      console.log(`  资产注入: ${result.assets.copied.length} 个 [${result.assets.copied.join(', ')}]`);
    }
    if (result.components?.included) {
      console.log(`  组件库: ${result.components.tgz}`);
    }
    if (result.buildRun) {
      console.log(`  offline build: ${result.buildRun.ok ? 'PASS' : 'FAIL'}`);
    }
    for (const e of result.errors) {
      console.log(`  ✗ ${e}`);
    }
    for (const w of result.warnings) {
      console.log(`  ⚠ ${w}`);
    }
  }
  process.exit(result.ok ? 0 : 1);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
