import type { SceneHandle } from "../../scene/createScene";
import * as T from "three";
import { installPlayback } from './cad-playback';
import { installCadOcclusion } from './cad-occlusion';
import {wallEdges} from "./wall-edges";
import { installShadowCache } from "./shadow-cache";
import preset from "./presets.json";
import { presentation, type Mode, type Quality } from "./lighting";

// The contact texture has a blurred border. Stretch its centre, never its
// end falloff: long walls must not project a longer shadow past either end.
export function wallContactGeometry(length: number, thickness: number) {
  const geometry = new T.PlaneGeometry(length, (thickness + 0.29) * 1.65, 3, 1);
  const half = length / 2;
  const fade = Math.min(0.1, length / 3);
  const columns = [[-half, 0], [-half + fade, 0.42], [half - fade, 0.58], [half, 1]] as const;
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  columns.forEach(([x, u], column) => {
    for (const i of [column, column + columns.length]) {
      position.setX(i, x);
      uv.setX(i, u);
    }
  });
  return geometry;
}

export function applyRole(material:T.MeshStandardMaterial,role:string,mode:Mode,overrideColor?:string):void{
 const index=preset.roles.indexOf(role)
 if(index<0)return
 const surface=preset.surfaces[role as keyof typeof preset.surfaces]
 material.color.set(overrideColor??'#'+preset[mode].palette.split(' ')[index])
 material.roughness=surface.roughness
 material.metalness=surface.metalness
 if('opacity' in surface)material.opacity=surface.opacity
 material.emissive.set(role==='lamp'&&mode==='night'?0xffab55:0)
 material.emissiveIntensity=2
}

export function changeStyle(
  handle: SceneHandle,
  mode: Mode,
  quality: Quality,
  levelId?: string,
) {
  const list = structuredClone(
    handle.internals.sceneEngine.getNodesWithType("architecture"),
  );
  const root = list.find((n) => n.params?.kind === "building")!;
  const level = list.find((n) => n.id === levelId);
  if (level?.params) level.params.shown = !level.params.shown;
  root.params = { ...root.params, mode, quality };
  // The template detaches lights on replacement. Release the retired shadow target.
  const lights = handle.viewMode === "map" ? null : handle.internals.lightEngine;
  const oldKey = lights?.getLight("key");
  handle.update({
    ...(handle.viewMode === "map" ? {} : presentation(mode, quality, list, preset)),
    architecture: level ? [root, level] : [root],
  });
  if (oldKey instanceof T.DirectionalLight && lights?.getLight("key") !== oldKey) {
    oldKey.shadow.dispose();
  }
}

