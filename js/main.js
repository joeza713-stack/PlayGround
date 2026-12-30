import * as THREE from 'three';
import {
  clamp, lerp, damp, rand, randInt, pick, TAU, angleDelta, dampAngle, fmt, V3,
  mat, mesh, group, addCircle, addBox, collidesAt, resolveCollisions,
  makeGlowTexture, makeSoftDiscTexture, makeSignTexture, buildInstanced, tuftGeometry,
} from './utils.js';
import { AudioEngine } from './audio.js';
import {
  createPlayer, animatePlayer, createVillager, animateVillager,
  createBoarMesh, createGhostMesh, createChicken,
} from './characters.js';
import {
  createThaiHouse, createSala, createChedi, createRiceBarn,
  createMarketStall, createForestGate, makeLantern,
} from './buildings.js';
import {
  createPond, createFarm, createWoodNodeMesh, createHerbNodeMesh,
  setPlotGrowth, RIPE_AT, createPalm, createBananaPlant, createBambooCluster,
} from './nature.js';

/* ============================================================
   DOM references
   ============================================================ */
const $ = (id) => document.getElementById(id);
const container = $('scene');
const hud = $('hud');
const startScreen = $('startScreen');
const startBtn = $('startBtn');
const startBtnLabel = $('startBtnLabel');
const modal = $('modal');
const modalCard = $('modalCard');
const modalIcon = $('modalIcon');
const modalKicker = $('modalKicker');
const modalTitle = $('modalTitle');
const modalBody = $('modalBody');
const modalActions = $('modalActions');
const promptEl = $('prompt');
const promptText = $('promptText');
const btnInteract = $('btnInteract');
const banner = $('banner');
const bannerKicker = $('bannerKicker');
const bannerTitle = $('bannerTitle');
const toastsEl = $('toasts');
const floatLayer = $('floatLayer');
const enemyBarsEl = $('enemyBars');
const nameplatesEl = $('nameplates');
const zoneTag = $('zoneTag');
const hurtFlash = $('hurtFlash');
const goldFlash = $('goldFlash');
const hpFill = $('hpFill');
const hpText = $('hpText');
const stFill = $('stFill');
const stText = $('stText');
const stBar = $('stBar');
const xpFill = $('xpFill');
const avatarLv = $('avatarLv');
const goldVal = $('goldVal');
const invWood = $('invWood');
const invHerb = $('invHerb');
const invSeeds = $('invSeeds');
const invRice = $('invRice');
const invTonic = $('invTonic');
const tonicBtn = $('tonicBtn');
const questTitle = $('questTitle');
const questText = $('questText');
const questProgress = $('questProgress');
const questReady = $('questReady');
const muteBtn = $('muteBtn');
const minimap = $('minimap');
const mapCtx = minimap.getContext('2d');
const MAP_SIZE = 312;

/* ============================================================
   Small helpers
   ============================================================ */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const wrng = mulberry32(20261230);
const wr = (a = 1, b) => (b === undefined ? wrng() * a : a + wrng() * (b - a));
const _v = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _heroPos = new THREE.Vector3(11, 8.4, 26);
const _heroLook = new THREE.Vector3(0.5, 2.8, -2);
const _camStartPos = new THREE.Vector3();
const _camStartLook = new THREE.Vector3();

const glowCache = new Map();
function glowTex(hex) {
  let t = glowCache.get(hex);
  if (!t) { t = makeGlowTexture(hex); glowCache.set(hex, t); }
  return t;
}
function project(wx, wy, wz) {
  _v.set(wx, wy, wz).applyMatrix4(camera.matrixWorldInverse);
  const inFront = _v.z < -0.08;
  _v.applyMatrix4(camera.projectionMatrix);
  return {
    x: (_v.x * 0.5 + 0.5) * window.innerWidth,
    y: (-_v.y * 0.5 + 0.5) * window.innerHeight,
    visible: inFront && _v.z > -1 && _v.z < 1,
  };
}
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function dist2D(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x, az = pts[i].z, bx = pts[i + 1].x, bz = pts[i + 1].z;
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/* ============================================================
   Renderer, scene, camera, sky & light
   ============================================================ */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
container.appendChild(renderer.domElement);
renderer.domElement.setAttribute('aria-label', 'Suan Sawan 3D world');

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9dfc9, 38, 124);
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 420);
camera.position.copy(_heroPos);
camera.lookAt(_heroLook);

const sunDir = new THREE.Vector3(-0.62, 0.44, 0.35).normalize();

function buildSky() {
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color('#3e7ec6') },
      horizonColor: { value: new THREE.Color('#ffd7a0') },
      sunColor: { value: new THREE.Color('#fff0c2') },
      sunDir: { value: sunDir.clone() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.56));
        col = mix(col, horizonColor * 0.72, clamp(-h * 2.4, 0.0, 1.0));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * pow(s, 180.0) * 1.5;
        col += sunColor * pow(s, 9.0) * 0.30;
        col = mix(col, vec3(1.0, 0.87, 0.64), pow(s, 3.0) * 0.26);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 28, 14), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex('#ffe2a4'), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  sunGlow.position.copy(sunDir).multiplyScalar(190);
  sunGlow.scale.setScalar(62);
  scene.add(sunGlow);
}
buildSky();

const hemi = new THREE.HemisphereLight('#d7ecff', '#7d6848', 1.12);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd39d', 2.55);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -27;
sun.shadow.camera.right = 27;
sun.shadow.camera.top = 27;
sun.shadow.camera.bottom = -27;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 140;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);
const fillLight = new THREE.DirectionalLight('#8fc7ff', 0.32);
fillLight.position.set(24, 18, -28);
scene.add(fillLight);

/* ============================================================
   World layout data
   ============================================================ */
const colliders = [];
const WOOD_SPOTS = [[-13.6, 15.8], [17.8, 14.6], [-4.2, -18.6], [-16.2, -22.6], [13.6, -24.6], [5.2, -37.2]];
const HERB_SPOTS = [[-7.6, 6.6], [-16.6, 8.4], [3.6, -15.4], [-9.0, -18.6], [15.2, -22.0], [-8.2, -36.2], [10.2, -43.2], [-5.4, 17.4]];
const BOAR_SPOTS = [
  { x: -11, z: -28.6, tier: 1 }, { x: 11.5, z: -29.6, tier: 1 }, { x: 23, z: -30.5, tier: 1 },
  { x: -23, z: -33.5, tier: 1 }, { x: 2.5, z: -50.5, tier: 2 },
];
const GHOST_SPOTS = [
  { x: 0, z: -41.5, tier: 1 }, { x: -17.5, z: -42.5, tier: 1 }, { x: 18.5, z: -43, tier: 1 }, { x: 3.5, z: -57.5, tier: 2 },
];
const CLEARINGS = [
  ...BOAR_SPOTS.map((s) => ({ x: s.x, z: s.z, r: 4.7 })),
  ...GHOST_SPOTS.map((s) => ({ x: s.x, z: s.z, r: 4.7 })),
];
const PATH_DEFS = [
  { pts: [[0, 20], [0, 13], [-0.4, 7.5], [0, 4], [0.3, -2], [0, -10], [0, -20], [1.2, -28], [-0.8, -36], [-2.2, -44], [-1, -52], [0, -60]], w: 3.2, color: '#c9a36c', y: 0.046 },
  { pts: [[0.4, 9.6], [4.5, 10.1], [8.0, 10.1], [9.9, 10.0]], w: 2.4, color: '#c49d68', y: 0.045 },
  { pts: [[-2.0, 4.0], [-4.6, -0.2], [-6.5, -3.4]], w: 2.2, color: '#c49d68', y: 0.045 },
  { pts: [[4.5, 4.0], [9.6, 2.2], [13.8, 0.5]], w: 2.2, color: '#c49d68', y: 0.045 },
  { pts: [[-2.4, 4.0], [-5.4, 7.0], [-8.1, 9.3]], w: 1.9, color: '#c49d68', y: 0.044 },
];
const paths = [];
const LANTERN_POSTS = [
  [-3.8, 16.5, '#ff9a3d'], [3.8, 16.5, '#ff7a3c'], [-3.8, 10.6, '#ff8f3f'], [3.8, 10.6, '#ff9f45'],
  [-3.7, -10.8, '#ff8d3d'], [3.7, -10.8, '#ff7a3c'], [-3.5, -16.7, '#ff9a3d'], [3.5, -16.7, '#ff8a3f'],
];
const VILLAGE_TREES = [
  ['palm', -5.5, 21.5, 1.05], ['palm', 6.2, 18.4, 0.95], ['palm', -14.7, 14.3, 0.9],
  ['palm', 20.6, 13.6, 1.0], ['palm', -24.0, 2.0, 1.0], ['palm', 23.0, -4.5, 0.95],
  ['banana', 11.2, 1.0, 1.0], ['banana', -12.3, 15.8, 0.95], ['banana', 19.6, 8.0, 0.95],
  ['bamboo', -25.6, -10.5, 0.9], ['bamboo', 21.6, -12.5, 0.92], ['bamboo', 8.6, 15.6, 0.88],
];

/* ============================================================
   World build helpers
   ============================================================ */
const lanterns = [];
const clouds = [];
let pond = null;
let farm = null;
let chediRef = null;
let gateRef = null;

function makeRibbon(points, width, color, y) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'catmullrom', 0.4);
  const pts = curve.getPoints(Math.max(26, points.length * 14));
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    const px = -tz, pz = tx;
    const hw = width / 2;
    pos.push(p.x - px * hw, y, p.z - pz * hw, p.x + px * hw, y, p.z + pz * hw);
    if (i < pts.length - 1) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(color, {
    roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  m.receiveShadow = true;
  m.castShadow = false;
  scene.add(m);
  return { mesh: m, pts: pts.map((p) => ({ x: p.x, z: p.z })) };
}

function distToPaths(x, z) {
  let best = Infinity;
  for (const p of paths) { const d = distToPolyline(x, z, p.pts); if (d < best) best = d; }
  return best;
}

function buildGround() {
  const size = 172, seg = 62;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const cA = new THREE.Color('#78a94d'), cB = new THREE.Color('#8dbd5c'), cC = new THREE.Color('#639747');
  const cHill = new THREE.Color('#4f7f4d'), cHill2 = new THREE.Color('#3f6b49');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let y = 0;
    if (r > 66) {
      const k = r - 66;
      y = Math.pow(k, 1.28) * 0.17 + (Math.sin(x * 0.17) * Math.cos(z * 0.15) + 1) * k * 0.055;
    }
    pos.setY(i, y);
    const n = (Math.sin(x * 0.21 + 1.3) + Math.cos(z * 0.17 - 0.6) + Math.sin((x + z) * 0.09)) / 3;
    const t = clamp(0.5 + n * 0.5, 0, 1);
    if (t < 0.5) tmp.copy(cC).lerp(cA, t * 2); else tmp.copy(cA).lerp(cB, (t - 0.5) * 2);
    if (z < -23) tmp.lerp(cHill, 0.42);
    if (r > 64) tmp.lerp(cHill2, clamp((r - 64) / 26, 0, 1));
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, flatShading: true,
  }));
  ground.receiveShadow = true;
  scene.add(ground);

  // sunlit dirt plaza at the heart of the village
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(6.25, 34), mat('#c9a371', {
    roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.032, 4);
  plaza.receiveShadow = true;
  scene.add(plaza);
  const inlay = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.72, 30), mat('#b48d5c', { roughness: 1 }));
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.set(0, 0.038, 4);
  inlay.receiveShadow = true;
  scene.add(inlay);
  const inlay2 = new THREE.Mesh(new THREE.RingGeometry(4.9, 5.25, 34), mat('#b48d5c', { roughness: 1 }));
  inlay2.rotation.x = -Math.PI / 2;
  inlay2.position.set(0, 0.038, 4);
  inlay2.receiveShadow = true;
  scene.add(inlay2);
  // simple lotus mosaic in the plaza centre
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const petal = new THREE.Mesh(new THREE.CircleGeometry(0.62, 4), mat(i % 2 ? '#d8b985' : '#bf9662', { roughness: 1 }));
    petal.rotation.x = -Math.PI / 2;
    petal.rotation.z = a + Math.PI / 4;
    petal.position.set(Math.cos(a) * 1.05, 0.041, 4 + Math.sin(a) * 1.05);
    petal.receiveShadow = true;
    scene.add(petal);
  }
  const heart = new THREE.Mesh(new THREE.CircleGeometry(0.55, 10), mat('#e0c391', { roughness: 1 }));
  heart.rotation.x = -Math.PI / 2;
  heart.position.set(0, 0.043, 4);
  heart.receiveShadow = true;
  scene.add(heart);

  // forest floor patches
  for (let i = 0; i < 28; i++) {
    const x = wr(-46, 46), z = wr(-62, -23.5);
    if (Math.abs(x) > 47) continue;
    const r = wr(2.6, 6.2);
    const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 9), mat(pick(['#3f6b3f', '#467443', '#39633c', '#4a7846']), {
      roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = wr(0, TAU);
    patch.position.set(x, 0.014 + i * 0.0002, z);
    patch.receiveShadow = true;
    scene.add(patch);
  }
}

