import {parseArgs} from 'node:util';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {audit} from './lib/cad-audit.mjs';
import {reviewGeometry} from './lib/cad-geometry.mjs';
const require=createRequire(import.meta.url);
const {values:v,positionals}=parseArgs({allowPositionals:true,options:{draft:{type:'boolean'},...Object.fromEntries(['out','browser','playwright','jobs'].map(k=>[k,{type:'string'}]))}});
if(positionals.length!==1||!v.out)throw Error('提供 --auto 生成目录与 --out 新目录');
const root=resolve(positionals[0]),review=join(root,'review');
const read=name=>JSON.parse(readFileSync(join(review,name+'.json'),'utf8'));
const trace=read('trace'),candidate=read('candidate');
const sets=trace.sources.map(({key,recipe})=>{
 if(!/^sheet-\d+$/.test(key))throw Error('来源路径无效');
 return {recipe,rows:read(key+'/sources')};
});
trace.quality=audit(candidate,trace,sets);
if(trace.quality.errors.length)throw Error(trace.quality.errors.join(' / '));
if(!v.draft&&!trace.quality.releaseGate.passed)throw Error('正式截图未放行，草案核查可用 --draft。'+trace.quality.releaseGate.blockers.join(' / '));
const levels=candidate.levels.map(l=>l.id);
const jobs=v.jobs?JSON.parse(readFileSync(v.jobs,'utf8')):['light','dark'].filter(t=>existsSync(join(root,t))).flatMap(theme=>
 ['all','split',...levels].flatMap(floor=>['closed','open'].map(doors=>({floor,theme,doors}))));
if(!Array.isArray(jobs)||!jobs.length||jobs.length>128)throw Error('截图任务数量无效');
for(const j of jobs){
 if(!['light','dark'].includes(j.theme)||!['all','split',...levels].includes(j.floor)||!['open','closed'].includes(j.doors)||
  (j.camera&&(!Array.isArray(j.camera)||j.camera.length!==6||!j.camera.every(Number.isFinite))))throw Error('无效截图任务');
}
const {chromium}=require(v.playwright?resolve(v.playwright):'playwright-core');
const out=resolve(v.out);mkdirSync(out);reviewGeometry(out,sets,candidate,trace);
const browser=await chromium.launch({executablePath:v.browser});
const results=[];
try{
 const page=await browser.newPage({offline:true,viewport:{width:1280,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 page.on('requestfailed',r=>errors.push(r.url()));
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 for(const [i,j] of jobs.entries()){
   const url=pathToFileURL(join(root,j.theme,'index.3d.html'));
   url.search=new URLSearchParams({debug:'1',floor:j.floor,doors:j.doors});
   await page.goto(url.href,{timeout:90000});
   await page.waitForFunction(()=>!!window.__scene3d?.internals,null,{timeout:60000});
   const actual=await page.evaluate(cam=>{
     const h=window.__scene3d.internals,c=h.controlsEngine.controls;
     if(cam){h.camera.position.fromArray(cam);c.target.fromArray(cam,3);c.update();h.renderLoop.invalidate()}
     return [...h.camera.position.toArray(),...c.target.toArray()];
   },j.camera);
   await page.waitForTimeout(900);
   const {calls,projection}=await page.evaluate(()=>{
     const h=window.__scene3d.internals,c=h.camera;
     c.updateMatrixWorld();
     return {calls:h.rendererEngine.renderer.info.render.calls,projection:c.projectionMatrix.clone().multiply(c.matrixWorldInverse).toArray()};
   });
   if(!calls||errors.length)throw Error('离线渲染未通过 '+errors.join(' / '));
   const file=String(i+1).padStart(3,'0')+'.png';
   await page.screenshot({path:join(out,file)});
   results.push({...j,camera:actual,calls,file,projection,source:trace.sources.map(s=>s.recipe.sourceSha256)});
 }
 writeFileSync(join(out,'shots.json'),JSON.stringify(results,null,2));
 writeFileSync(join(out,'quality.json'),JSON.stringify(trace.quality,null,2));
}finally{await browser.close()}
