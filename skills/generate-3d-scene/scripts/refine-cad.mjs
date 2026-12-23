import {parseArgs} from 'node:util';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const {positionals,values:v}=parseArgs({allowPositionals:true,options:Object.fromEntries(['view','shots','shot','mark','as','out'].map(k=>[k,{type:'string'}]))});
import {register,intersects} from './lib/register-view.mjs';
if(positionals.length!==1||(!v.shots&&!v.view)||!v.out||!v.mark)throw Error('提供生成目录、--shots 或 --view、--mark 标注图、--out 新文件');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const root=resolve(positionals[0],'review'),trace=read(join(root,'trace.json')),candidate=read(join(root,'candidate.json'));
const source=trace.sources.map(s=>s.recipe.sourceSha256);
const shot=v.shots?read(join(v.shots,'shots.json'))[Number(v.shot??1)-1]:null;
if(v.shots&&(!shot?.projection||JSON.stringify(shot.source)!==JSON.stringify(source)||!/^\d{3}\.png$/.test(shot.file)))throw Error('截图来源不匹配');
const view=v.view?read(v.view):{};
const floor=view.floor??shot?.floor;
if(!candidate.levels.some(l=>l.id===floor))throw Error('请指定可核实的楼层');
if(shot&&shot.floor!==floor)throw Error('楼层不一致');
const info=JSON.parse(execFileSync('python',['-I',fileURLToPath(new URL('./lib/regions.py',import.meta.url)),resolve(v.mark)],{timeout:15000,encoding:'utf8',windowsHide:true}));
const boxes=view.boxes??info.boxes;
if(!Array.isArray(boxes)||boxes.length<1||boxes.length>64||boxes.some(b=>!Array.isArray(b)||b.length!==4||b.some((x,i)=>!Number.isFinite(x)||x<0||x>info.size[i%2])||b[0]>=b[2]||b[1]>=b[3]))throw Error('未识别有效框，按像素给出 boxes');
let project,residual;
if(view.points){
 ({project,residual}=register(view.points));
}else{
 if(!shot)throw Error('外部截图需要同平面控制点');
 const m=shot.projection,[x,y,w,h]=view.viewport??[0,0,...info.size];
 if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)throw Error('视口无效');
 project=([a,b])=>{
  const dot=k=>m[k]*a+m[k+8]*b+m[k+12];
  return [x+w/2*(1+dot(0)/dot(3)),y+h/2*(1-dot(1)/dot(3))];
 };
 if(!v.view&&boxes.length===1&&info.size.join()==='1280,900'){
   execFileSync('python',['-I',fileURLToPath(new URL('./lib/red-frame.py',import.meta.url)),join(v.shots,shot.file),resolve(v.mark)],{timeout:15000,windowsHide:true});
 }
}
const s=trace.sources.find(s=>s.recipe.levels.some(l=>l.id===floor));
if(!/^sheet-\d+$/.test(s.key))throw Error('图源错误');
const l=s.recipe.levels.find(l=>l.id===floor),[a,b,c,d]=l.bounds;
const objects=new Map();
for(const [id,t] of Object.entries(trace.trace))if(t.key===s.key)for(const ref of t.refs){
 if(!objects.has(ref))objects.set(ref,[]);
 objects.get(ref).push(id);
}
const regions=boxes.map(box=>({box,hits:[],targets:[]}));
for(const r of read(join(root,s.key,'sources.json'))){
 if(!r.points.length||r.ignored||!r.points.every(([x,y])=>x>=a&&x<=c&&y>=b&&y<=d))continue;
 const p=r.points.map(([i,j])=>project([i+l.shift[0]-s.recipe.origin[0],j+l.shift[1]-s.recipe.origin[1]]));
 const ref=[...r.instances,r.handle].join('/');
 for(const region of regions){
  const [x,y,u,w]=region.box;
  const inside=p.every(([a,b])=>x<=a&&a<=u&&y<=b&&b<=w);
  if(!inside&&!p.some((pt,i)=>i&&intersects(p[i-1],pt,region.box)))continue;
  region.hits.push({ref,layer:r.layer,inside,items:objects.get(ref)??[]});
  if(inside)for(const f of trace.furnitureReview??[])if(f.levelId===floor&&f.ref===ref)region.targets.push(f);
 }
}
const targets=regions.flatMap(r=>r.targets);
const result={floor,source,key:s.key,regions,residual,targets,hits:regions.flatMap(r=>r.hits),box:boxes[0],repeat:shot?{theme:shot.theme,floor,doors:shot.doors,camera:shot.camera}:undefined};
if(v.as){
 const models=v.as.split(',').map(m=>m.trim());
 if(!targets.length||targets.length!==models.length||new Set(targets.map(t=>t.ref)).size!==targets.length||
    models.some(m=>!['sofa','desk','bed','table','case','rug','coffee','plant','bench'].includes(m)))throw Error('请按图框及候选顺序为每个目标指定唯一类别，重叠框不能重复选择');
 if(targets.length>1&&regions.some(r=>r.targets.length>1))throw Error('多目标请为每件家具单独框选');
 result.corrections=targets.map((t,i)=>({key:t.key,ref:t.ref,model:models[i]}));
 if(targets.length===1)result.correction=result.corrections[0];
}
writeFileSync(v.out,JSON.stringify(result,null,2),{flag:'wx'});
console.log(result.hits.length,'个图元，',targets.length,'个待定家具');
