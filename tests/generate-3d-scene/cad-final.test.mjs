import assert from 'node:assert/strict';
import test from 'node:test';
import {solidMass,audit} from '../../skills/generate-3d-scene/scripts/lib/cad-audit.mjs';
import {carvePockets} from '../../skills/generate-3d-scene/scripts/lib/cad-review.mjs';
test('detect solid walls even without room text',()=>{
 const walls=Array.from({length:8},(_,i)=>({path:[[0,0,i*.2],[2,0,i*.2]],width:.205}));
 assert.ok(solidMass(walls).length);
 assert.deepEqual(solidMass([walls[0],walls[7]]),[]);
});
test('oversized, rotated, missing X cabinets block release',()=>{
 const outline=[[0,0],[1,0],[1,1],[0,1],[0,0]];
 const rows=[outline,[outline[0],outline[2]],[outline[1],outline[3]]].map((points,i)=>({layer:'FURN',points,instances:[],handle:String(i)}));
 const level={id:'A',bounds:[0,0,3,3],shift:[0,0]},levels=[level];
 const inspect=elements=>audit({elements,levels},{typology:'flat',trace:{cab:{refs:['0','1','2']}}},[{rows,recipe:{levels,origin:[0,0],layerRoles:{}}}]);
 const box={kind:'furniture',id:'cab',levelId:'A',width:1,depth:1,position:[.5,0,.5],rotation:[0,0,0]};
 assert.equal(inspect([box]).releaseGate.passed,true);
 for(const bad of [[],[{...box,width:1.3}],[{...box,width:Math.SQRT2,depth:Math.SQRT2,rotation:[0,Math.PI/4,0]}]])assert.ok(inspect(bad).errors.length);
});
test('pocket leaves two thin walls, lintel and remainder, rejects windows',()=>{
 for(const windows of [[],[{}]]){
   const wall={id:'w',path:[[.5,0,0],[3,0,0]],width:.16,height:3,windows};
   const door={position:[0,0,0],rotation:[0,0,0],motion:'pocket',width:1,height:2};
   const nodes=[wall,door].map((m,i)=>({parentId:'a',params:{kind:i?'door':'wall',part:{members:[m]}}}));
   carvePockets(nodes);
   const pieces=nodes[0].params.part.members;
   if(windows.length)assert.equal(door.clearance,0);
   else {assert.equal(pieces.length,4);assert.ok(Math.abs(.16-pieces[0].width*2-.09)<1e-7);assert.equal(pieces[2].position[1],2)}
 }
});

import {doorClearance} from '../../skills/generate-3d-scene/scripts/lib/cad-audit.mjs';
test('opposing moving leaves can collide without touching either wall',()=>{
 const parts=[],trace={};
 for(const [i,z] of [0,1.4].entries()){
   const id='d'+i,wallId='w'+i;
   parts.push({id:wallId,kind:'wall',width:.15,path:[[0,0,z],[1,0,z]]},{kind:'door',wallId,id,offset:0,width:1,height:2});
   trace[wallId]={method:'door-surround'};
   trace[id]={swing:{angle:(i?1:-1)*Math.PI/2,closed:[1,z]}};
 }
 assert.equal(doorClearance(parts,{trace})[0].reason,'moving-leaves');
 trace.d1.swing.angle=-Math.PI/2;
 assert.deepEqual(doorClearance(parts,{trace}),[]);
});

test('slab must match footprint minus the measured opening',()=>{
 const levels=[{id:'L',origin:[0,0],bounds:[0,0,5,5],shift:[0,0],footprints:[[[0,0],[4,0],[4,4],[0,4]]]}];
 const recipe={sourceSha256:'hash',levels,origin:[0,0],layerRoles:{}};
 const row={layer:'well',handle:'1',instances:[],points:[[2,2],[3,2],[3,3],[2,3],[2,2]]};
 const trace={typology:'flat',sources:[{key:'src',recipe}],trace:{base:{refs:['1'],cut:{key:'src',ref:'1'}}}};
 const verify=width=>audit({levels,elements:[{kind:'slab',levelId:'L',id:'base',width,depth:4,well:{width:1,depth:1}}]},trace,[{recipe,rows:[row]}]);
 assert.equal(verify(4).levels[0].floorArea.delta,0);
 assert.ok(verify(4.1).errors.length);
});
