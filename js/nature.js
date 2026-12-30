import * as THREE from 'three';
import {
  mat, mesh, group, TAU, HPI, clamp, rand, leafShape, makeGlowTexture,
} from './utils.js';

const std = (color, opts = {}) => mat(color, opts);
export const RIPE_AT = 0.8;

/* ============================================================
   Lotus pond with koi, lily pads and a little wooden pier
   ============================================================ */
export function createPond() {
  const g = new THREE.Group();
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#2fa3a7', roughness: 0.16, metalness: 0.18, transparent: true, opacity: 0.9,
    emissive: 0x0c4e58, emissiveIntensity: 0.55, flatShading: true,
  });
  const waterGeo = new THREE.CircleGeometry(1, 22);
  waterGeo.rotateX(-HPI);
  const water = mesh(waterGeo, waterMat, { pos: [0, 0.055, 0], scale: [3.5, 1, 3.0], cast: false });
  g.add(water);
  // lighter shallow rim
  const rimGeo = new THREE.RingGeometry(0.86, 1, 22);
  rimGeo.rotateX(-HPI);
  g.add(mesh(rimGeo, new THREE.MeshBasicMaterial({ color: '#8fe0d2', transparent: true, opacity: 0.32, depthWrite: false }), {
    pos: [0, 0.065, 0], scale: [3.5, 1, 3.0], cast: false,
  }));

  // bank rocks
  const rockCols = ['#9a9588', '#7f8a78', '#b0a48d', '#6f7c70'];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    const rx = 3.62 + (i % 3) * 0.13, rz = 3.12 + (i % 2) * 0.16;
    g.add(mesh(new THREE.DodecahedronGeometry(0.38, 0), std(rockCols[i % 4]), {
      pos: [Math.sin(a) * rx, 0.16, Math.cos(a) * rz], rot: [i * 0.7, a * 1.3, 0.2], scale: [1 + (i % 3) * 0.2, 0.7, 0.9 + (i % 2) * 0.25],
    }));
  }
  // reeds at the north-west bank
  for (let i = 0; i < 9; i++) {
    const a = 2.3 + i * 0.14;
    const x = Math.sin(a) * 3.45, z = Math.cos(a) * 2.95;
    const h = 0.9 + (i % 3) * 0.28;
    g.add(mesh(new THREE.CylinderGeometry(0.025, 0.04, h, 4), std('#6f9a4a'), { pos: [x, h / 2, z], rot: [0.08, 0, (i % 2 ? 1 : -1) * 0.06], cast: false }));
    g.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.25, 5), std('#6b4426'), { pos: [x, h + 0.05, z], cast: false }));
  }

  // lily pads & lotus blossoms
  const padMat = std('#4c9c59', { roughness: 0.8 });
  const padSpots = [[-1.5, 0.9, 0.4], [-0.6, 1.5, 0.32], [1.2, -1.2, 0.42], [1.8, 0.4, 0.3], [-1.9, -0.6, 0.35], [0.5, -0.2, 0.26]];
  padSpots.forEach(([x, z, r], i) => {
    g.add(mesh(new THREE.CylinderGeometry(r, r, 0.035, 9), padMat, { pos: [x, 0.085, z], rot: [0, i * 0.7, 0], cast: false }));
    if (i === 0 || i === 2 || i === 4) {
      const fx = x + 0.06, fz = z + 0.04;
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * TAU;
        g.add(mesh(new THREE.ConeGeometry(0.075, 0.24, 4), std(p % 2 ? '#ff9fc4' : '#ffc0d8'), {
          pos: [fx + Math.cos(a) * 0.09, 0.2, fz + Math.sin(a) * 0.09], rot: [0.45 * Math.sin(a), 0, -0.45 * Math.cos(a)], cast: false,
        }));
      }
      g.add(mesh(new THREE.IcosahedronGeometry(0.07, 0), std('#ffd35c'), { pos: [fx, 0.25, fz], cast: false }));
    }
  });

  // little wooden pier on the eastern bank
  const pier = new THREE.Group();
  pier.position.set(2.75, 0, 0.35);
  for (let i = 0; i < 4; i++) {
    pier.add(mesh(new THREE.BoxGeometry(0.5, 0.09, 1.15), std(i % 2 ? '#a67443' : '#936135', { roughness: 0.9 }), { pos: [-i * 0.5, 0.23, 0] }));
  }
  for (const z of [-0.52, 0.52]) {
    pier.add(mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.75, 5), std('#5b3a22'), { pos: [-1.65, 0.3, z] }));
    pier.add(mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.75, 5), std('#5b3a22'), { pos: [-0.1, 0.3, z] }));
  }
  g.add(pier);

  // koi fish (animated by world)
  const fish = [];
  const koiCols = ['#ff8a3a', '#ffd9c2', '#ffb03a'];
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group();
    const white = i === 1;
    fg.add(mesh(new THREE.IcosahedronGeometry(0.14, 0), std(white ? '#fff0dd' : koiCols[i]), { scale: [1.7, 0.55, 0.7], cast: false }));
    fg.add(mesh(new THREE.ConeGeometry(0.11, 0.24, 4), std(white ? '#ff9a5a' : '#ffd27a'), { pos: [-0.25, 0, 0], rot: [0, 0, -HPI], cast: false }));
    if (!white) fg.add(mesh(new THREE.IcosahedronGeometry(0.07, 0), std('#fff4e6'), { pos: [0.06, 0.055, 0.02], scale: [1.3, 0.5, 0.9], cast: false }));
    fg.position.set(0, 0.1, 0);
    g.add(fg);
    fish.push({ group: fg, a: i * 2.1, rx: 1.2 + i * 0.45, rz: 0.85 + i * 0.32, speed: 0.36 + i * 0.1, dir: i % 2 ? 1 : -1 });
  }

  // expanding ripples
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.RingGeometry(0.82, 0.9, 26);
    geo.rotateX(-HPI);
    const rMat = new THREE.MeshBasicMaterial({ color: '#d6fff8', transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending });
    const r = mesh(geo, rMat, { pos: [(i - 1) * 1.1, 0.075, (i % 2 ? 0.7 : -0.5)], cast: false });
    g.add(r);
    ripples.push({ mesh: r, mat: rMat, phase: i * 2.3, baseX: (i - 1) * 1.1, baseZ: i % 2 ? 0.7 : -0.5 });
  }
  return { group: g, water, waterMat, fish, ripples };
}