function buildVillage() {
  for (const def of PATH_DEFS) paths.push(makeRibbon(def.pts, def.w, def.color, def.y));
  // dirt apron around the farm entrance
  const apron = new THREE.Mesh(new THREE.CircleGeometry(2.5, 14), mat('#b78f60', { roughness: 1 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(9.55, 0.036, 10.02);
  apron.receiveShadow = true;
  scene.add(apron);

  // --- Thai houses ---
  const houseA = createThaiHouse({ roof: '#b94a2c', roofDark: '#8c3420', roofUpper: '#cb5a33', wall: '#f0dfbf', trim: '#1f5c60' });
  houseA.group.position.set(-18, 0, 1);
  scene.add(houseA.group);
  addBox(colliders, -18, 1.3, 3.9, 4.1, 'houseA');
  lanterns.push(...houseA.lanterns);

  const houseB = createThaiHouse({ roof: '#a8392b', roofDark: '#7c281f', roofUpper: '#c45431', wall: '#f4e5c6', trim: '#2b6b68', shutter: '#2f7f84' });
  houseB.group.position.set(16, 0, -7);
  scene.add(houseB.group);
  addBox(colliders, 16, -5.7, 3.9, 4.1, 'houseB');
  lanterns.push(...houseB.lanterns);

  const houseC = createThaiHouse({ roof: '#c0562f', roofDark: '#8e3a22', roofUpper: '#d46c3c', wall: '#ecd6b0', trim: '#71342a', shutter: '#2f6f6b' });
  houseC.group.position.set(-19, 0, -12);
  scene.add(houseC.group);
  addBox(colliders, -19, -10.7, 3.9, 4.1, 'houseC');
  lanterns.push(...houseC.lanterns);

  // --- open sala, home of the elder ---
  const sala = createSala();
  sala.group.position.set(-6.5, 0, -7.0);
  scene.add(sala.group);
  addBox(colliders, -6.5, -6.6, 3.35, 2.95, 'sala');
  lanterns.push(...sala.lanterns);

  // --- golden chedi ---
  chediRef = createChedi();
  chediRef.group.position.set(7.5, 0, -11.0);
  scene.add(chediRef.group);
  addCircle(colliders, 7.5, -11.0, 3.0, 'chedi');

  // --- market stall ---
  const market = createMarketStall();
  market.group.position.set(7.5, 0, 5.0);
  scene.add(market.group);
  addBox(colliders, 7.5, 5.15, 1.95, 0.78, 'market');
  lanterns.push(...market.lanterns);

  // --- forest gate ---
  gateRef = createForestGate();
  gateRef.group.position.set(0, 0, -20);
  scene.add(gateRef.group);
  addBox(colliders, -3.15, -20, 0.58, 0.6, 'gate');
  addBox(colliders, 3.15, -20, 0.58, 0.6, 'gate');
  lanterns.push(...gateRef.lanterns);

  // --- rice barn ---
  const barn = createRiceBarn();
  barn.group.position.set(-20, 0, 17);
  scene.add(barn.group);
  addCircle(colliders, -20, 17, 2.55, 'barn');

  // --- lotus pond ---
  pond = createPond();
  pond.group.position.set(-11.5, 0, 10);
  scene.add(pond.group);
  addCircle(colliders, -11.5, 10, 3.08, 'pond');

  // --- rice farm (fixed coordinates in nature.js) ---
  farm = createFarm();
  scene.add(farm.group);
  for (const fc of farm.fenceColliders) addBox(colliders, fc.cx, fc.cz, fc.hx, fc.hz, 'fence');
  addCircle(colliders, 18.05, 8.55, 0.5, 'scarecrow');
  for (const plot of farm.plots) {
    plot.state = 'empty';
    plot.growth = 0;
    plot.stages.sprout.visible = false;
    plot.stages.green.visible = false;
    plot.stages.ripe.visible = false;
  }

  // --- carved signpost near the south entrance ---
  const signTex = makeSignTexture('BAN SUAN SAWAN', 'Village of the Auspicious Garden', { bgTop: '#1f4f4b', bgBottom: '#10302d', gold: '#ffd57c' });
  const signGroup = new THREE.Group();
  signGroup.position.set(-3.25, 0, 14.0);
  signGroup.rotation.y = 0.08;
  const wood = mat('#4d2d1c', { roughness: 0.9 });
  const woodDark = mat('#332014', { roughness: 0.92 });
  const goldM = mat('#efb648', { metalness: 0.45, roughness: 0.35 });
  signGroup.add(mesh(new THREE.CylinderGeometry(0.11, 0.15, 2.75, 6), wood, { pos: [0, 1.37, 0] }));
  signGroup.add(mesh(new THREE.BoxGeometry(2.5, 0.88, 0.12), woodDark, { pos: [0, 2.16, 0.08] }));
  signGroup.add(mesh(new THREE.BoxGeometry(2.62, 0.08, 0.16), goldM, { pos: [0, 2.65, 0.08] }));
  signGroup.add(mesh(new THREE.BoxGeometry(2.62, 0.08, 0.16), goldM, { pos: [0, 1.67, 0.08] }));
  signGroup.add(mesh(new THREE.PlaneGeometry(2.32, 0.74), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75 }), { pos: [0, 2.16, 0.145], cast: false }));
  signGroup.add(mesh(new THREE.ConeGeometry(0.16, 0.5, 5), mat('#2c7b6a'), { pos: [0, 2.92, 0] }));
  signGroup.add(mesh(new THREE.OctahedronGeometry(0.12, 0), goldM, { pos: [0, 3.22, 0] }));
  scene.add(signGroup);
  addCircle(colliders, -3.25, 14.0, 0.38, 'sign');

  // --- lantern posts along the lanes ---
  for (const [x, z, color] of LANTERN_POSTS) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const sx = Math.sign(x) || 1;
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.85, 6), woodDark, { pos: [0, 1.43, 0] }));
    g.add(mesh(new THREE.BoxGeometry(0.72, 0.09, 0.09), wood, { pos: [-sx * 0.3, 2.68, 0] }));
    g.add(mesh(new THREE.ConeGeometry(0.16, 0.34, 5), mat('#2c6f62'), { pos: [0, 3.05, 0] }));
    g.add(mesh(new THREE.OctahedronGeometry(0.075, 0), goldM, { pos: [0, 3.27, 0] }));
    const lan = makeLantern(color, 0.82);
    lan.group.position.set(-sx * 0.58, 2.26, 0);
    g.add(mesh(new THREE.BoxGeometry(0.025, 0.32, 0.025), woodDark, { pos: [-sx * 0.58, 2.58, 0], cast: false }));
    g.add(lan.group);
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), mat('#c8bca4', { roughness: 0.95 }), { pos: [0, 0.08, 0] }));
    scene.add(g);
    addCircle(colliders, x, z, 0.24, 'post');
    lanterns.push(lan);
  }

  // --- festive bunting over the lane ---
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.36, 0], 3));
  flagGeo.computeVertexNormals();
  const flagCols = ['#d84a35', '#f2b340', '#2d8a8c', '#f6ead0', '#c2508c'];
  const flagMats = flagCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
  function addBunting(z, halfW, y, sag, count) {
    const linePts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      linePts.push(new THREE.Vector3(-halfW + t * halfW * 2, y - Math.sin(t * Math.PI) * sag, z));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    scene.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#5f4327' })));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = -halfW + t * halfW * 2;
      const yy = y - Math.sin(t * Math.PI) * sag;
      const flag = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
      flag.position.set(x, yy, z);
      flag.rotation.y = Math.sin(i * 1.7) * 0.28;
      flag.castShadow = false;
      scene.add(flag);
    }
  }
  addBunting(13.3, 4.0, 4.05, 0.62, 11);
  addBunting(-13.4, 3.8, 4.1, 0.6, 11);
  addBunting(-2.0, 4.6, 4.6, 0.55, 13);

  // --- decorative village trees ---
  for (const [kind, x, z, s] of VILLAGE_TREES) {
    let obj;
    if (kind === 'palm') obj = createPalm(Math.floor(wr(0, 9)), s);
    else if (kind === 'banana') obj = createBananaPlant(Math.floor(wr(0, 9)), s);
    else obj = createBambooCluster(Math.floor(wr(0, 9)), s);
    obj.group.position.set(x, 0, z);
    obj.group.rotation.y = wr(0, TAU);
    scene.add(obj.group);
    addCircle(colliders, x, z, kind === 'bamboo' ? 0.7 : 0.55, kind);
  }

  // --- flower patches ---
  const flowerCols = ['#ffcf5a', '#ff8e6b', '#ffa8c8', '#fff1cf', '#c7a2ff'];
  let placed = 0, tries = 0;
  while (placed < 36 && tries < 400) {
    tries++;
    const x = wr(-23, 23), z = wr(-17, 21);
    if (Math.hypot(x, z - 4) < 6.6) continue;
    if (distToPaths(x, z) < 2.1) continue;
    if (Math.hypot(x + 11.5, z - 10) < 4.4) continue;
    if (collidesAt(x, z, 0.55, colliders)) continue;
    const c = pick(flowerCols);
    const fg = new THREE.Group();
    fg.position.set(x, 0, z);
    const stem = mesh(new THREE.ConeGeometry(0.03, 0.36, 4), mat('#4f8f47'), { pos: [0, 0.18, 0], cast: false });
    fg.add(stem);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + wr(0, 1);
      fg.add(mesh(new THREE.IcosahedronGeometry(0.075, 0), mat(c, { roughness: 0.8, emissive: c, emissiveIntensity: 0.08 }), {
        pos: [Math.cos(a) * 0.075, 0.4, Math.sin(a) * 0.075], cast: false,
      }));
    }
    fg.add(mesh(new THREE.IcosahedronGeometry(0.05, 0), mat('#ffe58a'), { pos: [0, 0.43, 0], cast: false }));
    scene.add(fg);
    placed++;
  }
}

function buildForest() {
  // instanced low-poly forest trees
  const trees = [];
  let attempts = 0;
  while (trees.length < 98 && attempts < 6000) {
    attempts++;
    const x = wr(-46, 46), z = wr(-62.5, -24.2);
    if (Math.abs(x) < 6 && z > -27) continue;
    if (distToPaths(x, z) < 4.3) continue;
    let bad = false;
    for (const c of CLEARINGS) { if (dist2D(x, z, c.x, c.z) < c.r + 1.3) { bad = true; break; } }
    if (bad) continue;
    for (const s of WOOD_SPOTS) if (dist2D(x, z, s[0], s[1]) < 2.6) { bad = true; break; }
    if (bad) continue;
    for (const s of HERB_SPOTS) if (dist2D(x, z, s[0], s[1]) < 2.2) { bad = true; break; }
    if (bad) continue;
    for (const t of trees) if (dist2D(x, z, t.x, t.z) < 3.4) { bad = true; break; }
    if (bad) continue;
    const s = wr(0.82, 1.32);
    const deep = z < -37 && wrng() < 0.42;
    const palette = deep ? ['#2f7c78', '#3a8c86', '#445f9e', '#5d559c', '#2f6c76'] : ['#2f6b3a', '#3b7d43', '#458c4a', '#28603d', '#4d8d45'];
    const col = new THREE.Color(pick(palette));
    trees.push({ x, z, s, col, ry: wr(0, TAU), tilt: wr(-0.05, 0.05), h: wr(0.9, 1.2) });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.55, 5.4, 6);
  trunkGeo.translate(0, 2.7, 0);
  const canopyGeo = new THREE.IcosahedronGeometry(2.25, 1);
  const trunkT = [], trunkC = [], canopyT = [], canopyC = [];
  const browns = ['#5c3d27', '#513421', '#69482e', '#47301f'];
  for (const t of trees) {
    trunkT.push({ x: t.x, y: 0, z: t.z, ry: t.ry, rx: t.tilt, rz: t.tilt * 0.7, s: [t.s, t.s * t.h, t.s] });
    trunkC.push(new THREE.Color(pick(browns)));
    const c1 = t.col.clone().multiplyScalar(wr(0.9, 1.06));
    const c2 = t.col.clone().lerp(new THREE.Color('#7fbf6a'), wr(0.12, 0.32));
    const y1 = 4.5 * t.s * t.h, y2 = 7.0 * t.s * t.h;
    canopyT.push({ x: t.x + wr(-0.3, 0.3), y: y1, z: t.z + wr(-0.3, 0.3), ry: t.ry, rx: wr(-0.15, 0.15), rz: wr(-0.15, 0.15), s: [t.s * 1.62, t.s * 1.24, t.s * 1.62] });
    canopyC.push(c1);
    canopyT.push({ x: t.x + wr(-0.35, 0.35), y: y2, z: t.z + wr(-0.35, 0.35), ry: t.ry + 0.7, rx: wr(-0.2, 0.2), rz: wr(-0.2, 0.2), s: [t.s * 1.14, t.s * 1.0, t.s * 1.14] });
    canopyC.push(c2);
    addCircle(colliders, t.x, t.z, 0.66 * t.s, 'tree');
  }
  buildInstanced(scene, trunkGeo, mat('#ffffff', { roughness: 0.95 }), trunkT, trunkC, { cast: true });
  buildInstanced(scene, canopyGeo, mat('#ffffff', { roughness: 0.94 }), canopyT, canopyC, { cast: false });

  // glowing mushrooms
  const capGeo = new THREE.SphereGeometry(0.2, 7, 4, 0, TAU, 0, Math.PI * 0.52);
  const stemGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.26, 5);
  stemGeo.translate(0, 0.13, 0);
  const capT = [], capC = [], stemT = [], stemC = [];
  const mushroomCols = ['#7ef5df', '#ff9bd6', '#b8a1ff', '#ffe27a'];
  for (let i = 0; i < 26; i++) {
    const x = wr(-42, 42), z = wr(-61, -24);
    if (distToPaths(x, z) < 2.4) { continue; }
    const n = Math.floor(wr(1, 4));
    const baseCol = new THREE.Color(pick(mushroomCols));
    for (let k = 0; k < n; k++) {
      const mx = x + wr(-0.65, 0.65), mz = z + wr(-0.65, 0.65);
      const s = wr(0.75, 1.45);
      stemT.push({ x: mx, y: 0.02, z: mz, ry: 0, s });
      stemC.push(new THREE.Color('#6fa89b'));
      capT.push({ x: mx, y: 0.27 * s, z: mz, ry: wr(0, TAU), rx: wr(-0.15, 0.15), s });
      capC.push(baseCol.clone().multiplyScalar(wr(0.8, 1.1)));
    }
  }
  if (stemT.length) {
    buildInstanced(scene, stemGeo, mat('#ffffff', { roughness: 0.8 }), stemT, stemC, { cast: false });
    buildInstanced(scene, capGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), capT, capC, { cast: false });
  }
}

function buildAmbientLife() {
  // fireflies in the Mystic Wood
  const FF = 140;
  const ffPos = new Float32Array(FF * 3), ffCol = new Float32Array(FF * 3), ffBase = [];
  const ffPalette = [new THREE.Color('#8ef7e3'), new THREE.Color('#ffe38c'), new THREE.Color('#c3a2ff')];
  for (let i = 0; i < FF; i++) {
    const x = wr(-44, 44), z = wr(-61, -23), y = wr(0.5, 4.8);
    ffBase.push({ x, z, y, ph: wr(0, TAU), sp: wr(0.25, 1.1) });
    const c = pick(ffPalette);
    ffCol[i * 3] = c.r; ffCol[i * 3 + 1] = c.g; ffCol[i * 3 + 2] = c.b;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('color', new THREE.BufferAttribute(ffCol, 3));
  const ffMat = new THREE.PointsMaterial({ size: 0.62, map: makeSoftDiscTexture('#ffffff'), vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  // warm golden pollen over the village
  const PO = 46;
  const poPos = new Float32Array(PO * 3), poBase = [];
  for (let i = 0; i < PO; i++) {
    poBase.push({ x: wr(-24, 24), z: wr(-20, 22), y: wr(0.6, 5.0), ph: wr(0, TAU), sp: wr(0.2, 0.7) });
  }
  const poGeo = new THREE.BufferGeometry();
  poGeo.setAttribute('position', new THREE.BufferAttribute(poPos, 3));
  const pollen = new THREE.Points(poGeo, new THREE.PointsMaterial({ size: 0.34, map: makeSoftDiscTexture('#ffe8a8'), color: '#ffe6a6', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  pollen.frustumCulled = false;
  scene.add(pollen);

  // low forest mist
  const mist = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('#c4f2e4'), transparent: true, opacity: wr(0.06, 0.11), depthWrite: false }));
    sp.position.set(wr(-28, 28), wr(1.6, 3.4), wr(-56, -27));
    sp.scale.set(wr(22, 34), wr(6.5, 10), 1);
    scene.add(sp);
    mist.push({ sp, baseX: sp.position.x, ph: wr(0, TAU) });
  }

  // low-poly cloud banks
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#fff2de', roughness: 1, metalness: 0, flatShading: true, fog: false, emissive: 0xffe4c0, emissiveIntensity: 0.18 });
  for (let i = 0; i < 7; i++) {
    const cg = new THREE.Group();
    const n = 3 + Math.floor(wr(0, 3));
    for (let k = 0; k < n; k++) {
      const r = wr(2.8, 4.8);
      cg.add(mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat, {
        pos: [wr(-5, 5), wr(-0.5, 0.8), wr(-2, 2)], scale: [1.8, 0.62, 1.1], cast: false,
      }));
    }
    cg.position.set(wr(-80, 80), wr(44, 58), wr(-110, -40));
    scene.add(cg);
    clouds.push({ group: cg, speed: wr(0.25, 0.7) });
  }

  return { fireflies, ffBase, ffPos, ffGeo, pollen, poBase, poPos, poGeo, mist };
}

function buildMountains() {
  const cols = ['#4c7c67', '#3f6b5c', '#5b8c70', '#396273', '#4a7666'];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + wr(-0.06, 0.06);
    const rad = wr(82, 104);
    const h = wr(17, 36);
    const r = wr(13, 24);
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6, 1), mat(pick(cols), { roughness: 1 }));
    m.position.set(Math.cos(a) * rad, h * 0.36, Math.sin(a) * rad);
    m.rotation.y = wr(0, TAU);
    m.castShadow = false;
    m.receiveShadow = false;
    scene.add(m);
    if (i % 3 === 0) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.38, h * 0.36, 6, 1), mat('#dfe6d2', { roughness: 1 }));
      cap.position.set(m.position.x, h * 0.86, m.position.z);
      cap.rotation.y = m.rotation.y;
      cap.castShadow = false;
      scene.add(cap);
    }
  }
}

function buildGrass() {
  const tuftGeo = tuftGeometry();
  const matGrass = mat('#ffffff', { roughness: 1, side: THREE.DoubleSide });
  const transforms = [], colors = [];
  const palette = [new THREE.Color('#79ad4f'), new THREE.Color('#8cc15b'), new THREE.Color('#5f9746'), new THREE.Color('#6ea84e'), new THREE.Color('#4e8a41')];
  let tries = 0;
  while (transforms.length < 1150 && tries < 9000) {
    tries++;
    const a = wr(0, TAU), rad = Math.sqrt(wrng()) * 63;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad + 2;
    if (distToPaths(x, z) < 2.0) continue;
    if (Math.hypot(x, z - 4) < 6.5) continue;
    const pd = Math.hypot(x + 11.5, z - 10);
    if (pd < 3.9) continue;
    if (collidesAt(x, z, 0.45, colliders)) continue;
    const s = wr(0.75, 1.45);
    transforms.push({ x, y: 0, z, ry: wr(0, TAU), s: [s, s * wr(0.8, 1.3), s] });
    const c = pick(palette).clone().multiplyScalar(wr(0.86, 1.12));
    if (z < -23) c.lerp(new THREE.Color('#3f7a48'), 0.45);
    colors.push(c);
  }
  buildInstanced(scene, tuftGeo, matGrass, transforms, colors, { cast: false });
}

// World construction order matters: colliders first, then scatter.
buildGround();
buildVillage();
buildForest();
const ambient = buildAmbientLife();
buildMountains();
buildGrass();

/* ============================================================
   Player, audio, resources & progression
   ============================================================ */
const audio = new AudioEngine();
const rig = createPlayer();
scene.add(rig.group);

function expForLevel(level) { return Math.round(45 * Math.pow(level, 1.28)); }

const player = {
  x: 0, z: 13.2, heading: Math.PI, vx: 0, vz: 0, speed: 0, phase: 0,
  hp: 100, maxHp: 100, st: 100, maxSt: 100,
  level: 1, exp: 0, expNext: expForLevel(1), gold: 0,
  inv: { wood: 0, herb: 0, seeds: 4, rice: 0, tonic: 1 },
  attackTime: 0, attackDur: 0.4, attackCombo: 0, attackHitDone: false,
  dodgeT: 0, dodgeDur: 0.42, dodgeCd: 0, dodgeDirX: 0, dodgeDirZ: 1,
  invuln: 0, hurtT: 0, hurtDur: 0.28, action: null,
  dead: false, deadT: 0, deadRespawned: false,
  sprinting: false, stRegenDelay: 0,
};

const game = {
  started: false, modalOpen: false, time: 0, ambientTime: 0,
  kills: { boar: 0, ghost: 0 }, questStage: 0, questBase: { boar: 0, ghost: 0 },
  questReadyNow: false, questReadySignaled: false,
  zone: 'village', introT: 1, targetEnemy: null, currentInteraction: null,
  camShake: 0, toastTimer: 0,
};

