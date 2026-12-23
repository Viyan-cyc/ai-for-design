import { modules } from './architecture-deps.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const skill = resolve('skills/generate-3d-scene');
const req = createRequire(
  join(modules, '../package.json'),
);
const T = req('three');
const source = readFileSync(join(skill, 'extensions/architecture/shadow-cache.ts'), 'utf8');
const module = { exports: {} };
const code = req('esbuild').transformSync(source, { loader: 'ts', format: 'cjs' }).code;
new Function('module', 'exports', 'require', code)(module, module.exports, req);
const { installShadowCache } = module.exports;

function fixture(viewMode = 'scene') {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  const renderer = { domElement: new EventTarget(), shadowMap: { enabled: true, type: T.PCFShadowMap } };
  const light = new T.DirectionalLight();
  const parent = new T.Group();
  const mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  light.castShadow = mesh.castShadow = true;
  parent.add(mesh);
  scene.add(light, light.target, parent);
  const state = { key: light, calls: 0, requests: 0 };
  const previous = (scene.onBeforeRender = () => {
    state.calls++;
  });
  const disposers = [];
  installShadowCache({
    viewMode,
    internals: {
      scene,
      rendererEngine: { renderer },
      lightEngine: { getLight: () => state.key },
      renderLoop: {
        invalidate: () => {
          state.requests++;
        },
      },
    },
    onDispose(fn) {
      disposers.push(fn);
    },
  });
  const render = () => {
    scene.updateMatrixWorld();
    scene.onBeforeRender(renderer, scene, camera, null);
    const shadow = state.key.shadow;
    const update = shadow.autoUpdate || shadow.needsUpdate;
    shadow.needsUpdate = false;
    shadow.map ??= {};
    return update;
  };
  return {
    scene,
    previous,
    camera,
    renderer,
    light,
    parent,
    mesh,
    state,
    render,
    dispose: () => disposers.forEach((fn) => fn()),
  };
}

test('reuse only while shadow inputs stay unchanged', () => {
  const { render, camera, mesh, parent, light, renderer } = fixture();
  assert(render());
  camera.position.x++;
  camera.zoom = 2;
  assert(!render());
  for (const edit of [
    () => parent.position.x++,
    () => (mesh.rotation.y += 0.1),
    () => (mesh.material.opacity = 0.3),
    () => (mesh.material.alphaTest = 0.2),
    () => (mesh.geometry.attributes.position.needsUpdate = true),
    () => parent.remove(mesh),
    () => parent.add(mesh),
    () => camera.layers.enable(1),
    () => light.target.position.z++,
    () => (light.shadow.map = null),
    () => (light.shadow.needsUpdate = true),
    () => renderer.domElement.dispatchEvent(new Event('webglcontextrestored')),
  ]) {
    edit();
    assert(render(), String(edit));
    assert(!render(), String(edit));
  }
  mesh.customDepthMaterial = new T.MeshDepthMaterial();
  assert(render());
  assert(render());
});

test('lights, renderer mode and previous callback survive replacement and teardown', () => {
  const { render, scene, previous, renderer, light, state, dispose } = fixture();
  render();
  assert.equal(state.calls, 1);
  state.key = new T.DirectionalLight();
  state.key.castShadow = true;
  scene.add(state.key);
  assert(render());
  assert(light.shadow.autoUpdate);
  assert(!render());
  renderer.shadowMap.enabled = false;
  assert(render());
  renderer.shadowMap.enabled = true;
  assert(render());
  assert(!render());
  renderer.shadowMap.type = T.VSMShadowMap;
  assert(render());
  assert(render());
  renderer.shadowMap.type = T.PCFShadowMap;
  assert(render());
  dispose();
  assert(state.key.shadow.autoUpdate);
  assert.equal(scene.onBeforeRender, previous);
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(state.requests, 0);
});

test('map host retains full control of rendering', () => {
  const { scene, previous, light, render } = fixture('map');
  assert.equal(scene.onBeforeRender, previous);
  assert(render());
  assert(light.shadow.autoUpdate);
});