/* ============================================================
   Small rice plot with fence, plots and scarecrow
   ============================================================ */
function makeTilledBed() {
  const pg = new THREE.Group();
  pg.add(mesh(new THREE.BoxGeometry(1.28, 0.13, 1.02), std('#57381f', { roughness: 1 }), { pos: [0, 0.07, 0], receive: true }));
  for (const z of [-0.25, 0.0, 0.25]) {
    pg.add(mesh(new THREE.BoxGeometry(1.12, 0.045, 0.1), std('#6f4a2a', { roughness: 1 }), { pos: [0, 0.145, z], cast: false }));
  }
  return pg;
}
function makeCropStages(seed) {
  const sprout = new THREE.Group();
  const green = new THREE.Group();
  const ripe = new THREE.Group();
  const leafA = std('#62b84f', { roughness: 0.85, side: THREE.DoubleSide });
  const leafB = std('#84cf5d', { roughness: 0.85, side: THREE.DoubleSide });
  const stemMat = std('#4f9c45', { roughness: 0.88 });
  const goldStem = std('#c4a84e', { roughness: 0.85 });
  const grainMat = std('#f5c650', { roughness: 0.72, emissive: 0x5a3a00, emissiveIntensity: 0.25 });
  const positions = [[-0.38, -0.24], [0.02, -0.27], [0.4, -0.2], [-0.28, 0.2], [0.16, 0.24], [0.42, 0.18], [-0.06, 0.02]];

  positions.forEach(([x, z], i) => {
    // sprout
    sprout.add(mesh(new THREE.ConeGeometry(0.07, 0.22 + (i % 2) * 0.08, 4), i % 2 ? leafA : leafB, { pos: [x, 0.14, z], rot: [0.1, i, i % 2 ? 0.15 : -0.15], cast: false }));
    sprout.add(mesh(new THREE.ConeGeometry(0.055, 0.17, 4), leafB, { pos: [x + 0.06, 0.12, z + 0.03], rot: [0.2, i + 1, 0.5], cast: false }));
    // leafy green rice
    const gh = 0.58 + (i % 3) * 0.1;
    green.add(mesh(new THREE.CylinderGeometry(0.028, 0.038, gh, 5), stemMat, { pos: [x, 0.13 + gh / 2, z], rot: [0.04 * ((i % 3) - 1), i, 0], cast: false }));
    green.add(mesh(new THREE.ConeGeometry(0.07, 0.58, 4), leafA, { pos: [x - 0.08, 0.45, z + 0.03], rot: [0.2, i * 1.7, 0.52], cast: false }));
    green.add(mesh(new THREE.ConeGeometry(0.065, 0.5, 4), leafB, { pos: [x + 0.09, 0.42, z - 0.03], rot: [-0.15, i * 2.1, -0.55], cast: false }));
    // golden ripe rice
    const rh = 0.66 + (i % 3) * 0.08;
    ripe.add(mesh(new THREE.CylinderGeometry(0.026, 0.036, rh, 5), goldStem, { pos: [x, 0.13 + rh / 2, z], rot: [0.05 * ((i % 3) - 1), i, 0.03], cast: false }));
    ripe.add(mesh(new THREE.IcosahedronGeometry(0.09, 0), grainMat, { pos: [x + 0.02, 0.2 + rh + 0.12, z], scale: [1, 2.0, 1], rot: [0.12, i, 0.12 * ((i % 3) - 1)], cast: false }));
    ripe.add(mesh(new THREE.IcosahedronGeometry(0.07, 0), grainMat, { pos: [x - 0.07, 0.2 + rh - 0.02, z + 0.03], scale: [1, 1.7, 1], rot: [0.2, i, 0.55], cast: false }));
    ripe.add(mesh(new THREE.ConeGeometry(0.06, 0.46, 4), std('#d8ba58'), { pos: [x + 0.1, 0.4, z - 0.02], rot: [-0.1, i * 1.3, -0.6], cast: false }));
  });
  // glimmer over ripe crops
  const glintMat = new THREE.SpriteMaterial({ map: makeGlowTexture('#ffe08a'), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
  const glint = new THREE.Sprite(glintMat);
  glint.position.set(0.15, 1.2, 0.05);
  glint.scale.setScalar(1.0);
  ripe.add(glint);
  const wrap = new THREE.Group();
  wrap.add(sprout, green, ripe);
  wrap.userData = { sprout, green, ripe, glint };
  return wrap;
}

export function setPlotGrowth(plot, growth) {
  const g = clamp(growth, 0, 1);
  plot.growth = g;
  const { sprout, green, ripe } = plot.stages;
  sprout.visible = g < 0.34;
  green.visible = g >= 0.34 && g < RIPE_AT;
  ripe.visible = g >= RIPE_AT;
  if (sprout.visible) sprout.scale.setScalar(0.55 + (g / 0.34) * 0.55);
  if (green.visible) green.scale.setScalar(0.62 + ((g - 0.34) / (RIPE_AT - 0.34)) * 0.46);
  if (ripe.visible) ripe.scale.setScalar(1);
}

export function createFarm() {
  const g = new THREE.Group();
  const cx = 13.55, cz = 10.0;
  // packed earth courtyard
  g.add(mesh(new THREE.BoxGeometry(7.4, 0.045, 5.25), std('#6c5334', { roughness: 1 }), { pos: [cx, 0.018, cz], receive: true, cast: false }));
  // slightly different soil strips for depth
  for (let r = 0; r < 3; r++) {
    g.add(mesh(new THREE.BoxGeometry(6.6, 0.03, 0.55), std('#7a6040', { roughness: 1 }), { pos: [cx, 0.04, 8.2 + r * 1.8], receive: true, cast: false }));
  }

  const cols = [11.15, 12.75, 14.35, 15.95];
  const rows = [8.75, 10.0, 11.25];
  const plots = [];
  let idx = 0;
  for (const z of rows) {
    for (const x of cols) {
      const pg = makeTilledBed();
      pg.position.set(x, 0, z);
      const stages = makeCropStages(idx);
      stages.position.y = 0.13;
      pg.add(stages);
      g.add(pg);
      const plot = { index: idx, x, z, group: pg, stages: stages.userData, growth: 0 };
      setPlotGrowth(plot, 0);
      plots.push(plot);
      idx++;
    }
  }

  // bamboo fence around the plot (gap on the west side)
  const bamboo = std('#c7a963', { roughness: 0.88 });
  const bambooDark = std('#94783d', { roughness: 0.9 });
  const rope = std('#7a5a35');
  const fenceColliders = [];
  function fenceLine(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(2, Math.round(len / 1.1));
    const ang = Math.atan2(x2 - x1, z2 - z1);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      g.add(mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.95, 5), bambooDark, { pos: [x, 0.47, z] }));
      g.add(mesh(new THREE.OctahedronGeometry(0.075, 0), bamboo, { pos: [x, 0.98, z], cast: false }));
    }
    for (const y of [0.34, 0.68]) {
      const rail = mesh(new THREE.CylinderGeometry(0.045, 0.045, len + 0.2, 5), y > 0.5 ? bamboo : bambooDark, {
        pos: [(x1 + x2) / 2, y, (z1 + z2) / 2], rot: [HPI, 0, 0],
      });
      rail.rotation.set(HPI, ang, 0);
      rail.rotation.order = 'YXZ';
      rail.rotation.set(HPI, ang, 0);
      g.add(rail);
    }
  }
  fenceLine(9.95, 7.5, 9.95, 9.25);
  fenceLine(9.95, 10.8, 9.95, 12.5);
  fenceLine(9.95, 7.5, 17.15, 7.5);
  fenceLine(9.95, 12.5, 17.15, 12.5);
  fenceLine(17.15, 7.5, 17.15, 12.5);
  // gate posts at the opening
  for (const z of [9.25, 10.8]) {
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 1.35, 6), std('#6a4427'), { pos: [9.95, 0.67, z] }));
    g.add(mesh(new THREE.OctahedronGeometry(0.13, 0), std('#e8b24a', { metalness: 0.4, roughness: 0.4 }), { pos: [9.95, 1.42, z] }));
  }
  // small arch over the field entrance
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.1, 1.95), std('#6a4427'), { pos: [9.95, 1.28, 10.02] }));
  fenceColliders.push({ cx: 9.95, cz: 8.38, hx: 0.13, hz: 0.92 });
  fenceColliders.push({ cx: 9.95, cz: 11.65, hx: 0.13, hz: 0.9 });
  fenceColliders.push({ cx: 13.55, cz: 7.5, hx: 3.68, hz: 0.13 });
  fenceColliders.push({ cx: 13.55, cz: 12.5, hx: 3.68, hz: 0.13 });
  fenceColliders.push({ cx: 17.15, cz: 10.0, hx: 0.13, hz: 2.58 });

  // scarecrow just outside the east fence
  const sc = new THREE.Group();
  sc.position.set(18.05, 0, 8.55);
  sc.rotation.y = -0.5;
  sc.add(mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.3, 6), std('#5f3d24'), { pos: [0, 1.15, 0] }));
  sc.add(mesh(new THREE.BoxGeometry(1.75, 0.09, 0.09), std('#5f3d24'), { pos: [0, 1.55, 0] }));
  sc.add(mesh(new THREE.BoxGeometry(0.62, 0.64, 0.32), std('#b94a2c', { roughness: 0.9 }), { pos: [0, 1.35, 0] }));
  sc.add(mesh(new THREE.BoxGeometry(0.38, 0.5, 0.3), std('#2a7b7d', { roughness: 0.9 }), { pos: [-0.44, 1.45, 0] }));
  sc.add(mesh(new THREE.BoxGeometry(0.38, 0.5, 0.3), std('#2a7b7d', { roughness: 0.9 }), { pos: [0.44, 1.45, 0] }));
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      sc.add(mesh(new THREE.ConeGeometry(0.05, 0.32, 4), std('#e8c56a'), { pos: [sx * (0.68 + k * 0.05), 1.38 - k * 0.03, 0.02], rot: [0, 0, sx * (1.5 + k * 0.2)], cast: false }));
    }
  }
  sc.add(mesh(new THREE.IcosahedronGeometry(0.27, 1), std('#e9d3a8'), { pos: [0, 1.93, 0] }));
  faceScarecrow(sc);
  sc.add(mesh(new THREE.ConeGeometry(0.56, 0.36, 9), std('#dfb45a'), { pos: [0, 2.38, 0] }));
  sc.add(mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.045, 12), std('#c39745'), { pos: [0, 2.22, 0] }));
  g.add(sc);

  // water jar & basket by the entrance
  g.add(mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.55, 8), std('#b86036'), { pos: [9.25, 0.28, 12.1] }));
  g.add(mesh(new THREE.TorusGeometry(0.26, 0.04, 5, 10), std('#8d4324'), { pos: [9.25, 0.55, 12.1], rot: [HPI, 0, 0], cast: false }));
  return { group: g, plots, fenceColliders, scarecrow: sc, center: { x: cx, z: cz } };
}

