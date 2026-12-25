import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
const req=createRequire(resolve(process.argv[2],'package.json'));
const T=req('three');
const bundle=req('esbuild').buildSync({entryPoints:['skills/generate-3d-scene/extensions/wireless/adapter.ts'],external:['three'],platform:'node',bundle:true,write:false});
const api={exports:{}};
new Function('module','exports','require',bundle.outputFiles[0].text)(api,api.exports,req);
const root=new T.Group();root.position.set(7,2,-1);root.rotation.y=1.3;
const body=new T.Mesh(new T.BoxGeometry(4,6,8));body.position.set(8,10,4);body.scale.set(2,1,1);body.rotation.y=Math.PI/2;
root.add(body);
const world=(x,z)=>root.localToWorld(new T.Vector3(x,0,z));
const args={root,rooms:[[world(0,0),world(20,0),world(20,20)]],source:world(1,1),metresPerUnit:.1,
 walls:[{a:world(10,20),b:world(10,0),height:20,openings:[[world(10,5),world(10,9)]]}],
 targets:[{body}],barriers:[{a:[0,0],b:[1,1],gaps:[]}],zones:[{center:[1,1],radius:.1}]};
const result=api.exports.buildSignalData(args);
const near=(a,b)=>assert(Math.abs(a-b)<1e-8);
near(result.walls[0].gaps[0][0],1.1);near(result.walls[0].gaps[0][1],1.5);
near(result.zones[0].radius,Math.hypot(.4,.4));near(result.zones[0].minY,.7);near(result.zones[0].maxY,1.3);
near(result.zones[0].center[0],.8);near(result.source[0],.1);assert.equal(result.zones.length,2);assert.equal(result.walls.length,2);
const dir=mkdtempSync(resolve(tmpdir(),'wireless-test-'));
try{
 const source=resolve(dir,'source');mkdirSync(resolve(source,'src/business'),{recursive:true});writeFileSync(resolve(source,'package.json'),'{}');
 const file=resolve(source,'src/business/wireless-adapter.ts');
 const run=()=>spawnSync(process.execPath,['skills/generate-3d-scene/scripts/enable-wireless.mjs',source]);
 assert.equal(run().status,0);assert.equal(run().status,0);
 writeFileSync(file,'custom');assert.notEqual(run().status,0);assert.equal(readFileSync(file,'utf8'),'custom');
}finally{rmSync(dir,{recursive:true,force:true})}
console.log('PASS transforms, units, bounds, openings, explicit objects and safe injection');