const QUESTS = [
  {
    id: 'gather', title: 'Auspicious Beginnings',
    text: 'Gather 3 Wood and 3 Mystic Herbs, then bring them to Elder Somchai at the sala.',
    reward: { gold: 40, exp: 35 },
  },
  {
    id: 'boars', title: 'Tusks at the Treeline',
    text: 'Wild boars charge at the edge of the Mystic Wood. Defeat 3 of them for the village.',
    reward: { gold: 70, exp: 70, tonic: 1 },
  },
  {
    id: 'ghosts', title: 'Spirits of the Wood',
    text: 'Krasue ghosts drift beneath the banyan trees. Banish 2 of them from the Mystic Wood.',
    reward: { gold: 150, exp: 130, tonic: 1 },
  },
];
const QUEST_DONE = {
  title: 'Guardian of the Village',
  text: 'The village rests easy. Explore, farm, trade, and keep watch over the Mystic Wood.',
};

/* ============================================================
   Wood nodes, herb nodes, NPCs, chickens, enemies
   ============================================================ */
const woodNodes = WOOD_SPOTS.map(([x, z], i) => {
  const m = createWoodNodeMesh(i);
  m.group.position.set(x, 0, z);
  scene.add(m.group);
  addCircle(colliders, x, z, 0.68, 'wood');
  return { mesh: m, x, z, available: true, respawnAt: 0, appearedAt: -10, baseGlintY: 1.95 };
});

const herbNodes = HERB_SPOTS.map(([x, z], i) => {
  const m = createHerbNodeMesh(i);
  m.group.position.set(x, 0, z);
  scene.add(m.group);
  return { mesh: m, x, z, available: true, respawnAt: 0, appearedAt: -10, baseScale: 1.12 };
});

const NPC_DEFS = [
  { id: 'elder', name: 'Elder Somchai', role: 'elder', tag: 'Village Elder', x: -6.5, z: -7.2, rot: 0, r: 5.4 },
  { id: 'merchant', name: 'Merchant Mali', role: 'merchant', tag: 'Market Trader', x: 7.5, z: 3.95, rot: 0, r: 3.5 },
  { id: 'farmer', name: 'Farmer Suda', role: 'farmer', tag: 'Rice Farmer', x: 8.8, z: 11.7, rot: 1.2, r: 2.5 },
  { id: 'child', name: 'Little Kiet', role: 'child', tag: 'Village Child', x: -4.2, z: 8.6, rot: 0.6, r: 2.4 },
  { id: 'grandma', name: 'Grandma Chan', role: 'grandma', tag: 'Keeper of Stories', x: -12.8, z: 5.2, rot: 0.7, r: 2.5 },
];
const npcs = NPC_DEFS.map((def, i) => {
  const parts = createVillager(def.role, i + 1);
  parts.group.position.set(def.x, 0, def.z);
  parts.group.rotation.y = def.rot;
  scene.add(parts.group);
  addCircle(colliders, def.x, def.z, 0.42, 'npc');
  const plate = document.createElement('div');
  plate.className = 'nameplate';
  plate.innerHTML = `<span class="np-name">${def.name}</span><span class="np-role">${def.tag}</span>`;
  nameplatesEl.appendChild(plate);
  return { ...def, parts, mesh: parts.group, baseRot: def.rot, height: parts.height, plate, plateShown: false };
});

const chickens = [];
{
  const chickenSpots = [[2.2, 8.6], [-3.2, 13.0], [10.2, 1.6], [-8.6, 1.2], [3.4, -2.2], [12.2, 14.2], [1.0, 18.0]];
  const cols = ['#f4ead6', '#e8c27a', '#d9b28a', '#fff3e2', '#cf9b5e', '#f4ead6', '#e8c27a'];
  chickenSpots.forEach(([x, z], i) => {
    const c = createChicken(cols[i]);
    c.group.position.set(x, 0, z);
    scene.add(c.group);
    chickens.push({ mesh: c, group: c.group, body: c.body, x, z, homeX: x, homeZ: z, tx: x, tz: z, heading: wr(0, TAU), timer: wr(0.5, 3), speed: wr(0.65, 1.05), phase: wr(0, TAU), walking: 0 });
  });
}

const ENEMY_DEFS = [
  ...BOAR_SPOTS.map((s) => ({ type: 'boar', ...s })),
  ...GHOST_SPOTS.map((s) => ({ type: 'ghost', ...s })),
];
const enemies = [];
const projectiles = [];
const effects = [];

const ringGeo = new THREE.RingGeometry(1.02, 1.17, 30, 1, 0.25, TAU - 0.5);
const targetRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
  color: '#ffd66e', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
}));
targetRing.rotation.x = -Math.PI / 2;
targetRing.position.y = 0.09;
targetRing.visible = false;
scene.add(targetRing);

function createEnemy(def, index) {
  const isBoar = def.type === 'boar';
  const meshObj = isBoar ? createBoarMesh() : createGhostMesh();
  meshObj.group.position.set(def.x, 0, def.z);
  scene.add(meshObj.group);
  const tier = def.tier || 1;
  const maxHp = isBoar ? (46 + (tier - 1) * 28) : (64 + (tier - 1) * 32);
  const name = isBoar ? (tier > 1 ? 'Fierce Wild Boar' : 'Wild Boar') : (tier > 1 ? 'Ancient Krasue' : 'Krasue Ghost');
  const bar = document.createElement('div');
  bar.className = 'ebar' + (isBoar ? '' : ' ghost');
  bar.style.opacity = '0';
  bar.innerHTML = `<div class="ebar-top"><span class="ename">${name}</span><span class="elv">Lv ${tier}</span></div><div class="ebar-track"><i></i></div>`;
  enemyBarsEl.appendChild(bar);
  return {
    id: index, type: def.type, tier, name, mesh: meshObj,
    x: def.x, z: def.z, homeX: def.x, homeZ: def.z, heading: wr(0, TAU),
    radius: isBoar ? 0.95 : 0.82,
    hp: maxHp, maxHp,
    damage: isBoar ? 11 + (tier - 1) * 4 : 12 + (tier - 1) * 4,
    exp: isBoar ? 24 + (tier - 1) * 12 : 38 + (tier - 1) * 16,
    goldMin: isBoar ? 6 + (tier - 1) * 2 : 10 + (tier - 1) * 3,
    goldMax: isBoar ? 11 + (tier - 1) * 3 : 16 + (tier - 1) * 4,
    speed: isBoar ? 4.25 : 2.65, aggro: isBoar ? 10.5 : 13.5,
    alive: true, state: 'idle', stateT: 0, attackCd: rand(0.4, 1.8), wanderT: rand(0, 2),
    wanderX: def.x, wanderZ: def.z, lungeX: 0, lungeZ: 1, hitFlash: 0, deadT: 0,
    respawnAt: 0, phase: wr(0, TAU), orbitDir: index % 2 ? 1 : -1,
    barEl: bar, barFill: bar.querySelector('i'), barShown: false, lastPct: -1,
  };
}
ENEMY_DEFS.forEach((def, i) => enemies.push(createEnemy(def, i)));

/* ============================================================
   UI icons, modals, shop & dialogue
   ============================================================ */
const ICON = {
  scroll: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2v-17Z"/><path d="M9 8h6M9 12h4"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.4 15.3 12 12 16.6 8.7 12 12 7.4Z"/></svg>`,
  leaf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19.5c0-8.5 5-13.5 14.5-13.5 0 9-5 14-14.5 14"/><path d="M5 19.5c3.2-5.4 6.8-8.6 12-10.6"/></svg>`,
  sprout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-9"/><path d="M12 12C12 7.8 8.8 5 4.5 5c0 4.2 3.2 7 7.5 7Z"/><path d="M12 14c0-3.3 2.6-5.6 6.5-5.6 0 3.3-2.6 5.6-6.5 5.6Z"/></svg>`,
  wood: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.2h11.5a3.3 3.3 0 0 1 0 6.6H4a3.3 3.3 0 0 1 0-6.6Z"/><ellipse cx="15.5" cy="11.5" rx="1.8" ry="3.3"/><path d="M7.5 8.2v6.6"/></svg>`,
  rice: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V7"/><path d="M12 7c-3-1.6-4-4-3.6-4.2C11.5 2.6 12 5 12 7Zm0 0c3-1.6 4-4 3.6-4.2C12.5 2.6 12 5 12 7Z"/><path d="M12 11c-3-.6-5-2.4-5.2-4 2.7-.3 5 1.3 5.2 4Zm0 0c3-.6 5-2.4 5.2-4-2.7-.3-5 1.3-5.2 4Zm0 4.5c-3-.6-5-2.4-5.2-4 2.7-.3 5 1.3 5.2 4Zm0 0c3-.6 5-2.4 5.2-4-2.7-.3-5 1.3-5.2 4Z"/></svg>`,
  tonic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 3.5h5"/><path d="M10.5 3.5v5.2L5.8 17a2.4 2.4 0 0 0 2.1 3.5h8.2a2.4 2.4 0 0 0 2.1-3.5l-4.7-8.3V3.5"/><path d="M7.8 14.5h8.4"/></svg>`,
  heart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7.4-4.6-7.4-10.1A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.4 2.5C19.4 15.4 12 20 12 20Z"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3.5 2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17.1 6.7 20l1.1-6L3.4 9.8l6-.8L12 3.5Z"/></svg>`,
  help: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.6 2.6 0 1 1 3.5 2.4c-.8.4-1.1 1-1.1 1.9"/><circle cx="12" cy="17.1" r="1" fill="currentColor" stroke="none"/></svg>`,
};
const SHOP_BUY = [
  { id: 'seeds', name: 'Rice Seeds', desc: 'Plant in the tilled beds beside the farm fence.', price: 10, icon: 'sprout' },
  { id: 'tonic', name: 'Healing Tonic', desc: 'Restores 55 HP. Press Q to drink.', price: 35, icon: 'tonic' },
];
const SHOP_SELL = [
  { id: 'wood', name: 'Firewood', desc: 'Sturdy logs from the village edge.', price: 8, icon: 'wood' },
  { id: 'herb', name: 'Mystic Herb', desc: 'A softly glowing forest herb.', price: 14, icon: 'leaf' },
  { id: 'rice', name: 'Golden Rice', desc: 'Sweet rice from your own beds.', price: 16, icon: 'rice' },
];

function setText(el, v) { if (el && el.__v !== v) { el.__v = v; el.textContent = v; } }
function flashOverlay(el) { el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); }

function showToast(text, kind = '', ms = 2200) {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = `<span class="dot"></span><span>${text}</span>`;
  toastsEl.appendChild(t);
  while (toastsEl.children.length > 4) toastsEl.removeChild(toastsEl.firstChild);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 340); }, ms);
}

function spawnFloat(wx, wy, wz, text, cls = '') {
  const pr = project(wx, wy, wz);
  if (!pr.visible) return;
  if (pr.x < -60 || pr.x > window.innerWidth + 60 || pr.y < -60 || pr.y > window.innerHeight + 60) return;
  const el = document.createElement('div');
  el.className = 'float-num ' + cls;
  el.style.left = pr.x + 'px';
  el.style.top = pr.y + 'px';
  el.textContent = text;
  floatLayer.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

let bannerTimer = 0;
function showBanner(kicker, title, kind = '') {
  bannerKicker.textContent = kicker;
  bannerTitle.textContent = title;
  banner.className = 'banner show ' + kind;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { banner.className = 'banner ' + kind; }, 2800);
}

function bumpChip(id) {
  const chip = document.querySelector(`.inv-chip[data-item="${id}"]`);
  if (!chip) return;
  chip.classList.remove('bump');
  void chip.offsetWidth;
  chip.classList.add('bump');
}

function updateBars() {
  const p = player;
  setText(hpText, `${Math.ceil(p.hp)} / ${p.maxHp}`);
  hpFill.style.width = clamp((p.hp / p.maxHp) * 100, 0, 100) + '%';
  setText(stText, `${Math.floor(p.st)}`);
  stFill.style.width = clamp((p.st / p.maxSt) * 100, 0, 100) + '%';
  stBar.classList.toggle('low', p.st < 26);
  xpFill.style.width = clamp((p.exp / p.expNext) * 100, 0, 100) + '%';
}

function updateHUD() {
  const p = player;
  setText(avatarLv, String(p.level));
  setText(goldVal, fmt(p.gold));
  setText(invWood, fmt(p.inv.wood));
  setText(invHerb, fmt(p.inv.herb));
  setText(invSeeds, fmt(p.inv.seeds));
  setText(invRice, fmt(p.inv.rice));
  setText(invTonic, fmt(p.inv.tonic));
  tonicBtn.classList.toggle('ready', p.inv.tonic > 0 && p.hp < p.maxHp * 0.85);
  updateBars();
  updateQuestHUD();
}

function getQuestState() {
  const p = player;
  if (game.questStage >= QUESTS.length) return { title: QUEST_DONE.title, text: QUEST_DONE.text, pills: [], ready: false, done: true };
  const q = QUESTS[game.questStage];
  if (q.id === 'gather') {
    const w = Math.min(3, p.inv.wood), h = Math.min(3, p.inv.herb);
    return { title: q.title, text: q.text, pills: [{ label: `Wood ${w}/3`, done: w >= 3 }, { label: `Herbs ${h}/3`, done: h >= 3 }], ready: w >= 3 && h >= 3 };
  }
  if (q.id === 'boars') {
    const n = clamp(game.kills.boar - game.questBase.boar, 0, 3);
    return { title: q.title, text: q.text, pills: [{ label: `Boars ${n}/3`, done: n >= 3 }], ready: n >= 3 };
  }
  const n = clamp(game.kills.ghost - game.questBase.ghost, 0, 2);
  return { title: q.title, text: q.text, pills: [{ label: `Ghosts ${n}/2`, done: n >= 2 }], ready: n >= 2 };
}

function updateQuestHUD() {
  const s = getQuestState();
  setText(questTitle, s.title);
  setText(questText, s.text);
  const html = s.pills.map((p) => `<span class="q-pill${p.done ? ' done' : ''}">${p.label}</span>`).join('');
  if (questProgress.__html !== html) { questProgress.__html = html; questProgress.innerHTML = html; }
  questReady.hidden = !s.ready;
  const was = game.questReadyNow;
  game.questReadyNow = s.ready;
  if (!s.ready) { game.questReadySignaled = false; return; }
  if (!was && !game.questReadySignaled) {
    game.questReadySignaled = true;
    if (game.started) {
      audio.questReady();
      showToast('Objective complete — return to Elder Somchai', 'gold', 2800);
    }
  }
}

/* ---------------- modal ---------------- */
function openModal({ icon = 'scroll', kicker = '', title = '', body = '', actions = '', onClose = null }) {
  modalIcon.innerHTML = ICON[icon] || ICON.scroll;
  modalKicker.textContent = kicker;
  modalTitle.textContent = title;
  modalBody.innerHTML = body;
  modalActions.innerHTML = actions;
  modal.classList.remove('hidden');
  game.modalOpen = true;
  modal.__onClose = onClose;
  audio.uiClick();
}
function closeModal() {
  if (!game.modalOpen) return;
  modal.classList.add('hidden');
  game.modalOpen = false;
  const cb = modal.__onClose;
  modal.__onClose = null;
  if (cb) cb();
  audio.uiClick();
}

function shopHTML() {
  const buyRows = SHOP_BUY.map((it) => `
    <div class="shop-row">
      <div class="s-ico">${ICON[it.icon]}</div>
      <div class="s-info"><div class="s-name">${it.name}</div><div class="s-desc">${it.desc}</div></div>
      <div class="s-price">${ICON.coin} ${it.price}</div>
      <button class="btn small primary" data-buy="${it.id}" ${player.gold < it.price ? 'disabled' : ''}>Buy</button>
    </div>`).join('');
  const sellRows = SHOP_SELL.map((it) => `
    <div class="shop-row">
      <div class="s-ico">${ICON[it.icon]}</div>
      <div class="s-info"><div class="s-name">${it.name}</div><div class="s-desc">${it.desc}</div></div>
      <div class="s-price">${ICON.coin} ${it.price}</div>
      <button class="btn small ghost" data-sell="${it.id}" ${player.inv[it.id] <= 0 ? 'disabled' : ''}>Sell (${player.inv[it.id]})</button>
    </div>`).join('');
  return `
    <p>“Warm greetings, Niran! Seeds for the beds, tonics for the road — and I pay fair gold for whatever the land gives you.”</p>
    <div class="shop-head"><span>Buy</span><span>${ICON.coin} ${fmt(player.gold)} gold</span></div>
    <div class="shop-grid">${buyRows}</div>
    <div class="shop-head"><span>Sell</span><span>Your satchel</span></div>
    <div class="shop-grid">${sellRows}</div>
    <p class="dim" style="margin-top:12px">Tip: sell wood, herbs and rice here to save up for seeds and tonics.</p>`;
}

function openShop() {
  openModal({
    icon: 'coin', kicker: 'Market Stall', title: 'Merchant Mali', body: shopHTML(),
    actions: `<button class="btn primary" data-act="close">Leave stall</button>`,
  });
}
function refreshShop() {
  modalBody.innerHTML = shopHTML();
  updateHUD();
}