function faceScarecrow(sc) {
  const dark = std('#3b2417');
  sc.add(mesh(new THREE.SphereGeometry(0.035, 5, 4), dark, { pos: [-0.09, 1.98, 0.25], cast: false }));
  sc.add(mesh(new THREE.SphereGeometry(0.035, 5, 4), dark, { pos: [0.09, 1.98, 0.25], cast: false }));
  sc.add(mesh(new THREE.BoxGeometry(0.16, 0.03, 0.03), std('#7c2f22'), { pos: [0, 1.84, 0.25], cast: false }));
  sc.add(mesh(new THREE.ConeGeometry(0.045, 0.12, 4), std('#d77a3c'), { pos: [0, 1.9, 0.28], rot: [HPI, 0, 0], cast: false }));
}

/* ============================================================
   Wood & herb gathering nodes
   ============================================================ */
export function createWoodNodeMesh(seed = 0) {
  const g = new THREE.Group();
  const bark = std('#6b4326', { roughness: 0.95 });
  const barkDark = std('#4e2f1b', { roughness: 0.95 });
  const cut = std('#d8ad72', { roughness: 0.88 });
  const stump = new THREE.Group();
  stump.add(mesh(new THREE.CylinderGeometry(0.38, 0.5, 0.42, 7), bark, { pos: [0, 0.21, 0] }));
  stump.add(mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.045, 7), cut, { pos: [0, 0.44, 0] }));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.4;
    stump.add(mesh(new THREE.ConeGeometry(0.13, 0.5, 4), barkDark, { pos: [Math.cos(a) * 0.46, 0.1, Math.sin(a) * 0.46], rot: [Math.PI / 2 + 0.2, -a, 0], cast: false }));
  }
  g.add(stump);

  const full = new THREE.Group();
  function log(px, py, pz, ry, rz, len) {
    const lg = new THREE.Group();
    lg.position.set(px, py, pz);
    lg.rotation.set(0, ry, rz || 0);
    lg.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, len, 7), bark, { rot: [0, 0, HPI] }));
    for (const sx of [-1, 1]) {
      lg.add(mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.045, 7), cut, { pos: [sx * (len / 2 + 0.012), 0, 0], rot: [0, 0, HPI], cast: false }));
      lg.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 6), std('#b98952'), { pos: [sx * (len / 2 + 0.02), 0, 0], rot: [0, 0, HPI], cast: false }));
    }
    return lg;
  }
  full.add(log(0.08, 0.62, 0.02, 0.25, 0.02, 1.5));
  full.add(log(-0.04, 1.02, -0.02, -0.38, 0.1, 1.32));
  full.add(log(0.02, 0.62, -0.56, 1.2, 0.02, 1.38));
  full.add(log(0.05, 1.42, 0.0, 0.08, -0.08, 1.15));
  // hatchet resting on the pile
  const axe = new THREE.Group();
  axe.position.set(0.22, 1.42, 0.3);
  axe.rotation.set(0.15, 0.2, -0.55);
  axe.add(mesh(new THREE.BoxGeometry(0.07, 0.85, 0.07), std('#5a3a22')));
  axe.add(mesh(new THREE.BoxGeometry(0.34, 0.2, 0.075), std('#9aa3a6', { metalness: 0.6, roughness: 0.35 }), { pos: [0.11, 0.38, 0] }));
  axe.add(mesh(new THREE.BoxGeometry(0.1, 0.24, 0.085), std('#c8d0d0', { metalness: 0.6, roughness: 0.3 }), { pos: [0.28, 0.38, 0] }));
  full.add(axe);
  // little leaf sprigs
  full.add(mesh(new THREE.IcosahedronGeometry(0.16, 0), std('#6fae4d'), { pos: [-0.5, 0.9, -0.25], scale: [1.4, 0.6, 1], cast: false }));
  full.add(mesh(new THREE.IcosahedronGeometry(0.12, 0), std('#8cc65c'), { pos: [-0.66, 0.98, -0.1], scale: [1.4, 0.6, 1], cast: false }));
  g.add(full);

  const glintMat = new THREE.SpriteMaterial({ map: makeGlowTexture('#ffe3a1'), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const glint = new THREE.Sprite(glintMat);
  glint.position.set(0, 1.95, 0);
  glint.scale.setScalar(0.9);
  g.add(glint);
  g.rotation.y = seed * 1.37;
  return { group: g, full, stump, glint };
}

export function createHerbNodeMesh(seed = 0) {
  const palette = ['#7ff5df', '#ff9bd6', '#ffe27a', '#b49aff'];
  const glowColor = palette[seed % palette.length];
  const g = new THREE.Group();
  const leafMat = std('#3f8d5a', { roughness: 0.82, side: THREE.DoubleSide });
  const leafMat2 = std('#5eb37a', { roughness: 0.82, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    g.add(mesh(new THREE.ConeGeometry(0.16, 0.55, 4), i % 2 ? leafMat : leafMat2, {
      pos: [Math.cos(a) * 0.18, 0.26, Math.sin(a) * 0.18], rot: [0.75 * Math.sin(a), 0, -0.75 * Math.cos(a)], cast: false,
    }));
  }
  const stemMat = std('#4d9b68');
  const blossomMat = std(glowColor, { roughness: 0.35, emissive: glowColor, emissiveIntensity: 1.6 });
  for (const [x, z, h, s] of [[0.02, 0.0, 0.72, 1.2], [-0.2, 0.12, 0.55, 0.95], [0.2, -0.08, 0.6, 1.0], [0.05, 0.22, 0.48, 0.8]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.025, 0.035, h, 5), stemMat, { pos: [x, h / 2 + 0.05, z], rot: [0.12 * z * 4, 0, -0.12 * x * 4], cast: false }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.105 * s, 0), blossomMat, { pos: [x - 0.03 * x * 8, h + 0.09, z - 0.03 * z * 8], scale: [1, 0.85, 1], cast: false }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.06 * s, 0), std('#fff6d8', { emissive: glowColor, emissiveIntensity: 0.7 }), { pos: [x - 0.03 * x * 8, h + 0.15, z - 0.03 * z * 8], cast: false }));
  }
  const glowMat = new THREE.SpriteMaterial({ map: makeGlowTexture(glowColor), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, 0.48, 0);
  glow.scale.set(1.8, 1.8, 1);
  g.add(glow);
  g.scale.setScalar(1.12);
  return { group: g, glow, glowMat, blossomMat, color: glowColor };
}

