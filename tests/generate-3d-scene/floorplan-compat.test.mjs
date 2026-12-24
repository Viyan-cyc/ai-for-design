import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveFloorplan} from '../../skills/generate-3d-scene/scripts/lib/auto-survey.mjs';
// Replay archived evidence to isolate the geometry contract from image interpretation.
function replay(file) {
  const fixture = new URL('./fixtures/floorplan/' + file + '.json', import.meta.url);
  return JSON.parse(readFileSync(fixture, 'utf8'));
}
const contains=([x,y],ring)=>ring.reduce((on,[a,b],i)=>{
 const [c,d]=ring[(i+1)%ring.length];
 return (b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b)?!on:on;
},false);
for(const [file,w,h,n,doors,windows,start=60] of [['home.png',840,600,4,4,5],['angle.png',680,500,2,2,1],['recess.jpg',680,500,2,2,2],['studio.png',640,440,2,2,2],['holdout.jpg',600,800,3,2,2,50]]){
 test(file,()=>{
 const data=replay(file),mpp=file==='studio.png'?.015:data.mpp;
 const {rooms,candidate,transform:{origin}}=resolveFloorplan({...data,version:1,mpp});
 assert.equal(rooms.length,n);
 const by=k=>candidate.elements.filter(e=>e.kind===k);
 assert.equal(by('door').length,doors);assert.equal(by('window').length,windows);
 for(const e of [...by('door'),...by('window')])assert(by('wall').some(w=>w.id===e.wallId));
 const polygons=rooms.map(r=>r.ring.map(p=>p.map((x,i)=>x/mpp+origin[i])));
 for(const [i,len] of [w,h].entries()){
 const coords=polygons.flat().map(p=>p[i]);assert(Math.abs((Math.max(...coords)-Math.min(...coords))/len-1)<.02);
 }
 for(const wall of by('wall')){
 const ref=data.walls[by('wall').indexOf(wall)];
 for(const [i,p] of wall.path.entries())assert(Math.hypot(p[0]/mpp+origin[0]-(i?ref.b:ref.a)[0],p[2]/mpp+origin[1]-(i?ref.b:ref.a)[1])<1);
 }
 let union=0,hit=0;
 for(let x=1;x<data.size[0];x+=3)for(let y=1;y<data.size[1];y+=3){
 const expected=x>=start&&x<start+w&&y>=start&&y<start+h&&!(file==='recess.jpg'&&x>=480&&y>=340)&&!(file==='angle.png'&&x+y>=1130);
 const actual=polygons.some(r=>contains([x,y],r));
 if(actual||expected)union++;if(actual&&expected)hit++;
 }
 console.log(file,'region IoU',hit/union);assert(hit/union>=.95);
 });
}
test('no invented plan for empty image',()=>assert.throws(()=>resolveFloorplan({version:1,size:[100,100],walls:[],mpp:.01})));
