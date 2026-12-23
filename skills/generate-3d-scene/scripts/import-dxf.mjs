import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { prepareCadImport } from './lib/cad-import.mjs';
import {audit} from './lib/cad-audit.mjs';
import { reviewGeometry } from './lib/cad-geometry.mjs';
import { renderInspection, prepareDraft, draftPage } from './lib/cad-review.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';
import { digest } from './lib/cad-package.mjs';

const scripts = dirname(fileURLToPath(import.meta.url));
const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function changes(previous, review) {
  const oldFile = join(previous, 'review', 'building.json');
  const before = existsSync(oldFile) ? load(oldFile).elements : [];
  const after = load(join(review, 'building.json')).elements;
  const index = (elements) => new Map(elements.map((row) => [row.id, JSON.stringify(row)]));
  const a = index(before),
    b = index(after);
  const modified = [...a.keys()].filter((id) => b.has(id) && a.get(id) !== b.get(id));
  const prior = load(join(previous, 'review', 'report.json'));
  const conflicts = [];
  const baseline = join(previous, 'review', 'baseline.json');
  if (existsSync(oldFile) && !existsSync(baseline)) throw Error('上版工程缺少基线');
  for (const [theme, sha] of Object.entries(existsSync(baseline) ? load(baseline) : {})) {
    if (!['light', 'dark'].includes(theme)) throw Error('上版工程无效');
    const path = join(previous, theme, 'source/public/data/scene.json');
    if (!existsSync(path) || digest(readFileSync(path)) !== sha) conflicts.push(theme);
  }
  return {
    added: [...b.keys()].filter((id) => !a.has(id)),
    removed: [...a.keys()].filter((id) => !b.has(id)),
    modified,
    priorStatus: prior.status,
    optionsChanged: prior.optionsSha256 !== load(join(review, 'report.json')).optionsSha256,
    editedOrMissing: conflicts,
    policy: '旧版保持原样，离线未回写修改需另行核对。',
  };
}
function page(root, result, themes, diff) {
  const links = themes
    .map(
      (t) =>
        '<p><a href="' +
        t +
        '/index.3d.html">' +
        (t === 'light' ? '日间' : '夜间') +
        ' 3D ↗</a>　<a href="' +
        t +
        '/index.3d.html?edit=1">通用编辑器 ↗</a></p>',
    )
    .join('');
  const preview = result.overlayPath
    ? '<a href="review/overlay.svg"><img src="review/overlay.svg" alt="图纸叠图"></a>'
    : '';
  const html =
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DXF 本地审阅</title>' +
    '<style>body{font:16px/1.7 system-ui;background:#f6f5f1;color:#183936;margin:4vh auto;width:min(92%,960px)}a{color:#086958}img{background:white;width:100%;max-height:48vh;border-radius:10px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}</style>' +
    '<h1>' +
    (links ? 'DXF 建筑审阅' : 'DXF 暂未生成工程') +
    '</h1>' +
    links +
    preview +
    '<p><a href="review/report.json">诊断报告</a>' +
    (links
      ? '　<a href="review/building.json">建筑数据</a>　<a href="review/object-sources.json">实体来源</a>'
      : '') +
    '</p>' +
    (diff
      ? '<p><a href="review/changes.json">与上版比较</a>　新增 ' +
        diff.added.length +
        '，移除 ' +
        diff.removed.length +
        '，变更 ' +
        diff.modified.length +
        '。' +
        (diff.editedOrMissing.length ? '上版有编辑或缺失，未自动合并。' : '') +
        '旧版保留。</p>'
      : '') +
    '<pre>' +
    escapeHtml(result.summary) +
    '</pre><small>本地审阅包含图纸数据。交付时仅复制所选主题的离线运行文件。</small></html>';
  writeFileSync(join(root, 'index.html'), html);
}
function automatic(files,review,typology,refinement,decisions,studyOnly){
  if(!files.length||files.length>12)throw Error('自动建模支持 1–12 份 DXF');
  mkdirSync(review);
  let inputs=files.map((input,i)=>{
    const out=join(review,'sheet-'+(i+1));
    prepareCadImport(input,{out,convert:false});
    const report=load(join(out,'report.json')),path=join(out,'sources.json');
    const {drawingContext}=createRequire(import.meta.url)('./lib/drawing-context.mjs');
    const {classifyInk}=createRequire(import.meta.url)('./lib/auto-survey.mjs');
    const {rows,inventory}=classifyInk(drawingContext(input,report,load(path)));
    write(join(out,'inventory.json'),inventory);
    write(path,rows);
    return {name:basename(input),report,rows,inventory};
  });
  const {autoSurvey,interpret}=createRequire(import.meta.url)('./lib/auto-survey.mjs');
  const {study}=createRequire(import.meta.url)('./lib/cad-study.mjs');
  if(decisions){
    inputs=interpret(inputs,load(decisions));
    inputs.forEach(({rows},i)=>write(join(review,'sheet-'+(i+1),'sources.json'),rows));
  }
  if(studyOnly){
    study(review,inputs);
    writeFileSync(join(review,'../index.html'),'<meta charset="utf-8"><a href="review/study.html">图层判读</a>');
    return {status:'needs-confirmation',exit:2,summary:'STUDY · 仅导出判读材料'};
  }
  let {candidate,trace}=autoSurvey(inputs);
  if(refinement){
    const plan=load(refinement),changes=plan.corrections??[plan.correction];
    if(!Array.isArray(changes)||!changes.length||changes.length>100||new Set(changes.map(c=>c?.ref)).size!==changes.length||
       JSON.stringify(plan.source)!==JSON.stringify(trace.sources.map(s=>s.recipe.sourceSha256)))throw Error('局部修订来源或目标不匹配');
    const before=candidate.elements.filter(e=>e.kind!=='furniture');
    const preserve=()=>candidate.elements.filter(e=>e.kind==='furniture').map(({id,...e})=>JSON.stringify([e,trace.trace[id].refs])).sort();
    const unchanged=preserve();
    for(const change of changes){
      if(!change||!['desk','table','coffee','plant','rug','bed','sofa','case','bench'].includes(change.model)||
        !trace.furnitureReview.some(f=>f.key===change.key&&f.levelId===plan.floor&&f.ref===change.ref))throw Error('局部修订的图纸、楼层或待定图元不匹配');
      const i=inputs.findIndex((_,i)=>change.key==='sheet-'+(i+1));
      const row=inputs[i].rows.find(r=>[...r.instances,r.handle].join('/')===change.ref);
      row.sourceLayer??=row.layer;row.layer='F-'+change.model.toUpperCase();
      write(join(review,change.key,'sources.json'),inputs[i].rows);
    }
    ({candidate,trace}=autoSurvey(inputs));
    const after=preserve();
    if(after.length!==unchanged.length+changes.length||unchanged.some(v=>!after.includes(v))||
       changes.some(change=>!candidate.elements.some(e=>e.levelId===plan.floor&&e.model===change.model&&trace.trace[e.id]?.refs.includes(change.ref)))||
       JSON.stringify(before)!==JSON.stringify(candidate.elements.filter(e=>e.kind!=='furniture')))throw Error('局部修订影响非目标构件或目标未生成');
    trace.refinement=changes.length===1?changes[0]:changes;
    trace.assumptions.push('已核对局部修订及非目标几何，图元 '+changes.map(c=>c.ref).join(','));
  }
  for(const [i,{inventory}] of inputs.entries()){
    if(!inputs[i].reading&&inventory.assumedWall)trace.assumptions.push('图 '+(i+1)+' 按零层线长及方向推定墙线色组 '+inventory.assumedWall+'，请复核。');
    if(inventory.labels.some(([,points])=>points.length>1))trace.assumptions.push('图 '+(i+1)+' 存在重复房名，需对照 inventory.json 排除并列方案。');
  }
  trace.typology=typology??'unknown';
  const draftPath=join(review,'candidate.json');
  write(draftPath,candidate);
  const sets=trace.sources.map(s=>({recipe:s.recipe,rows:inputs.find(i=>i.report.inputSha256===s.recipe.sourceSha256).rows}));
  const quality=audit(candidate,trace,sets);
  trace.quality=quality;write(join(review,'trace.json'),trace);
  write(join(review,'quality.json'),quality);
  if(quality.errors.length)throw Error(quality.errors.slice(0,5).join(' / '));
  reviewGeometry(review,sets,candidate,trace);
  study(review,inputs,trace,candidate);
  return {status:'needs-confirmation',exit:2,draftPath,summary:'AUTO_DRAFT · '+candidate.levels.length+' 层，'+candidate.elements.length+' 个候选构件，待核对标高、选区和开口'};
}
export function importDxf(input, { auto=false, typology, refinement, decisions, study=false, out, options, theme = 'light', previous, inspect = false, recipe } = {}) {
  if(((decisions||study)&&!auto)||(study&&refinement))throw Error('判读需要 --auto，--study 不与 --refinement 并用');
  if(refinement&&!auto)throw Error('--refinement 需要 --auto');
  if(typology!==undefined&&(!auto||!['flat','duplex','villa'].includes(typology)))throw Error('建筑类型仅用于 --auto，支持 flat、duplex、villa');
  if(auto&&(inspect||recipe||options||previous))throw Error('--auto 不接收配方、选项或上次输出');
  if (recipe !== undefined && (!recipe || options || inspect || previous))
    throw Error('--recipe 仅可与 --out 和 --theme 组合');
  if (inspect && (options || previous)) throw Error('--inspect 不能指定 --options 或 --previous');
  if (!input || !out || !['light', 'dark', 'both'].includes(theme))
    throw Error(
      'import-dxf.mjs <图纸> --out <新目录> [--options <文件>] [--theme light|dark|both] [--previous <上次输出目录>]',
    );
  const target = resolve(out);
  rejectLinkedPath(target);
  if (existsSync(target)) throw Error('拒绝覆盖已有工程，请使用新目录');
  if (previous) {
    const rel = relative(resolve(previous), target);
    if (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
      throw Error('新工程不能写入上版目录');
  }
  mkdirSync(dirname(target), { recursive: true });
  const stage = mkdtempSync(join(dirname(target), '.cad-import-'));
  try {
    const review = join(stage, 'review');
    const result = auto ? automatic(Array.isArray(input)?input:[input],review,typology,refinement,decisions,study) : prepareCadImport(input, {
      out: review,
      optionsPath: recipe ?? options,
      convert: !inspect && !recipe,
      survey: !!recipe,
    });
    const themes = [],
      baseline = {};
    let diff;
    if (result.status === 'ready' || result.draftPath) {
      if (previous) {
        diff = changes(resolve(previous), review);
        write(join(review, 'changes.json'), diff);
      }
      const run = (name, ...args) =>
        execFileSync(process.execPath, [join(scripts, name + '.mjs'), ...args], {
          cwd: stage,
          windowsHide: true,
          stdio: 'inherit',
        });
      for (const t of theme === 'both' ? ['light', 'dark'] : [theme]) {
        const source = join(stage, t, 'source');
        run(
          'init',
          stage,
          '--name',
          t,
          '--profile',
          'empty',
          '--assets',
          'referenced',
          '--with-components',
          '--deps',
          'external',
          '--defer-build',
        );
        run('enable-architecture', source, result.draftPath ?? result.buildingPath, t);
        if (result.draftPath) {
          prepareDraft(source, load(result.draftPath), t, load(join(review, 'trace.json')));
        }
        run('build-offline', source, '--current-components');
        if (!existsSync(join(stage, t, 'index.3d.html'))) throw Error('离线输出缺失');
        writeFileSync(join(stage,t,'THIRD-PARTY-NOTICES.txt'),readFileSync(join(scripts,'../vendor/cad-frontend-notices.txt')));
        baseline[t] = digest(readFileSync(join(source, 'public/data/scene.json')));
        themes.push(t);
      }
      write(join(review, 'baseline.json'), baseline);
    }
    if (result.draftPath) {
      if(!auto)reviewGeometry(review,[{recipe:load(recipe),rows:load(join(review,'sources.json'))}],load(result.draftPath),load(join(review,'trace.json')));
      draftPage(stage, themes, load(join(review, 'trace.json')), load(result.draftPath));
    } else if (inspect && result.overlayPath) renderInspection(review);
    else if(!study)page(stage, result, themes, diff);
    if (existsSync(target)) throw Error('目标已被占用');
    renameSync(stage, target);
    return {
      exit: result.exit,
      status: result.status,
      index: join(target, 'index.html'),
      summary: result.summary,
    };
  } finally {
    if (existsSync(stage)) rmSync(stage, { recursive: true, force: true });
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: {
        ...Object.fromEntries(
          ['out', 'options', 'theme', 'previous', 'recipe', 'typology', 'refinement','decisions'].map((k) => [k, { type: 'string' }]),
        ),
        study:{type:'boolean'},inspect: { type: 'boolean' },auto:{type:'boolean'},
      },
    });
    if (!values.auto && positionals.length !== 1) throw Error('请提供一份 DXF');
    const result = importDxf(values.auto?positionals:positionals[0], values);
    console.log(result.summary + '\n' + result.index);
    process.exitCode = result.exit;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 4;
  }
}
