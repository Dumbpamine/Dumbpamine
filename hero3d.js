import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const canvas = document.getElementById('hero3d');
const host = canvas.parentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  document.documentElement.classList.add('no-webgl');
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 14, 34);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

/* lights */
scene.add(new THREE.AmbientLight(0xffffff, 0.25));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(4, 8, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
scene.add(key);
const redGlow = new THREE.PointLight(0xff0b0b, 40, 14, 1.6);
redGlow.position.set(-3, 1.5, 3);
scene.add(redGlow);
const rim = new THREE.DirectionalLight(0xff3030, 1.4);
rim.position.set(-6, 2, -6);
scene.add(rim);

/* logo: 3x3 viewfinder grid */
const ON = ['0,0', '0,1', '1,0', '1,2', '2,1', '2,2'];
const logo = new THREE.Group();
scene.add(logo);
const geo = new RoundedBoxGeometry(1, 1, 1, 4, 0.08);
const redMat = new THREE.MeshStandardMaterial({ color: 0xff0b0b, emissive: 0x7a0000, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.15 });
const offMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.1 });
const cubes = [];
const STEP = 1.18;
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 3; c++) {
    const on = ON.includes(r + ',' + c);
    const m = new THREE.Mesh(geo, on ? redMat : offMat.clone());
    const depth = on ? 1 : 0.35;
    m.scale.set(1, 1, depth);
    m.position.set((c - 1) * STEP, (1 - r) * STEP, on ? 0 : -0.32);
    m.castShadow = m.receiveShadow = true;
    m.userData = { on, baseZ: m.position.z, depth, phase: (r * 3 + c) * 0.7, lift: 0, target: 0 };
    logo.add(m);
    cubes.push(m);
  }
}

/* edges on red cubes for a crisp terminal look */
const edgeMat = new THREE.LineBasicMaterial({ color: 0xff5c5c, transparent: true, opacity: 0.35 });
cubes.filter(m => m.userData.on).forEach(m => m.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)), edgeMat)));

/* floor grid */
const grid = new THREE.GridHelper(60, 60, 0x3a0a0a, 0x161616);
grid.position.y = -2.6;
scene.add(grid);
const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.45 }));
shadowFloor.rotation.x = -Math.PI / 2;
shadowFloor.position.y = -2.59;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);

/* data particles drifting upward */
const N = 420;
const pos = new Float32Array(N * 3);
const speed = new Float32Array(N);
for (let i = 0; i < N; i++) {
  pos[i * 3] = (Math.random() - 0.5) * 24;
  pos[i * 3 + 1] = Math.random() * 12 - 3;
  pos[i * 3 + 2] = (Math.random() - 0.5) * 16 - 3;
  speed[i] = 0.004 + Math.random() * 0.012;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xff2a2a, size: 0.05, transparent: true, opacity: 0.7, depthWrite: false }));
scene.add(particles);

/* interaction */
const mouse = new THREE.Vector2(0, 0);
const smooth = new THREE.Vector2(0, 0);
const ray = new THREE.Raycaster();
let pointerIn = false;
addEventListener('pointermove', e => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  pointerIn = e.clientY >= rect.top && e.clientY <= rect.bottom;
});
let spin = 0;
canvas.addEventListener('pointerdown', () => { spin += Math.PI * 2; });

let scrollY = 0;
addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });

let layout = { x: 2.6, scale: 1 };
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const narrow = w < 900;
  layout = narrow ? { x: 0, y: 3.1, scale: 0.55 } : { x: 2.9, y: 0.1, scale: 1 };
  camera.position.set(0, 0.6, narrow ? 13 : 11);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);
resize();

/* render only while visible */
let visible = true;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);

const clock = new THREE.Clock();
let spinNow = 0;
function frame() {
  requestAnimationFrame(frame);
  if (!visible) return;
  const t = clock.getElapsedTime();
  const motion = reduce ? 0 : 1;

  smooth.lerp(mouse, 0.06);
  spinNow += (spin - spinNow) * 0.05;
  const scrollK = Math.min(scrollY / host.clientHeight, 1);

  logo.position.set(layout.x, layout.y + Math.sin(t * 0.8) * 0.12 * motion + scrollK * 1.5, 0);
  logo.scale.setScalar(layout.scale);
  logo.rotation.y = -0.45 + smooth.x * 0.55 + Math.sin(t * 0.35) * 0.12 * motion + spinNow + scrollK * 1.2;
  logo.rotation.x = 0.18 - smooth.y * 0.35 + scrollK * 0.5;

  /* hover lift */
  ray.setFromCamera(mouse, camera);
  const hit = pointerIn ? ray.intersectObjects(cubes, false)[0] : null;
  canvas.style.cursor = hit ? 'pointer' : '';
  cubes.forEach(m => {
    const u = m.userData;
    u.target = hit && hit.object === m ? 0.9 : 0;
    u.lift += (u.target - u.lift) * 0.12;
    const wave = u.on ? Math.sin(t * 1.6 + u.phase) * 0.12 * motion : 0;
    m.position.z = u.baseZ + u.lift + wave;
    if (!u.on) m.material.emissive.setRGB(u.lift * 0.5, 0, 0);
  });
  redGlow.intensity = 34 + Math.sin(t * 2) * 8 * motion;

  /* particles */
  const p = pGeo.attributes.position.array;
  for (let i = 0; i < N; i++) {
    p[i * 3 + 1] += speed[i] * motion;
    if (p[i * 3 + 1] > 9) p[i * 3 + 1] = -3;
  }
  pGeo.attributes.position.needsUpdate = true;
  grid.position.z = (t * 0.6 * motion) % 1;

  renderer.render(scene, camera);
}
frame();
document.documentElement.classList.add('webgl-ready');
