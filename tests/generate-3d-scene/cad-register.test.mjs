import test from 'node:test';
import assert from 'node:assert/strict';
import {register,intersects} from '../../skills/generate-3d-scene/scripts/lib/register-view.mjs';
test('perspective reprojection through rotated and scaled view',()=>{
 const project=(x,z)=>[(500+20*x-10*z)/(1+.02*x),(400+16*z)/(1+.02*x)];
 const points=[[0,0],[10,0],[10,8],[0,8],[6,2]].map(([x,z])=>[x,z,...project(x,z)]);
 const fitted=register(points);
 assert(fitted.residual<1e-5);assert(Math.abs(fitted.project([2,3])[0]-project(2,3)[0])<1e-5);
 points[4][2]+=120;assert.throws(()=>register(points));
 assert.throws(()=>register(Array(4).fill([1,1,5,5])));
});
test('box catches crossing wall without either endpoint inside',()=>{
 assert(intersects([0,0],[100,100],[40,40,60,60]));
 assert(!intersects([0,0],[100,100],[40,70,60,90]));
});