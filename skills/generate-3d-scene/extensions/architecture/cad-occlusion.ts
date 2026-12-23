import * as T from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { SceneHandle } from '../../scene/createScene';

// Apply the same occlusion on every requested frame. The render loop owns idle scheduling.
export function installCadOcclusion(handle: SceneHandle, enabled:()=>boolean) {
  const { rendererEngine: engine, scene, camera } = handle.internals;
  const r=engine.renderer;
  if(!r.extensions.has('EXT_color_buffer_float') || new URLSearchParams(location.search).get('ao')==='off')return;
  const pass=new GTAOPass(scene,camera,1,1);
  pass.output=GTAOPass.OUTPUT.Off;
  pass.updateGtaoMaterial({radius:.42,thickness:.24,samples:8,scale:1});
  pass.updatePdMaterial({radius:4,samples:8});
  const blend=new T.ShaderMaterial({
    uniforms:{occlusion:{value:pass.pdRenderTarget.texture}},
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 coord;uniform sampler2D occlusion;void main(){float v=texture2D(occlusion,coord).r;gl_FragColor=vec4(vec3(mix(0.62,1.,v)),1.);}',
    transparent:true,premultipliedAlpha:true,blending:T.MultiplyBlending,depthTest:false,depthWrite:false
  });
  const quad=new FullScreenQuad(blend);
  const original=engine.render;
  const draw:typeof original=function(s,c){
    original.call(engine,s,c);
    if(s!==scene||c!==camera||!enabled()||r.getRenderTarget())return;
    const w=Math.max(1,Math.round(r.domElement.width*.65)),h=Math.max(1,Math.round(r.domElement.height*.65));
    if(pass.pdRenderTarget.width!==w||pass.pdRenderTarget.height!==h)pass.setSize(w,h);
    const hidden:T.Object3D[]=[];
    scene.traverseVisible(o=>{if(o instanceof T.Mesh && (o.material.transparent||o.userData.helper))hidden.push(o)});
    const clear=r.autoClear;
    try{
      hidden.forEach(o=>o.visible=false);
      pass.render(r,pass.pdRenderTarget,pass.pdRenderTarget,0,false);
      r.setRenderTarget(null);
      r.autoClear=false;
      quad.render(r);
    }finally{
      hidden.forEach(o=>o.visible=true);
      r.autoClear=clear;
      r.setRenderTarget(null);
    }
  };
  engine.render=draw;
  handle.onDispose(()=>{
    if(engine.render===draw)engine.render=original;
    pass.dispose();pass.gtaoMaterial.dispose();blend.dispose();quad.dispose();
  });
}