export function installPresentation(handle: SceneHandle) {
  const {
    scene,
    sceneEngine: engine,
    camera,
    controlsEngine,
    renderLoop,
  } = handle.internals;
  const nodes = () => engine.getNodesWithType("architecture");
  const building = nodes().find((n) => n.params?.kind === "building");
  if (!building) return;
  installShadowCache(handle);
  const cam = camera as T.PerspectiveCamera,
    c = controlsEngine.controls;
  const host = handle.viewMode === "map";
  const lines: T.LineSegments[] = [],
    shades: T.Mesh[] = [];
  const floor = new T.Mesh(
    new T.PlaneGeometry(700, 700),
    new T.MeshStandardMaterial({ roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.filter = "blur(10px)";
  ctx.fillRect(20, 20, 88, 88);
  const texture = new T.CanvasTexture(canvas);
  const ao = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    color: 0x302b25,
  });
  const outline = new T.LineBasicMaterial({
    color: 0x39475c,
    transparent: true,
    depthWrite: false,
    opacity: 0.19,
  });
  const frame = () => {
    const bounds = new T.Box3();
    for (const n of nodes()) {
      const obj = engine.getObject(n.id);
      if (!obj || !n.params?.part || !obj.parent?.visible) continue;
      obj.updateWorldMatrix(true, true);
      obj.traverseVisible((m) => {
        if (m instanceof T.Mesh && !m.userData.helper) {
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          bounds.union(
            m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld),
          );
        }
      });
    }
    return bounds;
  };
  const initial = frame();
  // Keep depth precision at the building even with the long-lens overview.
  // Inside the model keep the close-up clip distance for interior inspection.
  const managed = !host && !initial.isEmpty() && cam.isPerspectiveCamera;
  const updateDepth = () => {
    if (!managed) return;
    const distance = cam.position.distanceTo(c.target);
    const clearance = initial.distanceToPoint(cam.position);
    const near = Math.max(0.05, Math.min(distance * 0.04, clearance * 0.1));
    if (Math.abs(cam.near - near) < 1e-6) return;
    cam.near = near;
    cam.updateProjectionMatrix();
  };
  function fit() {
    const box = frame();
    if (host || box.isEmpty()) return;
    const center = box.getCenter(new T.Vector3()),
      normal = new T.Vector3().fromArray(preset.camera.direction).normalize();
    const right = new T.Vector3().crossVectors(cam.up, normal).normalize(),
      up = new T.Vector3().crossVectors(normal, right);
    let distance = 0;
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const a = new T.Vector3(x, y, z).sub(center);
          distance = Math.max(
            distance,
            a.dot(normal) +
              (Math.max(
                Math.abs(a.dot(right)) / cam.aspect,
                Math.abs(a.dot(up)),
              ) *
                (1 + preset.camera.padding)) /
                Math.tan((preset.camera.fov * Math.PI) / 360),
          );
        }
    cam.fov = preset.camera.fov;
    cam.far = Math.max(350, distance * 4);
    cam.updateProjectionMatrix();
    cam.position.copy(normal.multiplyScalar(distance).add(center));
    c.target.copy(center);
    c.maxDistance = cam.far * 0.85;
    c.update();
    renderLoop.invalidate();
  }
  if (!host) {
    floor.position.y = initial.isEmpty() ? -0.38 : initial.min.y - 0.012;
    scene.add(floor);
    for (const n of nodes()) decorate(n);
  }
  function decorate(n: ReturnType<typeof nodes>[number]) {
      const obj = engine.getObject(n.id),
        part = n.params?.part as
          | { kind: string; model?: string; width: number; depth: number;path?:[number,number,number][] }
          | undefined;
      if (!obj || !part) return;
      obj.traverse((m) => {
        if (
          m instanceof T.Mesh &&
          ["wall", "wood", "floor", "cap"].includes(m.material.name) &&
          !["shelf","sofa","bed","monitor","plant"].includes(part.model??"")
        ) {
          const line = new T.LineSegments(
            part.kind === "wall" ? (m.geometry.userData.cadInk
              ? new T.BufferGeometry().setAttribute('position',m.geometry.userData.cadInk)
              : wallEdges(m.geometry)) : new T.EdgesGeometry(m.geometry, 34),
            outline,
          );
          line.raycast = () => {};
          m.add(line);
          lines.push(line);
        }
      });
      const contact=(geometry:T.PlaneGeometry,x=0,z=0,yaw=0)=>{
        const shadow=new T.Mesh(geometry,ao)
        shadow.userData.helper=true
        shadow.raycast=()=>{}
        shadow.position.set(x,.009,z)
        shadow.rotation.set(-Math.PI/2,yaw,0,"YXZ")
        shadow.renderOrder=1
        obj.add(shadow)
        shades.push(shadow)
      }
      if(part.kind==='wall'&&part.path?.length===2){
        const [a,b]=part.path
        if(a&&b){
          const dx=b[0]-a[0],dz=b[2]-a[2]
          const length = Math.hypot(dx,dz)
          if (length > 0) contact(wallContactGeometry(length,part.width),(a[0]+b[0])/2,(a[2]+b[2])/2,-Math.atan2(dz,dx))
        }
      }else if(part.kind==='chair'||(part.kind==='furniture'&&['sofa','plant','lamp','coffee','bed','bench','case'].includes(part.model!))){
        if(part.model==='case'&&(n.position?.[1]??0)>.1)return
        const scale=part.model==='plant'?.52:part.model==='lamp'?.75:1
        contact(new T.PlaneGeometry(part.width*scale*1.65,part.depth*scale*1.65))
      }
  }
  const state = () => engine.getNode(building!.id)!.params!;
  function refresh() {
    const mode = state().mode as Mode,
      high = state().quality === "high",
      p = preset[mode];
    const aliases: Record<string, string> = preset.aliases;
    floor.material.color.set(p.stage);
    ao.opacity = preset.contact[mode];
    lines.forEach((l) => (l.visible = mode !== "baseline" && high));
    if (!host)
      scene.children.forEach((l) => {
        if (l instanceof T.DirectionalLight) {
          // Shadow bias is normalized by the light frustum. Bound its
          // world-space offset and penumbra on large measured plans.
          const sc = l.shadow.camera;
          const texel = Math.abs(sc.right - sc.left) / l.shadow.mapSize.x;
          const wide = texel > 0.025;
          l.shadow.normalBias = wide ? 0.009 : 0.022;
          l.shadow.radius = wide ? Math.max(1, 0.075 / texel) : 3.2;
          if (wide && l.shadow.bias < 0)
            l.shadow.bias = Math.max(l.shadow.bias, -0.004 / (sc.far - sc.near));
        }
      });
    for (const n of nodes()) {
      if (!n.params?.part) continue;
      engine.getObject(n.id)?.traverse((m) => {
        if (!(m instanceof T.Mesh) || m.userData.helper) return;
        const mat = m.material as T.MeshStandardMaterial;
        const name = m.userData.surfaceRole ?? mat.name;
        const role = aliases[name] ?? name;
        const cut = role === "cap" && n.params?.kind === "wall" && mode !== "baseline";
        const seat = name === "seat" && n.params?.seatColor;
        applyRole(mat, role, mode, cut ? preset.wallCut[mode] : seat ? String(seat) : undefined);
      });
      const visual=engine.getVisual(n.id);
      if(visual)engine.replaceVisual(n.id,visual);
    }
    renderLoop.invalidate();
  }
  const offCreated = engine.subscribeNodeEvent("created",id=>{
    const node=engine.getNode(id);
    if(!host && node?.params?.part && engine.getNodeType(id)==='architecture'){
      decorate(node);
      refresh();
    }
  });
  const rootPose=()=>JSON.stringify([engine.getNode(building!.id)?.position,engine.getNode(building!.id)?.rotation]);
  let pose=rootPose();
  const off = engine.subscribeNodeEvent("updated", (id) => {
    if(!host && id===building.id && pose!==rootPose()){
      pose=rootPose();
      const targets=presentation(state().mode as Mode,state().quality as Quality,nodes(),preset).lights;
      const lights=handle.serialize().lights?.map(light=>{
        const target=targets?.find(item=>item.id===light.id && item.type==='PointLight');
        return target ? {...light,position:target.position} : light;
      });
      if(lights)handle.update({lights});
    }
    if (id === building.id || engine.getNode(id)?.params?.kind === "chair")
      refresh();
  });
  refresh();
  if(!host&&nodes().some(n=>Array.isArray((n.params?.part as {members?:unknown})?.members)))installPlayback(handle,refresh);
  if (!host && nodes().some(n=>Array.isArray((n.params?.part as {members?:unknown})?.members)))
    installCadOcclusion(handle,()=>state().mode!=="baseline" && state().quality==="high");
  const movers=nodes().filter(n=>n.params?.kind==='door').map(n=>engine.getObject(n.id)?.userData.setDoorProgress).filter(Boolean);
  if(!host && movers.length){
    let progress=new URLSearchParams(location.search).get('doors')==='closed'?0:1;
    let target=progress, last=0;
    const announce=()=>{if(parent!==window)parent.postMessage({type:'cad-door-state',open:!!target},'*')};
    const set=(open:boolean)=>{target=open?1:0;last=performance.now();announce();renderLoop.invalidate()};
    const key=(e:KeyboardEvent)=>{
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]')))return;
      if(e.key.toLowerCase()==='d')set(!target);
    };
    const receive=(e:MessageEvent)=>{
      if(e.source===parent&&parent!==window&&e.data?.type==='cad-door-set'&&typeof e.data.open==='boolean')set(e.data.open);
    };
    const stop=renderLoop.onFrame(()=>{
      if(progress===target)return;
      const now=performance.now(),step=(now-last)/650;last=now;
      progress=target?Math.min(1,progress+step):Math.max(0,progress-step);
      const value=progress*progress*(3-2*progress);
      for(const move of movers)move(value);
    },()=>progress!==target);
    window.addEventListener('keydown',key);
    window.addEventListener('message',receive);
    handle.onDispose(()=>{stop();window.removeEventListener('keydown',key);window.removeEventListener('message',receive)});
  }
  if (!host && !initial.isEmpty() && !state().framed) fit();
  if (managed) {
    updateDepth();
    c.addEventListener("change", updateDepth);
  }
  handle.onDispose(() => {
    if (managed) c.removeEventListener("change", updateDepth);
    off();
    offCreated();
    floor.removeFromParent();
    floor.geometry.dispose();
    floor.material.dispose();
    texture.dispose();
    ao.dispose();
    outline.dispose();
    for (const o of [...lines, ...shades]) {
      o.removeFromParent();
      o.geometry.dispose();
    }
  });
}