function elderDialogue() {
  if (game.questStage >= QUESTS.length) {
    openModal({
      icon: 'scroll', kicker: 'Village Elder', title: 'Elder Somchai',
      body: `<p>“The sala is quiet, the chedi shines, and the wood keeps its old peace. You have done well, Niran.”</p><p class="dim">The village will remember your name. Rest when you need to — the market and the rice beds are always open to you.</p>`,
      actions: `<button class="btn primary" data-act="close">Take my leave</button>`,
    });
    return;
  }
  const q = QUESTS[game.questStage];
  const prog = getQuestState();
  const stageTexts = [
    `<p>“Ah, Niran. The evening lamps are lit, yet the shrine wants tending. Bring me <span class="hl">3 Wood</span> from the village edge and <span class="hl">3 Mystic Herbs</span> from the grass and forest.”</p>`,
    `<p>“The wild boars grow bold at the treeline. Take your dha through the old gate and defeat <span class="hl">3 Wild Boars</span>. Mind their charge — dodge with Space and strike while they recover.”</p>`,
    `<p>“Krasue spirits have drifted beneath the banyan trees. They keep their distance and hurl ghost-fire. Close the gap and banish <span class="hl">2 Krasue Ghosts</span>.”</p>`,
  ];
  const readyTexts = [
    `<p>“Wood and herbs, gathered with care. The spirits will smile on Ban Suan Sawan tonight.”</p>`,
    `<p>“The treeline is quiet again. You carry your blade well, Niran.”</p>`,
    `<p>“The wood breathes easier without those restless spirits. You are a true guardian of the village.”</p>`,
  ];
  if (prog.ready) {
    const rewardParts = [];
    if (q.reward.gold) rewardParts.push(`${q.reward.gold} gold`);
    if (q.reward.exp) rewardParts.push(`${q.reward.exp} EXP`);
    if (q.reward.tonic) rewardParts.push(`${q.reward.tonic} Healing Tonic`);
    openModal({
      icon: 'scroll', kicker: 'Village Elder', title: 'Elder Somchai',
      body: `${readyTexts[game.questStage]}<p class="dim">Reward: ${rewardParts.join(' · ')}</p>`,
      actions: `<button class="btn primary" data-act="turnin">Complete quest</button><button class="btn ghost" data-act="close">Not yet</button>`,
    });
  } else {
    openModal({
      icon: 'scroll', kicker: 'Village Elder', title: 'Elder Somchai',
      body: `${stageTexts[game.questStage]}<p class="dim">${q.title} — ${q.text}</p>`,
      actions: `<button class="btn primary" data-act="close">I will see to it</button>`,
    });
  }
}

function interactNPC(npc) {
  if (npc.id === 'elder') { elderDialogue(); return; }
  if (npc.id === 'merchant') { openShop(); return; }
  if (npc.id === 'farmer') {
    const ripeCount = farm.plots.filter((p) => p.state === 'ripe').length;
    const growing = farm.plots.filter((p) => p.state === 'growing').length;
    openModal({
      icon: 'sprout', kicker: 'Rice Farmer', title: 'Farmer Suda',
      body: `<p>“The rice loves this warm sun. Use seeds on the tilled beds, and when the stalks turn gold, harvest them before the birds notice.”</p>${ripeCount ? `<p class="hl">${ripeCount} bed${ripeCount > 1 ? 's are' : ' is'} ripe for harvest.</p>` : growing ? `<p class="hl">${growing} bed${growing > 1 ? 's are' : ' is'} growing nicely.</p>` : ''}<p class="dim">You carry ${player.inv.seeds} seed${player.inv.seeds === 1 ? '' : 's'} and ${player.inv.rice} rice.</p>`,
      actions: `<button class="btn primary" data-act="close">Thanks, Suda</button>`,
    });
    return;
  }
  if (npc.id === 'child') {
    openModal({
      icon: 'star', kicker: 'Village Child', title: 'Little Kiet',
      body: `<p>“Phi Niran! I saw a Krasue ghost floating near the old gate last night — all glowing and whooshy! Grandma says they only come out near the big trees beyond the gate.”</p><p class="dim">“When I grow up, I want a sword just like yours!”</p>`,
      actions: `<button class="btn primary" data-act="close">I'll keep watch</button>`,
    });
    return;
  }
  openModal({
    icon: 'heart', kicker: 'Keeper of Stories', title: 'Grandma Chan',
    body: `<p>“In my day we left sticky rice and marigolds at the sala for the spirits. Elder Somchai still keeps the old ways.”</p><p>“Bring him what the land gives you, child, and the whole village will prosper. And mind the ghosts — they fear a steady heart and a bright blade.”</p>`,
    actions: `<button class="btn primary" data-act="close">Thank you, Grandma</button>`,
  });
}

function openHelp() {
  openModal({
    icon: 'help', kicker: 'Field Guide', title: 'How to Play',
    body: `
      <p><span class="hl">Move</span> with WASD or the left joystick. Hold Shift to sprint, press Space to dodge through attacks, and drag the mouse or screen to orbit the camera.</p>
      <p><span class="hl">Fight</span> with J, left-click or the Attack button. Press again mid-swing to chain a three-hit combo. A gold ring marks the nearest enemy; the third strike hits in a wide arc.</p>
      <p><span class="hl">Interact</span> with E or the Use button: talk to villagers, gather wood and mystic herbs, plant and harvest rice, and trade at the market stall.</p>
      <p><span class="hl">Survive</span> by drinking a Healing Tonic with Q. If you fall, the village shrine restores you — though you may lose a little gold on the way back. Complete Elder Somchai's quests to grow stronger.</p>
      <p class="dim">Sell firewood, herbs and golden rice to Merchant Mali for gold, then invest in seeds and tonics.</p>`,
    actions: `<button class="btn primary" data-act="close">Got it</button>`,
  });
}

/* ============================================================
   Control DOM references & transient state
   ============================================================ */
const joyZone = $('joyZone');
const joyKnob = $('joyKnob');
const btnAttack = $('btnAttack');
const btnDodge = $('btnDodge');
const helpBtn = $('helpBtn');
const promptKeyEl = $('promptKey');

const isTouch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
if (isTouch) document.body.classList.add('touch');

const keys = new Set();
const touchMove = { x: 0, y: 0 };
let joyPointer = null, joyCx = 0, joyCy = 0;

const cam = { yaw: 0, pitch: 0.31, dist: 8.8 };
const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _finalLook = new THREE.Vector3();

let forestVisited = false;
const FARM_GROW_TIME = 26;

/* ============================================================
   Particles, rings & ghost-fire projectiles
   ============================================================ */
function spawnBurst(x, y, z, color, count = 10, opts = {}) {
  if (effects.length > 170) return;
  const tex = glowTex(color);
  const spread = opts.spread ?? 0.35;
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: opts.opacity ?? 0.95,
      blending: opts.blending ?? THREE.AdditiveBlending, depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const a = rand(0, TAU), r = rand(0, spread);
    const base = rand(opts.sizeMin ?? 0.24, opts.sizeMax ?? 0.58);
    sp.position.set(x + Math.cos(a) * r, y + rand(-0.08, opts.up ?? 0.35), z + Math.sin(a) * r);
    sp.scale.setScalar(base);
    scene.add(sp);
    const spd = rand(opts.speedMin ?? 1.1, opts.speedMax ?? 3.4);
    const horiz = opts.horiz ?? 1;
    const life = rand(opts.lifeMin ?? 0.32, opts.lifeMax ?? 0.78);
    effects.push({
      kind: 'sprite', sp, mat, vx: Math.cos(a) * spd * horiz, vy: rand(opts.vyMin ?? 1.0, opts.vyMax ?? 3.2),
      vz: Math.sin(a) * spd * horiz, life, maxLife: life, grav: opts.grav ?? 5.4, base, opacity: opts.opacity ?? 0.95,
    });
  }
}

const fxRingGeo = new THREE.RingGeometry(0.84, 1.0, 44);
fxRingGeo.rotateX(-Math.PI / 2);
function spawnRing(x, z, color, endScale = 4.5, dur = 0.65, y = 0.075) {
  const m = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const r = new THREE.Mesh(fxRingGeo, m);
  r.position.set(x, y, z);
  r.scale.setScalar(0.5);
  scene.add(r);
  effects.push({ kind: 'ring', mesh: r, mat: m, life: dur, maxLife: dur, endScale, opacity: 0.85 });
}

function removeEffectAt(i) {
  const e = effects[i];
  if (e.kind === 'sprite') {
    scene.remove(e.sp);
    e.mat.dispose();
  } else {
    scene.remove(e.mesh);
    e.mat.dispose();
  }
  effects.splice(i, 1);
}

function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.life -= dt;
    if (e.life <= 0) { removeEffectAt(i); continue; }
    const k = e.life / e.maxLife;
    if (e.kind === 'sprite') {
      e.vy -= e.grav * dt;
      e.sp.position.x += e.vx * dt;
      e.sp.position.y += e.vy * dt;
      e.sp.position.z += e.vz * dt;
      if (e.sp.position.y < 0.06) { e.sp.position.y = 0.06; e.vy = Math.abs(e.vy) * 0.3; }
      e.sp.scale.setScalar(e.base * (0.35 + 0.65 * k));
      e.mat.opacity = e.opacity * Math.min(1, k * 1.7);
    } else {
      const p = 1 - k;
      const ease = 1 - Math.pow(1 - p, 2.4);
      e.mesh.scale.setScalar(0.5 + (e.endScale - 0.5) * ease);
      e.mat.opacity = e.opacity * (1 - p) * (1 - p * 0.3);
    }
  }
}

function disposeSpriteGroup(g) {
  scene.remove(g);
  g.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      if (o.material && o.material.dispose) o.material.dispose();
    } else if (o.isSprite && o.material) {
      o.material.dispose();
    }
  });
}

function spawnGhostFire(e) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.21, 1),
    new THREE.MeshStandardMaterial({ color: '#a6fff0', emissive: '#4fe6d4', emissiveIntensity: 2.8, roughness: 0.2, flatShading: true })
  );
  core.castShadow = false;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex('#7cf7e1'), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(1.9);
  g.add(glow, core);
  const sx = e.x + Math.sin(e.heading) * 0.7, sy = 1.9, sz = e.z + Math.cos(e.heading) * 0.7;
  g.position.set(sx, sy, sz);
  scene.add(g);
  const tx = player.x, ty = 1.15, tz = player.z;
  const dx = tx - sx, dy = ty - sy, dz = tz - sz;
  const len = Math.hypot(dx, dy, dz) || 1;
  const speed = 8.4;
  projectiles.push({
    group: g, core, x: sx, y: sy, z: sz,
    vx: (dx / len) * speed, vy: (dy / len) * speed, vz: (dz / len) * speed,
    life: 3.2, trailT: 0, radius: 0.62, dmg: e.damage, spin: rand(3, 7),
  });
  spawnBurst(sx, sy, sz, '#8af0e0', 7, { sizeMin: 0.2, sizeMax: 0.42, speedMin: 0.6, speedMax: 1.8, vyMin: 0.2, vyMax: 1.4, lifeMin: 0.25, lifeMax: 0.45 });
}

function removeProjectileAt(i) {
  disposeSpriteGroup(projectiles[i].group);
  projectiles.splice(i, 1);
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
    pr.group.position.set(pr.x, pr.y, pr.z);
    pr.core.rotation.y += dt * pr.spin;
    pr.core.rotation.x += dt * pr.spin * 0.6;
    pr.trailT -= dt;
    if (pr.trailT <= 0) {
      pr.trailT = 0.055;
      spawnBurst(pr.x, pr.y, pr.z, '#7ef5df', 1, { sizeMin: 0.22, sizeMax: 0.4, speedMin: 0.1, speedMax: 0.5, vyMin: -0.2, vyMax: 0.3, grav: 0.4, lifeMin: 0.25, lifeMax: 0.4, opacity: 0.75, spread: 0.1 });
    }
    let dead = false;
    // hit player
    const pd = Math.hypot(pr.x - player.x, pr.z - player.z);
    if (pd < pr.radius + 0.35 && Math.abs(pr.y - 1.15) < 1.25 && !player.dead) {
      if (player.invuln <= 0 && player.dodgeT <= 0) {
        takeDamage(pr.dmg, pr.x, pr.z, 0, 0, 0.9, true);
        dead = true;
      }
    }
    // world collision
    if (!dead && (collidesAt(pr.x, pr.z, 0.16, colliders) || pr.life <= 0 || pr.y < 0.15 || Math.hypot(pr.x, pr.z) > 66)) dead = true;
    if (dead) {
      spawnBurst(pr.x, Math.max(0.3, pr.y), pr.z, '#8af0e0', 12, { sizeMin: 0.22, sizeMax: 0.5, speedMin: 1.2, speedMax: 3.6, vyMin: 0.4, vyMax: 2.2, lifeMin: 0.3, lifeMax: 0.6 });
      spawnRing(pr.x, pr.z, '#7ef5df', 1.9, 0.35, 0.08);
      removeProjectileAt(i);
    }
  }
}

/* ============================================================
   Progression & inventory helpers
   ============================================================ */
function gainExp(n, showFloat = true) {
  if (!n || n <= 0) return;
  const p = player;
  p.exp += n;
  if (showFloat) spawnFloat(p.x, 2.35, p.z, `+${n} EXP`, 'xp small');
  while (p.exp >= p.expNext) {
    p.exp -= p.expNext;
    p.level++;
    p.expNext = expForLevel(p.level);
    p.maxHp += 14;
    p.maxSt += 6;
    p.hp = p.maxHp;
    p.st = p.maxSt;
    audio.levelUp();
    spawnRing(p.x, p.z, '#ffd66e', 5.8, 0.85);
    spawnBurst(p.x, 1.2, p.z, '#ffe08a', 28, { sizeMin: 0.24, sizeMax: 0.58, vyMin: 1.6, vyMax: 4.4, speedMin: 1.6, speedMax: 3.8, lifeMin: 0.5, lifeMax: 1.05 });
    showBanner('Level Up', `Level ${p.level}`, 'gold');
    showToast(`Niran reached level ${p.level}! Vitality and stamina restored.`, 'gold', 3200);
  }
  updateHUD();
}

function grantItem(id, n) {
  if (!n) return;
  player.inv[id] = (player.inv[id] || 0) + n;
  bumpChip(id);
  updateHUD();
}

/* ============================================================
   Player combat, damage, death & respawn
   ============================================================ */
function findAutoTarget(range) {
  let best = null, bestD = range;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = dist2D(player.x, player.z, e.x, e.z) - e.radius * 0.5;
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function startAttack(combo) {
  const p = player;
  if (!game.started || game.modalOpen || p.dead || p.dodgeT > 0 || p.action) return;
  const idx = combo % 3;
  p.attackCombo = idx;
  p.attackDur = idx === 2 ? 0.58 : idx === 1 ? 0.4 : 0.43;
  p.attackTime = 0.0001;
  p.attackHitDone = false;
  p.queuedAttack = false;
  const tgt = findAutoTarget(4.5);
  if (tgt) p.heading = Math.atan2(tgt.x - p.x, tgt.z - p.z);
  else {
    const kx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const kz = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
    const ix = clamp(kx + touchMove.x, -1, 1), iz = clamp(kz + touchMove.y, -1, 1);
    if (Math.hypot(ix, iz) > 0.2) {
      const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw);
      const rX = Math.cos(cam.yaw), rZ = -Math.sin(cam.yaw);
      const dx = fX * (-iz) + rX * ix, dz = fZ * (-iz) + rZ * ix;
      if (Math.hypot(dx, dz) > 0.05) p.heading = Math.atan2(dx, dz);
    }
  }
  audio.swing(idx);
}

function triggerAttack() {
  const p = player;
  if (!game.started || game.modalOpen || p.dead || p.dodgeT > 0 || p.action) return;
  if (p.attackTime > 0) {
    if (p.attackTime > p.attackDur * 0.4) p.queuedAttack = true;
    return;
  }
  startAttack(0);
}

function resolvePlayerHit() {
  const p = player;
  const combo = p.attackCombo;
  const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
  const range = combo === 2 ? 3.3 : 2.65;
  const halfArc = combo === 2 ? 1.45 : 1.08;
  let hits = 0;
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - p.x, dz = e.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > range + e.radius * 0.55) continue;
    if (d > 0.85) {
      const dot = (dx * fx + dz * fz) / d;
      if (Math.acos(clamp(dot, -1, 1)) > halfArc) continue;
    }
    const crit = Math.random() < 0.16;
    let dmg = 17 + p.level * 2.6;
    if (combo === 2) dmg *= 1.55;
    if (crit) dmg *= 1.6;
    dmg = Math.max(1, Math.round(dmg * rand(0.92, 1.08)));
    const len = d || 1;
    damageEnemy(e, dmg, crit, dx / len, dz / len, combo);
    hits++;
  }
  if (hits > 0) {
    game.camShake = Math.max(game.camShake, combo === 2 ? 0.46 : 0.26);
    game.hitStop = Math.max(game.hitStop || 0, 0.045);
  }
}

