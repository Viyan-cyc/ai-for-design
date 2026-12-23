import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Only numeric coordinates enter SVG. Layer names never become paths or markup.
export function renderInspection(dir) {
  const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  const rows = read('sources.json'),
    report = read('report.json');
  const views = new Map(),
    overview = [],
    excluded = [];
  for (const [i, row] of rows.entries()) {
    if (!views.has(row.layer)) views.set(row.layer, []);
    if (row.ignored || !row.points?.length) {
      excluded.push(i);
      continue;
    }
    views.get(row.layer).push(i);
    overview.push(i);
  }
  const manifest = {
    version: 1,
    sourceSha256: report.inputSha256,
    unit: report.unit ?? null,
    sourceIndex: 'sources.json',
    excluded,
    total: rows.length,
    views: [],
  };
  const links = [];
  for (const [layer, indices] of [[null, overview], ...views]) {
    const viewId = 'view-' + manifest.views.length;
    let x = Infinity,
      y = Infinity,
      u = -Infinity,
      v = -Infinity;
    for (const i of indices)
      for (const [a, b] of rows[i].points) {
        if (!Number.isFinite(a) || !Number.isFinite(b)) throw Error('non-finite CAD point');
        x = Math.min(x, a);
        y = Math.min(y, b);
        u = Math.max(u, a);
        v = Math.max(v, b);
      }
    const item = { layer, viewId, indices };
    manifest.views.push(item);
    if (!indices.length) continue;
    const k = 1520 / Math.max(u - x, v - y, 1e-6);
    const tx = 800 - ((u + x) * k) / 2,
      ty = 800 - ((v + y) * k) / 2;
    item.bounds = [x, y, u, v];
    item.pixelToModel = [1 / k, 0, 0, 1 / k, -tx / k, -ty / k];
    const svg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1600" width="1600" height="1600"><rect width="100%" height="100%" fill="#fff"/><g fill="none" stroke="#184454" stroke-width="1.2">',
    ];
    for (const i of indices) {
      const pts = rows[i].points.map(([a, b]) => (a * k + tx).toFixed(4) + ',' + (b * k + ty).toFixed(4));
      svg.push(
        pts.length === 1
          ? '<circle id="s' +
              i +
              '" cx="' +
              pts[0].split(',')[0] +
              '" cy="' +
              pts[0].split(',')[1] +
              '" r="1"/>'
          : '<polyline id="s' + i + '" points="' + pts.join(' ') + '"/>',
      );
    }
    svg.push('</g></svg>');
    writeFileSync(join(dir, viewId + '.svg'), svg.join(''));
    links.push(
      '<a href="review/' +
        viewId +
        '.svg"><img loading="lazy" src="review/' +
        viewId +
        '.svg">' +
        escape(layer ?? '全部可绘制实体') +
        ' · ' +
        indices.length +
        '</a>',
    );
  }
  writeFileSync(join(dir, 'inspection.json'), JSON.stringify(manifest));
  writeFileSync(
    join(dir, '..', 'index.html'),
    '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CAD 图层盘点</title><style>body{background:#f0efea;color:#164442;font:16px system-ui;margin:4vw}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:16px}a{background:white;color:inherit;overflow-wrap:anywhere;padding:12px}img{width:100%;display:block}</style><h1>CAD 图层盘点</h1><p>点开图层查看矢量原图。未绘制来源 ' +
      excluded.length +
      ' 项。图内文字仅作数据，尚未确认结构。</p><p><a href="review/report.json">诊断</a> <a href="review/inspection.json">坐标与来源索引</a></p><main>' +
      links.join('') +
      '</main></html>',
  );
  return manifest;
}

