import * as T from 'three';
import type { SceneHandle } from '../../scene/createScene';

/** The directional shadow depends on the light and casters, not the viewing pose.
 * Three updates world matrices before Scene.onBeforeRender and draws shadows after it.
 * This also sees transient gizmo movement before the editor commits a node change.
 */
export function installShadowCache(handle: SceneHandle) {
  if (handle.viewMode === 'map') return;
  const { scene, lightEngine, rendererEngine, renderLoop } = handle.internals;
  const renderer = rendererEngine.renderer;
  const previous = scene.onBeforeRender;
  let owner: T.DirectionalLight | undefined;
  let originalAuto = true;
  let dirty = true;
  let disposed = false;

  // Reuse the snapshot. Compare exact values rather than rounding small edits.
  const inputs: unknown[] = [];
  const seen = new Set<T.Material>();
  let cursor = 0;
  const track = (value: unknown) => {
    if (inputs[cursor] !== value) {
      dirty = true;
      inputs[cursor] = value;
    }
    cursor++;
  };
  const matrix = (m: T.Matrix4 | T.Matrix3) => {
    for (const value of m.elements) track(value);
  };
  const texture = (t?: T.Texture | null) => {
    track(t);
    if (t) {
      track(t.version);
      matrix(t.matrix);
      if (t instanceof T.VideoTexture) dirty = true;
    }
  };
  const material = (m: T.Material) => {
    track(m);
    if (seen.has(m)) return;
    seen.add(m);
    track(m.visible);
    track(m.version);
    track(m.side);
    track(m.shadowSide);
    track(m.opacity);
    track(m.transparent);
    track(m.alphaTest);
    const surface = m as T.MeshStandardMaterial;
    if (m.alphaTest > 0) texture(surface.map);
    texture(surface.alphaMap);
    if (surface.displacementMap || m.clippingPlanes?.length || m.alphaHash) dirty = true;
  };
  const caster = (object: T.Object3D) => {
    // Lights also set castShadow, but only renderable objects enter the depth pass.
    if (
      !object.castShadow ||
      !(object instanceof T.Mesh || object instanceof T.Line || object instanceof T.Points)
    )
      return;
    if (
      !(object instanceof T.Mesh) ||
      object instanceof T.SkinnedMesh ||
      object instanceof T.InstancedMesh ||
      object instanceof T.BatchedMesh ||
      object.morphTargetInfluences ||
      object.customDepthMaterial
    ) {
      // Geometry driven by animation, instances or custom shaders is not static.
      dirty = true;
      return;
    }
    track(object);
    track(object.layers.mask);
    matrix(object.matrixWorld);
    const g = object.geometry;
    track(g);
    track(g.drawRange.start);
    track(g.drawRange.count);
    const pos = g.attributes.position;
    track(pos);
    track(pos instanceof T.InterleavedBufferAttribute ? pos.data.version : pos?.version);
    track(g.index);
    track(g.index?.version);
    if (Array.isArray(object.material)) {
      for (const m of object.material) material(m);
    } else material(object.material);
  };

  function release() {
    if (owner) {
      owner.shadow.autoUpdate = originalAuto;
      owner.shadow.needsUpdate = true;
      owner = undefined;
    }
    inputs.length = 0;
    dirty = true;
  }

  const before: typeof scene.onBeforeRender = function (...args) {
    previous.apply(scene, args);
    if (disposed) return;
    const [active, , camera] = args;
    const key = lightEngine.getLight('key');
    if (
      active !== renderer ||
      !renderer.shadowMap.enabled ||
      renderer.shadowMap.type === T.VSMShadowMap ||
      !(key instanceof T.DirectionalLight) ||
      !key.castShadow ||
      !key.visible
    ) {
      release();
      return;
    }
    if (owner !== key) {
      release();
      owner = key;
      originalAuto = key.shadow.autoUpdate;
    }
    const shadow = key.shadow;
    shadow.autoUpdate = false;
    cursor = 0;
    track(renderer.shadowMap.type);
    track(camera.layers.mask);
    track(key.layers.mask);
    matrix(key.matrixWorld);
    matrix(key.target.matrixWorld);
    matrix(shadow.camera.projectionMatrix);
    track(shadow.mapSize.x);
    track(shadow.mapSize.y);
    track(shadow.normalBias);
    scene.traverseVisible(caster);
    seen.clear();
    if (dirty || cursor !== inputs.length || !shadow.map) shadow.needsUpdate = true;
    inputs.length = cursor;
    dirty = false;
  };
  const restore = () => {
    dirty = true;
    renderLoop.invalidate();
  };
  scene.onBeforeRender = before;
  renderer.domElement.addEventListener('webglcontextrestored', restore);
  handle.onDispose(() => {
    disposed = true;
    if (scene.onBeforeRender === before) scene.onBeforeRender = previous;
    renderer.domElement.removeEventListener('webglcontextrestored', restore);
    release();
  });
}