function damageEnemy(e, dmg, crit, dirX, dirZ, combo) {
  if (!e.alive) return;
  e.hp = Math.max(0, e.hp - dmg);
  e.hitFlash = 0.16;
  e.attackCd = Math.min(e.attackCd, 0.35);
  // knockback
  const kb = (combo === 2 ? 0.95 : 0.45) * (e.type === 'ghost' ? 0.75 : 1);
  e.x += dirX * kb;
  e.z += dirZ * kb;
  if (e.type === 'boar') {
    const r = resolveCollisions({ x: e.x, z: e.z }, 0.62, colliders, 62);
    e.x = r.x; e.z = r.z;
  } else {
    const rr = Math.hypot(e.x, e.z);
    if (rr > 61) { e.x *= 61 / rr; e.z *= 61 / rr; }
  }
  if (e.state === 'idle' || e.state === 'wander' || e.state === 'drift' || e.state === 'return') {
    e.state = 'chase'; e.stateT = 0;
  }
  const hy = e.type === 'ghost' ? 3.1 : 2.1;
  spawnFloat(e.x, hy, e.z, crit ? `${dmg}!` : String(dmg), crit ? 'crit' : '');
  spawnBurst(e.x, e.type === 'ghost' ? 1.6 : 1.05, e.z, e.type === 'ghost' ? '#7ef5df' : '#ffd18a', crit ? 10 : 6, {
    sizeMin: 0.2, sizeMax: 0.44, speedMin: 1.5, speedMax: 3.8, vyMin: 0.6, vyMax: 2.6, lifeMin: 0.2, lifeMax: 0.46,
  });
  audio.hit(crit);
  if (e.hp <= 0) killEnemy(e, dirX, dirZ);
}

function killEnemy(e, dirX, dirZ) {
  const isBoar = e.type === 'boar';
  e.alive = false;
  e.state = 'dead';
  e.deadT = 0;
  e.hp = 0;
  e.hitFlash = 0;
  if (e.mesh.orb) e.mesh.orb.visible = false;
  game.kills[e.type]++;
  const gold = randInt(e.goldMin, e.goldMax);
  player.gold += gold;
  spawnFloat(e.x, isBoar ? 2.15 : 3.15, e.z, `+${gold} gold`, 'xp small');
  spawnFloat(e.x, isBoar ? 2.6 : 3.6, e.z, `+${e.exp} EXP`, 'xp small');
  if (Math.random() < (isBoar ? 0.16 : 0.3)) {
    player.inv.tonic++;
    bumpChip('tonic');
    spawnFloat(e.x, isBoar ? 3.0 : 4.0, e.z, '+1 Healing Tonic', 'heal small');
    showToast('Found a Healing Tonic', 'good', 2000);
  }
  spawnBurst(e.x, isBoar ? 1.0 : 1.6, e.z, isBoar ? '#ffc97a' : '#8af0e0', 20, {
    sizeMin: 0.22, sizeMax: 0.58, speedMin: 1.4, speedMax: 4.2, vyMin: 0.8, vyMax: 3.4, lifeMin: 0.4, lifeMax: 0.9,
  });
  spawnRing(e.x, e.z, isBoar ? '#ffd88a' : '#7ef5df', 3.4, 0.55);
  e.respawnAt = game.time + (isBoar ? 24 : 30) + rand(0, 4);
  e.barEl.style.opacity = '0';
  e.barShown = false;
  if (isBoar) { audio.hit(true); audio.xp(); }
  else { audio.ghostDie(); audio.xp(); }
  audio.coin();
  gainExp(e.exp, false);
  updateHUD();
}

function respawnEnemy(e) {
  e.alive = true;
  e.state = 'idle';
  e.stateT = 0;
  e.hp = e.maxHp;
  e.hitFlash = 0;
  e.x = e.homeX;
  e.z = e.homeZ;
  e.heading = rand(0, TAU);
  e.attackCd = rand(0.6, 1.6);
  e.wanderT = rand(0.5, 2.0);
  e.orbitDir = e.type === 'ghost' ? (e.id % 2 ? 1 : -1) : e.orbitDir;
  const g = e.mesh.group;
  g.visible = true;
  g.position.set(e.x, 0, e.z);
  g.rotation.set(0, e.heading, 0);
  g.scale.setScalar(1);
  if (e.type === 'ghost') {
    e.mesh.float.position.y = 1.6;
    e.mesh.orb.visible = false;
    e.mesh.auraMat.opacity = 0.38;
    e.mesh.aura2Mat.opacity = 0.24;
  }
  e.lastPct = -1;
  spawnRing(e.x, e.z, e.type === 'boar' ? '#ffb46a' : '#7ef5df', 2.1, 0.5);
}

function takeDamage(amount, sx, sz, kx = 0, kz = 0, knock = 0.8, isProjectile = false) {
  const p = player;
  if (!game.started || p.dead || p.invuln > 0 || p.dodgeT > 0) return false;
  const dmg = Math.max(1, Math.round(amount));
  p.hp = Math.max(0, p.hp - dmg);
  p.invuln = 0.62;
  p.hurtT = p.hurtDur;
  let nx = p.x - sx, nz = p.z - sz;
  const nl = Math.hypot(nx, nz) || 1;
  nx /= nl; nz /= nl;
  p.x += nx * knock;
  p.z += nz * knock;
  const r = resolveCollisions({ x: p.x, z: p.z }, 0.42, colliders, 62);
  p.x = r.x; p.z = r.z;
  audio.hurt();
  if (isProjectile) audio.ghostHit();
  flashOverlay(hurtFlash);
  game.camShake = Math.max(game.camShake, 0.52);
  spawnFloat(p.x, 2.45, p.z, `-${dmg}`, 'hurt');
  spawnBurst(p.x, 1.25, p.z, '#ff8a75', 7, { sizeMin: 0.16, sizeMax: 0.36, speedMin: 1.2, speedMax: 2.6, vyMin: 0.8, vyMax: 2.2, lifeMin: 0.25, lifeMax: 0.5 });
  if (p.hp <= 0) killPlayer();
  else updateBars();
  return true;
}

function killPlayer() {
  const p = player;
  if (p.dead) return;
  p.dead = true;
  p.deadT = 0;
  p.attackTime = 0;
  p.queuedAttack = false;
  p.action = null;
  p.speed = 0;
  p.sprinting = false;
  p.dodgeT = 0;
  audio.death();
  game.camShake = 0.65;
  showBanner('The Spirits Call', 'Niran has fallen', 'gold');
  setTimeout(() => {
    if (!p.dead || game.modalOpen) return;
    openModal({
      icon: 'heart', kicker: 'Defeat', title: 'The Village Calls You Back',
      body: `<p>Darkness takes you — but the warm lamps of Ban Suan Sawan are not ready to let you go.</p><p class="dim">You will wake at the village shrine, restored to part of your strength. A little gold slips away.</p>`,
      actions: `<button class="btn primary" data-act="respawn">Rise again</button>`,
      onClose: () => { if (player.dead) respawnPlayer(); },
    });
  }, 1100);
}

function respawnPlayer() {
  const p = player;
  p.dead = false;
  p.deadT = 0;
  p.x = 0; p.z = 11.2; p.heading = Math.PI;
  p.speed = 0; p.vx = 0; p.vz = 0;
  const lost = Math.floor(p.gold * 0.1);
  p.gold -= lost;
  p.hp = Math.round(p.maxHp * 0.65);
  p.st = p.maxSt;
  p.invuln = 1.8;
  p.hurtT = 0;
  p.attackTime = 0;
  p.dodgeT = 0;
  p.dodgeCd = 0;
  p.action = null;
  p.queuedAttack = false;
  rig.group.position.set(p.x, 0, p.z);
  rig.group.rotation.y = p.heading;
  for (const e of enemies) {
    if (e.alive && e.state !== 'idle' && e.state !== 'wander' && e.state !== 'drift') {
      e.state = 'return'; e.stateT = 0;
      if (e.mesh.orb) e.mesh.orb.visible = false;
    }
  }
  for (let i = projectiles.length - 1; i >= 0; i--) removeProjectileAt(i);
  spawnRing(p.x, p.z, '#ffe08a', 4.6, 0.8);
  spawnBurst(p.x, 1.2, p.z, '#ffe6a0', 22, { sizeMin: 0.2, sizeMax: 0.5, vyMin: 1.5, vyMax: 3.4, speedMin: 0.6, speedMax: 2.2, lifeMin: 0.5, lifeMax: 1.0 });
  audio.respawn();
  updateHUD();
  showToast(lost > 0 ? `Restored at the village shrine — lost ${lost} gold` : 'Restored at the village shrine', 'gold', 3000);
}

function tryDodge() {
  const p = player;
  if (!game.started || game.modalOpen || p.dead || p.dodgeT > 0 || p.dodgeCd > 0) return;
  if (p.st < 22) {
    audio.tired();
    showToast('Too tired to dodge', 'warn', 1200);
    return;
  }
  const kx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const kz = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
  const ix = clamp(kx + touchMove.x, -1, 1), iz = clamp(kz + touchMove.y, -1, 1);
  let dx, dz;
  if (Math.hypot(ix, iz) > 0.18) {
    const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw);
    const rX = Math.cos(cam.yaw), rZ = -Math.sin(cam.yaw);
    dx = fX * (-iz) + rX * ix;
    dz = fZ * (-iz) + rZ * ix;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
  } else {
    dx = Math.sin(p.heading); dz = Math.cos(p.heading);
  }
  p.dodgeDirX = dx; p.dodgeDirZ = dz;
  p.dodgeT = p.dodgeDur;
  p.dodgeCd = 0.72;
  p.st = Math.max(0, p.st - 22);
  p.stRegenDelay = 0.55;
  p.attackTime = 0;
  p.queuedAttack = false;
  p.action = null;
  p.invuln = Math.max(p.invuln, p.dodgeDur + 0.06);
  p.heading = Math.atan2(dx, dz);
  audio.dodge();
  spawnBurst(p.x, 0.25, p.z, '#e9dcc2', 8, {
    sizeMin: 0.18, sizeMax: 0.4, speedMin: 0.6, speedMax: 1.9, vyMin: 0.3, vyMax: 1.2, grav: 1.2, lifeMin: 0.25, lifeMax: 0.5, opacity: 0.5,
  });
}

function useTonic() {
  if (!game.started || game.modalOpen || player.dead) return;
  const p = player;
  if (p.inv.tonic <= 0) {
    audio.error();
    showToast('No Healing Tonics — buy some from Merchant Mali', 'warn', 2200);
    return;
  }
  if (p.hp >= p.maxHp - 1) {
    showToast('Already at full health', '', 1400);
    return;
  }
  p.inv.tonic--;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + 55);
  audio.heal();
  spawnFloat(p.x, 2.35, p.z, `+${Math.round(p.hp - before)}`, 'heal');
  spawnRing(p.x, p.z, '#9ff0b4', 2.6, 0.6);
  spawnBurst(p.x, 1.2, p.z, '#9ff0b4', 16, {
    sizeMin: 0.2, sizeMax: 0.42, speedMin: 0.4, speedMax: 1.2, vyMin: 1.2, vyMax: 2.6, grav: -1.2, lifeMin: 0.5, lifeMax: 0.9,
  });
  bumpChip('tonic');
  updateHUD();
}

/* ============================================================
   Player update
   ============================================================ */
function animState(t) {
  const p = player;
  return {
    time: t, speed: p.speed, sprinting: p.sprinting, phase: p.phase,
    attackTime: p.attackTime, attackDur: p.attackDur, attackCombo: p.attackCombo,
    dodgeT: p.dodgeT, dodgeDur: p.dodgeDur, hurtT: p.hurtT, hurtDur: p.hurtDur,
    action: p.action, dead: p.dead, deadT: p.deadT,
  };
}

function updatePlayer(dt) {
  const p = player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);

  if (p.dead) {
    p.deadT += dt;
    p.speed = 0;
    p.sprinting = false;
    p.attackTime = 0;
    p.action = null;
    rig.group.position.set(p.x, 0, p.z);
    rig.group.rotation.y = p.heading;
    animatePlayer(rig, animState(game.time));
    return;
  }

  const kx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const kz = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
  const inpX = clamp(kx + touchMove.x, -1, 1);
  const inpZ = clamp(kz + touchMove.y, -1, 1);
  let ix = inpX, iz = inpZ;
  const imag = Math.hypot(ix, iz);
  if (imag > 1) { ix /= imag; iz /= imag; }
  const fX = -Math.sin(cam.yaw), fZ = -Math.cos(cam.yaw);
  const rX = Math.cos(cam.yaw), rZ = -Math.sin(cam.yaw);
  const dirX = fX * (-iz) + rX * ix;
  const dirZ = fZ * (-iz) + rZ * ix;
  const moving = Math.hypot(dirX, dirZ) > 0.08;

  let targetSpeed = 0;

  if (p.dodgeT > 0) {
    p.dodgeT = Math.max(0, p.dodgeT - dt);
    const k = p.dodgeT / p.dodgeDur;
    const spd = 13.8 * (0.35 + 0.65 * k);
    p.x += p.dodgeDirX * spd * dt;
    p.z += p.dodgeDirZ * spd * dt;
  } else {
    if (p.action) {
      p.action.t += dt;
      if (p.action.t >= p.action.dur) p.action = null;
    }
    if (p.attackTime > 0) {
      p.attackTime += dt;
      const hitAt = p.attackDur * (p.attackCombo >= 2 ? 0.42 : 0.4);
      if (!p.attackHitDone && p.attackTime >= hitAt) {
        p.attackHitDone = true;
        resolvePlayerHit();
      }
      if (p.attackTime >= p.attackDur) {
        p.attackTime = 0;
        if (p.queuedAttack) {
          p.queuedAttack = false;
          startAttack(p.attackCombo + 1);
        }
      }
    }
    const canMove = !p.action && !(p.attackTime > 0);
    p.sprinting = false;
    if (moving && canMove) {
      const wantSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && p.st > 1;
      if (wantSprint) {
        p.sprinting = true;
        targetSpeed = 7.75;
        p.st = Math.max(0, p.st - 17 * dt);
        p.stRegenDelay = 0.55;
      } else {
        targetSpeed = 5.1;
      }
      p.x += dirX * targetSpeed * dt;
      p.z += dirZ * targetSpeed * dt;
      p.heading = dampAngle(p.heading, Math.atan2(dirX, dirZ), 13, dt);
    }
    if (!p.sprinting) {
      p.stRegenDelay = Math.max(0, p.stRegenDelay - dt);
      if (p.stRegenDelay <= 0) p.st = Math.min(p.maxSt, p.st + (p.attackTime > 0 ? 9 : 23) * dt);
    }
  }

  const r = resolveCollisions({ x: p.x, z: p.z }, 0.42, colliders, 62);
  p.x = r.x; p.z = r.z;

  p.speed = damp(p.speed, targetSpeed, 16, dt);
  if (p.speed > 0.2) p.phase += p.speed * dt * 1.62;

  rig.group.position.set(p.x, 0, p.z);
  rig.group.rotation.y = p.heading;
  animatePlayer(rig, animState(game.time));
}

/* ============================================================
   Enemy AI
   ============================================================ */
function updateBoar(e, dt, dx, dz, dist, homeDist) {
  const p = player;
  const aggro = !p.dead && homeDist < 23 && (dist < e.aggro || (e.state !== 'idle' && e.state !== 'wander' && e.state !== 'return' && dist < e.aggro * 1.7));
  e.moving = false;
  e.moveSpeed = 0;
  switch (e.state) {
    case 'idle': {
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = rand(1.4, 3.8);
        const a = rand(0, TAU), r = rand(1.0, 3.6);
        e.wanderX = e.homeX + Math.cos(a) * r;
        e.wanderZ = e.homeZ + Math.sin(a) * r;
        e.state = 'wander';
        e.stateT = 0;
      }
      if (aggro) { e.state = 'chase'; e.stateT = 0; audio.boar(); }
      break;
    }
    case 'wander': {
      const tx = e.wanderX - e.x, tz = e.wanderZ - e.z;
      const d = Math.hypot(tx, tz);
      if (d < 0.35 || e.stateT > 5) {
        e.state = 'idle'; e.stateT = 0; e.wanderT = rand(1.2, 3.2);
      } else {
        const s = 1.35;
        e.x += (tx / d) * s * dt; e.z += (tz / d) * s * dt;
        e.heading = dampAngle(e.heading, Math.atan2(tx, tz), 5, dt);
        e.moving = true; e.moveSpeed = s;
      }
      if (aggro) { e.state = 'chase'; e.stateT = 0; audio.boar(); }
      break;
    }
    case 'chase': {
      if (!aggro) { e.state = 'return'; e.stateT = 0; break; }
      if (dist < 3.15 && e.attackCd <= 0) {
        e.state = 'windup'; e.stateT = 0; e.hitDone = false; audio.boar(); break;
      }
      if (dist > 1.55) {
        e.x += (dx / dist) * e.speed * dt;
        e.z += (dz / dist) * e.speed * dt;
        e.heading = dampAngle(e.heading, Math.atan2(dx, dz), 7, dt);
        e.moving = true; e.moveSpeed = e.speed;
      } else {
        e.heading = dampAngle(e.heading, Math.atan2(dx, dz), 7, dt);
      }
      break;
    }
    case 'windup': {
      e.heading = dampAngle(e.heading, Math.atan2(dx, dz), 9, dt);
      if (e.stateT >= 0.62) {
        e.lungeX = Math.sin(e.heading); e.lungeZ = Math.cos(e.heading);
        e.state = 'charge'; e.stateT = 0; e.hitDone = false; e.chargeHitWall = false;
      }
      break;
    }
    case 'charge': {
      const cs = 13.5;
      e.x += e.lungeX * cs * dt; e.z += e.lungeZ * cs * dt;
      e.moving = true; e.moveSpeed = cs;
      if (!e.hitDone && dist < 1.6 && !p.dead) {
        e.hitDone = true;
        takeDamage(e.damage, e.x, e.z, 0, 0, 4.6);
      }
      if (e.stateT >= 0.58 || e.chargeHitWall) {
        e.state = 'recover'; e.stateT = 0; e.attackCd = 1.25;
      }
      break;
    }
    case 'recover': {
      if (e.stateT >= 0.95) {
        e.state = aggro ? 'chase' : 'return'; e.stateT = 0;
      }
      break;
    }
    case 'return': {
      const tx = e.homeX - e.x, tz = e.homeZ - e.z;
      const d = Math.hypot(tx, tz);
      if (d < 0.6 || e.stateT > 7) {
        e.x = e.homeX; e.z = e.homeZ; e.hp = e.maxHp;
        e.state = 'idle'; e.stateT = 0; e.wanderT = 1.0;
      } else {
        const s = 3.6;
        e.x += (tx / d) * s * dt; e.z += (tz / d) * s * dt;
        e.heading = dampAngle(e.heading, Math.atan2(tx, tz), 6, dt);
        e.moving = true; e.moveSpeed = s;
      }
      if (aggro && e.stateT > 1.2) { e.state = 'chase'; e.stateT = 0; }
      break;
    }
  }
}

