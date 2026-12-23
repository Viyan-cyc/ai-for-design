import {test} from 'node:test';
import assert from 'node:assert/strict';
import {audit} from '../../skills/generate-3d-scene/scripts/lib/cad-audit.mjs';
const level={id:'F',bounds:[0,0,12,12],shift:[0,0],elevation:0};
const sets=[{recipe:{levels:[level],origin:[0,0],layerRoles:{W:'outline'}},rows:[{layer:'W',points:[[0,1],[10,1]],instances:[],handle:'A'}]}];
const candidate={levels:[level],elements:[{kind:'wall',id:'w',levelId:'F',width:.2,path:[[0,0,1],[10,0,1]]}]};
const trace={typology:'flat',trace:{w:{refs:['A']}}};
test('coverage detects displaced walls even if the reference was preserved',()=>{
 assert.equal(audit(candidate,trace,sets).levels[0].coverage.ratio,1);
 const copy=structuredClone(candidate);
 copy.elements[0].path=[[0,0,2],[10,0,2]];
 const report=audit(copy,trace,sets).levels[0];
 assert.equal(report.referencedByWalls,1);assert.equal(report.coverage.ratio,0);
 assert.deepEqual(report.coverage.misses,[{ref:'A',metres:10}]);
});
test('typology and provenance fail independently',()=>{
 const report=audit(candidate,{typology:'duplex',trace:{}},sets);
 assert.equal(report.errors.length,2);assert.equal(report.status,'invalid');
});

import {doorClearance} from '../../skills/generate-3d-scene/scripts/lib/cad-audit.mjs';
test('a panel may stop short of a solid object without reversing its CAD direction',()=>{
 const parts=[{kind:'wall',id:'host',path:[[0,0,0],[1.1,0,0]],width:.18},
  {kind:'door',id:'d',wallId:'host',height:2.13,width:1,offset:.05},
  {kind:'furniture',height:.8,position:[.15,0,.8],rotation:[0,0,0],width:.25,depth:.25,id:'desk'}];
 const trace={trace:{d:{swing:{angle:-Math.PI/2,closed:[1.05,0]}}}};
 const [hit]=doorClearance(parts,trace);
 assert.equal(hit.obstacle,'desk');assert(hit.limit>0&&hit.limit<1);
 trace.trace.d.swing.angle*=hit.limit;
 assert.equal(doorClearance(parts,trace).length,0);
});
test('detect room label inside wall and limit a pocket door without receiving wall',()=>{
 const drawing=structuredClone(sets);
 drawing[0].rows.push({label:'Kitchen',handle:'L',instances:[],points:[[5,1]]});
 const doc=structuredClone(candidate);
 doc.elements[0].path=[[0,0,1],[1.1,0,1]];
 doc.elements.push({id:'d',kind:'door',levelId:'F',wallId:'w',offset:.05,width:1});
 const proof={typology:'flat',trace:{w:{method:'door-surround',refs:['A']},d:{motion:'pocket',refs:['A']}}};
 assert.equal(audit(doc,proof,drawing).levels[0].pockets[0].limit,0);
 doc.elements.push({id:'w2',levelId:'F',kind:'wall',path:[[1.05,0,1],[10,0,1]],width:.2});
 proof.trace.w2={refs:['A']};
 const level=audit(doc,proof,drawing).levels[0];
 assert.equal(level.pockets[0].limit,1);assert.equal(level.filled[0].wall,'w2');
});