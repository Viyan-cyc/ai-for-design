import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

const escape=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const path=points=>'M'+points.map(p=>p.map(v=>Number(v).toFixed(4)).join(' ')).join('L');
export function reviewGeometry(root,sets,candidate,trace){
  const walls=new Map(candidate.elements.filter(e=>e.kind==='wall').map(e=>[e.id,e]));
  const pages=[];
  for(const {recipe,rows} of sets)for(const l of recipe.levels){
    const [a,b,c,d]=l.bounds;
    const move=([x,y])=>[x+l.shift[0]-recipe.origin[0],y+l.shift[1]-recipe.origin[1]];
    const [left,top]=move([a,b]);
    const raw=[],built=[],steps=[],openings=[];
    const coverage=trace.quality?.levels.find(v=>v.id===l.id)?.coverage;
    const gaps=new Map((coverage?.misses||[]).map(m=>[m.ref,m.metres]));
    const flagged=[];
    const furniture=candidate.elements.filter(e=>e.levelId===l.id&&e.kind==='furniture');
    const symbols=new Set(furniture.flatMap(e=>trace.trace[e.id]?.refs||[]));
    for(const box of trace.furnitureReview??[]){
      if(box.levelId!==l.id)continue;
      symbols.add(box.ref);
      built.push('<path stroke="#b56822" stroke-width=".06" stroke-dasharray=".12 .06" data-ref="'+escape(box.ref)+'" d="'+path(box.outline)+'"><title>待定家具 '+escape(box.ref)+'</title></path>');
    }
    for(const r of rows){
      if((!Object.hasOwn(recipe.layerRoles,r.layer)&&!symbols.has([...r.instances,r.handle].join('/')))||!r.points.length||!r.points.every(([x,y])=>a<=x&&x<=c&&b<=y&&y<=d))continue;
      const ref=[...r.instances,r.handle].join('/');
      if(gaps.has(ref))flagged.push('<path stroke="#d12a52" stroke-width=".095" data-ref="'+escape(ref)+'" d="'+path(r.points.map(move))+'"><title>'+escape(ref)+' · 未覆盖约 '+Number(gaps.get(ref))+' m</title></path>');
      raw.push('<path data-ref="'+escape(ref)+'" d="'+path(r.points.map(move))+'"><title>'+escape(r.layer+' · '+ref)+'</title></path>');
    }
    for(const e of candidate.elements.filter(e=>e.levelId===l.id)){
      const refs=trace.trace[e.id]?.refs||[];
      const title=escape(e.id+' · '+refs.join(', '));
      if(e.kind==='furniture'){
        const [x,,z]=e.position,t=e.rotation[1],u=e.width/2,v=e.depth/2;
        const outline=[[-u,-v],[u,-v],[u,v],[-u,v],[-u,-v]].map(([i,j])=>[x+i*Math.cos(t)+j*Math.sin(t),z-i*Math.sin(t)+j*Math.cos(t)]);
        built.push('<path stroke="#a45a1c" stroke-width=".07" data-id="'+escape(e.id)+'" data-refs="'+escape(JSON.stringify(refs))+'" d="'+path(outline)+'"><title>'+escape(e.model)+' · '+title+'</title></path>');
      }
      if(e.kind==='wall'){
        const p=e.path.map(([x,,z])=>[x,z]);
        built.push('<path data-refs="'+escape(JSON.stringify(refs))+'" data-id="'+escape(e.id)+'" stroke-width="'+Number(e.width)+'" d="'+path(p)+'"><title>'+title+'</title></path>');
      }else if(e.kind==='door'||e.kind==='window'){
        const wall=walls.get(e.wallId);
        if(!wall||wall.levelId!==l.id)throw Error('开口缺少同层墙体 '+e.id);
        const [p,q]=wall.path,dx=q[0]-p[0],dz=q[2]-p[2],len=Math.hypot(dx,dz);
        if(!len||e.offset<0||e.offset+e.width>len+.00001)throw Error('开口越界 '+e.id);
        const at=t=>[p[0]+dx*t/len,p[2]+dz*t/len];
        const hinge=at(e.offset),closed=at(e.offset+e.width),swing=trace.trace[e.id]?.swing;
        if(swing&&Math.hypot(closed[0]-swing.closed[0],closed[1]-swing.closed[1])>.005)throw Error('门轴与闭合证据不符 '+e.id);
        if(['pocket','sliding'].includes(trace.trace[e.id]?.motion)){
          const u=at(e.offset+e.width*.25),v=at(e.offset+e.width*.85),p=at(e.offset+e.width*.7);
          const wing=k=>[p[0]-k*dz/len,p[1]+k*dx/len];
          steps.push('<path stroke="#913a84" stroke-width=".05" d="'+path([u,v,wing(.1),v,wing(-.1)])+'"/>');
        }
        openings.push('<path data-refs="'+escape(JSON.stringify(refs))+'" data-id="'+escape(e.id)+'" stroke="'+(e.kind==='door'?'#c34018':'#1876c4')+'" d="'+path(swing?[closed,hinge,swing.opened]:[hinge,closed])+'"><title>'+title+'</title></path>');
      }
    }
    for(const flight of trace.flights??[])if(flight.levelId===l.id){
      flight.steps.forEach(({poly,ref},i)=>{
        const center=[0,1].map(k=>poly.reduce((n,p)=>n+p[k],0)/poly.length);
        steps.push('<path data-ref="'+escape(ref)+'" d="'+path(poly)+'Z"/><text x="'+center[0]+'" y="'+center[1]+'">'+(i+1)+'</text>');
      });
    }
    for(const [i,run] of (trace.stairs?.[l.id]||[]).entries())for(const [j,r] of run.entries()){
      const label=(i+1)+'-'+(j+1);
      steps.push('<path d="'+path([r.a,r.b])+'"/><text x="'+Number(r.a[0])+'" y="'+Number(r.a[1])+'">'+label+'</text>');
    }
    pages.push('<section><h2>'+escape(l.name)+(coverage?.ratio!=null?' · 轮廓线采样覆盖 '+(coverage.ratio*100).toFixed(1)+'%':'')+' · '+raw.length+' 条来源 / '+built.length+' 墙及家具轮廓 / '+openings.length+' 个开口</h2><svg viewBox="'+[left-1,top-1,c-a+2,d-b+2].join(' ')+'"><g class="walls">'+built.join('')+'</g><g class="raw">'+raw.join('')+'</g><g class="holes">'+openings.join('')+'</g><g class="steps">'+steps.join('')+'</g><g class="gaps" style="display:none">'+flagged.join('')+'</g></svg></section>');
  }
  writeFileSync(join(root,'geometry.html'),`<!doctype html><html lang="zh"><meta charset="UTF-8"><title>逐层核对</title>
<style>body{font:15px system-ui;margin:0;background:#fbfaf7;color:#173c40}header{position:sticky;top:0;padding:16px;background:white;border-bottom:1px solid #ddd}label,button{margin:0 8px}section{text-align:center}h2{font-size:16px}svg{width:95%;height:75vh;fill:none}path{cursor:pointer}.walls{stroke:#71b9a8;opacity:.75}.raw{stroke:#36444a;stroke-width:.042}.holes{stroke-width:.13}.steps{stroke:#8d4fba;stroke-width:.05}text{font-size:.2px;fill:#502567;stroke:none}.hit{stroke:#ff1e61;stroke-width:.17}output{display:block;margin:7px}</style>
<header><b>逐层核对</b> <label><input type="checkbox" checked value="raw">原图</label><label><input type="checkbox" checked value="walls">墙体</label><label><input type="checkbox" checked value="holes">门窗</label><label><input type="checkbox" checked value="steps">踏步</label><label><input type="checkbox" value="gaps">疑似缺口图元</label><button>放大</button><button>还原</button><label><input id="region" type="checkbox">框选局部</label><output>点击墙或开口查看图元编号。踏步顺序仅为平面索引。此页不代表独立测绘评分。</output></header>
${pages.join('')}
<script>
const all=q=>document.querySelectorAll(q);
for(const svg of all('svg')){
 const original=svg.getAttribute('viewBox');
 const at=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 let start,rect;
 svg.onpointerdown=e=>{
   if(!document.getElementById('region').checked||!e.isPrimary)return;
   start=at(e);svg.setPointerCapture(e.pointerId);
   rect=document.createElementNS(svg.namespaceURI,'rect');rect.setAttribute('stroke','#ce3434');rect.setAttribute('stroke-width','.06');svg.append(rect);
 };
 svg.onpointermove=e=>{
   if(!start)return;
   const p=at(e);
   for(const [k,v] of Object.entries({x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),width:Math.abs(p.x-start.x),height:Math.abs(p.y-start.y)}))rect.setAttribute(k,v);
 };
 svg.onpointercancel=()=>{rect?.remove();start=null};
 svg.onpointerup=e=>{
   if(!start)return;
   svg.onpointermove(e);
   const {x,y,width,height}=rect.getBBox();svg.onpointercancel();
   if(Math.min(width,height)<.1)return;
   svg.setAttribute('viewBox',[x,y,width,height].join(' '));
   document.querySelector('output').textContent=svg.previousElementSibling.textContent+' · XZ 范围（米） '+[x,y,x+width,y+height].map(v=>v.toFixed(3)).join(', ');
 };
 all('button')[1].addEventListener('click',()=>svg.setAttribute('viewBox',original));
}
for(const box of all('input[value]'))box.onchange=()=>all('.'+box.value).forEach(g=>g.style.display=box.checked?'':'none');
for(const b of all('button'))b.onclick=()=>all('svg').forEach(s=>s.style.height=b.textContent==='放大'?'200vh':'75vh');
document.onclick=e=>{
 const o=e.target.dataset;if(!o.id&&!o.ref)return;
 for(const p of all('.hit'))p.classList.remove('hit');
 const refs=o.ref?[o.ref]:JSON.parse(o.refs);
 const scope=e.target.closest('svg');
 for(const p of scope.querySelectorAll('path'))if(p===e.target||refs.includes(p.dataset.ref)||(p.dataset.refs&&JSON.parse(p.dataset.refs).some(r=>refs.includes(r))))p.classList.add('hit');
 document.querySelector('output').textContent=(o.id||'来源')+'　'+refs.join(', ');
}
</script></html>`);
}