function updateGhost(e, dt, dx, dz, dist, homeDist) {
  const p = player;
  const aggro = !p.dead && homeDist < 25 && (dist < e.aggro || (e.state !== 'idle' && e.state !== 'drift' && e.state !== 'return' && dist < e.aggro * 1.7));
  e.moving = false;
  e.moveSpeed = 0;
  const inv = 1 / (dist || 1);
  switch (e.state) {
    case 'idle': {
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = rand(2.0, 4.2);
        const a = rand(0, TAU), r = rand(0.8, 2.6);
        e.wanderX = e.homeX + Math.cos(a) * r;
        e.wanderZ = e.homeZ + Math.sin(a) * r;
        e.state = 'drift'; e.stateT = 0;
      }
      if (aggro) { e.state = 'chase'; e.stateT = 0; e.attackCd = rand(0.8, 1.8); }
      break;
    }
    case 'drift': {
      const tx = e.wanderX - e.x, tz = e.wanderZ - e.z;
      const d = Math.hypot(tx, tz);
      if (d < 0.3 || e.stateT > 5) {
        e.state = 'idle'; e.stateT = 0; e.wanderT = rand(2.0, 4.0);
      } else {
        e.x += (tx / d) * 1.1 * dt; e.z += (tz / d) * 1.1 * dt;
        e.heading = dampAngle(e.heading, Math.atan2(tx, tz), 4, dt);
        e.moving = true; e.moveSpeed = 1.1;
      }
      if (aggro) { e.state = 'chase'; e.stateT = 0; e.attackCd = rand(0.8, 1.8); }
      break;
    }
    case 'chase': {
      if (!aggro) { e.state = 'return'; e.stateT = 0; e.mesh.orb.visible = false; break; }
      const preferred = 6.4;
      const tangX = -dz * inv * e.orbitDir, tangZ = dx * inv * e.orbitDir;
      const radial = clamp((dist - preferred) * 0.6, -1, 1);
      const vx = tangX * 0.75 + dx * inv * radial + Math.sin(game.time * 0.7 + e.phase) * 0.25;
      const vz = tangZ * 0.75 + dz * inv * radial + Math.cos(game.time * 0.6 + e.phase) * 0.25;
      const vl = Math.hypot(vx, vz) || 1;
      const sp = 2.25;
      e.x += (vx / vl) * sp * dt; e.z += (vz / vl) * sp * dt;
      e.heading = dampAngle(e.heading, Math.atan2(dx, dz), 5, dt);
      e.moving = true; e.moveSpeed = sp;
      if (Math.sin(game.time * 0.31 + e.phase * 3) > 0.992) e.orbitDir *= -1;
      if (e.attackCd <= 0 && dist < 14.5) {
        e.state = 'cast'; e.stateT = 0;
        e.mesh.orb.visible = true;
        audio.ghostCast();
      }
      break;
    }
    case 'cast': {
      e.heading = dampAngle(e.heading, Math.atan2(dx, dz), 8, dt);
      if (e.stateT >= 0.72) {
        spawnGhostFire(e);
        e.mesh.orb.visible = false;
        e.state = 'recover'; e.stateT = 0;
        e.attackCd = rand(2.3, 3.4);
      }
      break;
    }
    case 'recover': {
      const tx = -dz * inv * e.orbitDir, tz = dx * inv * e.orbitDir;
      e.x += tx * 1.3 * dt; e.z += tz * 1.3 * dt;
      e.moving = true; e.moveSpeed = 1.3;
      if (e.stateT > 0.5) { e.state = aggro ? 'chase' : 'return'; e.stateT = 0; }
      break;
    }
    case 'return': {
      const tx = e.homeX - e.x, tz = e.homeZ - e.z;
      const d = Math.hypot(tx, tz);
      if (d < 0.7 || e.stateT > 10) {
        e.x = e.homeX; e.z = e.homeZ; e.hp = e.maxHp;
        e.state = 'idle'; e.stateT = 0; e.wanderT = 1.0;
      } else {
        const s = 3.1;
        e.x += (tx / d) * s * dt; e.z += (tz / d) * s * dt;
        e.heading = dampAngle(e.heading, Math.atan2(tx, tz), 5, dt);
        e.moving = true; e.moveSpeed = s;
      }
      if (aggro && e.stateT > 1.5) { e.state = 'chase'; e.stateT = 0; e.attackCd = rand(0.8, 1.6); }
      break;
    }
  }
}

function updateEnemyVisual(e, dt) {
  const m = e.mesh;
  const t = game.time + e.phase;
  const speed = e.moving ? (e.moveSpeed || 2) : 0;
  if (e.type === 'boar') {
    e.phaseA = (e.phaseA || 0) + dt * (speed * 2.3 + 0.4);
    const sw = Math.sin(e.phaseA) * (speed > 0.1 ? Math.min(1.1, 0.35 + speed / 7) : 0);
    m.legs[0].rotation.x = sw * 0.78;
    m.legs[3].rotation.x = sw * 0.78;
    m.legs[1].rotation.x = -sw * 0.78;
    m.legs[2].rotation.x = -sw * 0.78;
    m.body.position.y = Math.abs(Math.sin(e.phaseA)) * (speed > 0.1 ? 0.07 : 0) + Math.sin(t * 2.1) * 0.015;
    m.body.position.x = 0;
    m.body.rotation.x = 0;
    m.head.rotation.x = 0.08 + Math.sin(t * 1.7) * 0.04;
    m.eyeMat.emissiveIntensity = 0.7 + Math.sin(t * 2.4) * 0.15;
    if (e.state === 'windup') {
      const k = clamp(e.stateT / 0.62, 0, 1);
      m.body.rotation.x = 0.2 * k;
      m.head.rotation.x = 0.08 + 0.32 * k;
      m.body.position.x = Math.sin(t * 52) * 0.035 * k;
      m.eyeMat.emissiveIntensity = 0.8 + k * 2.2;
    } else if (e.state === 'charge') {
      m.body.rotation.x = 0.16;
      m.head.rotation.x = 0.34;
      m.eyeMat.emissiveIntensity = 2.6;
    } else if (e.state === 'recover') {
      m.body.rotation.x = -0.07;
      m.head.rotation.x = -0.1 + Math.sin(t * 10) * 0.05;
    }
    m.tail.rotation.z = Math.sin(t * 6) * 0.28;
    m.group.scale.setScalar(e.hitFlash > 0 ? 1 + (e.hitFlash / 0.16) * 0.06 : 1);
  } else {
    m.float.position.y = 1.6 + Math.sin(t * 1.8) * 0.16 + (e.state === 'cast' ? 0.24 * clamp(e.stateT / 0.72, 0, 1) : 0);
    m.float.rotation.y = Math.sin(t * 0.9) * 0.08;
    m.float.rotation.z = Math.sin(t * 1.3) * 0.04;
    m.head.rotation.x = Math.sin(t * 1.2) * 0.07 + (e.state === 'cast' ? -0.2 : 0);
    m.hair.rotation.x = Math.sin(t * 1.1) * 0.06;
    m.hair.rotation.z = Math.sin(t * 0.8) * 0.05;
    for (let i = 0; i < m.wisps.length; i++) {
      const w = m.wisps[i];
      const a = t * (1.4 + i * 0.3) + i * 2.1;
      w.position.set(Math.cos(a) * 0.95, Math.sin(t * 2 + i) * 0.25 - 0.1, Math.sin(a) * 0.95);
      w.rotation.y = a;
      w.scale.setScalar(0.85 + Math.sin(t * 4 + i) * 0.18);
    }
    for (let i = 0; i < m.tailCones.length; i++) {
      const c = m.tailCones[i];
      c.rotation.z = Math.sin(t * 2.2 + i) * 0.14;
      c.rotation.x = (i === 1 ? -0.95 : -1.05) + Math.sin(t * 1.9 + i) * 0.08;
    }
    for (let i = 0; i < m.hands.length; i++) m.hands[i].position.y = -0.12 + Math.sin(t * 2 + i * 2) * 0.06;
    m.auraMat.opacity = 0.34 + Math.sin(t * 2.4) * 0.06;
    m.aura2Mat.opacity = 0.22 + Math.cos(t * 1.9) * 0.05;
    if (e.state === 'cast') {
      const k = clamp(e.stateT / 0.72, 0, 1);
      m.orb.visible = true;
      m.orb.scale.setScalar(0.5 + k * 1.2 + Math.sin(t * 20) * 0.05);
      m.orb.rotation.y += dt * 6;
    } else {
      m.orb.visible = false;
    }
    m.group.scale.setScalar(e.hitFlash > 0 ? 1 + (e.hitFlash / 0.16) * 0.08 : 1);
  }
}

function updateEnemies(dt) {
  const p = player;
  for (const e of enemies) {
    if (!e.alive) {
      if (e.state === 'dead') {
        e.deadT += dt;
        if (e.type === 'boar') {
          const k = clamp(e.deadT / 0.5, 0, 1);
          e.mesh.group.rotation.z = k * 1.25;
          e.mesh.group.position.y = -k * 0.18;
          if (e.deadT > 1.3) e.mesh.group.visible = false;
        } else {
          const k = clamp(e.deadT / 0.8, 0, 1);
          e.mesh.float.position.y = 1.6 + k * 1.7;
          e.mesh.group.scale.setScalar(Math.max(0.02, 1 - k * 0.92));
          e.mesh.auraMat.opacity = 0.38 * (1 - k);
          e.mesh.aura2Mat.opacity = 0.24 * (1 - k);
          e.mesh.orb.visible = false;
          if (e.deadT > 0.9) e.mesh.group.visible = false;
        }
      }
      if (e.state === 'dead' && e.deadT > 0.5 && game.time >= e.respawnAt) respawnEnemy(e);
      continue;
    }
    e.stateT += dt;
    e.attackCd = Math.max(0, e.attackCd - dt);
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    const dx = p.x - e.x, dz = p.z - e.z;
    const dist = Math.hypot(dx, dz);
    const homeDist = Math.hypot(e.homeX - e.x, e.homeZ - e.z);
    if (e.type === 'boar') updateBoar(e, dt, dx, dz, dist, homeDist);
    else updateGhost(e, dt, dx, dz, dist, homeDist);
    const ox = e.x, oz = e.z;
    if (e.type === 'boar') {
      const r = resolveCollisions({ x: e.x, z: e.z }, 0.62, colliders, 62);
      e.x = r.x; e.z = r.z;
      if (e.state === 'charge' && Math.hypot(e.x - ox, e.z - oz) < 13.5 * dt * 0.45) e.chargeHitWall = true;
      e.mesh.group.position.x = e.x;
      e.mesh.group.position.z = e.z;
      e.mesh.group.rotation.y = e.heading;
    } else {
      const rr = Math.hypot(e.x, e.z);
      if (rr > 61) { e.x *= 61 / rr; e.z *= 61 / rr; }
      e.mesh.group.position.x = e.x;
      e.mesh.group.position.z = e.z;
      e.mesh.group.rotation.y = e.heading;
    }
    updateEnemyVisual(e, dt);
  }
}

/* ============================================================
   Gathering, farming & respawning nodes
   ============================================================ */
function gatherWood(n) {
  n.available = false;
  n.respawnAt = game.time + 20;
  n.mesh.full.visible = false;
  n.mesh.glint.visible = false;
  player.action = { t: 0, dur: 0.52 };
  audio.chop();
  grantItem('wood', 1);
  gainExp(6);
  spawnFloat(n.x, 1.95, n.z, '+1 Wood', 'small');
  spawnBurst(n.x, 1.15, n.z, '#ffd89a', 12, {
    sizeMin: 0.16, sizeMax: 0.38, speedMin: 1.2, speedMax: 2.8, vyMin: 1.0, vyMax: 2.8, lifeMin: 0.3, lifeMax: 0.6,
  });
  game.camShake = Math.max(game.camShake, 0.12);
  updateHUD();
}

function gatherHerb(n) {
  n.available = false;
  n.respawnAt = game.time + 16;
  n.mesh.group.visible = false;
  player.action = { t: 0, dur: 0.45 };
  audio.gather();
  grantItem('herb', 1);
  gainExp(7);
  spawnFloat(n.x, 1.2, n.z, '+1 Mystic Herb', 'small');
  spawnBurst(n.x, 0.7, n.z, n.mesh.color || '#8af0e0', 14, {
    sizeMin: 0.16, sizeMax: 0.4, speedMin: 0.8, speedMax: 2.4, vyMin: 1.0, vyMax: 2.6, lifeMin: 0.35, lifeMax: 0.75,
  });
  updateHUD();
}

function resetPlotVisual(plot) {
  plot.growth = 0;
  plot.stages.sprout.visible = false;
  plot.stages.green.visible = false;
  plot.stages.ripe.visible = false;
}

function plantPlot(plot) {
  if (player.inv.seeds <= 0) { audio.error(); return; }
  player.inv.seeds--;
  plot.state = 'growing';
  plot.growth = 0;
  setPlotGrowth(plot, 0);
  player.action = { t: 0, dur: 0.42 };
  audio.plant();
  gainExp(3);
  spawnBurst(plot.x, 0.4, plot.z, '#cfe887', 8, {
    sizeMin: 0.14, sizeMax: 0.3, speedMin: 0.4, speedMax: 1.2, vyMin: 0.6, vyMax: 1.8, lifeMin: 0.3, lifeMax: 0.55,
  });
  spawnFloat(plot.x, 0.95, plot.z, 'Planted', 'small');
  updateHUD();
}

function harvestPlot(plot) {
  plot.state = 'empty';
  resetPlotVisual(plot);
  player.action = { t: 0, dur: 0.46 };
  audio.harvest();
  grantItem('rice', 2);
  gainExp(12);
  spawnFloat(plot.x, 1.1, plot.z, '+2 Golden Rice', 'small');
  spawnBurst(plot.x, 0.95, plot.z, '#ffe08a', 14, {
    sizeMin: 0.18, sizeMax: 0.4, speedMin: 0.8, speedMax: 2.2, vyMin: 1.2, vyMax: 3.0, lifeMin: 0.35, lifeMax: 0.7,
  });
  updateHUD();
}

function updateNodes(dt) {
  const t = game.time;
  for (const n of woodNodes) {
    if (!n.available && t >= n.respawnAt) {
      n.available = true;
      n.appearedAt = t;
      n.mesh.full.visible = true;
      spawnBurst(n.x, 0.9, n.z, '#ffe3a1', 8, {
        sizeMin: 0.16, sizeMax: 0.34, speedMin: 0.5, speedMax: 1.4, vyMin: 0.8, vyMax: 2.0, lifeMin: 0.3, lifeMax: 0.6,
      });
    }
    if (n.available) {
      const k = clamp((t - n.appearedAt) / 0.5, 0, 1);
      n.mesh.full.scale.setScalar(lerp(0.01, 1, smooth(k)));
      n.mesh.glint.visible = true;
      n.mesh.glint.position.y = n.baseGlintY + Math.sin(t * 2 + n.x) * 0.08;
      n.mesh.glint.material.opacity = 0.36 + Math.sin(t * 2.6 + n.z) * 0.17;
    } else {
      n.mesh.full.visible = false;
      n.mesh.glint.visible = false;
    }
  }
  for (const n of herbNodes) {
    if (!n.available && t >= n.respawnAt) {
      n.available = true;
      n.appearedAt = t;
      n.mesh.group.visible = true;
      spawnBurst(n.x, 0.5, n.z, n.mesh.color || '#8af0e0', 8, {
        sizeMin: 0.14, sizeMax: 0.32, speedMin: 0.4, speedMax: 1.2, vyMin: 0.7, vyMax: 1.8, lifeMin: 0.3, lifeMax: 0.6,
      });
    }
    if (n.available) {
      const k = clamp((t - n.appearedAt) / 0.5, 0, 1);
      n.mesh.group.visible = true;
      n.mesh.group.scale.setScalar(n.baseScale * lerp(0.01, 1, smooth(k)));
      n.mesh.glowMat.opacity = 0.42 + Math.sin(t * 3 + n.z) * 0.16;
      n.mesh.glow.scale.setScalar(1.8 + Math.sin(t * 2.4 + n.x) * 0.18);
    } else {
      n.mesh.group.visible = false;
    }
  }
}