/* ============================================================
   Tropical village flora
   ============================================================ */
export function createPalm(seed = 0, scale = 1) {
  const g = new THREE.Group();
  const trunkA = std('#9a7a4f', { roughness: 0.95 });
  const trunkB = std('#82633f', { roughness: 0.95 });
  const segs = 6;
  let crownX = 0;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const x = Math.pow(t, 1.9) * 0.95;
    const y = 0.48 + i * 0.94;
    crownX = Math.pow((i + 1) / segs, 1.9) * 0.95;
    g.add(mesh(new THREE.CylinderGeometry(0.19 - i * 0.012, 0.27 - i * 0.012, 1.02, 6), i % 2 ? trunkA : trunkB, {
      pos: [x, y, 0], rot: [0, 0, -0.12 - t * 0.16],
    }));
    if (i > 0) g.add(mesh(new THREE.TorusGeometry(0.24 - i * 0.012, 0.035, 5, 9), trunkB, { pos: [x - 0.03, y - 0.5, 0], rot: [HPI, 0, 0], cast: false }));
  }
  const crown = new THREE.Group();
  crown.position.set(crownX + 0.13, 5.3, 0);
  g.add(crown);
  const leafMats = [
    std('#3e9b54', { roughness: 0.82, side: THREE.DoubleSide }),
    std('#57b35c', { roughness: 0.82, side: THREE.DoubleSide }),
    std('#2f8a50', { roughness: 0.82, side: THREE.DoubleSide }),
  ];
  const leafGeo = new THREE.ShapeGeometry(leafShape(3.05, 0.66, 0.5, 8));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / n) * TAU + (i % 2) * 0.16 + seed * 0.4;
    const inner = new THREE.Group();
    inner.rotation.x = 0.86 + (i % 3) * 0.22;
    inner.rotation.z = (i % 2 ? 1 : -1) * (0.22 + (i % 3) * 0.08);
    const leaf = mesh(leafGeo, leafMats[i % 3], { pos: [0, 0, 0] });
    leaf.castShadow = true;
    inner.add(leaf);
    pivot.add(inner);
    crown.add(pivot);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4;
    crown.add(mesh(new THREE.IcosahedronGeometry(0.2, 1), std('#6f4a2a', { roughness: 0.9 }), { pos: [Math.cos(a) * 0.2, -0.25, Math.sin(a) * 0.2] }));
  }
  g.scale.setScalar(scale);
  return { group: g, crown };
}

