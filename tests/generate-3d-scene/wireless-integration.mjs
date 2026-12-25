// Run against the published offline scene. No fixture injection or obstacle synthesis.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [file,out]=process.argv.slice(2).map(p=>resolve(p));
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
 const ctx=await browser.newContext({viewport:{width:960,height:700},recordVideo:{dir:out,size:{width:960,height:700}}});
 const p=await ctx.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL(file).href);
 await p.waitForSelector('#wireless-panel');
 const select=p.locator('#wireless-panel select').first();
 const mode=p.locator('#wireless-panel select').nth(1);
 for(let i=0;i<16;i++){
  const name=i<9?'M'+(i+1):'case-'+(i+1);
  await select.selectOption({index:i});
  await p.waitForTimeout(i<10?1800:700);
  await p.screenshot({path:join(out,name+'.png')});
  const rows=await p.evaluate(i=>{
   const {inspect,select,cases}=window.wirelessLab;
   const [title,prompt,states]=cases[i];
   const check=(ok,msg)=>{if(!ok)throw Error(title+' '+msg)};
   const digest=a=>{let h=2166136261;for(const x of a)h=Math.imul(h^x,16777619);return h>>>0};
   const results=[];
   for(let k=0;k<states.length;k++){
    select(i,k);
    const {field:f,wave:w,heat:h,ids,released}=inspect();
    check(!!f===(i!==14)&&!!h===![11,14].includes(i)&&!!w===![10,13,14].includes(i),'selection');
    const row={title,prompt,k,ids,released,coverage:!!h,wave:!!w,shown:[h?.visible,w?.visible]};
    results.push(row);
    if(!f)continue;
    const expected=states[k];
    check(f.walls.length===expected.walls.length&&f.zones.length===expected.devices.length,'binding');
    const x=f.source[0]>0?-3.65:3.65;
    const n=expected.walls.length-expected.gaps.length;
    const ratio=f.sample(x,0)/f.sample(x,0,2);
    check(Math.abs(ratio-.49**n)<1e-6,'wall ratio '+ratio);
    Object.assign(row,{walls:f.walls,zones:f.zones,source:f.source,rooms:f.rooms,n,ratio,power:f.sample(x,0)});
    if(w){
     const snap=time=>{
      w.replay(time);w.tick(0);const g=w.children[0].geometry;
      const key=['position','tint'].map(key=>{const a=g.attributes[key];return digest(new Uint8Array(a.array.buffer,0,g.drawRange.count*a.itemSize*4))});
      return {key,pos:g.attributes.position.array,len:g.drawRange.count}
     };
     const frames=[],tints=[],outgoing=[],upper=[],lower=[];
     let clearance=Infinity,count=0;
     for(let step=0;step<=100;step++){
      const {key,pos,len}=snap(.8+step/30);
      frames.push(key[0]);tints.push(key[1]);
      const far=[],up=[],down=[];
      for(let j=0;j<len;j++){
       const x=pos[3*j],z=pos[3*j+2];
       if(x>3.1)far.push(x,z);
       if(z>0)up.push(x,z);else down.push(x,z);
       for(const r of f.zones)clearance=Math.min(clearance,Math.hypot(x-r.center[0],z-r.center[1])-r.radius);
       count++
      }
      if(i===2||i===3){
       const hash=a=>digest(new Uint8Array(new Float32Array(a).buffer));
       outgoing.push(far.length?hash(far):null);upper.push(hash(up));lower.push(hash(down))
      }
     }
     check(clearance>=-1e-5,'collision '+k+' '+clearance);
     Object.assign(row,{frames,tints,outgoing,upper,lower,clearance,count});
     if(i===9){
      const heights=[];
      for(const y of [.4,.6,1,1.2,1.4,1.6,1.8,1]){
       const slider=document.querySelector('#wireless-panel input');
       slider.value=y;slider.dispatchEvent(new Event('input'));
       const {pos,len}=snap(2);
       let min=Infinity;for(let j=0;j<len;j++)for(const r of f.zones)min=Math.min(min,Math.hypot(pos[3*j]-r.center[0],pos[3*j+2]-r.center[1])-r.radius);
       const strength=f.sample(x,0,y)/f.sample(x,0,2);
       heights.push({y,min,strength});
       check((min>=-1e-5)===(y>=.6&&y<=1.2),'height '+y+' '+min);
       check(Math.abs(strength-(y<=1.6?.2401:1))<1e-6,'height attenuation')
      }
      row.heights=heights;
     }
     w.replay(0)
    }
    if(h&&[4,5,10,13].includes(i)){
     const visible=h.visible;h.visible=true;
     row.textures=['gradient','step'].map(mode=>{
      h.setOptions({mode});h.tick(2);
      const c=h.children[0].children[0].material.map.image;
      return digest(c.getContext('2d').getImageData(0,0,c.width,c.height).data)
     });
     h.visible=visible;
    }
   }
   if(i===6){
    for(const r of results){
     select(14);select(i,r.k);
     const w=inspect().wave;
     w.replay(2.8);w.tick(0);
     const g=w.children[0].geometry;
     for(const [attr,series] of [['position',r.frames],['tint',r.tints]]){
      const a=g.attributes[attr];
      check(digest(new Uint8Array(a.array.buffer,0,g.drawRange.count*a.itemSize*4))===series[60],'fresh instance '+r.k)
     }
    }
   }
   return results
  },i);
  writeFileSync(join(out,name+'.json'),JSON.stringify(rows,null,2));
  const eq=(a,b,prop='frames')=>assert.deepEqual(rows[a][prop],rows[b][prop],name+' '+prop+' '+a+' vs '+b);
  const diff=(a,b,prop='frames')=>assert.notDeepEqual(rows[a][prop],rows[b][prop]);
  if(i===0){eq(0,3);diff(0,3,'tints')}
  if(i===2){diff(0,1);diff(0,2);diff(1,3);diff(2,3);eq(0,1,'lower');eq(0,2,'upper')}
  if(i===3){diff(0,1);diff(1,2);assert.ok(rows[0].outgoing.some(Boolean));eq(0,2,'outgoing');eq(1,2,'outgoing')}
  if(i===4){eq(0,2,'textures');eq(0,2,'tints');eq(0,3);diff(0,2);diff(0,3,'tints')}
  if(i===5){eq(0,2);eq(0,2,'textures');diff(0,1);diff(0,1,'textures')}
  if(i===6){eq(0,8);eq(0,8,'tints');eq(1,6,'tints');eq(3,5,'tints');diff(3,5)}
  if(i===7){eq(0,1);eq(0,1,'tints')}
  if(i===8){for(let k=0;k<14;k+=2)eq(k,k+1);eq(6,10);eq(4,12)}
  if(i===12)assert.deepEqual(rows[0].shown,[true,true]);
  if(i===15){assert.deepEqual(rows[0].shown,[true,false]);await mode.selectOption({index:0});assert.equal(await p.evaluate(()=>window.wirelessLab.inspect().wave.visible),true)}
  console.log(name,'PASS',rows.length);
  if(i<9)for(let k=0;k<Math.min(rows.length,5);k++){
   await p.evaluate(([i,k])=>window.wirelessLab.select(i,k),[i,k]);await p.waitForTimeout(350)
  }
 }
 assert.deepEqual(errors,[]);
 await p.close();await ctx.close();
 console.log('PASS video',await p.video().path())
}finally{await browser.close()}