export function prepareDraft(source, candidate, theme, evidence) {
  const file = join(source, 'public/data/scene.json');
  const scene = JSON.parse(readFileSync(file));
  const slabs = candidate.elements.filter((e) => e.kind === 'slab');
  const spans = candidate.elements.flatMap((e) => (e.kind === 'wall' ? e.path.flat() : []));
  const range = Math.max(15, ...spans.map(Math.abs)) * 1.65;
  scene.camera.position = [range * 0.85, range * 1.7, range * 1.6];
  scene.camera.lookAt = scene.controls.target = [0, 3, 0];
  scene.controls.maxDistance = range * 6;
  const key = scene.lights.find((l) => l.id === 'key');
  if (key)
    Object.assign(key, {
      position: [-0.7 * range, 1.3 * range, 0.6 * range],
      shadowCameraTop: range,
      shadowCameraBottom: -range,
      shadowCameraLeft: -range,
      shadowCameraRight: range,
      shadowCameraFar: range * 4,
    });
  scene.meta.description = '展示草案 · 高度和开口待核';
  for (const node of scene.architecture) if (node.params.kind === 'slab') node.params.detail = 'basic';
  {
    const fixtures = [];
    for (const l of candidate.levels) {
      for (const slab of slabs
        .filter((s) => s.levelId === l.id)
        .sort((a, b) => b.width * b.depth - a.width * a.depth)) {
        if (fixtures.length >= 8) break;
        const [x, , z] = slab.position,
          y = l.elevation + l.height * 0.78;
        if (fixtures.some(([u, v, w]) => Math.hypot(u - x, v - y, w - z) < 9)) continue;
        fixtures.push([x, y, z]);
      }
    }
    fixtures.forEach((position, i) =>
      scene.lights.push({
        id: 'preview-' + i,
        type: 'PointLight',
        position,
        intensity: theme==='dark'?24:0,
        distance: 15,
        decay: 1.7,
        color: '#ffcc8a',
        shadowMapSize: 512,
      }),
    );
  }
  if(evidence?.lift)scene.architecture.find(n=>n.params.kind==='building').params.lift=evidence.lift;
  scene.architecture=groupStructure(scene.architecture,evidence);
  writeFileSync(file, JSON.stringify(scene, null, 2));
  const replace = (name, token, insert) => {
    const target = join(source, name),
      old = readFileSync(target, 'utf8');
    if (old.split(token).length !== 2) throw Error('草案模板版本不匹配 ' + name);
    writeFileSync(target, old.replace(token, insert));
  };
  replace(
    'src/3d/components/architecture/presentation.ts',
    '["wall", "wood", "floor", "cap"]',
    '["wall", "wood", "cap"]',
  );
  replace(
    'src/3d/create-scene.ts',
    '  if (data.map)',
    `
  const query = new URLSearchParams(location.search)
  const view = query.get('floor')
  const draft = data as SceneData & {architecture:{id:string,parentId:string|null,position:[number,number,number]}[]}
  const floors=draft.architecture.filter(n=>n.id.includes(':level:'))
  const only=floors.find(n=>n.id.split(':').pop()===view)
  if(view==='split'){
    const base=Math.min(...floors.map(n=>n.position[1]))
    for(const n of floors)n.position[1]=(n.position[1]-base)*3
    for(const n of draft.architecture as unknown as {params?:{lift?:{stops:number[]}}}[])if(n.params?.lift)n.params.lift.stops=n.params.lift.stops.map(y=>(y-base)*3)
  }else if(only){
    draft.architecture=draft.architecture.filter(n=>n===only||n.parentId===only.id||n.parentId===null)
    for(const l of data.lights)if(l.type==='PointLight'&&l.position)l.position[1]-=only.position[1]
    only.position[1]=0
  }
  if (data.map)`,
  );

  const label =
    '<small style="position:fixed;z-index:8;bottom:9px;left:12px;pointer-events:none;color:#667780;background:#ffffffe6;padding:3px 7px;border-radius:4px">展示草案 · 非实测标高</small>';
  replace('index.html', '</body>', label + '</body>');
}

