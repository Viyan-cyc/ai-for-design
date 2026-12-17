// app.js — Three.js white-model viewer. Loads data/building.json, builds scene with Wall component.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/orbit-controls.js';
import { Wall } from './wall.js';

// ---- load building.json ----
const DATA_URL = new URL('../data/building.json', import.meta.url).href;

let scene, camera, renderer, controls;
let building = null;
let nightMode = false;
let floorGroups = {};   // floor code → THREE.Group
let explodeOffset = 0;

init();

async function init() {
  try {
    const resp = await fetch(DATA_URL);
    building = await resp.json();
  } catch (e) {
    document.getElementById('loading').textContent = '无法加载 data/building.json: ' + e.message;
    return;
  }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xedf0f2);

  camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(15, 12, 18);

  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('canvas'), antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 1.5, 0);

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(0xffffff, 0xe0e0e0, 0.6);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 1.0);
  sun.position.set(10, 20, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.userData.sun = sun;
  scene.userData.hemi = hemi;

  // ---- ground ----
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 1.0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- build floors ----
  buildScene();

  // ---- UI ----
  setupUI();

  document.getElementById('loading').classList.add('hidden');

  window.addEventListener('resize', onResize);
  animate();
}

function buildScene() {
  // remove old
  for (const k in floorGroups) { scene.remove(floorGroups[k]); }
  floorGroups = {};

  const floorKeys = Object.keys(building.floors || {});
  for (const f of floorKeys) {
    const F = building.floors[f];
    const Lv = building.levels[f] || { floor: 0, ceil: 2.8 };
    const group = new THREE.Group();
    group.name = 'floor-' + f;
    group.position.y = Lv.floor || 0;

    // walls via Wall component
    if (F.walls && F.walls.length) {
      const wall = new Wall({ walls: F.walls.map(w => ({
        path: w.path, width: w.width, height: w.height,
        close: w.close, hole: w.hole, radius: w.radius,
      })) });
      wall.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      group.add(wall);
    }

    // slab — flat floor plate at y=0 (no thickness, avoids "lid" artifact)
    if (F.slab && F.slab.length) {
      for (const loop of F.slab) {
        const shape = new THREE.Shape();
        // slab coords are [x, z] in world; ShapeGeometry builds in XY then rotateX(-PI/2)
        // maps XY→XZ but flips the sign of the second axis, so use [x, -z] to compensate.
        shape.moveTo(loop[0][0], -loop[0][1]);
        for (let i = 1; i < loop.length; i++) shape.lineTo(loop[i][0], -loop[i][1]);
        shape.closePath();
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.9, side: THREE.DoubleSide }));
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }

    // furniture (simple boxes)
    if (F.furniture && F.furniture.length) {
      const furnMat = new THREE.MeshStandardMaterial({ color: 0xa0a0a0, roughness: 0.8 });
      for (const f2 of F.furniture) {
        if (!f2.pos || !f2.w) continue;
        const w = f2.w || 0.6, d = f2.d || 0.6, h = f2.h || 0.45;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(geo, furnMat);
        mesh.position.set(f2.pos[0], h / 2, f2.pos[1]);
        mesh.rotation.y = (f2.rot || 0) * Math.PI / 180;
        mesh.castShadow = true; mesh.receiveShadow = true;
        group.add(mesh);
      }
    }

    scene.add(group);
    floorGroups[f] = group;
  }
}

function setupUI() {
  // title
  const meta = building.meta || {};
  document.querySelector('#title .kicker').textContent = meta.kicker || meta.typology?.toUpperCase() || '';
  document.querySelector('#title h1').textContent = meta.project || '建筑白模';
  document.querySelector('#title .subtitle').textContent = meta.subtitle || meta.source || '';

  // floor buttons
  const floorsEl = document.getElementById('floors');
  floorsEl.innerHTML = '';
  for (const f of Object.keys(building.floors || {})) {
    const btn = document.createElement('button');
    btn.textContent = f;
    btn.onclick = () => { toggleFloor(f, btn); };
    floorsEl.appendChild(btn);
  }

  // night toggle
  document.getElementById('btn-night').onclick = () => {
    nightMode = !nightMode;
    document.getElementById('btn-night').classList.toggle('active', nightMode);
    if (nightMode) {
      scene.background = new THREE.Color(0x1a1a2e);
      scene.userData.sun.intensity = 0.15;
      scene.userData.sun.color.set(0xffddaa);
      scene.userData.hemi.intensity = 0.15;
    } else {
      scene.background = new THREE.Color(0xedf0f2);
      scene.userData.sun.intensity = 1.0;
      scene.userData.sun.color.set(0xffffff);
      scene.userData.hemi.intensity = 0.6;
    }
  };

  // explode
  document.getElementById('btn-explode').onclick = () => {
    explodeOffset = explodeOffset > 0 ? 0 : 3;
    document.getElementById('btn-explode').classList.toggle('active', explodeOffset > 0);
    const keys = Object.keys(floorGroups);
    keys.forEach((k, i) => {
      const Lv = building.levels[k] || { floor: 0 };
      floorGroups[k].position.y = (Lv.floor || 0) + explodeOffset * (keys.length - 1 - i);
    });
  };

  // top view
  document.getElementById('btn-top').onclick = () => {
    camera.position.set(0, 30, 0.01);
    controls.target.set(0, 0, 0);
  };

  // reset
  document.getElementById('btn-reset').onclick = () => {
    camera.position.set(15, 12, 18);
    controls.target.set(0, 1.5, 0);
  };

  // keyboard
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('btn-night').click(); }
    if (e.code === 'KeyE') document.getElementById('btn-explode').click();
    if (e.code === 'KeyT') document.getElementById('btn-top').click();
    if (e.code === 'KeyR') document.getElementById('btn-reset').click();
  });
}

let hiddenFloors = new Set();
function toggleFloor(f, btn) {
  if (hiddenFloors.has(f)) { hiddenFloors.delete(f); btn.classList.add('active'); floorGroups[f].visible = true; }
  else { hiddenFloors.add(f); btn.classList.remove('active'); floorGroups[f].visible = false; }
  btn.classList.toggle('active'); // default active
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
