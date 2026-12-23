import {installRoute} from './cad-route';
import * as T from 'three';
import type {SceneHandle} from '../../scene/createScene';
import preset from './presets.json';

type WindowPart={curtain?:boolean;width:number;height:number;position:[number,number,number];rotation:[number,number,number]};
type Lift={x:number;z:number;width:number;depth:number;height:number;stops:number[]};
export function installPlayback(handle:SceneHandle,refresh:()=>void){
 const {sceneEngine:e,renderLoop:loop,camera,controlsEngine,lightEngine:lights}=handle.internals;
 const nodes=e.getNodesWithType('architecture');
 const building=nodes.find(n=>n.params?.kind==='building')!;
 const root=e.getObject(building.id)!;
 const c=controlsEngine.controls;
 let night=building.params?.mode==='night',scheme=0,top=false;
 const initial=lights.getConfigs();
 const fixtures=initial.filter(l=>l.type==='PointLight');
 const extras:T.Object3D[]=[];
 const dispose:(()=>void)[]=[];
 // Bake static warm bounce into four independent weights in floor-local space.
 const bounce={value:new T.Vector4()};
 function mixBounce(){bounce.value.set(0,0,0,0);if(night)bounce.value.setComponent(scheme,1)}
 mixBounce();
 for(const n of nodes){
   if(!fixtures.length||!['wall','slab'].includes(String(n.params?.kind)))continue;
   const floor=nodes.find(v=>v.id===n.parentId)?.position?.[1]??0;
   e.getObject(n.id)?.traverse(obj=>{
     if(!(obj instanceof T.Mesh)||!(obj.material instanceof T.MeshStandardMaterial))return;
     const g=obj.geometry,position=g.getAttribute('position'),energy=new Float32Array(position.count*4);
     fixtures.forEach((l,j)=>{
       if(!l.position||Math.abs(l.position[1]-floor)>4)return;
       const [x,y,z]=l.position;
       for(let i=0;i<position.count;i++){
         const r=(position.getX(i)-x)**2+(position.getZ(i)-z)**2+(position.getY(i)+floor-y)**2;
         if(r>144)continue;
         const w=.36*(1-r/144)**2/(4+r);
         energy[i*4]=energy[i*4]!+w;energy[i*4+1]=energy[i*4+1]!+w*(j%3===0?1.45:.26);
         energy[i*4+2]=energy[i*4+2]!+w*(j%2===0?.18:.04);energy[i*4+3]=energy[i*4+3]!+w*(j%2===0?.42:1.7);
       }
     });
     g.setAttribute('warmWeights',new T.BufferAttribute(energy,4));
     const mat=obj.material;
     mat.onBeforeCompile=shader=>{
       shader.uniforms.cadMix=bounce;
       shader.vertexShader='attribute vec4 warmWeights; varying vec4 cadWarm;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncadWarm = warmWeights;');
       shader.fragmentShader='uniform vec4 cadMix; varying vec4 cadWarm;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.,.54,.23)*dot(cadMix,cadWarm);');
     };
     mat.needsUpdate=true;
   });
 }
 const levels=nodes.filter(n=>n.params?.kind==='level');
 function illumination(){
   mixBounce();
   const p=night?preset.night:preset.day;
   const list=initial.map(l=>{
     if(l.id==='key')return {...l,color:p.key,intensity:p.sun};
     if(l.id==='fill')return {...l,color:p.sky,groundColor:p.ground,intensity:p.hemi};
     if(l.type!=='PointLight')return l;
     const i=fixtures.indexOf(l);
     const k=[1,i%3===0?1.45:.26,i%2===0?.18:.04,i%2===0?.42:1.7][scheme]!;
     return {...l,color:['#ffcc8a','#ffbc75','#ff925a','#ffe6c2'][scheme]!,intensity:night?24*k:0};
   });
   const old=lights.getLight('key');
   const node=e.getNode(building.id)!;
   handle.update({architecture:[{...node,params:{...node.params,mode:night?'night':'day'}}],
     lights:list,scene:{background:p.background,environment:{intensity:p.env}},renderer:{exposure:p.exposure}});
   if(old instanceof T.DirectionalLight && old!==lights.getLight('key'))old.shadow.dispose();
   refresh();
 }
 const route=installRoute(handle);
 const offset=new T.Vector3();
 function overhead(){
   if(!top){
     offset.copy(camera.position).sub(c.target);
     camera.position.copy(c.target).add(new T.Vector3(0,offset.length(),.0001));
   }else camera.position.copy(c.target).add(offset);
   top=!top;c.update();loop.invalidate();
 }
 const shades:((u:number)=>void)[]=[];
 function curtains(){
   for(const n of nodes){
     if(n.params?.kind!=='window')continue;
     const members=(n.params.part as {members?:WindowPart[]}).members?.filter(m=>m.curtain);
     const parent=e.getObject(n.id);
     if(!parent||!members?.length)continue;
     for(const sheer of [true,false]){
       const cloth=new T.PlaneGeometry(1,1,32,1);
       const pos=cloth.getAttribute('position');
       for(let j=0;j<pos.count;j++)pos.setZ(j,.018*Math.sin(j%33*Math.PI/2));
       cloth.computeVertexNormals();
       const mat=new T.MeshStandardMaterial({side:T.DoubleSide,color:sheer?0xfff9ef:0xc2b49f,
         transparent:sheer,opacity:sheer?.42:1,depthWrite:!sheer,roughness:1});
       const mesh=new T.InstancedMesh(cloth,mat,members.length*2);
       mesh.name=sheer?'cad-sheer':'cad-drape';mesh.userData.helper=true;mesh.raycast=()=>{};
       parent.add(mesh);extras.push(mesh);
       dispose.push(()=>{mesh.dispose();mat.dispose();cloth.dispose()});
       const dummy=new T.Object3D();
       shades.push(u=>{
         const ratio=sheer?Math.min(1,u*2):Math.max(0,u*2-1);
         mesh.visible=ratio>0;
         if(!mesh.visible)return;
         members.forEach((m,i)=>{
           const w=m.width*.5*ratio;
           for(const side of [-1,1]){
             dummy.position.fromArray(m.position);dummy.rotation.set(...m.rotation);
             dummy.translateX(side*(m.width-w)*.5);dummy.translateY(m.height*.5);dummy.translateZ(sheer?.09:.15);
             dummy.scale.set(w,m.height,1);dummy.updateMatrix();
             mesh.setMatrixAt(2*i+(side===1?1:0),dummy.matrix);
           }
         });
         mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
       });
     }
   }
 }
 // A shaft must be explicitly surveyed. Never infer it from a staircase or a blank patch.
 const shaft=building.params?.lift as Lift|undefined;
 const landings:{door:T.Mesh,side:number,y:number}[]=[];
 const panels:T.Mesh[]=[];let phase="idle",open=1;
 let car:T.Group|undefined,stop=0;
 if(shaft&&levels.length>1&&[shaft.x,shaft.z,shaft.width,shaft.height,shaft.depth].every(Number.isFinite)
    &&Math.min(shaft.width,shaft.height,shaft.depth)>0&&Array.isArray(shaft.stops)&&shaft.stops.length>=2
    &&shaft.stops.every((v,i,a)=>Number.isFinite(v)&&(!i||v>a[i-1]!))){
   car=new T.Group();car.name='cad-lift';root.add(car);extras.push(car);
   const {width:w,height:h,depth:d}=shaft;
   const mat=new T.MeshStandardMaterial({color:0x9babae,metalness:.45,roughness:.42});
   dispose.push(()=>mat.dispose());
   const panel=(a:number,b:number,f:number,x:number,y:number,z:number)=>{
     const g=new T.BoxGeometry(a,b,f),m=new T.Mesh(g,mat);
     m.position.set(x,y,z);m.castShadow=true;car!.add(m);dispose.push(()=>g.dispose());return m;
   };
   panel(w,.06,d,0,.03,0);panel(w,h,.05,0,h/2,-d/2);
   for(const side of [-1,1])panel(.05,h,d,side*w/2,h/2,0);
   for(const side of [-1,1]){
     const door=panel(w/2,h,.04,side*w*.475,h/2,d/2);
     door.name='cab-door';door.scale.x=.1;panels.push(door);
   }
   for(const y of shaft.stops)for(const side of [-1,1]){
     const door=panel(w/2,h,.035,shaft.x+side*w*.25,y+h/2,shaft.z+d/2+.065);
     door.name='cad-landing-door';root.add(door);extras.push(door);landings.push({door,side,y});
   }
   car.position.set(shaft.x,shaft.stops[0]!,shaft.z);
 }
 function syncLandings(){
   if(!shaft||!car)return;
   for(const {door,side,y} of landings){
     const amount=Math.abs(car.position.y-y)<.001?open:0;
     door.scale.x=1-.9*amount;
     door.position.x=shaft.x+side*shaft.width*(.25+.225*amount);
   }
 }
 syncLandings();
 let shade=0,goal=0,last=0;
 const moving=()=>goal!==shade||phase!=="idle";
 const step=(from:number,to:number,d:number)=>from+Math.sign(to-from)*Math.min(d,Math.abs(to-from));
 const off=loop.onFrame(()=>{
   if(!moving())return;
   const now=performance.now(),dt=(now-last)/1000;last=now;
   if(goal!==shade){shade=step(shade,goal,dt);for(const draw of shades)draw(shade)}
   if(car&&shaft){
     if(phase==='closing'){open=step(open,0,dt*2);if(!open)phase='moving'}
     else if(phase==='moving'){
       car.position.y=step(car.position.y,shaft.stops[stop]!,dt*1.6);
       if(car.position.y===shaft.stops[stop])phase='opening';
     }else if(phase==='opening'){open=step(open,1,dt*2);if(open===1)phase='idle'}
     syncLandings();
     panels.forEach((m,i)=>{m.scale.x=1-.9*open;m.position.x=(i?1:-1)*shaft.width*(.25+.225*open)});
   }
 },moving);
 function command(key:string){
   switch(key){
     case 'route':route(false);break;
     case 'clear-route':route(true);break;
     case 't':overhead();break;
     case 'c':if(!shades.length)curtains();if(!shades.length)return;goal=goal===1?0:1;break;
     case 'v':if(car&&shaft&&phase==='idle'){stop=(stop+1)%shaft.stops.length;phase='closing'}break;
     case 'l':night=true;scheme=(scheme+1)%4;illumination();break;
     case ' ':night=!night;illumination();break;
     case 'dark':case 'light':night=key==='dark';illumination();break;
     default:return;
   }
   last=performance.now();loop.invalidate();
   if(parent!==window)parent.postMessage({type:'cad-status',night,scheme,top,curtain:!!goal,lift:!!car},'*');
 }
 const receive=(event:MessageEvent)=>{if(event.source===parent&&parent!==window&&event.data?.type==='cad-command')command(event.data.key)};
 const keydown=(event:KeyboardEvent)=>{
   if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable]')))return;
   const key=event.key.toLowerCase();
   if(['t','c','v','l',' '].includes(key)){event.preventDefault();command(key)}
   else if(parent!==window&&['h','0','1','2','3','4','e'].includes(key))parent.postMessage({type:'cad-key',key},'*');
 };
 window.addEventListener('message',receive);window.addEventListener('keydown',keydown);
 handle.onDispose(()=>{off();window.removeEventListener('message',receive);window.removeEventListener('keydown',keydown);
   extras.forEach(o=>o.removeFromParent());dispose.forEach(fn=>fn())});
}