function updateFarm(dt) {
  const t = game.time;
  for (const plot of farm.plots) {
    if (plot.state === 'growing') {
      plot.growth += dt / FARM_GROW_TIME;
      if (plot.growth >= 1) {
        plot.growth = 1;
        plot.state = 'ripe';
        spawnBurst(plot.x, 0.95, plot.z, '#ffe08a', 8, {
          sizeMin: 0.16, sizeMax: 0.34, speedMin: 0.4, speedMax: 1.2, vyMin: 0.8, vyMax: 2.2, lifeMin: 0.35, lifeMax: 0.65,
        });
      }
      setPlotGrowth(plot, plot.growth);
    }
    if (plot.state === 'ripe' && plot.stages.glint) {
      plot.stages.glint.material.opacity = 0.42 + Math.sin(t * 3 + plot.index) * 0.24;
      plot.stages.glint.scale.setScalar(0.9 + Math.sin(t * 2.2 + plot.index) * 0.15);
    }
  }
}

/* ============================================================
   Villagers, chickens & ambient world animation
   ============================================================ */
function updateNPCs(dt) {
  const t = game.time;
  const canShow = game.started && !game.modalOpen;
  for (const npc of npcs) {
    const d = dist2D(player.x, player.z, npc.x, npc.z);
    animateVillager(npc, t, player.dead ? 99 : d);
    let target = npc.baseRot;
    if (!player.dead && d < 6.5) target = Math.atan2(player.x - npc.x, player.z - npc.z);
    npc.mesh.rotation.y = dampAngle(npc.mesh.rotation.y, target, 3.2, dt);
    const pr = project(npc.x, npc.height + 0.28, npc.z);
    const show = canShow && d < 15 && pr.visible && pr.x > -50 && pr.x < window.innerWidth + 50 && pr.y > -30 && pr.y < window.innerHeight + 30;
    if (show) {
      npc.plate.style.left = pr.x + 'px';
      npc.plate.style.top = pr.y + 'px';
    }
    if (show !== npc.plateShown) {
      npc.plateShown = show;
      npc.plate.classList.toggle('show', show);
    }
    if (npc.id === 'elder') npc.plate.classList.toggle('ready', show && game.questReadyNow);
  }
}

function updateChickens(dt) {
  const t = game.time;
  for (const c of chickens) {
    c.timer -= dt;
    if (c.timer <= 0) {
      c.timer = rand(1.8, 5.4);
      const a = rand(0, TAU), r = rand(0.5, 4.0);
      c.tx = clamp(c.homeX + Math.cos(a) * r, -25, 25);
      c.tz = clamp(c.homeZ + Math.sin(a) * r, -16, 21);
      if (Math.hypot(c.tx + 11.5, c.tz - 10) < 4.4) { c.tx = c.homeX; c.tz = c.homeZ; }
    }
    const dx = c.tx - c.x, dz = c.tz - c.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.15) {
      c.x += (dx / d) * c.speed * dt;
      c.z += (dz / d) * c.speed * dt;
      c.heading = dampAngle(c.heading, Math.atan2(dx, dz), 6, dt);
      c.walking = damp(c.walking, 1, 6, dt);
      c.phase += dt * 11;
    } else {
      c.walking = damp(c.walking, 0, 8, dt);
      c.phase += dt * 1.5;
    }
    // keep out of the lotus pond
    const pdx = c.x + 11.5, pdz = c.z - 10;
    const pdist = Math.hypot(pdx, pdz);
    if (pdist < 3.75) { c.x = -11.5 + (pdx / pdist) * 3.75; c.z = 10 + (pdz / pdist) * 3.75; }
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.heading;
    c.body.position.y = Math.abs(Math.sin(c.phase)) * 0.055 * c.walking;
    c.body.rotation.x = c.walking > 0.25 ? Math.sin(c.phase * 0.5) * 0.08 : Math.sin(t * 2 + c.homeX) * 0.22 - 0.1;
    c.body.rotation.z = Math.sin(c.phase) * 0.07 * c.walking;
  }
}

function updateWorldFX(dt) {
  const t = game.time;
  // lantern flicker
  for (let i = 0; i < lanterns.length; i++) {
    const l = lanterns[i];
    const f = 0.5 + Math.sin(t * (2.1 + (i % 5) * 0.17) + i * 1.7) * 0.5;
    if (l.mat) l.mat.emissiveIntensity = 0.72 + f * 0.5;
    if (l.glow) l.glow.material.opacity = 0.46 + f * 0.26;
  }
  // pond life
  if (pond) {
    for (const f of pond.fish) {
      const a = t * f.speed * f.dir + f.a;
      const x = Math.cos(a) * f.rx, z = Math.sin(a) * f.rz * 0.86;
      f.group.position.set(x, 0.1 + Math.sin(t * 2 + f.a) * 0.025, z);
      const tx = -Math.sin(a) * f.rx * f.dir, tz = Math.cos(a) * f.rz * 0.86 * f.dir;
      f.group.rotation.y = Math.atan2(-tz, tx);
    }
    for (const r of pond.ripples) {
      const p = (t * 0.22 + r.phase) % 1;
      r.mesh.scale.setScalar(0.45 + p * 1.5);
      r.mat.opacity = 0.28 * (1 - p);
      r.mesh.position.x = r.baseX + Math.sin(t * 0.4 + r.phase) * 0.15;
      r.mesh.position.z = r.baseZ + Math.cos(t * 0.33 + r.phase) * 0.12;
    }
    pond.waterMat.emissiveIntensity = 0.5 + Math.sin(t * 0.9) * 0.08;
  }
  if (chediRef && chediRef.glow) chediRef.glow.material.opacity = 0.34 + Math.sin(t * 1.1) * 0.1;

  // fireflies, pollen, mist
  if (ambient) {
    const { fireflies, ffBase, ffPos, ffGeo, pollen, poBase, poPos, poGeo, mist } = ambient;
    for (let i = 0; i < ffBase.length; i++) {
      const b = ffBase[i];
      ffPos[i * 3] = b.x + Math.sin(t * 0.35 * b.sp + b.ph) * 1.4;
      ffPos[i * 3 + 1] = b.y + Math.sin(t * 0.8 * b.sp + b.ph * 2.3) * 0.5;
      ffPos[i * 3 + 2] = b.z + Math.cos(t * 0.3 * b.sp + b.ph * 1.7) * 1.4;
    }
    ffGeo.attributes.position.needsUpdate = true;
    fireflies.material.opacity = 0.78 + Math.sin(t * 1.7) * 0.16;
    for (let i = 0; i < poBase.length; i++) {
      const b = poBase[i];
      poPos[i * 3] = b.x + Math.sin(t * 0.25 * b.sp + b.ph) * 2.0;
      poPos[i * 3 + 1] = b.y + Math.sin(t * 0.5 * b.sp + b.ph * 1.4) * 0.6;
      poPos[i * 3 + 2] = b.z + Math.cos(t * 0.22 * b.sp + b.ph) * 2.0;
    }
    poGeo.attributes.position.needsUpdate = true;
    pollen.material.opacity = 0.62 + Math.sin(t * 1.3) * 0.12;
    for (const m of mist) m.sp.position.x = m.baseX + Math.sin(t * 0.05 + m.ph) * 3.5;
  }
  for (const c of clouds) {
    c.group.position.x += c.speed * dt;
    if (c.group.position.x > 96) c.group.position.x = -96;
  }
  // keep crisp sun shadows around the hero
  const fx = game.started ? player.x : 0, fz = game.started ? player.z : 2;
  sun.position.set(fx + sunDir.x * 46, sunDir.y * 46, fz + sunDir.z * 46);
  sun.target.position.set(fx, 0, fz);
  sun.target.updateMatrixWorld();
}

/* ============================================================
   Interactions & prompt
   ============================================================ */
function findInteraction() {
  if (!game.started || game.modalOpen || player.dead) return null;
  let best = null;
  let bestScore = Infinity;
  const consider = (score, item) => { if (score < bestScore) { bestScore = score; best = item; } };

  for (const npc of npcs) {
    const d = dist2D(player.x, player.z, npc.x, npc.z);
    const range = npc.r + 0.8;
    if (d < range) {
      const ready = npc.id === 'elder' && getQuestState().ready;
      const label = npc.id === 'elder'
        ? (ready ? 'Complete quest for Elder Somchai' : 'Talk to Elder Somchai')
        : npc.id === 'merchant' ? 'Trade with Merchant Mali' : `Talk to ${npc.name}`;
      consider((d / range) * 0.8, { type: 'npc', npc, label, disabled: false, tx: npc.x, tz: npc.z, key: 'npc-' + npc.id });
    }
  }
  for (const n of woodNodes) {
    const d = dist2D(player.x, player.z, n.x, n.z);
    const range = 2.3;
    if (d < range) {
      if (n.available) consider((d / range) * 0.9, { type: 'wood', node: n, label: 'Chop Firewood', disabled: false, tx: n.x, tz: n.z, key: 'wood-' + n.x + '-' + n.z });
      else consider(0.91 + (d / range) * 0.08, { type: 'wood', node: n, label: `Firewood regrows in ${Math.max(1, Math.ceil(n.respawnAt - game.time))}s`, disabled: true, key: 'wood-' + n.x + '-' + n.z });
    }
  }
  for (const n of herbNodes) {
    const d = dist2D(player.x, player.z, n.x, n.z);
    const range = 2.1;
    if (d < range) {
      if (n.available) consider((d / range) * 0.88, { type: 'herb', node: n, label: 'Pick Mystic Herb', disabled: false, tx: n.x, tz: n.z, key: 'herb-' + n.x + '-' + n.z });
      else consider(0.91 + (d / range) * 0.08, { type: 'herb', node: n, label: `Mystic Herb regrows in ${Math.max(1, Math.ceil(n.respawnAt - game.time))}s`, disabled: true, key: 'herb-' + n.x + '-' + n.z });
    }
  }
  for (const plot of farm.plots) {
    const d = dist2D(player.x, player.z, plot.x, plot.z);
    const range = 1.25;
    if (d < range) {
      if (plot.state === 'empty') {
        if (player.inv.seeds > 0) consider((d / range) * 0.86, { type: 'plant', plot, label: 'Plant Rice Seeds', disabled: false, tx: plot.x, tz: plot.z, key: 'plot-' + plot.index });
        else consider(0.92 + (d / range) * 0.07, { type: 'plant', plot, label: 'No seeds — buy some from Merchant Mali', disabled: true, key: 'plot-' + plot.index });
      } else if (plot.state === 'ripe') {
        consider((d / range) * 0.86, { type: 'harvest', plot, label: 'Harvest Golden Rice', disabled: false, tx: plot.x, tz: plot.z, key: 'plot-' + plot.index });
      } else {
        const pct = Math.round(clamp(plot.growth / RIPE_AT, 0, 1) * 100);
        consider(0.92 + (d / range) * 0.07, { type: 'grow', plot, label: `Rice growing… ${pct}%`, disabled: true, key: 'plot-' + plot.index });
      }
    }
  }
  return best;
}

function updatePrompt() {
  const it = findInteraction();
  game.currentInteraction = it;
  if (!it) {
    promptEl.classList.remove('show', 'disabled');
    btnInteract.classList.remove('on');
    return;
  }
  promptEl.classList.add('show');
  promptEl.classList.toggle('disabled', !!it.disabled);
  setText(promptText, it.label);
  setText(promptKeyEl, isTouch ? 'Use' : 'E');
  btnInteract.classList.toggle('on', !it.disabled);
}

function performInteract() {
  if (!game.started || game.modalOpen || player.dead) return;
  if (player.dodgeT > 0 || player.attackTime > 0 || player.action) return;
  const it = findInteraction();
  game.currentInteraction = it;
  if (!it) return;
  if (it.disabled) { audio.error(); return; }
  if (it.tx !== undefined && it.tz !== undefined) player.heading = Math.atan2(it.tx - player.x, it.tz - player.z);
  switch (it.type) {
    case 'npc': interactNPC(it.npc); break;
    case 'wood': gatherWood(it.node); break;
    case 'herb': gatherHerb(it.node); break;
    case 'plant': plantPlot(it.plot); break;
    case 'harvest': harvestPlot(it.plot); break;
  }
}

function updateZone() {
  const inForest = player.z < -21.2;
  if (inForest && game.zone !== 'forest') {
    game.zone = 'forest';
    setText(zoneTag, 'Mystic Wood');
    if (game.started && !forestVisited) {
      forestVisited = true;
      showBanner('Beyond the Old Gate', 'The Mystic Wood', 'gold');
      setTimeout(() => {
        if (game.started && game.zone === 'forest' && !game.modalOpen) showToast('Krasue ghosts drift beneath the banyan trees', 'warn', 3000);
      }, 950);
    }
  } else if (!inForest && game.zone !== 'village') {
    game.zone = 'village';
    setText(zoneTag, 'Ban Suan Sawan');
    if (game.started) showToast('Returned to Ban Suan Sawan', 'good', 1800);
  }
}

/* ============================================================
   Target ring, enemy bars & minimap
   ============================================================ */
