import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const canvas = document.getElementById('scene');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 900px)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-webgl');
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
renderer.setClearColor(0x000000, 1);

const RED = new THREE.Color(0xff0b0b);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.018);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);

const SPEED = reduce ? 0 : 6;      // world units per second scrolling toward the camera
const FAR = -160, NEAR = 14;

/* ---------- neon grid floor ---------- */
const floorMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uColor: { value: RED } },
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 vW;
    void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform float uTime; uniform vec3 uColor; varying vec3 vW;
    float grid(vec2 p, float w){ vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p); return 1.0 - min(min(g.x, g.y) / w, 1.0); }
    void main(){
      vec2 p = vec2(vW.x, vW.z - uTime);
      float minor = grid(p / 2.0, 1.0) * 0.35;
      float major = grid(p / 10.0, 1.6);
      float d = length(vW.xz - vec2(0.0, 8.0));
      float fade = exp(-d * 0.022);
      float lane = smoothstep(1.2, 0.0, abs(vW.x)) * 0.25;
      vec3 col = uColor * (minor * 0.8 + major * 1.4 + lane * 0.6) * fade;
      gl_FragColor = vec4(col, (minor + major + lane) * fade);
    }`
});
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), floorMat);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const horizon = new THREE.Mesh(new THREE.PlaneGeometry(400, 0.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2020).multiplyScalar(1.5), fog: false, toneMapped: false }));
horizon.position.set(0, 0.1, FAR - 20);
scene.add(horizon);

/* ---------- candlestick skyline ---------- */
const PER_SIDE = small ? 40 : 70;
const COUNT = PER_SIDE * 2;
const SPAN = NEAR - FAR;
const SPACING = SPAN / PER_SIDE;
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const bodies = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), COUNT);
const wicks = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), COUNT);
scene.add(bodies, wicks);

const BULL = new THREE.Color(0x202020), BEAR = new THREE.Color(0xff0b0b).multiplyScalar(0.9);
const WICK_BULL = new THREE.Color(0xd8d8d8).multiplyScalar(1.3), WICK_BEAR = new THREE.Color(0xff3030).multiplyScalar(1.5);
const walk = [6, 6];
function nextCandle(side) {
  const open = walk[side];
  const close = Math.min(14, Math.max(1.5, open + (Math.random() - 0.48) * 2.4));
  walk[side] = close;
  return { open, close, hi: Math.max(open, close) + Math.random() * 1.2, lo: Math.max(0.2, Math.min(open, close) - Math.random() * 1.2) };
}
const candles = [];
for (let s = 0; s < 2; s++) for (let i = 0; i < PER_SIDE; i++) candles.push({ side: s, z: FAR + i * SPACING, ...nextCandle(s) });

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
function placeCandles() {
  candles.forEach((c, i) => {
    const x = (c.side ? 1 : -1) * 11;
    m4.compose(v.set(x, (c.open + c.close) / 2, c.z), q, sc.set(1.1, Math.max(0.25, Math.abs(c.close - c.open)), 1.1));
    bodies.setMatrixAt(i, m4);
    m4.compose(v.set(x, (c.hi + c.lo) / 2, c.z), q, sc.set(0.12, c.hi - c.lo, 0.12));
    wicks.setMatrixAt(i, m4);
    const bull = c.close >= c.open;
    bodies.setColorAt(i, bull ? BULL : BEAR);
    wicks.setColorAt(i, bull ? WICK_BULL : WICK_BEAR);
  });
  bodies.instanceMatrix.needsUpdate = wicks.instanceMatrix.needsUpdate = true;
  bodies.instanceColor.needsUpdate = wicks.instanceColor.needsUpdate = true;
}
placeCandles();

/* ---------- price light-trail: a glowing wall whose top edge is a price line ---------- */
const TP = 180;
const T_NEAR = 2;
const tStep = (T_NEAR - FAR) / (TP - 1);
const prices = [];
let p0 = 1.6;
for (let i = 0; i < TP; i++) { p0 = Math.min(3.2, Math.max(0.5, p0 + (Math.random() - 0.5) * 0.3)); prices.push(p0); }
const tPos = new Float32Array(TP * 6), tCol = new Float32Array(TP * 6), tIdx = [];
for (let i = 0; i < TP - 1; i++) { const a = i * 2; tIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
for (let i = 0; i < TP; i++) {
  const u = i / (TP - 1);                                   // 0 far .. 1 near
  const f = Math.min(1, u * 6) * Math.pow(1 - u, 1.2) * 3.2; // fade in from horizon, fade out before camera
  tCol.set([0, 0, 0], i * 6); tCol.set([1.2 * f, 0.04 * f, 0.04 * f], i * 6 + 3);
}
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
trailGeo.setIndex(tIdx);
const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
trail.frustumCulled = false;
scene.add(trail);
const edgePos = new Float32Array(TP * 3);
const edgeGeo = new THREE.BufferGeometry();
edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
const edge = new THREE.Line(edgeGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(0xff5050).multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.9 }));
edge.frustumCulled = false;
scene.add(edge);
let tOff = 0;
function updateTrail() {
  for (let i = 0; i < TP; i++) {
    const z = FAR + i * tStep + tOff;
    const x = Math.sin((z - floorMat.uniforms.uTime.value) * 0.05) * 1.2;
    tPos.set([x, 0, z, x, prices[i], z], i * 6);
    edgePos.set([x, prices[i], z], i * 3);
  }
  trailGeo.attributes.position.needsUpdate = edgeGeo.attributes.position.needsUpdate = true;
}
updateTrail();

/* ---------- floating logo: 3x3 viewfinder ---------- */
const ON = ['0,0', '0,1', '1,0', '1,2', '2,1', '2,2'];
const logo = new THREE.Group();
scene.add(logo);
const cellGeo = new THREE.BoxGeometry(1, 1, 1);
const edgesGeo = new THREE.EdgesGeometry(cellGeo);
const onMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff0b0b), toneMapped: false });
const offMat = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.85 });
const onEdge = new THREE.LineBasicMaterial({ color: new THREE.Color(0xffb0b0).multiplyScalar(1.5), toneMapped: false });
const offEdge = new THREE.LineBasicMaterial({ color: new THREE.Color(0xff0b0b).multiplyScalar(0.6), toneMapped: false });
const cells = [];
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const on = ON.includes(r + ',' + c);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(cellGeo, on ? onMat : offMat));
  g.add(new THREE.LineSegments(edgesGeo, on ? onEdge : offEdge));
  g.position.set((c - 1) * 1.25, (1 - r) * 1.25, 0);
  g.userData = { on, phase: (r * 3 + c) * 0.6 };
  logo.add(g);
  cells.push(g);
}

/* ---------- dust ---------- */
const DN = small ? 250 : 500;
const dPos = new Float32Array(DN * 3);
for (let i = 0; i < DN; i++) dPos.set([(Math.random() - 0.5) * 60, Math.random() * 20, FAR + Math.random() * SPAN], i * 3);
const dGeo = new THREE.BufferGeometry();
dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
scene.add(new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0xff3030, size: 0.08, transparent: true, opacity: 0.8, depthWrite: false })));

/* ---------- bloom ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.4, 0.55);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- input ---------- */
const mouse = new THREE.Vector2(), sm = new THREE.Vector2();
addEventListener('pointermove', e => mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
let spin = 0, spinNow = 0;
addEventListener('pointerdown', e => { if (!e.target.closest('a,button')) spin += Math.PI * 2; });
let scrollK = 0;
addEventListener('scroll', () => { scrollK = scrollY / innerHeight; }, { passive: true });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = w < 900 ? 72 : 60;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let hidden = false;
document.addEventListener('visibilitychange', () => { hidden = document.hidden; });

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  if (hidden) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const move = SPEED * dt;

  floorMat.uniforms.uTime.value += move;

  candles.forEach(c => { c.z += move; if (c.z > NEAR) Object.assign(c, { z: c.z - SPAN }, nextCandle(c.side)); });
  placeCandles();

  tOff += move;
  while (tOff >= tStep) {
    tOff -= tStep;
    prices.pop();
    prices.unshift(Math.min(3.2, Math.max(0.5, prices[0] + (Math.random() - 0.5) * 0.35)));
  }
  updateTrail();

  for (let i = 0; i < DN; i++) { dPos[i * 3 + 2] += move * 0.6; if (dPos[i * 3 + 2] > NEAR) dPos[i * 3 + 2] = FAR; }
  dGeo.attributes.position.needsUpdate = true;

  sm.lerp(mouse, 0.05);
  const k = Math.min(scrollK, 1.5);
  camera.position.set(sm.x * 1.6, 2.2 + k * 5 + sm.y * 0.6, 12 - k * 4);
  camera.lookAt(sm.x * 0.8, 3.2 - k * 1.5, -30);

  spinNow += (spin - spinNow) * 0.04;
  logo.position.set(0, (small ? 9.6 : 8.4) + Math.sin(t * 0.9) * 0.25, -26);
  logo.scale.setScalar(small ? 1.7 : 2.1);
  logo.rotation.set(0.12 - sm.y * 0.25, Math.sin(t * 0.4) * 0.35 + sm.x * 0.5 + spinNow, 0);
  cells.forEach(g => { g.position.z = g.userData.on ? Math.sin(t * 1.5 + g.userData.phase) * 0.25 * (reduce ? 0 : 1) : -0.2; });

  composer.render();
}
frame();
document.documentElement.classList.add('webgl-ready');
