// Source fidelity is distinct from schema validity. Report uncertainties even on a valid draft.
// Sample by length, not entity count. A spatial hash bounds the local search.
function coverage(parts,source,move){
 const cells=new Map(),misses=[];
 let budget=1500000;
 const visit=(a,b,fn)=>{
   const n=Math.max(1,Math.ceil(pair(a,b)/.2));
   if((budget-=n)<0)throw Error('墙线检查超出预算，需缩小图框');
   for(let i=0;i<n;i++)fn(a[0]+(b[0]-a[0])*(i+.5)/n,a[1]+(b[1]-a[1])*(i+.5)/n,pair(a,b)/n);
 };
 const pair=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
 for(const e of parts)if(e.kind==='wall'){
   const [a,b]=e.path.map(([x,,z])=>[x,z]);
   const dx=b[0]-a[0],dz=b[1]-a[1],len=dx*dx+dz*dz;
   const distance=(x,z)=>{
     const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/len));
     return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<=e.width/2+.06;
   };
   visit(a,b,(x,z)=>{
     for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
       const key=[Math.floor(x)+i,Math.floor(z)+j].join(',');
       if(!cells.has(key))cells.set(key,new Set());
       cells.get(key).add(distance);
     }
   });
 }
 let total=0,missing=0,checks=0;
 for(const row of source){
   let gap=0;
   for(let i=1;i<row.points.length;i++)visit(move(row.points[i-1]),move(row.points[i]),(x,z,d)=>{
     total+=d;
     for(const test of cells.get(Math.floor(x)+','+Math.floor(z))??[]){
       if(++checks>20000000)throw Error('墙线过密，需缩小图框');
       if(test(x,z))return;
     }
     missing+=d;gap+=d;
   });
   if(gap>.25)misses.push({ref:[...row.instances,row.handle].join('/'),metres:+gap.toFixed(3)});
 }
 return {length:+total.toFixed(2),uncovered:+missing.toFixed(2),ratio:total?+(1-missing/total).toFixed(4):null,misses:misses.sort((a,b)=>b.metres-a.metres)};
}
// Sweep the renderer's leaf and handle against wall and furniture boxes.
function wallSegments(walls){
 return walls.flatMap(w=>w.path.slice(1).map((end,i)=>({...w,path:[w.path[i],end],segment:i})));
}
export function doorClearance(parts,trace){
 const obstacles=[],doors=[],hits=[];
 for(const e of parts.flatMap(p=>p.kind==='wall'?wallSegments([p]):[p])){
   if(e.kind==='door')doors.push(e);
   if(e.kind==='wall'&&!trace.trace[e.id]?.method?.endsWith('-surround')){
     const [[x,,z],[a,,b]]=e.path,len=Math.hypot(a-x,b-z);
     if(len>.01)obstacles.push({id:e.id,segment:e.segment,x:(x+a)/2,z:(z+b)/2,c:(a-x)/len,s:(b-z)/len,w:len/2,d:e.width/2});
   }
   if(e.kind==='furniture'&&e.height>.08){
     const [x,,z]=e.position;
     obstacles.push({id:e.id,x,z,c:Math.cos(e.rotation[1]),s:-Math.sin(e.rotation[1]),w:e.width/2,d:e.depth/2});
   }
 }
 const walls=new Map(parts.filter(e=>e.kind==='wall').map(e=>[e.id,e]));
 for(const e of doors){
   const swing=trace.trace[e.id]?.swing,wall=walls.get(e.wallId);
   if(!swing||!wall)continue;
   const [[x,,z],[a,,b]]=wall.path.slice(e.segment??0),len=Math.hypot(a-x,b-z);
   const cx=x+(a-x)*e.offset/len,cz=z+(b-z)*e.offset/len;
   const start=Math.atan2(swing.closed[1]-cz,swing.closed[0]-cx);
   for(const o of obstacles){
     if((o.id===wall.id&&o.segment===(e.segment??0))||Math.hypot(o.x-cx,o.z-cz)>e.width+Math.hypot(o.w,o.d))continue;
     // Separating axes of a rotated moving panel and the obstacle, including the handle.
     const t=Math.min(.052,e.width/6,e.height/6),span=e.width-2*t;
     const hx=cx+Math.cos(start)*t,hz=cz+Math.sin(start)*t;
     function touches(angle,r,half,depth){
       const c=Math.cos(angle),s=Math.sin(angle);
       const dx=hx+r*c-o.x,dz=hz+r*s-o.z;
       const u=Math.abs(c*o.c+s*o.s),v=Math.abs(c*o.s-s*o.c);
       return Math.abs(dx*o.c+dz*o.s)<o.w+half*u+depth*v&&
         Math.abs(dz*o.c-dx*o.s)<o.d+half*v+depth*u&&
         Math.abs(dx*c+dz*s)<half+o.w*u+o.d*v&&
         Math.abs(dz*c-dx*s)<depth+o.w*v+o.d*u;
     }
     const count=Math.ceil(Math.abs(swing.angle)*90);
     let contact=null;
     for(let k=0;k<=count;k++){
       const angle=start-swing.angle*k/count;
       const handle=touches(angle,span*.86,t/2,.059);
       if(contact===null&&touches(angle,span/2,span/2,.021))contact=k/count;
       // Contacts inside the frame rebate should be reported without locking a door shut.
       if(touches(angle,span/2,Math.max(.01,span/2-.065),.021)||handle){
         contact=null;
         hits.push({door:e.id,obstacle:o.id,progress:k/count,limit:Math.max(0,(k-2)/count)});break;
       }
     }
     if(contact!==null)hits.push({door:e.id,obstacle:o.id,progress:contact,reason:'edge-contact'});
   }
 }
 // The editor animates merged doors synchronously. Test both moving leaves, not just static walls.
 const active=doors.flatMap(e=>{
   const swing=trace.trace[e.id]?.swing,w=walls.get(e.wallId);
   if(!w||!swing?.angle)return [];
   const [[x,,z],[a,,b]]=w.path.slice(e.segment??0),len=Math.hypot(a-x,b-z);
   const t=Math.min(.052,e.width/6,e.height/6),span=e.width-2*t;
   const hx=x+(a-x)*(t+e.offset)/len,hz=z+(b-z)*(t+e.offset)/len;
   const yaw=Math.atan2(b-z,a-x),limit=Math.min(1,...hits.filter(h=>h.door===e.id&&Number.isFinite(h.limit)).map(h=>h.limit));
   return [{id:e.id,hx,hz,span,yaw,angle:swing.angle*limit}];
 });
 const panel=(d,u)=>{
   const yaw=d.yaw-d.angle*u,c=Math.cos(yaw),s=Math.sin(yaw),w=d.span/2;
   return {x:d.hx+w*c,z:d.hz+w*s,c,s,w};
 };
 for(const [i,a] of active.entries())for(const b of active.slice(i+1)){
   if(Math.hypot(a.hx-b.hx,a.hz-b.hz)>a.span+b.span+.05)continue;
   for(let k=0;k<=100;k++){
     const p=panel(a,k/100),q=panel(b,k/100),dx=p.x-q.x,dz=p.z-q.z;
     const c=Math.abs(p.c*q.c+p.s*q.s),s=Math.abs(p.c*q.s-p.s*q.c);
     const separated=(m,n)=>Math.abs(dx*m.c+dz*m.s)>=m.w+n.w*c+.021*s||
       Math.abs(dz*m.c-dx*m.s)>=.021*(1+c)+n.w*s;
     if(separated(p,q)||separated(q,p))continue;
     hits.push({door:a.id,obstacle:b.id,reason:'moving-leaves',progress:k/100});
     break;
   }
 }
 return hits;
}
export function audit(candidate,trace,sets){
 const warnings=[],errors=[],levels=[];
 if(trace.typology==='flat'&&candidate.levels.length!==1)errors.push('平层不能合并多个推断楼层');
 if(trace.typology==='duplex'&&candidate.levels.length<2)errors.push('复式缺少上下层图纸');
 if(!trace.typology||trace.typology==='unknown')warnings.push('建筑类型未确认，禁用推定室外附属物');
 if(candidate.site&&!candidate.site?.refs?.length)errors.push('室外构件缺少测绘来源');
 const items=new Map(candidate.elements.map(e=>[e.id,e]));
 const pair=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 for(const {recipe,rows} of sets){
   const byRef=new Map(rows.map(r=>[[...r.instances,r.handle].join('/'),r]));
   for(const level of recipe.levels){
     const parts=candidate.elements.filter(e=>e.levelId===level.id);
     const [x,y,u,v]=level.bounds;
     const local=p=>[p[0]+level.shift[0]-recipe.origin[0],p[1]+level.shift[1]-recipe.origin[1]];
     for(const f of trace.flights??[])if(f.levelId===level.id){
       const next=candidate.levels.find(l=>l.id===f.to);
       if(!next||!f.steps.length||Math.abs(f.steps.at(-1).top-(next.elevation-level.elevation))>.001)errors.push(level.id+' 踏步终点标高不符');
       for(const [i,t] of f.steps.entries()){
         const row=byRef.get(t.ref);
         const aligned=row&&(t.lineDerived?
           row.points.length===2&&row.points.every(p=>t.poly.some(q=>pair(q,local(p))<=.25)):
           row.points.length===t.poly.length+1&&t.poly.every((p,j)=>pair(p,local(row.points[j]))<=.001));
         if(!aligned||!(t.top>(f.steps[i-1]?.top??0)))errors.push(level.id+' 踏步来源或顺序不一致');
       }
     }
     const refs=new Set(),furnitureRefs=new Set(),diags=new Set();
     const point=p=>p.map(v=>Math.round(v*100)).join(',');
     const diagonal=(a,b)=>[point(a),point(b)].sort().join('/');
     for(const r of rows)if(!r.ignored&&r.points.length===2)diags.add(diagonal(...r.points));
     const source=rows.filter(r=>recipe.layerRoles[r.layer]?.startsWith('outline')&&r.points.length>1&&r.points.every(([a,b])=>a>=x&&a<=u&&b>=y&&b<=v));
     for(const e of parts){
       const t=trace.trace[e.id];
       if(!t?.refs?.length||!t.refs.every(id=>byRef.has(id))){errors.push(e.id+' 缺少来源');continue}
       if(e.kind==='wall')t.refs.forEach(id=>refs.add(id));
       if(e.kind==='door'){
         const wall=items.get(e.wallId);
         if(!wall||wall.levelId!==level.id){errors.push(e.id+' 宿主墙错误');continue}
         const [a,b]=wall.path.map(([x,,z])=>[x,z]),len=pair(a,b);
         if(e.offset<0||e.offset+e.width>len+.001)errors.push(e.id+' 门洞越界');
         if(t.swing){
           const start=a.map((q,i)=>q+(b[i]-q)*e.offset/len);
           const end=b.map((q,i)=>q-(b[i]-a[i])*(len-e.offset-e.width)/len);
           if(pair(t.swing.closed,end)>.005||Math.abs(pair(t.swing.opened,start)-e.width)>.01)errors.push(e.id+' 门弧不一致');
         }else if(!t.motion)warnings.push(e.id+' 开向待核');
         if(t.pairedLeaf&&trace.trace[t.pairedLeaf]?.pairedLeaf!==e.id)errors.push(e.id+' 双扇关系不对称');
       }
       if(e.kind==='furniture'){
         const [cx,,cz]=e.position,ang=e.rotation[1],c=Math.cos(ang),s=Math.sin(ang);
         const edges=[-Infinity,-Infinity,-Infinity,-Infinity];
         t.refs.forEach(id=>furnitureRefs.add(id));
         const points=t.refs.flatMap(id=>byRef.get(id).points);
         for(const p of points){
           const [a,b]=local(p),dx=a-cx,dz=b-cz;
           const u=dx*c-dz*s,v=dx*s+dz*c;
           [u,-u,v,-v].forEach((val,i)=>edges[i]=Math.max(edges[i],val));
           if(Math.abs(dx*c-dz*s)>e.width/2+.01||Math.abs(dx*s+dz*c)>e.depth/2+.01){errors.push(e.id+' 家具图元超出包围盒');break}
         }
         if(edges.some((edge,i)=>Math.abs(edge-(i<2?e.width:e.depth)/2)>.025))errors.push(e.id+' 家具边界未贴合符号');
         const contour=byRef.get(t.refs[0]).points;
         if(contour.length===5&&pair(contour[0],contour[4])<.005){
           const dx=contour[1][0]-contour[0][0],dz=contour[1][1]-contour[0][1];
           const bearing=Math.atan2(dz,dx);
           if(Math.abs(Math.sin(2*(bearing+ang)))>.07&&contour.slice(1).every((p,i)=>Math.abs(Math.sin(2*(Math.atan2(p[1]-contour[i][1],p[0]-contour[i][0])-bearing)))<.04))
             errors.push(e.id+' 家具方向偏离符号');
         }
       }
       if(e.kind==='stair'&&t.treads?.refs.length!==e.steps)errors.push(e.id+' 踏步数不一致');
     }
     let floorArea=null;
     if(level.footprints?.length){
       const area=poly=>Math.abs(poly.reduce((v,[a,b],i)=>{
         const [c,d]=poly[(i+1)%poly.length];return v+a*d-b*c;
       },0))/2;
       const slabs=parts.filter(e=>e.kind==='slab');
       const expected=level.footprints.reduce((a,poly)=>a+area(poly.map(local)),0);
       let built=0,voids=0;
       const cuts=new Set();
       for(const slab of slabs){
         built+=slab.width*slab.depth-(slab.well?slab.well.width*slab.well.depth:0);
         const cut=trace.trace[slab.id]?.cut;
         if(!cut||cuts.has(cut.key+'/'+cut.ref))continue;
         cuts.add(cut.key+'/'+cut.ref);
         const src=trace.sources?.find(s=>s.key===cut.key);
         const input=sets.find(s=>s.recipe.sourceSha256===src?.recipe.sourceSha256);
         const ink=input?.rows.find(r=>[...r.instances,r.handle].join('/')===cut.ref);
         if(!ink){errors.push(slab.id+' 楼板洞口缺少图元');continue}
         voids+=area(ink.points.map(local));
       }
       floorArea={expected,built,voids,delta:built+voids-expected};
       if(Math.abs(floorArea.delta)>Math.max(.015,expected*.0001))errors.push(level.id+' 楼板面积与轮廓扣洞后不符');
     }
     const used=source.filter(r=>refs.has([...r.instances,r.handle].join('/'))).length;
     const solids=parts.filter(p=>p.kind==='wall'&&!trace.trace[p.id]?.method?.endsWith('-surround'));
     for(const r of rows){
       if(r.ignored||!/家具|家私|(?:^|[-_ .])(?:furn|furniture|ff&e)(?:$|[-_ .])/i.test(r.layer))continue;
       const p=r.points,id=[...r.instances,r.handle].join('/');
       if(furnitureRefs.has(id)||p.length!==5||pair(p[0],p[4])>.01||!p.every(([a,b])=>a>=x&&a<=u&&b>=y&&b<=v))continue;
       if(diags.has(diagonal(p[0],p[2]))&&diags.has(diagonal(p[1],p[3]))&&Math.min(pair(p[0],p[1]),pair(p[1],p[2]))>=.25)errors.push(level.id+' 漏建交叉线柜体 '+id);
       else warnings.push(level.id+' 未覆盖家具轮廓 '+id);
     }
     const masses=solidMass(solids);
     if(masses.length)errors.push(level.id+' 连续实心墙区 '+JSON.stringify(masses.slice(0,4)));
     const filled=[];
     for(const r of rows){
       if(r.ignored||!r.points.length||!r.label||!/卧室|客厅|厨房|卫生间|餐厅|办公室|\b(bedroom|office|lounge|kitchen|hall|living room|sitting room)\b/i.test(r.label))continue;
       const [px,pz]=r.points[0];
       if(px<x||px>u||pz<y||pz>v)continue;
       const [a,b]=local([px,pz]);
       for(const wall of solids){
         const [[x0,,z0],[x1,,z1]]=wall.path;
         const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz),ax=a-x0,az=b-z0;
         const t=(ax*dx+az*dz)/len;
         if(t>0&&t<len&&Math.abs(ax*dz-az*dx)/len<wall.width/2){
           filled.push({ref:[...r.instances,r.handle].join('/'),wall:wall.id});break;
         }
       }
     }
     if(filled.length)warnings.push(level.id+' 房间文字锚点落在墙内，检查房间填实及注记位置');
     const pockets=[];
     for(const door of parts.filter(e=>e.kind==='door'&&trace.trace[e.id]?.motion==='pocket')){
       const host=items.get(door.wallId);
       if(!host)continue;
       const [[a,,b],[c,,d]]=host.path,length=Math.hypot(c-a,d-b);
       const dx=(c-a)/length,dz=(d-b)/length;
       const start=door.offset+door.width;
       const spans=[];
       for(const wall of solids){
         const q=wall.path.map(([i,,j])=>[(i-a)*dx+(j-b)*dz,(j-b)*dx-(i-a)*dz]);
         if(wall.width<.125||q.some(p=>Math.abs(p[1])>wall.width/2-.02))continue;
         spans.push(q.map(p=>p[0]).sort((a,b)=>a-b));
       }
       let end=start;
       for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0]))if(lo<=end+.025)end=Math.max(end,hi);
       const travel=Math.max(0,door.width-.104);
       const limit=travel?Math.min(1,(end-start)/travel):0;
       pockets.push({door:door.id,limit});
       if(limit<1)warnings.push(door.id+' 入墙方向可用墙段不足，限制位移');
     }
     const clashes=doorClearance(parts,trace);
     if(clashes.length)warnings.push(level.id+' 检出 '+clashes.length+' 处潜在开门干涉，需核对原图');
     levels.push({id:level.id,floorArea,masses,filled,pockets,clashes,coverage:coverage(parts,source,local),outlineEntities:source.length,referencedByWalls:used});
     if(used<source.length)warnings.push(level.id+' 有 '+(source.length-used)+' 个轮廓图元未被墙引用');
   }
 }
 const blockers=[...errors,...warnings];
 if(trace.furnitureReview?.length)blockers.push('未判定家具 '+trace.furnitureReview.length);
 if(trace.unresolvedSymbols?.length)blockers.push('未解析图例 '+trace.unresolvedSymbols.length);
 for(const l of levels)if(l.coverage.uncovered>.25)blockers.push(l.id+' 存在未覆盖墙线');
 return {releaseGate:{passed:!blockers.length,blockers},status:errors.length?'invalid':'needs-confirmation',levels,errors,warnings,unknownFurniture:trace.furnitureReview?.length??0,unresolved:trace.unresolvedSymbols??[]};
}

