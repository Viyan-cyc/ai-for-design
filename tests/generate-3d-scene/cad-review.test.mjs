import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderInspection, groupStructure, draftPage } from '../../skills/generate-3d-scene/scripts/lib/cad-review.mjs';

test('review treats layers as data, accounts for excluded rows and restores XY', () => {
  const root = mkdtempSync(join(tmpdir(), 'cad-views-'));
  const dir = join(root, 'review');
  mkdirSync(dir);
  writeFileSync(join(dir, 'report.json'), JSON.stringify({ inputSha256: 'fixture' }));
  writeFileSync(join(dir, 'sources.json'), JSON.stringify([
    { layer: '../<script>', points: [[-4,2],[3,25]] },
    { layer: 'ignored', points: [[0,0]], ignored: true },
  ]));
  const result = renderInspection(dir);
  assert.deepEqual(result.excluded,[1]);
  assert.deepEqual(result.views[0].indices,[0]);
  assert(!readFileSync(join(root,'index.html'),'utf8').includes('<script>'));
  const [k,,,h,x,y] = result.views[1].pixelToModel;
  const svg = readFileSync(join(dir,'view-1.svg'),'utf8');
  const [a,b] = svg.match(/points="([^ ]+)/)[1].split(',').map(Number);
  assert(Math.abs(a*k+x+4)<1e-5 && Math.abs(b*h+y-2)<1e-5);
});

test('CAD groups share a scene identity without losing transforms, evidence or door direction',()=>{
 const node=(id,kind,levelId)=>({id,parentId:'house:level:'+levelId,position:[1,2,3],rotation:[0,.5,0],params:{kind,part:{id,kind,levelId},detail:'basic'}});
 const nodes=[node('a','wall','G'),node('b','wall','G'),node('c','wall','F'),node('d','door','G'),node('e','chair','G')];
 const original=structuredClone(nodes);
 const result=groupStructure(nodes,{trace:{d:{swing:{angle:1.23}}}});
 assert.deepEqual(nodes,original);
 assert.equal(result.length,4);
 assert.equal(new Set(result.map(n=>n.id)).size,4);
 assert.deepEqual(result[0].params.part.members.map(p=>p.id),['a','b']);
 assert.deepEqual(result[0].params.part.members[1].position,[1,2,3]);
 assert.deepEqual(result[0].params.part.members[1].rotation,[0,.5,0]);
 assert.equal(result[2].params.part.members[0].swing,1.23);
 assert.equal(result[3],nodes[4]);
 assert(!result.some(n=>n.id.includes(':level:')));
});

test('door controls send state to the current CAD view without replacing its frame',()=>{
  const dir=mkdtempSync(join(tmpdir(),'cad-door-'));
  draftPage(dir,['light','dark'],{assumptions:[]},{id:'sample',levels:[],elements:[{kind:'door'}]});
  const html=readFileSync(join(dir,'index.html'),'utf8');
  const messages=[],urls=[],events={};
  const frame={contentWindow:{postMessage:m=>messages.push(m)},set src(v){urls.push(v)},addEventListener(){}};
  const doc={querySelector:q=>q==='iframe'?frame:{},querySelectorAll:()=>[],addEventListener(){}};
  const win={addEventListener:(key,fn)=>events[key]=fn};
  for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function('document','window',js)(doc,win);
  doc.onclick({target:{dataset:{doors:'closed'}}});
  assert.deepEqual(messages,[{type:'cad-door-set',open:false}]);
  assert.equal(urls.length,1);
  events.message({source:{},data:{type:'cad-door-state',open:true}});
  doc.onclick({target:{dataset:{theme:'dark'}}});
  assert.equal(urls.length,1);
  assert.equal(messages.at(-1).key,'dark');
  doc.onclick({target:{dataset:{floor:'split'}}});
  assert.equal(urls[1],'dark/index.3d.html?floor=split&doors=closed');
});
