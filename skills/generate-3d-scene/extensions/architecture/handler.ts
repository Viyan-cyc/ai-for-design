import { wallRuns } from './wall-runs';
import { wallEdges } from './wall-edges';
import { Shape, ExtrudeGeometry, Vector3, Group, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createPart,
  type ResolvedPart,
  type PartHandle,
} from '@a3d/a3d-components/architecture';
import type { SceneEngine } from '../../scene';
import type { SceneNode } from '../../scene/types';

function mobility(node: SceneNode) {
  const p = node.params!;
  if (p.kind === 'building') return 'root';
  if (p.kind === 'chair') return 'planar';
  const movable = ['sofa', 'bed', 'desk', 'table', 'rug', 'coffee', 'plant', 'lamp', 'bench', 'monitor'];
  const part = p.part as {model?:string};
  return p.kind === 'furniture' && movable.includes(part?.model ?? '') ? 'planar' : 'fixed';
}

function ensureValid(next: SceneNode, old?: SceneNode | null) {
  const p = next.params;
  if (
    !p ||
    !['building', 'level', 'wall', 'door', 'slab', 'chair','window','railing','glazing','furniture','stair'].includes(
      String(p.kind),
    )
  )
    throw Error('未知建筑节点');
  if (
    next.scale !== undefined &&
    next.scale !== 1 &&
    JSON.stringify(next.scale) !== '[1,1,1]'
  )
    throw Error('建筑节点不可缩放');
  if (mobility(next) !== 'fixed') {
    if (next.rotation?.[0] || next.rotation?.[2])
      throw Error('仅允许绕 Y 轴旋转');
    if (
      p.seatColor !== undefined &&
      !/^#[0-9a-f]{6}$/i.test(String(p.seatColor))
    )
      throw Error('座面颜色无效');
  }
  if (!old) return;
  if ((next.position?.[1] ?? 0) !== (old.position?.[1] ?? 0)) throw Error('构件标高已锁定');
  for(const vector of [next.position,next.rotation]) {
    if(vector && (vector.length !== 3 || !vector.every(Number.isFinite))) throw Error('无效变换');
  }
  if (
    old.parentId !== next.parentId ||
    old.params?.kind !== p.kind ||
    old.params?.detail !== p.detail ||
    JSON.stringify(p.part) !== JSON.stringify(old.params?.part)
  )
    throw Error('结构或归属改变，请重新导入');
  if (
    mobility(next) === 'fixed' &&
    ['position', 'rotation'].some((k) => {
      const a = k === 'position' ? next.position : next.rotation,
        b = k === 'position' ? old.position : old.rotation;
      return JSON.stringify(a ?? [0, 0, 0]) !== JSON.stringify(b ?? [0, 0, 0]);
    })
  )
    throw Error('结构位置已锁定');
}
export function registerArchitectureHandler(engine: SceneEngine) {
  engine.registerEditPolicy('architecture', mobility);
  const parts = new WeakMap<object, PartHandle>();
  engine.registerFactory('architecture', {
    validate(node) {
      ensureValid(node, engine.getNode(node.id));
    },
    create(node) {
      ensureValid(node);
      const p = node.params!;
      const place = (group: Group) => {
        group.position.fromArray(node.position ?? [0, 0, 0]);
        group.rotation.set(
          ...(node.rotation ?? ([0, 0, 0] as [number, number, number])),
        );
        return group;
      };
      if (p.kind === 'building' || p.kind === 'level') {
        const group = new Group();
        group.visible = p.shown !== false;
        return place(group);
      }
      if (Array.isArray((p.part as {members?:unknown})?.members)) {
        const group = new Group();
        const hinges:{x:number,z:number,angle:number,tx:number,tz:number}[]=[];
        const animate:((progress:number)=>void)[]=[];
        const buckets = new Map<string,{material:MeshStandardMaterial, geometries:BufferGeometry[],cast:boolean,receive:boolean}>();
        const members=(p.part as {members:(ResolvedPart & {swing?:number,motion?:string,clearance?:number})[]}).members;
        if(!['wall','slab','window','door'].includes(String(p.kind)) || !members.length || members.length>5000)
          throw Error('无效的建筑分组');
        const closed=typeof location!=="undefined" && new URLSearchParams(location.search).get('doors')==='closed';
        try {
          const runs=p.kind==='wall'?wallRuns(members):null;
          for(const member of (runs?.members ?? members) as typeof members){
            if(member.kind!==p.kind)throw Error('分组类型不一致');
            const item=createPart(member,{detail:p.detail==='refined'?'refined':'basic'});
            try{
              for(const [slot,mat] of Object.entries(item.slots))mat.name=slot;
              item.root.position.fromArray(member.position);
              item.root.rotation.set(...member.rotation);
              const pivot=member.kind==='door'?item.root.getObjectByName('leaf')?.parent:null;
              if(pivot){
                pivot.rotation.y=0;
                const slide=member.motion==='sliding'||member.motion==='pocket';
                if(member.motion==='sliding')pivot.position.z=.065;
                const travel=member.motion==='sliding'?-pivot.position.x:slide?-2*pivot.position.x*Math.max(0,Math.min(1,member.clearance??1)):0,yaw=item.root.rotation.y;
                const angle=slide?0:(member.swing??-1.07);
                const {x,z}=pivot.getWorldPosition(new Vector3());
                hinges.push({x,z,angle,tx:travel*Math.cos(yaw),tz:-travel*Math.sin(yaw)});
                if(member.motion==='double'||member.motion==='sliding'){
                  pivot.scale.x=.5;
                  const right=pivot.clone();
                  right.position.x=-pivot.position.x;
                  right.rotation.y=Math.PI;
                  if(member.motion==='sliding')right.position.z=-.065;
                  item.root.add(right);
                  const point=right.getWorldPosition(new Vector3());
                  hinges.push({x:point.x,z:point.z,angle:-angle,tx:0,tz:0});
                }
              }
              item.root.updateMatrixWorld(true);
              item.root.traverse(m=>{
                if(!(m instanceof Mesh))return;
                if(!(m.material instanceof MeshStandardMaterial))throw Error('分组材质不支持');
                const key=[m.material.name,m.castShadow,m.receiveShadow].join('/');
                let entry=buckets.get(key);
                if(!entry){
                  entry={material:m.material.clone(),geometries:[],cast:m.castShadow,receive:m.receiveShadow};
                  buckets.set(key,entry);
                }
                const geo:BufferGeometry=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
                for(const name of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(name))geo.deleteAttribute(name);
                entry.geometries.push(geo.applyMatrix4(m.matrixWorld));
              });
            } finally { item.dispose() }
          }
          const steps=(p.part as {steps?:{poly:number[][],top:number}[]}).steps;
          if(p.kind==='slab'&&steps?.length){
            if(steps.length>1000)throw Error('踏步数量超限');
            const material=new MeshStandardMaterial({color:0xd7bea1});material.name='treads';
            const geometries:BufferGeometry[]=[];
            buckets.set('treads',{material,geometries,cast:true,receive:true});
            for(const {poly,top} of steps){
              if(!Number.isFinite(top)||top<=0||top>20||poly.length<3||poly.length>32||!poly.every(v=>v.length===2&&v.every(Number.isFinite)))throw Error('踏步轮廓无效');
              const shape=new Shape();
              poly.forEach((v,i)=>i?shape.lineTo(v[0]!,-v[1]!):shape.moveTo(v[0]!,-v[1]!));
              shape.closePath();
              const thick=Math.min(.09,top);
              const geo=new ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false});
              geometries.push(geo.rotateX(-Math.PI/2).translate(0,top-thick,0));
            }
          }
          for(const entry of buckets.values()){
            const geometry=mergeGeometries(entry.geometries,false);
            if(!geometry)throw Error('无法合并建筑几何');
            if(p.kind==='wall'){
              const ink=entry.geometries.map(g=>wallEdges(g,34,runs?.contacts));
              try {
                const joined=mergeGeometries(ink,false);
                if(joined){
                  geometry.userData.cadInk=joined.getAttribute('position');
                  joined.dispose();
                }
              } finally { ink.forEach(g=>g.dispose()) }
            }
            const mesh=new Mesh(geometry,entry.material);
            mesh.name=mesh.userData.surfaceRole=entry.material.name;
            mesh.castShadow=entry.cast;
            mesh.receiveShadow=entry.receive;
            if(p.kind==='door' && ['leaf','handle'].includes(mesh.name)){
              if(hinges.length!==entry.geometries.length)throw Error('门轴数量不匹配');
              const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
              const base=pos.array.slice(),directions=normal.array.slice();
              const counts=entry.geometries.map(g=>g.getAttribute('position').count);
              // Always rotate from the closed pose. Frame vertices never enter this path.
              animate.push(progress=>{
                let start=0;
                hinges.forEach(({x,z,angle,tx,tz},index)=>{
                  const c=Math.cos(angle*progress),s=Math.sin(angle*progress);
                  const end=start+counts[index]!;
                  for(let i=start;i<end;i++){
                    const k=i*3,dx=base[k]!-x,dz=base[k+2]!-z;
                    pos.setXYZ(i,x+c*dx+s*dz+tx*progress,base[k+1]!,z-s*dx+c*dz+tz*progress);
                    const u=directions[k]!,v=directions[k+2]!;
                    normal.setXYZ(i,c*u+s*v,directions[k+1]!,c*v-s*u);
                  }
                  start=end;
                });
                pos.needsUpdate=normal.needsUpdate=true;
                geometry.computeBoundingBox();geometry.computeBoundingSphere();
              });
            }
            group.add(mesh);
          }
          if(animate.length){
            group.userData.setDoorProgress=(value:number)=>animate.forEach(apply=>apply(value));
            group.userData.setDoorProgress(closed?0:1);
          }
          return place(group);
        } catch(error){
          buckets.forEach(entry=>entry.material.dispose());
          group.children.forEach(m=>{if(m instanceof Mesh)m.geometry.dispose()});
          throw error;
        } finally {buckets.forEach(entry=>entry.geometries.forEach(g=>g.dispose()))}
      }
      const part = createPart({
        ...(p.part as ResolvedPart),
        position: node.position!,
        rotation: node.rotation!,
      },{detail:p.detail==='refined'?'refined':'basic'});
      for(const [slot,mat] of Object.entries(part.slots))mat.name=slot;
      part.root.traverse((child) => {
        if ('material' in child && child.material && typeof child.material==='object' && 'name' in child.material)
          child.userData.surfaceRole=child.material.name;
      });
      if (part.slots.seat)
        part.slots.seat.color.set(String(p.seatColor ?? '#628994'));
      parts.set(part.root, part);
      return place(part.root);
    },
    update(object, next) {
      const p = next.params!;
      if (p.kind === 'level') object.visible = p.shown !== false;
      parts
        .get(object)
        ?.slots.seat?.color.set(String(p.seatColor ?? '#628994'));
      return 'updated';
    },
    // The template's ResourceScope owns all registered mesh resources.
    dispose(object) {
      parts.delete(object);
    },
  });
}