// Scan occupied 10 cm samples, without relying on room names. Require 1.2 m of solid material on both axes.
export function solidMass(walls){
 const cells=new Map(),hits=[];
 let budget=3000000;
 for(const wall of wallSegments(walls)){
   const [[x,,z],[a,,b]]=wall.path,len=Math.hypot(a-x,b-z);
   if(!len)continue;
   const c=(a-x)/len,s=(b-z)/len,half=wall.width/2;
   const n=Math.ceil(len/.08);
   for(let k=0;k<n;k++){
     const i=(k+.5)*len/n,dx=Math.round((x+i*c)*10),dz=Math.round((z+i*s)*10),r=Math.ceil(half*10+1);
     for(let u=dx-r;u<=dx+r;u++)for(let v=dz-r;v<=dz+r;v++){
       if(--budget<0)throw Error('墙体栅格超过检查预算');
       const f=(u/10-x)*c+(v/10-z)*s;
       if(Math.abs(f-i)>.1||f<0||f>len||Math.abs((u/10-x)*s-(v/10-z)*c)>half)continue;
       if(!cells.has(v))cells.set(v,new Set());
       cells.get(v).add(u);
     }
   }
 }
 let prev=new Map(),last=-Infinity;
 for(const z of [...cells.keys()].sort((a,b)=>a-b)){
   if(z!==last+1)prev.clear();
   const row=new Map();
   for(const x of [...cells.get(z)].sort((a,b)=>a-b)){
     const n=1+Math.min(prev.get(x)||0,prev.get(x-1)||0,row.get(x-1)||0);
     row.set(x,n);
     if(n>=13&&hits.length<20&&!hits.some(([a,b])=>Math.hypot(a-x/10+.6,b-z/10+.6)<1))hits.push([+(x/10-.6).toFixed(2),+(z/10-.6).toFixed(2)]);
   }
   last=z;prev=row;
 }
 return hits;
}
