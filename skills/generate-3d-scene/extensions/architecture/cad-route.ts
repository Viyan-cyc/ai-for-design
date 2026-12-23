import * as T from 'three';
import type {SceneHandle} from '../../scene/createScene';

// Pick only rendered floor surfaces. An authored route is illustrative, not navigation.
export function installRoute(handle:SceneHandle){
 const {sceneEngine,scene,camera,renderLoop:loop}=handle.internals;
 const ray=new T.Raycaster(),points:T.Vector3[]=[];
 const walker=new T.Group();walker.name='cad-route-person';walker.visible=false;
 const ink=new T.MeshStandardMaterial({color:0xb56c42});
 const body=new T.Mesh(new T.CapsuleGeometry(.19,.55,5,10),ink);
 body.position.y=1.04;walker.add(body);
 const head=new T.Mesh(new T.SphereGeometry(.14,12,10),ink);
 head.position.y=1.57;walker.add(head);
 for(const side of [-1,1]){
   const leg=new T.Mesh(new T.CapsuleGeometry(.08,.58,4,8),ink);
   leg.position.set(side*.1,.37,0);walker.add(leg);
 }
 const track=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xb56c42}));
 track.name='cad-route';scene.add(track,walker);
 let index=0,last=0,walking=false;
 const pick=(event:MouseEvent)=>{
   if(!event.shiftKey||!(event.target instanceof HTMLCanvasElement))return;
   const rect=event.target.getBoundingClientRect();
   ray.setFromCamera(new T.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
   const floors=sceneEngine.getNodesWithType('architecture').filter(n=>n.params?.kind==='slab').map(n=>sceneEngine.getObject(n.id)!);
   const hit=ray.intersectObjects(floors,true).find(h=>{
     for(let p:T.Object3D|null=h.object;p;p=p.parent)if(!p.visible)return false;
     return h.face&&h.face.normal.y>.9;
   });
   if(!hit||points.length>=128||points.some(p=>Math.abs(p.y-hit.point.y)>.1))return;
   const p=hit.point.clone();p.y+=.025;
   points.push(p);track.geometry.dispose();track.geometry=new T.BufferGeometry().setFromPoints(points);
   walker.position.copy(points[0]!);walker.visible=true;walking=false;loop.invalidate();
 };
 window.addEventListener('click',pick);
 const off=loop.onFrame(()=>{
   if(!walking)return;
   const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;
   const target=points[index]!,v=target.clone().sub(walker.position);
   if(v.length()<=dt*1.3){walker.position.copy(target);walking=++index<points.length}
   else{walker.rotation.y=Math.atan2(v.x,v.z);walker.position.addScaledVector(v.normalize(),dt*1.3)}
 },()=>walking);
 handle.onDispose(()=>{
   off();window.removeEventListener('click',pick);
   walker.removeFromParent();track.removeFromParent();
   walker.children.forEach(o=>(o as T.Mesh).geometry.dispose());ink.dispose();track.geometry.dispose();track.material.dispose();
 });
 return (reset:boolean)=>{
   if(reset){points.length=0;walking=walker.visible=false;track.geometry.dispose();track.geometry=new T.BufferGeometry()}
   else if(points.length>1){walker.position.copy(points[0]!);index=1;walking=true;last=performance.now()}
   loop.invalidate();
 };
}