export function draftPage(root, themes, evidence, candidate) {
  const buttons = [['all', '整栋'], ...candidate.levels.map((l) => [l.id, l.name]), ['split', '拆分']]
    .map(([id, name]) => '<button data-floor="' + id + '">' + escape(name) + '</button>')
    .join('');
  const modes = themes
    .map((t) => '<button data-theme="' + t + '">' + (t === 'light' ? '日间' : '夜间') + '</button>')
    .join('');
  const plans=candidate.levels.map(level=>{
    const runs=evidence.stairs?.[level.id]??[];
    if(!runs.length)return '';
    const walls=candidate.elements.filter(e=>e.levelId===level.id&&e.kind==='wall').map(e=>e.path.map(([x,,z])=>[x,z]));
    const lines=runs.flat();
    const points=walls.flat().concat(lines.flatMap(l=>[l.a,l.b]));
    const bounds=[0,1].map(i=>points.reduce(([lo,hi],p)=>[Math.min(lo,p[i]),Math.max(hi,p[i])],[Infinity,-Infinity]));
    const [[x,X],[z,Z]]=bounds;
    const path=([a,b])=>'M'+a.join(' ')+'L'+b.join(' ');
    return '<figure style="margin:8px;flex:1;min-width:230px"><figcaption>'+escape(level.name)+' · '+runs.length+' 组 / '+lines.length+' 条</figcaption><svg width="100%" viewBox="'+[x-1,z-1,X-x+2,Z-z+2].join(' ')+'" fill="none"><path stroke="#a8b6b5" stroke-width=".12" d="'+walls.map(path).join('')+'"/><path stroke="#b04420" stroke-width=".16" d="'+lines.map(l=>path([l.a,l.b])).join('')+'"/></svg></figure>';
  }).join('');
  const doors=candidate.elements.some(e=>e.kind==='door')?'<button data-doors="open">开门</button><button data-doors="closed">关门</button>':'';
  const text = evidence.assumptions.map((a) => '<li>' + escape(a) + '</li>').join('');
  writeFileSync(
    join(root, 'index.html'),
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CAD · 展示草案</title>
 <style>body{font:15px/1.65 system-ui;background:#f6f5ef;color:#273e42;margin:2vh auto;width:min(96%,1440px)}nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:10px 0}strong{margin-right:auto;font-size:20px}button,a{padding:6px 10px;font:inherit;color:inherit;border-radius:6px;border:1px solid #bccbc9;background:transparent;cursor:pointer;text-decoration:none}button[aria-pressed=true],a:hover{background:#205754;color:white}iframe{width:100%;height:69vh;border:0;border-radius:10px}small{color:#885b33}summary{cursor:pointer}</style>
 <nav><strong>${escape(candidate.id)}　/　展示草案</strong>${modes}<a id="open" target="_blank">单独打开 ↗</a><a id="edit" target="_blank">通用编辑器 ↗</a></nav>
 <nav>${buttons}${doors}<button data-cmd="t">俯视</button><button data-cmd="c" ${Object.values(evidence.trace??{}).some(t=>t.curtainRefs?.length)?'':'disabled title="图纸缺少匹配窗帘线"'}>窗帘</button><button data-cmd="l">灯光 · 全屋</button><small>层高与标高采用假设，阶梯及开口未完整核验</small></nav>
 <details><summary>动线与实景对照</summary>按 Shift 点击同一楼层的地板添加路径点。路线由你指定，不检查障碍。<button data-cmd="route">播放动线</button><button data-cmd="clear-route">清空</button>
 <label>同机位实景图 <input id="photos" type="file" multiple accept="image/png,image/jpeg"></label><select aria-label="实景版本" id="versions"><option>选择照片</option></select><img hidden id="shot" style="max-width:100%;max-height:45vh" alt="本地参考实景">
 <script>{const files=document.querySelector('#photos'),versions=document.querySelector('#versions'),shot=document.querySelector('#shot');
 function show(){if(shot.src)URL.revokeObjectURL(shot.src);const file=files.files[versions.selectedIndex];shot.hidden=!file;if(file)shot.src=URL.createObjectURL(file)}
 files.onchange=()=>{versions.replaceChildren(...Array.from(files.files,f=>new Option(f.name)));show()};versions.onchange=show}</script></details>
 <iframe title="三维审阅"></iframe>${plans?'<details><summary>查看踏步候选 · 红色为图纸线段，未推定上下层连通</summary><div style="display:flex;flex-wrap:wrap">'+plans+'</div></details>':''}<details open><summary>查看建模假设 · ${candidate.elements.length} 个候选构件</summary><ul>${text}</ul></details>
 <details><summary>快捷键</summary>0 整栋 · 1–4 楼层 · E 拆分 · 空格 日夜 · D 开关门 · H 纯净模式。T 俯视复位 · C 双层窗帘 · L 灯光 · V 电梯（须有井道数据）。仅对图纸有对应帘线的窗启用。</details>
<style>body.clean{margin:0;width:100%;overflow:hidden}body.clean>:not(iframe){display:none}body.clean iframe{position:fixed;inset:0;height:100vh;border-radius:0}</style>
<script>document.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,[contenteditable]'))return;
 const key=e.key.toLowerCase(), list=[...document.querySelectorAll('button[data-floor]')];
 if(['t','c','l','v'].includes(key)){send(key);return}
 if(key==='h'){document.body.classList.toggle('clean');return}
 const target=key==='0'?list[0]:/^[1-4]$/.test(key)?list.slice(1,-1)[Number(key)-1]:
 key==='e'?document.querySelector('button[data-floor="split"]'):key==='d'?document.querySelector('button[data-doors][aria-pressed="false"]'):
 key===' '?document.querySelector('button[data-theme][aria-pressed="false"]'):null;
 if(target){e.preventDefault();target.click()}
})</script><script>let mode='${themes[0]}',floor='all',doors='open';function update(reload=true){
 const base=mode+'/index.3d.html';
 const url=base+'?floor='+floor+'&doors='+doors;
 document.querySelector('#open').href=url;
 if(reload)document.querySelector('iframe').src=url;
 document.querySelector('#edit').href=base+'?edit=1&doors='+doors;
 for(const b of document.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.theme===mode||b.dataset.floor===floor||b.dataset.doors===doors))
 }function send(key){document.querySelector('iframe').contentWindow.postMessage({type:'cad-command',key},'*')}
 window.addEventListener('message',e=>{
 if(e.source!==document.querySelector('iframe').contentWindow)return;
 const v=e.data;
 if(v?.type==='cad-key'&&['0','1','2','3','4','h','e'].includes(v.key))document.body.dispatchEvent(new KeyboardEvent('keydown',{key:v.key,bubbles:true}));
 if(v?.type!=='cad-status')return;
 mode=v.night?'dark':'light';update(false);
 document.querySelector('button[data-cmd="l"]').textContent='灯光 · '+['全屋','会客','就寝','展陈'][v.scheme];
 document.querySelector('button[data-cmd="t"]').textContent=v.top?'复位':'俯视';
 document.querySelector('button[data-cmd="c"]').textContent=v.curtain?'收帘':'窗帘';
 });
 document.onclick=e=>{const d=e.target.dataset;if(d.cmd)send(d.cmd);if(d.floor||d.theme||d.doors){doors=d.doors||doors;floor=d.floor||floor;mode=d.theme||mode;
 if(d.doors)document.querySelector('iframe').contentWindow.postMessage({type:'cad-door-set',open:doors==='open'},'*');
 if(d.theme)send(d.theme);update(!!d.floor)}};
 window.addEventListener('message',e=>{if(e.source===document.querySelector('iframe').contentWindow&&e.data?.type==='cad-door-state'){
 doors=e.data.open?'open':'closed';update(false)}});
 document.querySelector('iframe').addEventListener('load',e=>e.target.contentWindow.postMessage({type:'cad-door-set',open:doors==='open'},'*'));
 update()</script></html>`,
  );
}

export function groupStructure(nodes,evidence){
  const labels={wall:'墙体',slab:'楼板',door:'门',window:'窗'};
  const limits=new Map();
  const pockets=new Map((evidence?.quality?.levels??[]).flatMap(l=>(l.pockets??[]).map(p=>[p.door,p.limit])));
  for(const level of evidence?.quality?.levels??[])for(const c of level.clashes??[]){
    if(Number.isFinite(c.limit)&&c.limit>=0&&c.limit<=1)limits.set(c.door,Math.min(limits.get(c.door)??1,c.limit));
  }
  const groups=new Map(), result=[];
  for(const n of nodes){
    const {kind,part,detail}=n.params;
    if(!part||!Object.hasOwn(labels,kind)){result.push(n);continue}
    const id=n.parentId.replace(':level:',':group:')+':'+kind;
    let group=groups.get(id);
    if(!group){
      group={id,parentId:n.parentId,position:[0,0,0],rotation:[0,0,0],params:{kind,name:labels[kind],detail,part:{id,levelId:part.levelId,kind,members:[]}}};
      groups.set(id,group);result.push(group);
    }
    if(kind==='slab'&&!group.params.part.members.length){
      const steps=(evidence?.flights??[]).filter(f=>f.levelId===part.levelId).flatMap(f=>f.steps);
      if(steps.length)group.params.part.steps=steps;
    }
    const member={...part,position:n.position??[0,0,0],rotation:n.rotation??[0,0,0]};
    if(kind==='window')member.curtain=!!evidence?.trace?.[part.id]?.curtainRefs?.length;
    const motion=evidence?.trace?.[part.id]?.motion;
    if(kind==='door'&&['double','sliding','pocket'].includes(motion))member.motion=motion;
    if(motion==='pocket'&&pockets.has(part.id))member.clearance=pockets.get(part.id);
    const angle=evidence?.trace?.[part.id]?.swing?.angle;
    if(kind==='door'&&Number.isFinite(angle))member.swing=angle*(limits.get(part.id)??1);
    group.params.part.members.push(member);
  }
  carvePockets(result);
  return result;
}

// Split only the render representation. Retain source walls for editing and provenance.
export function carvePockets(nodes){
 const groups=nodes.filter(n=>n.params.kind==='wall');
 for(const n of nodes.filter(n=>n.params.kind==='door')){
   const walls=groups.find(g=>g.parentId===n.parentId)?.params.part;
   if(!walls)continue;
   for(const d of n.params.part.members.filter(m=>m.motion==='pocket')){
     const [x,,z]=d.position,c=Math.cos(d.rotation[1]),s=-Math.sin(d.rotation[1]);
     let cursor=d.width/2;
     const travel=d.width-.104,goal=cursor+travel*(d.clearance??1);
     if(travel<=0){d.clearance=0;continue}
     const project=([a,,b])=>[(a-x)*c+(b-z)*s,(b-z)*c-(a-x)*s];
     const eligible=walls.members.filter(w=>w.path.length===2&&!w.doors?.length&&!w.windows?.length&&w.width>=.125&&w.height>=d.height&&w.path.every(p=>Math.abs(project(p)[1])<.001))
       .map(w=>({w,span:w.path.map(p=>project(p)[0]).sort((a,b)=>a-b)})).sort((a,b)=>a.span[0]-b.span[0]);
     for(const {w,span:[a,b]} of eligible){
       if(cursor>=goal||a>cursor+.025)break;
       if(b<=cursor||a<cursor-.05)continue;
       const end=Math.min(b,goal+.02);
       const pieces=[];
       const add=(lo,hi,offset,width,y,height)=>{
         if(hi-lo<.001||height<.001)return;
         pieces.push({...w,id:w.id+'-cavity-'+pieces.length,position:[0,y,0],width,height,
           path:[lo,hi].map(t=>[x+t*c-offset*s,0,z+t*s+offset*c])});
       };
       const shell=(w.width-.09)/2;
       for(const side of [-1,1])add(a,end,side*(.045+shell/2),shell,0,d.height);
       add(a,end,0,w.width,d.height,w.height-d.height);
       add(end,b,0,w.width,0,w.height);
       walls.members.splice(walls.members.indexOf(w),1,...pieces);
       cursor=end;
     }
     d.clearance=Math.min(d.clearance??1,Math.max(0,(cursor-d.width/2)/travel));
   }
 }
}
