import {readFile,writeFile,readdir,lstat,mkdir,cp,open,rename,unlink,rmdir} from 'node:fs/promises';
import {resolve,join,dirname,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {componentArchiveEntries} from './component-archive.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const decode=b=>JSON.parse(b.toString());
const read=async p=>{try{return await readFile(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
const MANIFEST='vendor/components-sync.json';
const excluded=new Set(['.git','node_modules','dist','.cache','.components-sync.lock']);
export async function safePath(p){for(let a=resolve(p);;a=dirname(a)){try{if((await lstat(a)).isSymbolicLink())throw Error('拒绝目录链接：'+a);}catch(e){if(e.code!=='ENOENT')throw e;}if(dirname(a)===a)break;}}
function inside(parent,child){const p=relative(parent,child);return !isAbsolute(p)&&p!=='..'&&!p.startsWith('../')&&!p.startsWith('..\\');}
function validRel(p){return typeof p==='string'&&!isAbsolute(p)&&!p.includes('\\')&&!p.includes(':')&&!p.split('/').some(x=>!x||x==='.'||x==='..');}
function managed(p){return validRel(p)&&(p===MANIFEST||p==='vendor/components.json'||/^vendor\/a3d-a3d-components-[^/]+\.tgz$/.test(p)||p==='references/component-catalog.md'||/^references\/component-docs\/[^/]+\.md$/.test(p));}
export async function treeHashes(root,prefix=''){
 await safePath(root);const map={};
 for(const e of await readdir(join(root,prefix),{withFileTypes:true})){
  if(excluded.has(e.name))continue;const p=prefix?prefix+'/'+e.name:e.name;
  if(e.isSymbolicLink())throw Error('拒绝链接：'+p);
  if(e.isDirectory())Object.assign(map,await treeHashes(root,p));
  else if(e.isFile())map[p]=sha(await readFile(join(root,p)));else throw Error('不支持特殊文件：'+p);
 }return map;
}
const digest=map=>sha(JSON.stringify(Object.entries(map).sort(([a],[b])=>a.localeCompare(b))));
export async function syncBaseline(root){return digest(await treeHashes(root));}
// Text transformations are diagnostic only. Only the original bytes can pass.
function explainMismatch(rel, bytes, expected) {
  if (!/\.(?:[cm]?[jt]sx?|vue|css|json|html|md)$/i.test(rel) || bytes.includes(0)) return 'unknown';
  const text = bytes.toString('utf8');
  if (!Buffer.from(text).equals(bytes)) return 'unknown';
  const plain = text.replace(/^\uFEFF/, '');
  const lf = plain.replaceAll('\r\n', '\n');
  for (const candidate of new Set([plain, lf, lf.replaceAll('\n', '\r\n')])) {
    for (const prefix of ['', '\uFEFF']) {
      if (sha(prefix + candidate) !== expected) continue;
      const bom = !!prefix !== text.startsWith('\uFEFF');
      return candidate === plain ? 'bom' : bom ? 'eol+bom' : 'eol';
    }
  }
  return 'unknown';
}

export async function inspectNative(source) {
  const folder = join(source, 'docs/intake');
  await safePath(folder);
  const names = await readdir(folder).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const issues = [];
  for (const name of names.filter(n => n.endsWith('.json')).sort()) {
    const record = join(folder, name);
    await safePath(record);
    const owned = decode(await readFile(record))?.owned;
    if (!owned || typeof owned !== 'object' || Array.isArray(owned) || !Object.keys(owned).length)
      throw Error('无效入库记录：' + name);
    for (const [rel, expected] of Object.entries(owned)) {
      if (!validRel(rel)) throw Error('非法入库记录路径：' + rel);
      if (typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected))
        throw Error('无效入库摘要：' + rel);
      const file = join(source, rel);
      await safePath(file);
      const bytes = await read(file);
      const actual = bytes ? sha(bytes) : null;
      if (actual !== expected) issues.push({
        record: name, path: rel, expected, actual,
        reason: bytes ? explainMismatch(rel, bytes, expected) : 'missing',
      });
    }
  }
  return issues;
}

export async function verifyNative(source) {
  const issues = await inspectNative(source);
  if (issues.length) {
    const error = Error('入库源码/文档已变化，请先完成组件更新：' +
      issues.map(i => i.path + ' [' + i.reason + ']').join('；'));
    error.issues = issues;
    throw error;
  }
}
async function verifyPrior(target){
 const raw=await read(join(target,MANIFEST));if(!raw)return null;
 const manifest=decode(raw);if(manifest.formatVersion!==1||!manifest.files)throw Error('不支持同步清单版本');
 for(const [rel,expected] of Object.entries(manifest.files)){if(!managed(rel)||rel===MANIFEST)throw Error('非法同步归属路径');await safePath(join(target,rel));const b=await read(join(target,rel));if(!b||sha(b)!==expected)throw Error('已有同步文件被修改或缺失：'+rel);}
 return manifest;
}
function generatedLegacy(rel,b){return /^vendor\/a3d-a3d-components-[^/]+\.tgz$/.test(rel)||((rel==='references/component-catalog.md'||rel.startsWith('references/component-docs/'))&&/sync-components\.mjs/.test(b.toString())&&(/自动生成|从源码 TSDoc 生成|Generated by/.test(b.toString())));}
async function ownership(target,operations,prior,adoptGenerated){
 const adopted=[];
 for(const rel of Object.keys(operations)){
  if(!managed(rel))throw Error('非同步文件：'+rel);
  await safePath(join(target,rel));const old=await read(join(target,rel));
  if(!old||rel===MANIFEST&&prior||prior&&Object.hasOwn(prior.files,rel))continue;
  if(adoptGenerated&&!prior&&generatedLegacy(rel,old)){adopted.push(rel);continue;}
  throw Error('未登记的既存同步文件冲突：'+rel+'；旧自动生成文件需显式--adopt-generated，人工文件不得接管');
 }return adopted;
}
async function persist(root,ops){for(const [p,b] of Object.entries(ops)){await mkdir(dirname(join(root,p)),{recursive:true});await writeFile(join(root,p),Buffer.from(b,'base64'));}}
async function verifyArchive(file,copy){
 const entries=componentArchiveEntries(await readFile(file));
 const raw=entries.get('package/package.json');if(!raw)throw Error('包缺package.json');const pkg=decode(raw),expected=decode(await readFile(join(copy,'package.json')));
 if(pkg.name!==expected.name||pkg.version!==expected.version)throw Error('包版本与源码不一致');
 const paths=[];function leaves(v){if(typeof v==='string'&&v.startsWith('./dist/'))paths.push(v.slice(2));else if(v&&typeof v==='object')Object.values(v).forEach(leaves);}leaves(pkg.exports);paths.push('docs/components.json');
 // Source maps are explicitly excluded by the library package; validate executable
 // modules and declarations, not optional debugging files advertised by a wildcard.
 const expanded=new Set();const built=Object.keys(await treeHashes(join(copy,'dist'))).filter(p=>!p.endsWith('.map')).map(p=>'dist/'+p);
 for(const p of paths){if(!p.includes('*')){expanded.add(p);continue;}const parts=p.split('*');if(parts.length!==2)throw Error('不支持多通配导出：'+p);const matches=built.filter(f=>f.startsWith(parts[0])&&f.endsWith(parts[1]));if(!matches.length)throw Error('导出未匹配构建文件：'+p);matches.forEach(f=>expanded.add(f));}
 for(const p of expanded){const value=entries.get('package/'+p);if(!value||!value.equals(await readFile(join(copy,p))))throw Error('包与当前构建/文档不一致：'+p);}
 return {name:pkg.name,version:pkg.version,checkedEntries:[...expanded]};
}
export async function prepareSync({source,target,work,adoptGenerated=false}){
 source=resolve(source);target=resolve(target);work=resolve(work);
 for(const p of [source,target,work])await safePath(p);
 if(inside(source,target)||inside(target,source)||inside(source,work)||inside(target,work)||inside(work,source)||inside(work,target))throw Error('源库、skill和验证目录必须独立');
 if(decode(await readFile(join(source,'package.json'))).name!=='@a3d/a3d-components')throw Error('源库名称不匹配');
 if(!(await readFile(join(target,'SKILL.md'),'utf8')).includes('name: generate-3d-scene'))throw Error('目标不是generate-3d-scene');
 const sourceBaseline=await syncBaseline(source),targetBaseline=await syncBaseline(target),prior=await verifyPrior(target);await verifyNative(source);
 if(prior&&adoptGenerated)throw Error('已有同步清单；不可再次接管旧生成文件，请去掉--adopt-generated');
 await mkdir(work);const copy=join(work,'library'),stage=join(work,'generated');await mkdir(copy);await mkdir(stage);
 for(const entry of await readdir(source,{withFileTypes:true})){
  if(excluded.has(entry.name)||entry.name.endsWith('.tgz')||entry.name.startsWith('.tmp')||entry.name.startsWith('.intake'))continue;
  await cp(join(source,entry.name),join(copy,entry.name),{recursive:true,dereference:false});
 }
 await cp(join(source,'node_modules'),join(copy,'node_modules'),{recursive:true,dereference:true});
 await writeFile(join(stage,'.component-sync-stage.json'),JSON.stringify({source:copy}));
 const worker=fileURLToPath(new URL('./sync-components-stage.mjs',import.meta.url));
 const run=spawnSync(process.execPath,[worker,'--src',copy],{cwd:work,env:{...process.env,A3D_SYNC_STAGE:stage},encoding:'utf8',maxBuffer:64*1024*1024});
 await writeFile(join(work,'build-docs.log'),(run.stdout||'')+(run.stderr||''));if(run.status!==0)throw Error('同步准备失败；目标未写入。见 '+join(work,'build-docs.log'));
 await cp(join(copy,'docs/components.json'),join(stage,'vendor/components.json'));
 const generated=await treeHashes(stage);delete generated['.component-sync-stage.json'];
 const packages=Object.keys(generated).filter(p=>p.endsWith('.tgz'));if(packages.length!==1)throw Error('生成包必须唯一');
 const pkg=decode(await readFile(join(copy,'package.json')));
 const archive=await verifyArchive(join(stage,packages[0]),copy);await writeFile(join(work,'package-check.json'),JSON.stringify(archive,null,2));
 const manifest={formatVersion:1,package:{name:pkg.name,version:pkg.version,path:packages[0],sha256:generated[packages[0]]},sourceDigest:sourceBaseline,files:generated,states:{package:'built',documentation:'generated',scene:'not-verified',editor:'not-verified',publication:'unpublished'}};
 const operations={};for(const rel of Object.keys(generated)){if(!managed(rel))throw Error('生成了未知同步路径：'+rel);operations[rel]=(await readFile(join(stage,rel))).toString('base64');}
 if(prior)for(const rel of Object.keys(prior.files))if(!(rel in operations))operations[rel]=null;
 if(adoptGenerated)for(const rel of Object.keys(await treeHashes(join(target,'vendor'))).map(p=>'vendor/'+p))if(rel.endsWith('.tgz')&&/^vendor\/a3d-a3d-components-/.test(rel)&&!(rel in operations))operations[rel]=null;
 operations[MANIFEST]=Buffer.from(JSON.stringify(manifest,null,2)+'\n').toString('base64');
 const adopted=await ownership(target,operations,prior,adoptGenerated);
 if(await syncBaseline(source)!==sourceBaseline||await syncBaseline(target)!==targetBaseline)throw Error('准备期间源库或目标变化；重新准备');
 const changes=[];for(const [rel,b] of Object.entries(operations)){const old=await read(join(target,rel));changes.push({path:rel,action:b===null?'delete':old?'update':'add',before:old?sha(old):null,after:b===null?null:sha(Buffer.from(b,'base64'))});}
 const payloadDigest=digest(Object.fromEntries(changes.map(c=>[c.path,c.after])));
 const plan={formatVersion:1,source,target,work,sourceBaseline,targetBaseline,operations,changes,adopted,adoptGenerated,payloadDigest,status:'prepared'};
 await persist(join(work,'proposed'),Object.fromEntries(Object.entries(operations).filter(([,b])=>b!==null)));
 await writeFile(join(work,'changes.md'),'# 同步变更\n\n拟写文件见proposed/；只更新包、组件索引和使用页，不修改领域设计方案或业务工厂。\n\n'+changes.map(c=>'- '+c.action+': `'+c.path+'`'+(adopted.includes(c.path)?'（显式接管旧生成文件）':'')).join('\n')+'\n');
 await writeFile(join(work,'sync-plan.json'),JSON.stringify(plan,null,2));return plan;
}
async function verifyPlan(plan){
 if(plan.formatVersion!==1||plan.status!=='prepared')throw Error('缺少有效同步计划');
 for(const p of [plan.source,plan.target])await safePath(p);
 if(await syncBaseline(plan.source)!==plan.sourceBaseline)throw Error('源库变化；重新准备');
 if(await syncBaseline(plan.target)!==plan.targetBaseline)throw Error('目标skill变化；重新准备');
 const calculated=digest(Object.fromEntries(Object.entries(plan.operations).map(([p,b])=>[p,b===null?null:sha(Buffer.from(b,'base64'))])));
 if(calculated!==plan.payloadDigest)throw Error('拟写内容与计划摘要不符');
 await ownership(plan.target,plan.operations,await verifyPrior(plan.target),plan.adoptGenerated);
}
export async function applySync(plan,{confirmed=false,onWrite}={}){
 if(!confirmed)throw Error('应用需要显式--confirmed');await verifyPlan(plan);
 const lock=join(plan.target,'.components-sync.lock');await safePath(lock);const handle=await open(lock,'wx');const before={},written=[],created=new Set();
 try{
  await verifyPlan(plan);
  for(const rel of Object.keys(plan.operations)){if(!managed(rel))throw Error('非法同步路径');await safePath(join(plan.target,rel));before[rel]=await read(join(plan.target,rel));}
  for(const c of plan.changes)if((before[c.path]?sha(before[c.path]):null)!==c.before)throw Error('应用前文件变化：'+c.path);
  for(const [rel,b] of Object.entries(plan.operations)){
   const p=join(plan.target,rel),next=b===null?null:Buffer.from(b,'base64');if(next&&before[rel]?.equals(next))continue;
   await safePath(p);const now=await read(p);if((now?sha(now):null)!==(before[rel]?sha(before[rel]):null))throw Error('写入前文件变化：'+rel);
   if(next===null){if(now)await unlink(p);}else{
    for(let d=dirname(p);d!==plan.target;d=dirname(d)){try{await lstat(d);break;}catch(e){if(e.code!=='ENOENT')throw e;created.add(d);}}
    await mkdir(dirname(p),{recursive:true});const tmp=p+'.sync-'+randomUUID();try{await writeFile(tmp,next,{flag:'wx'});const latest=await read(p);if((latest?sha(latest):null)!==(before[rel]?sha(before[rel]):null))throw Error('写入期间文件变化：'+rel);await rename(tmp,p);}finally{await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
   }written.push(rel);await onWrite?.(rel,written.length);
  }
 }catch(error){
  const conflicts=[];for(const rel of written.reverse()){const p=join(plan.target,rel),now=await read(p),expected=plan.operations[rel];if((now?sha(now):null)!==(expected===null?null:sha(Buffer.from(expected,'base64')))){conflicts.push(rel);continue;}if(before[rel]===null)await unlink(p).catch(e=>{if(e.code!=='ENOENT')throw e;});else await writeFile(p,before[rel]);}
  for(const dir of [...created].sort((a,b)=>b.length-a.length))await rmdir(dir).catch(e=>{if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e;});
  if(conflicts.length)throw Error(error.message+'；保留并发修改，需人工处理：'+conflicts.join(', '));throw error;
 }finally{await handle.close();await unlink(lock);}
 return {status:'synchronized',files:written,scene:'not-verified',editor:'not-verified',publication:'unpublished'};
}