function updateTargetRing(dt) {
  if (!game.started || game.modalOpen || player.dead) {
    game.targetEnemy = null;
    targetRing.visible = false;
    return;
  }
  let best = null, bestD = 11.5;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = dist2D(player.x, player.z, e.x, e.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  game.targetEnemy = best;
  if (best) {
    targetRing.visible = true;
    targetRing.position.set(best.x, 0.085, best.z);
    targetRing.scale.setScalar(0.92 + best.radius * 0.14 + Math.sin(game.time * 4) * 0.035);
    targetRing.rotation.z += dt * 0.85;
    targetRing.material.opacity = 0.55 + Math.sin(game.time * 5) * 0.2;
  } else {
    targetRing.visible = false;
  }
}

function updateEnemyBars() {
  const canShow = game.started && !game.modalOpen;
  for (const e of enemies) {
    const bar = e.barEl;
    if (!e.alive) {
      if (e.barShown) { e.barShown = false; bar.style.opacity = '0'; }
      continue;
    }
    const d = dist2D(player.x, player.z, e.x, e.z);
    const pr = project(e.x, e.type === 'ghost' ? 3.45 : 2.5, e.z);
    const show = canShow && e.hp < e.maxHp && d < 21 && pr.visible;
    if (show) {
      bar.style.left = pr.x + 'px';
      bar.style.top = pr.y + 'px';
      const pct = Math.round((e.hp / e.maxHp) * 100);
      if (pct !== e.lastPct) { e.lastPct = pct; e.barFill.style.width = pct + '%'; }
    }
    if (show !== e.barShown) {
      e.barShown = show;
      bar.style.opacity = show ? '1' : '0';
    }
  }
}

const mapBase = document.createElement('canvas');
mapBase.width = mapBase.height = MAP_SIZE;

function buildMinimapBase() {
  const c = mapBase.getContext('2d');
  const S = MAP_SIZE / 136;
  const cx = MAP_SIZE / 2, cy = MAP_SIZE / 2;
  const X = (x) => cx + x * S, Z = (z) => cy + z * S;
  c.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
  c.save();
  c.beginPath();
  c.arc(cx, cy, 154, 0, TAU);
  c.clip();
  // deep forest base
  c.fillStyle = '#33573b';
  c.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
  // subtle forest texture dots
  for (let i = 0; i < 120; i++) {
    const a = (i * 2.39996), r = Math.sqrt((i + 0.5) / 120) * 64;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    c.fillStyle = i % 3 === 0 ? 'rgba(30,66,44,.55)' : 'rgba(72,112,70,.30)';
    c.beginPath(); c.arc(X(x), Z(z), 2.6 + (i % 4), 0, TAU); c.fill();
  }
  // clearings in the wood
  for (const cl of CLEARINGS) {
    c.fillStyle = 'rgba(104,132,74,.55)';
    c.beginPath(); c.arc(X(cl.x), Z(cl.z), cl.r * S * 0.9, 0, TAU); c.fill();
  }
  // village meadow
  const vg = c.createLinearGradient(0, Z(-23), 0, Z(26));
  vg.addColorStop(0, '#5d9147');
  vg.addColorStop(1, '#86b65b');
  c.fillStyle = vg;
  c.beginPath();
  c.ellipse(X(0), Z(2), 35 * S, 25 * S, 0, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(255,236,180,.10)';
  c.beginPath(); c.ellipse(X(0), Z(4), 9.5 * S, 8 * S, 0, 0, TAU); c.fill();
  // village border blur
  c.strokeStyle = 'rgba(40,74,42,.35)';
  c.lineWidth = 6;
  c.beginPath(); c.ellipse(X(0), Z(2), 35 * S, 25 * S, 0, 0, TAU); c.stroke();
  // paths
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const p of paths) {
    c.strokeStyle = '#d9b47c';
    c.lineWidth = 3.2;
    c.beginPath();
    p.pts.forEach((pt, i) => { if (i === 0) c.moveTo(X(pt.x), Z(pt.z)); else c.lineTo(X(pt.x), Z(pt.z)); });
    c.stroke();
  }
  // pond
  c.fillStyle = '#389aa3';
  c.beginPath(); c.ellipse(X(-11.5), Z(10), 3.7 * S, 3.2 * S, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(210,245,235,.45)'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = '#ff9fc4';
  c.beginPath(); c.arc(X(-12.1), Z(9.6), 2.2, 0, TAU); c.fill();
  // farm courtyard & plots
  c.fillStyle = '#7a5c3a';
  c.fillRect(X(9.6), Z(7.2), 7.9 * S, 5.6 * S);
  c.strokeStyle = '#e3c98f'; c.lineWidth = 1.6;
  c.strokeRect(X(9.6), Z(7.2), 7.9 * S, 5.6 * S);
  c.fillStyle = 'rgba(108,155,72,.85)';
  for (const plot of farm.plots) c.fillRect(X(plot.x) - 3.2, Z(plot.z) - 2.4, 6.4, 4.8);
  // buildings
  c.fillStyle = '#8c3b26'; c.strokeStyle = 'rgba(30,15,10,.6)'; c.lineWidth = 1.4;
  for (const [bx, bz, bw, bh] of [[-18, 1, 6.4, 6.2], [16, -7, 6.4, 6.2], [-19, -12, 6.4, 6.2], [-20, 17, 4.8, 4.8]]) {
    c.beginPath(); c.rect(X(bx) - (bw * S) / 2, Z(bz) - (bh * S) / 2, bw * S, bh * S); c.fill(); c.stroke();
  }
  c.fillStyle = '#1f6a66';
  c.beginPath(); c.rect(X(-6.5) - 3.2 * S, Z(-6.8) - 2.8 * S, 6.4 * S, 5.6 * S); c.fill(); c.stroke();
  c.fillStyle = '#c58a37';
  c.beginPath(); c.rect(X(7.5) - 2.2 * S, Z(5.1) - 0.9 * S, 4.4 * S, 1.8 * S); c.fill(); c.stroke();
  // chedi gold
  c.fillStyle = '#ffd35e'; c.strokeStyle = '#7a4a12'; c.lineWidth = 1.6;
  c.beginPath(); c.arc(X(7.5), Z(-11), 3.1 * S, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#fff0b8';
  c.beginPath(); c.arc(X(7.5), Z(-11), 1.3 * S, 0, TAU); c.fill();
  // forest gate
  c.strokeStyle = '#e0a54c'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(X(-3.2), Z(-20)); c.lineTo(X(3.2), Z(-20)); c.stroke();
  c.fillStyle = '#5c3a20';
  c.fillRect(X(-3.6), Z(-20) - 3, 3, 6); c.fillRect(X(3.6) - 3, Z(-20) - 3, 3, 6);
  // compass ring
  c.restore();
  c.strokeStyle = 'rgba(255,226,166,.55)';
  c.lineWidth = 3;
  c.beginPath(); c.arc(cx, cy, 153, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(8,20,18,.55)';
  c.lineWidth = 6;
  c.beginPath(); c.arc(cx, cy, 149, 0, TAU); c.stroke();
}

function drawMinimap() {
  const ctx = mapCtx;
  const S = MAP_SIZE / 136;
  const cx = MAP_SIZE / 2, cy = MAP_SIZE / 2;
  const X = (x) => cx + x * S, Z = (z) => cy + z * S;
  ctx.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, TAU);
  ctx.clip();
  ctx.drawImage(mapBase, 0, 0);

  // gathering spots
  for (const n of woodNodes) {
    if (!n.available) continue;
    ctx.fillStyle = '#d99a54'; ctx.strokeStyle = 'rgba(24,14,6,.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(X(n.x), Z(n.z), 3.0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  for (const n of herbNodes) {
    if (!n.available) continue;
    ctx.fillStyle = n.mesh.color || '#8af0e0'; ctx.strokeStyle = 'rgba(12,30,24,.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(X(n.x), Z(n.z) - 3.6); ctx.lineTo(X(n.x) + 3.1, Z(n.z)); ctx.lineTo(X(n.x), Z(n.z) + 3.6); ctx.lineTo(X(n.x) - 3.1, Z(n.z));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // ripe crops
  for (const plot of farm.plots) {
    if (plot.state !== 'ripe') continue;
    ctx.fillStyle = '#ffe07a'; ctx.strokeStyle = 'rgba(60,36,4,.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(X(plot.x), Z(plot.z), 2.5, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // villagers
  for (const npc of npcs) {
    ctx.fillStyle = npc.id === 'elder' && game.questReadyNow ? '#fff2b8' : '#ffd66e';
    ctx.strokeStyle = 'rgba(40,26,6,.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(npc.x), Z(npc.z), npc.id === 'elder' ? 4.6 : 3.5, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // enemies
  for (const e of enemies) {
    if (!e.alive) continue;
    ctx.fillStyle = e.type === 'boar' ? '#ff7d52' : '#7ef5df';
    ctx.strokeStyle = 'rgba(16,10,8,.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(e.x), Z(e.z), e.tier > 1 ? 4.4 : 3.6, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // player arrow
  const px = X(player.x), pz = Z(player.z);
  const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
  // camera view wedge
  const cfx = -Math.sin(cam.yaw), cfz = -Math.cos(cam.yaw);
  const ca = Math.atan2(cfz, cfx);
  ctx.fillStyle = 'rgba(255,246,220,.14)';
  ctx.beginPath();
  ctx.moveTo(px, pz);
  ctx.arc(px, pz, 30, ca - 0.5, ca + 0.5);
  ctx.closePath();
  ctx.fill();
  // arrow
  ctx.save();
  ctx.translate(px, pz);
  ctx.beginPath();
  ctx.moveTo(fx * 10, fz * 10);
  ctx.lineTo(-fx * 6.5 + fz * 6, -fz * 6.5 - fx * 6);
  ctx.lineTo(-fx * 3, -fz * 3);
  ctx.lineTo(-fx * 6.5 - fz * 6, -fz * 6.5 + fx * 6);
  ctx.closePath();
  ctx.fillStyle = '#fff6e0';
  ctx.strokeStyle = '#2a1c08';
  ctx.lineWidth = 2.2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // north tick
  ctx.fillStyle = 'rgba(255,236,190,.9)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 146);
  ctx.lineTo(cx - 6, cy - 133);
  ctx.lineTo(cx + 6, cy - 133);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ============================================================
   Camera
   ============================================================ */
function updateCamera(dt) {
  if (!game.started) {
    game.ambientTime += dt;
    const a = game.ambientTime * 0.055 + 0.7;
    _desiredPos.set(Math.sin(a) * 25, 8.8 + Math.sin(game.ambientTime * 0.11) * 1.1, Math.cos(a) * 25 + 1.5);
    camera.position.lerp(_desiredPos, 1 - Math.exp(-2.0 * dt));
    _finalLook.set(0, 3.0, 1.5);
    camera.lookAt(_finalLook);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    return;
  }
  const cosP = Math.cos(cam.pitch);
  const tx = player.x, tz = player.z;
  const dist = cam.dist;
  _desiredPos.set(
    tx + Math.sin(cam.yaw) * cosP * dist,
    Math.max(0.85, 1.25 + Math.sin(cam.pitch) * dist + 1.1),
    tz + Math.cos(cam.yaw) * cosP * dist
  );
  _desiredLook.set(tx, 1.95, tz);

  if (game.introT < 1) {
    game.introT = Math.min(1, game.introT + dt / 1.85);
    const k = smooth(game.introT);
    camera.position.lerpVectors(_camStartPos, _desiredPos, k);
    _finalLook.lerpVectors(_camStartLook, _desiredLook, k);
  } else {
    camera.position.copy(_desiredPos);
    _finalLook.copy(_desiredLook);
  }
  if (game.camShake > 0.001) {
    const s = game.camShake;
    camera.position.x += rand(-1, 1) * s * 0.42;
    camera.position.y += rand(-1, 1) * s * 0.32;
    camera.position.z += rand(-1, 1) * s * 0.42;
    game.camShake = Math.max(0, game.camShake - dt * 2.5);
  }
  camera.lookAt(_finalLook);
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
}

/* ============================================================
   Start, mute, modal actions & quest turn-in
   ============================================================ */
function startGame() {
  if (game.started) return;
  audio.init();
  game.started = true;
  _camStartPos.copy(camera.position);
  camera.getWorldDirection(_v);
  _camStartLook.copy(camera.position).addScaledVector(_v, 24);
  game.introT = 0;
  startScreen.classList.add('leaving');
  hud.classList.remove('hidden');
  document.body.classList.add('playing');
  startBtn.disabled = true;
  audio.uiClick();
  updateHUD();
  setTimeout(() => {
    if (!game.started) return;
    showBanner('Ban Suan Sawan', 'Blade of the Village', 'gold');
    showToast('Speak with Elder Somchai at the sala', 'gold', 3400);
  }, 750);
}

function toggleMute() {
  const m = audio.toggleMute();
  muteBtn.classList.toggle('off', m);
  muteBtn.querySelectorAll('.wave').forEach((el) => { el.style.display = m ? 'none' : ''; });
  const mx = muteBtn.querySelector('.mute-x');
  if (mx) mx.style.display = m ? '' : 'none';
  muteBtn.title = m ? 'Unmute (M)' : 'Mute (M)';
  if (game.started) showToast(m ? 'Sound muted' : 'Sound on', '', 1200);
}

function turnInQuest() {
  if (game.questStage >= QUESTS.length) { closeModal(); return; }
  const q = QUESTS[game.questStage];
  if (!getQuestState().ready) return;
  if (q.id === 'gather') {
    player.inv.wood = Math.max(0, player.inv.wood - 3);
    player.inv.herb = Math.max(0, player.inv.herb - 3);
  }
  if (q.reward.gold) player.gold += q.reward.gold;
  if (q.reward.tonic) { player.inv.tonic += q.reward.tonic; bumpChip('tonic'); }
  closeModal();
  audio.quest();
  game.questStage++;
  game.questBase = { boar: game.kills.boar, ghost: game.kills.ghost };
  game.questReadySignaled = false;
  game.questReadyNow = false;
  spawnRing(player.x, player.z, '#ffd66e', 5.2, 0.85);
  spawnBurst(player.x, 1.3, player.z, '#ffe08a', 28, {
    sizeMin: 0.22, sizeMax: 0.56, vyMin: 1.5, vyMax: 4.2, speedMin: 1.4, speedMax: 3.4, lifeMin: 0.5, lifeMax: 1.0,
  });
  spawnFloat(player.x, 2.55, player.z, `+${q.reward.gold} gold`, 'xp small');
  showBanner('Quest Complete', q.title, 'gold');
  gainExp(q.reward.exp, false);
  if (q.reward.exp) setTimeout(() => spawnFloat(player.x, 2.95, player.z, `+${q.reward.exp} EXP`, 'xp small'), 380);
  if (q.reward.tonic) showToast(`Received ${q.reward.tonic} Healing Tonic`, 'good', 2600);
  updateHUD();
  if (game.questStage < QUESTS.length) {
    setTimeout(() => {
      if (game.started && !game.modalOpen) showToast(`New journal entry: ${QUESTS[game.questStage].title}`, 'gold', 3200);
    }, 2500);
  }
}

/* ============================================================
   Input bindings
   ============================================================ */
function bindUI() {
  startBtn.addEventListener('click', startGame);
  helpBtn.addEventListener('click', openHelp);
  muteBtn.addEventListener('click', toggleMute);
  tonicBtn.addEventListener('click', useTonic);
  modalClose.addEventListener('click', closeModal);
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) closeModal(); });
  modalCard.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.act === 'close') { closeModal(); return; }
    if (btn.dataset.act === 'respawn') { closeModal(); return; }
    if (btn.dataset.act === 'turnin') { turnInQuest(); return; }
    if (btn.dataset.buy) {
      const item = SHOP_BUY.find((i) => i.id === btn.dataset.buy);
      if (!item || player.gold < item.price) { audio.error(); return; }
      player.gold -= item.price;
      player.inv[item.id] = (player.inv[item.id] || 0) + 1;
      audio.coin();
      bumpChip(item.id);
      updateHUD();
      refreshShop();
      return;
    }
    if (btn.dataset.sell) {
      const item = SHOP_SELL.find((i) => i.id === btn.dataset.sell);
      if (!item || player.inv[item.id] <= 0) { audio.error(); return; }
      player.inv[item.id]--;
      player.gold += item.price;
      audio.coin();
      bumpChip(item.id);
      updateHUD();
      refreshShop();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (game.modalOpen) { e.preventDefault(); closeModal(); }
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) { toggleMute(); return; }
    if (e.repeat) {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      return;
    }
    if (!game.started) {
      if ((e.code === 'Enter' || e.code === 'Space') && !startBtn.disabled) { e.preventDefault(); startGame(); }
      return;
    }
    if (game.modalOpen) return;
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    switch (e.code) {
      case 'KeyJ': triggerAttack(); break;
      case 'Space': tryDodge(); break;
      case 'KeyE': performInteract(); break;
      case 'KeyQ': useTonic(); break;
      case 'KeyH': openHelp(); break;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });

  // Mouse / touch camera orbit on the 3D canvas
  const canvas = renderer.domElement;
  let dragId = null, lastX = 0, lastY = 0, downX = 0, downY = 0, moved = 0, downT = 0, dragType = '';
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragId !== null) return;
    dragId = e.pointerId; dragType = e.pointerType;
    lastX = downX = e.clientX; lastY = downY = e.clientY;
    moved = 0; downT = performance.now();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (!game.started || game.modalOpen) return;
    cam.yaw -= dx * 0.0055;
    cam.pitch = clamp(cam.pitch + dy * 0.004, 0.07, 1.02);
  });
  const endDrag = (e) => {
    if (e.pointerId !== dragId) return;
    const wasClick = moved < 8 && performance.now() - downT < 420 && dragType === 'mouse';
    dragId = null;
    if (wasClick && game.started && !game.modalOpen) triggerAttack();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', (e) => { if (e.pointerId === dragId) dragId = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    if (!game.started || game.modalOpen) return;
    cam.dist = clamp(cam.dist + e.deltaY * 0.0045, 5.2, 12.5);
    e.preventDefault();
  }, { passive: false });

  // Touch joystick
  const joySet = (e) => {
    const dx = e.clientX - joyCx, dy = e.clientY - joyCy;
    const max = 42;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, len / max);
    const nx = (dx / len) * k, ny = (dy / len) * k;
    touchMove.x = nx; touchMove.y = ny;
    joyKnob.style.transform = `translate(${nx * max}px, ${ny * max}px)`;
  };
  const joyEnd = (e) => {
    if (e.pointerId !== joyPointer) return;
    joyPointer = null;
    touchMove.x = 0; touchMove.y = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  };
  joyZone.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (joyPointer !== null) return;
    joyPointer = e.pointerId;
    const r = joyZone.getBoundingClientRect();
    joyCx = r.left + r.width / 2; joyCy = r.top + r.height / 2;
    try { joyZone.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    joySet(e);
  });
  joyZone.addEventListener('pointermove', (e) => { if (e.pointerId === joyPointer) { e.preventDefault(); joySet(e); } });
  joyZone.addEventListener('pointerup', joyEnd);
  joyZone.addEventListener('pointercancel', joyEnd);
  joyZone.addEventListener('lostpointercapture', joyEnd);

  // Touch action buttons
  const bindBtn = (el, fn) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
  };
  bindBtn(btnAttack, triggerAttack);
  bindBtn(btnDodge, tryDodge);
  bindBtn(btnInteract, performInteract);

  window.addEventListener('resize', () => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });
}

/* ============================================================
   Main loop
   ============================================================ */
let lastFrameTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  game.time += rawDt;
  audio.update();
  if (game.hitStop > 0) game.hitStop = Math.max(0, game.hitStop - rawDt);
  const dt = game.hitStop > 0 ? rawDt * 0.12 : rawDt;

  updateWorldFX(rawDt);

  if (!game.started) {
    player.speed = 0;
    animatePlayer(rig, animState(game.time));
    updateEnemies(rawDt);
    updateNodes(rawDt);
    updateFarm(rawDt);
    updateTargetRing(rawDt);
  } else if (game.modalOpen) {
    if (!player.dead) {
      player.speed = damp(player.speed, 0, 12, rawDt);
      player.attackTime = 0;
      player.queuedAttack = false;
      rig.group.position.set(player.x, 0, player.z);
      rig.group.rotation.y = player.heading;
      animatePlayer(rig, animState(game.time));
    } else {
      player.deadT += rawDt;
      animatePlayer(rig, animState(game.time));
    }
    updatePrompt();
    updateTargetRing(rawDt);
  } else {
    updatePlayer(dt);
    updateFarm(dt);
    updateNodes(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateZone();
    updatePrompt();
    updateTargetRing(dt);
    updateBars();
  }

  updateEffects(rawDt);
  updateNPCs(rawDt);
  updateChickens(rawDt);
  updateCamera(rawDt);
  updateEnemyBars();
  drawMinimap();
  renderer.render(scene, camera);
}

/* ============================================================
   Boot
   ============================================================ */
buildMinimapBase();
bindUI();
updateHUD();
updateQuestHUD();
const _initialState = animState(0);
_initialState.time = 0;
animatePlayer(rig, _initialState);
rig.group.position.set(player.x, 0, player.z);
rig.group.rotation.y = player.heading;
requestAnimationFrame(frame);
setTimeout(() => {
  startBtn.disabled = false;
  startBtnLabel.textContent = 'Enter the village';
}, 80);
// Lightweight debug handle for automated play-testing.
window.__suanSawan = { player, game, enemies, npcs, woodNodes, herbNodes, farm, projectiles, effects, camera, cam, audio, rig, renderer, scene, colliders, updateHUD };
