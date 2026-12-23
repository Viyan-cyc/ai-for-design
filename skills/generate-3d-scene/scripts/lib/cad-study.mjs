import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const ref=r=>[...r.instances,r.handle].join('/');
const path=pts=>'M'+pts.map(p=>p.map(n=>Number(n).toFixed(4)).join(',')).join('L');
function bounds(rows){
 const b=[Infinity,Infinity,-Infinity,-Infinity];
 for(const r of rows)for(const [x,z] of r.points){
  b[0]=Math.min(x,b[0]);b[1]=Math.min(z,b[1]);b[2]=Math.max(x,b[2]);b[3]=Math.max(z,b[3]);
 }
 const pad=Math.max(.12,(b[2]-b[0]+b[3]-b[1])*.02);
 return [b[0]-pad,b[1]-pad,b[2]-b[0]+pad*2,b[3]-b[1]+pad*2].join(' ');
}
function draw(rows,box){
 return '<svg viewBox="'+box+'">'+rows.map(r=>{
   const id=esc(ref(r)),title=esc([r.layer,r.pen,...(r.blocks||[]),r.label].filter(Boolean).join(' · '));
   return '<path data-id="'+id+'" d="'+path(r.points)+'"><title>'+id+' '+title+'</title></path>';
 }).join('')+'</svg>';
}
export function study(root,inputs,trace,candidate){
 const cards=[],index=[];
 for(const [i,input] of inputs.entries()){
  const {rows,report,name}=input;
  const groups=new Map(),sheet='sheet-'+(i+1);
  for(const r of rows){
   if(r.ignored||r.points.length<2)continue;
   const k=[r.sourceLayer??r.layer,r.pen].filter(Boolean).join(' / ');
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(r);
  }
  const inventory={sha256:report.inputSha256,groups:[],frames:input.reading?.frames??[],rules:input.reading?.rules??[]};
  index.push(inventory);cards.push('<h2>'+esc(name)+'</h2>');
  for(const [k,items] of groups){
   inventory.groups.push({name:k,refs:items.map(ref)});
   cards.push('<article data-sheet="'+i+'"><b>'+esc(k)+' · '+items.length+'</b>'+draw(items,bounds(items))+'</article>');
  }
  const source=trace?.sources.find(s=>s.key===sheet);
  for(const l of source?.recipe.levels??[]){
   const items=candidate.elements.filter(e=>e.levelId===l.id&&e.kind==='furniture').map(e=>({...e,refs:trace.trace[e.id].refs}));
   items.push(...(trace.furnitureReview??[]).filter(b=>b.levelId===l.id).map(b=>({...b,refs:[b.ref],model:'待判读'})));
   const byId=new Map(rows.map(r=>[ref(r),r]));
   for(const e of items){
    const refs=e.refs.map(id=>byId.get(id)).filter(Boolean);
    if(!refs.length)continue;
    const [x,,z]=e.position,a=e.rotation[1],w=e.width/2,d=e.depth/2;
    const rect=[[-w,-d],[w,-d],[w,d],[-w,d],[-w,-d]].map(([u,v])=>[x+Math.cos(a)*u+Math.sin(a)*v-l.shift[0]+source.recipe.origin[0],z-Math.sin(a)*u+Math.cos(a)*v-l.shift[1]+source.recipe.origin[1]]);
    const box=bounds([...refs,{points:rect}]);
    cards.push('<article data-sheet="'+i+'"><b>'+esc(l.name+' · '+e.model+' · '+e.refs[0])+'</b>'+draw(refs,box).replace('</svg>','<path class="box" d="'+path(rect)+'"/></svg>')+'</article>');
   }
  }
 }
 writeFileSync(join(root,'study.json'),JSON.stringify({sheets:index},null,2));
 writeFileSync(join(root,'study.html'),`<!doctype html><meta charset="utf-8"><title>CAD 图层与家具核对</title>
 <style>body{font:15px system-ui;background:#f3f3ee;color:#25423f;margin:2%}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:16px}article,header{background:white;padding:15px}h2{grid-column:1/-1}svg{width:100%;height:300px;fill:none;stroke:#355655}path{vector-effect:non-scaling-stroke;stroke-width:1.3;cursor:pointer}path:hover,.chosen{stroke:#d05024;stroke-width:3}.box{stroke:#bc3075;stroke-dasharray:5;pointer-events:none}header{position:sticky;top:0;overflow-wrap:anywhere;max-height:14vh;overflow:auto}</style>
 <header>点击线条核对来源。紫框表示家具范围。<output></output></header><main>${cards.join('')}</main>
 <script>document.onclick=e=>{if(!e.target.dataset.id)return;e.target.classList.toggle('chosen');document.querySelector('output').textContent=Array.from(document.querySelectorAll('.chosen'),p=>'图'+(+p.closest('article').dataset.sheet+1)+' / '+p.dataset.id+' '+p.textContent).join('； ')}</script>`);
}