export function createBananaPlant(seed = 0, scale = 1) {
  const g = new THREE.Group();
  const stemMat = std('#8ea64f', { roughness: 0.9 });
  const stemDark = std('#6e873f', { roughness: 0.9 });
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.3, 1.95, 7), stemMat, { pos: [0, 0.975, 0] }));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 7), stemDark, { pos: [0, 0.25, 0] }));
  for (let i = 0; i < 3; i++) {
    g.add(mesh(new THREE.TorusGeometry(0.23 - i * 0.02, 0.035, 5, 8), stemDark, { pos: [0, 0.75 + i * 0.42, 0], rot: [HPI, 0, 0], cast: false }));
  }
  const leafMats = [
    std('#4fab54', { roughness: 0.84, side: THREE.DoubleSide }),
    std('#6bc45f', { roughness: 0.84, side: THREE.DoubleSide }),
    std('#3a9452', { roughness: 0.84, side: THREE.DoubleSide }),
  ];
  const leafGeo = new THREE.ShapeGeometry(leafShape(2.85, 0.98, 0.3, 9));
  const crown = new THREE.Group();
  crown.position.set(0, 1.86, 0);
  g.add(crown);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / n) * TAU + seed * 0.7;
    const inner = new THREE.Group();
    inner.rotation.x = 0.62 + (i % 3) * 0.26;
    inner.rotation.z = (i % 2 ? -1 : 1) * (0.25 + (i % 2) * 0.14);
    inner.add(mesh(leafGeo, leafMats[i % 3], {}));
    pivot.add(inner);
    crown.add(pivot);
  }
  // young central leaf spears
  crown.add(mesh(new THREE.ConeGeometry(0.12, 1.15, 4), leafMats[1], { pos: [0.05, 0.35, 0], rot: [0.15, 0.4, -0.1] }));
  crown.add(mesh(new THREE.ConeGeometry(0.1, 0.9, 4), leafMats[0], { pos: [-0.08, 0.25, 0.06], rot: [-0.1, 0.2, 0.25] }));
  // fruit bunch
  const bananaMat = std('#e9cf58', { roughness: 0.7 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    g.add(mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.34, 5), bananaMat, { pos: [Math.cos(a) * 0.16, 1.45 - (i % 2) * 0.07, Math.sin(a) * 0.16 + 0.1], rot: [0.45 + (i % 2) * 0.2, a, 0.3], cast: false }));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.5, 5), std('#a978b9'), { pos: [0, 1.25, 0.2], rot: [0.25, 0, 0], cast: false }));
  g.scale.setScalar(scale);
  return { group: g, crown };
}

