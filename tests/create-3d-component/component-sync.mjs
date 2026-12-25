import assert from 'node:assert/strict';
import {cp,mkdir,mkdtemp,readFile,writeFile,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {prepareSync,applySync,syncBaseline} from '../../skills/generate-3d-scene/scripts/lib/component-sync.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url));
// prepareSync builds in its own copy. The source is a read-only sibling checkout
// with installed dependencies, or an explicit intake fixture on CI.
const source=resolve(process.env.COMPONENT_TEST_SOURCE || join(repo,'../3d-components'));
await access(join(source,'node_modules/vite/bin/vite.js')).catch(()=>{
  throw Error('Install library dependencies in '+source+' or set COMPONENT_TEST_SOURCE to a prepared component library');
});
const out=process.env.COMPONENT_TEST_OUTPUT
  ? resolve(process.env.COMPONENT_TEST_OUTPUT)
  : await mkdtemp(join(tmpdir(),'component-sync-'));
if(process.env.COMPONENT_TEST_OUTPUT)await mkdir(out,{recursive:true});
const target=join(out,'skill');
// Reproduce pre-manifest adoption without copying a modern owned index.
const skill=join(repo,'skills/generate-3d-scene');
const modern=new Set(['components-sync.json','components.json'].map(n=>join(skill,'vendor',n)));
await cp(skill,target,{recursive:true,dereference:true,filter:path=>!modern.has(path)});
const sourceBefore=await syncBaseline(source),targetBefore=await syncBaseline(target);
const plan=await prepareSync({source,target,work:join(out,'prepare'),adoptGenerated:true});
assert.equal(await syncBaseline(source),sourceBefore);assert.equal(await syncBaseline(target),targetBefore);
await assert.rejects(()=>applySync(plan),/confirmed/);
const changed=join(target,'references/component-catalog.md'),original=await readFile(changed);await writeFile(changed,Buffer.concat([original,Buffer.from('\nmanual concurrent\n')]));await assert.rejects(()=>applySync(plan,{confirmed:true}),/目标skill变化/);await writeFile(changed,original);
await assert.rejects(()=>applySync(plan,{confirmed:true,onWrite:(_p,n)=>{if(n===3)throw Error('injected sync failure');}}),/injected/);assert.equal(await syncBaseline(target),targetBefore);
await applySync(plan,{confirmed:true});
const manifest=JSON.parse(await readFile(join(target,'vendor/components-sync.json')));assert.equal(manifest.states.scene,'not-verified');assert.equal(manifest.states.publication,'unpublished');
const catalog=JSON.parse(await readFile(join(source,'docs/components.json'),'utf8'));
const index=await readFile(join(target,'references/component-catalog.md'),'utf8');
const legacy=catalog.some(c=>c.name==='HostHighlight'||c.name==='AuthoredComponent');
const names=legacy?['AuthoredComponent','HostHighlight']:catalog.map(c=>c.name);
assert(names.length>=2);
for(const name of names)assert(index.includes(name),name);
const hosts=legacy?catalog.filter(c=>c.name==='HostHighlight'):catalog;
const host=hosts.find(c=>c.options?.some(o=>o.name==='opacity'&&Number.isFinite(Number(o.default))));
assert(host,'expected a component with an opacity default');
const opacity=host.options.find(o=>o.name==='opacity');
const page=await readFile(join(target,'references/component-docs',host.name+'.md'),'utf8');
assert(page.replaceAll('`','').includes('| opacity | number | '+opacity.default+' |'));
await assert.rejects(()=>access(join(target,'.components-sync.lock')));
await writeFile(join(out,'result.json'),JSON.stringify({status:'pass',source,target,prepared:join(out,'prepare/sync-plan.json'),sourceUnchanged:true,preparationTargetUnchanged:true,rollbackTargetUnchanged:true,staleTargetRejected:true,confirmedPairApplied:true,publication:'unpublished'},null,2));console.log('PASS component sync '+out);