export function createBambooCluster(seed = 0, scale = 1) {
  const g = new THREE.Group();
  const stalkCols = ['#7fae4a', '#6a9b40', '#93bd58', '#5f8f3f'];
  const leafCols = ['#6aa846', '#84bc50', '#5a9641'];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + seed;
    const r = 0.18 + (i % 3) * 0.2;
    const h = 4.6 + ((i * 37 + seed * 11) % 10) * 0.16;
    const sx = Math.cos(a) * r, sz = Math.sin(a) * r;
    const tiltX = 0.05 + ((i * 13) % 5) * 0.025, tiltZ = -0.04 + ((i * 7) % 5) * 0.022;
    const stalk = new THREE.Group();
    stalk.position.set(sx, 0, sz);
    stalk.rotation.set(tiltX * Math.sin(a), 0, tiltZ * Math.cos(a));
    stalk.add(mesh(new THREE.CylinderGeometry(0.055, 0.075, h, 5), std(stalkCols[i % 4]), { pos: [0, h / 2, 0] }));
    for (let k = 1; k < 5; k++) {
      stalk.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.055, 5), std('#4f7a38'), { pos: [0, (k / 5) * h + (i % 2) * 0.2, 0], cast: false }));
    }
    // leaf sprays near the top
    for (let k = 0; k < 3; k++) {
      const la = a + k * 2.1 + i;
      const blob = mesh(new THREE.IcosahedronGeometry(0.45, 0), std(leafCols[(i + k) % 3]), {
        pos: [Math.cos(la) * 0.45, h * (0.72 + k * 0.1), Math.sin(la) * 0.45], scale: [1.5, 0.45, 0.95], rot: [0.3, la, 0.25],
      });
      stalk.add(blob);
    }
    g.add(stalk);
  }
  g.scale.setScalar(scale);
  return { group: g };
}
