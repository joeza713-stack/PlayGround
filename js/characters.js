import * as THREE from 'three';
import {
  mat, mesh, group, blobShadow, collectMaterials, clamp, lerp, rand, TAU,
  chofaShape, makeGlowTexture,
} from './utils.js';

const std = (color, opts = {}) => mat(color, opts);
const HPI = Math.PI / 2;

function kf(t, pairs) {
  if (t <= pairs[0][0]) return pairs[0][1];
  for (let i = 0; i < pairs.length - 1; i++) {
    const [a, va] = pairs[i];
    const [b, vb] = pairs[i + 1];
    if (t <= b) {
      let u = (t - a) / Math.max(0.0001, b - a);
      u = u * u * (3 - 2 * u);
      return va + (vb - va) * u;
    }
  }
  return pairs[pairs.length - 1][1];
}

/* ============================================================
   PLAYER — Niran, the village blade
   ============================================================ */
export function createPlayer() {
  const root = new THREE.Group();
  root.name = 'Niran';
  root.add(blobShadow(0.78, 0.32));

  const skin = std('#c98b58', { roughness: 0.82 });
  const skinDark = std('#b37a4c', { roughness: 0.85 });
  const hair = std('#1b1512', { roughness: 0.9 });
  const cream = std('#f2e3c4', { roughness: 0.92 });
  const wrap = std('#243d59', { roughness: 0.9 });
  const terracotta = std('#b84a2b', { roughness: 0.86 });
  const gold = std('#eab24a', { roughness: 0.42, metalness: 0.45 });
  const goldBright = std('#ffd36e', { roughness: 0.35, metalness: 0.5, emissive: 0x3a2300, emissiveIntensity: 0.35 });
  const leather = std('#3a2417', { roughness: 0.9 });
  const bladeMat = std('#e9eef2', { roughness: 0.24, metalness: 0.8, emissive: 0x2b2416, emissiveIntensity: 0.35 });
  const maroon = std('#7e2a24', { roughness: 0.8 });

  const body = new THREE.Group();
  root.add(body);

  /* ---- legs ---- */
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(0.17 * side, 0.9, 0);
    const thigh = mesh(new THREE.CylinderGeometry(0.122, 0.15, 0.5, 6), wrap, { pos: [0, -0.25, 0] });
    const calf = mesh(new THREE.CylinderGeometry(0.082, 0.1, 0.36, 6), skin, { pos: [0, -0.63, 0] });
    const anklet = mesh(new THREE.TorusGeometry(0.095, 0.024, 5, 10), gold, { pos: [0, -0.47, 0], rot: [HPI, 0, 0], cast: false });
    const foot = mesh(new THREE.BoxGeometry(0.18, 0.1, 0.33), leather, { pos: [0, -0.84, 0.065] });
    const toeCap = mesh(new THREE.BoxGeometry(0.16, 0.055, 0.08), gold, { pos: [0, -0.86, 0.2], cast: false });
    pivot.add(thigh, calf, anklet, foot, toeCap);
    return pivot;
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  body.add(legL, legR);

  /* ---- torso ---- */
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  body.add(torso);

  const hipWrap = mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.34, 7), wrap, { pos: [0, 0.08, 0], scale: [1, 1, 0.86] });
  const belt = mesh(new THREE.CylinderGeometry(0.278, 0.278, 0.085, 9), gold, { pos: [0, 0.25, 0], scale: [1, 1, 0.86], cast: false });
  const beltTie = mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), goldBright, { pos: [0.03, 0.25, 0.24], cast: false });

  // hanging front sash flap (traditional wrapped cloth)
  const flap = new THREE.Group();
  flap.position.set(0.07, 0.23, 0.235);
  flap.rotation.set(0.08, 0, -0.1);
  flap.add(mesh(new THREE.BoxGeometry(0.24, 0.52, 0.05), terracotta, { pos: [0, -0.27, 0] }));
  flap.add(mesh(new THREE.BoxGeometry(0.035, 0.52, 0.062), gold, { pos: [-0.09, -0.27, 0.004], cast: false }));
  flap.add(mesh(new THREE.BoxGeometry(0.035, 0.52, 0.062), gold, { pos: [0.09, -0.27, 0.004], cast: false }));
  flap.add(mesh(new THREE.BoxGeometry(0.26, 0.045, 0.065), goldBright, { pos: [0, -0.51, 0.004], cast: false }));
  torso.add(hipWrap, belt, beltTie, flap);

  const chest = mesh(new THREE.CylinderGeometry(0.285, 0.245, 0.56, 7), cream, { pos: [0, 0.56, 0], scale: [1, 1, 0.8] });
  torso.add(chest);
  // collar V
  const collarL = mesh(new THREE.BoxGeometry(0.055, 0.3, 0.04), maroon, { pos: [-0.075, 0.72, 0.207], rot: [0.08, 0, -0.38], cast: false });
  const collarR = mesh(new THREE.BoxGeometry(0.055, 0.3, 0.04), maroon, { pos: [0.075, 0.72, 0.207], rot: [0.08, 0, 0.38], cast: false });
  torso.add(collarL, collarR);
  // diagonal sabai sash with gold borders
  const sash = new THREE.Group();
  sash.position.set(0, 0.58, 0.226);
  sash.rotation.z = 0.62;
  sash.add(mesh(new THREE.BoxGeometry(0.13, 0.8, 0.05), terracotta, {}));
  sash.add(mesh(new THREE.BoxGeometry(0.028, 0.82, 0.058), gold, { pos: [-0.075, 0, 0.004], cast: false }));
  sash.add(mesh(new THREE.BoxGeometry(0.028, 0.82, 0.058), goldBright, { pos: [0.075, 0, 0.004], cast: false }));
  torso.add(sash);
  // shoulder drape over the left shoulder
  const drape = mesh(new THREE.IcosahedronGeometry(0.19, 1), terracotta, { pos: [-0.27, 0.84, 0.02], scale: [1.15, 0.55, 1.05] });
  const drapeTrim = mesh(new THREE.TorusGeometry(0.135, 0.022, 5, 10), gold, { pos: [-0.31, 0.8, 0.19], rot: [0.3, 0.2, 0.5], cast: false });
  torso.add(drape, drapeTrim);
  // small hanging amulet
  torso.add(mesh(new THREE.OctahedronGeometry(0.055, 0), goldBright, { pos: [0.0, 0.68, 0.248], cast: false }));

  // neck & head
  torso.add(mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.15, 6), skin, { pos: [0, 0.93, 0] }));
  const head = new THREE.Group();
  head.position.set(0, 1.14, 0.01);
  torso.add(head);

  const face = mesh(new THREE.IcosahedronGeometry(0.235, 1), skin, { scale: [1, 1.06, 0.96] });
  head.add(face);
  // ears
  head.add(mesh(new THREE.IcosahedronGeometry(0.055, 0), skin, { pos: [-0.23, 0.0, 0.0], scale: [0.6, 1, 0.9], cast: false }));
  head.add(mesh(new THREE.IcosahedronGeometry(0.055, 0), skin, { pos: [0.23, 0.0, 0.0], scale: [0.6, 1, 0.9], cast: false }));
  head.add(mesh(new THREE.SphereGeometry(0.028, 6, 5), gold, { pos: [-0.245, -0.055, 0.01], cast: false }));
  head.add(mesh(new THREE.SphereGeometry(0.028, 6, 5), gold, { pos: [0.245, -0.055, 0.01], cast: false }));
  // eyes, brows, nose, mouth
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.032, 6, 5), hair, { pos: [0.083 * sx, 0.025, 0.203], scale: [1, 1.12, 0.6], cast: false }));
    head.add(mesh(new THREE.SphereGeometry(0.011, 5, 4), std('#fff6e0'), { pos: [0.09 * sx, 0.04, 0.223], cast: false }));
    head.add(mesh(new THREE.BoxGeometry(0.085, 0.022, 0.022), hair, { pos: [0.085 * sx, 0.077, 0.211], rot: [0, 0, 0.14 * sx], cast: false }));
    head.add(mesh(new THREE.IcosahedronGeometry(0.035, 0), std('#d98a6a'), { pos: [0.135 * sx, -0.055, 0.173], scale: [1, 0.65, 0.4], cast: false }));
  }
  head.add(mesh(new THREE.BoxGeometry(0.048, 0.075, 0.07), skinDark, { pos: [0, -0.012, 0.235], cast: false }));
  head.add(mesh(new THREE.BoxGeometry(0.078, 0.02, 0.02), std('#7e3526'), { pos: [0, -0.108, 0.207], cast: false }));
  head.add(mesh(new THREE.BoxGeometry(0.03, 0.014, 0.018), std('#f6e9d0'), { pos: [0, -0.096, 0.217], cast: false }));

  // hair cap, topknot bun and gold headband
  const hairCap = mesh(new THREE.SphereGeometry(0.255, 10, 6, 0, TAU, 0, Math.PI * 0.56), hair, {
    pos: [0, 0.012, -0.022], rot: [-0.4, 0, 0],
  });
  head.add(hairCap);
  head.add(mesh(new THREE.BoxGeometry(0.04, 0.17, 0.08), hair, { pos: [-0.218, -0.015, 0.075], rot: [0, 0, 0.08], cast: false }));
  head.add(mesh(new THREE.BoxGeometry(0.04, 0.17, 0.08), hair, { pos: [0.218, -0.015, 0.075], rot: [0, 0, -0.08], cast: false }));
  const bun = mesh(new THREE.IcosahedronGeometry(0.115, 1), hair, { pos: [0, 0.305, -0.045], scale: [1, 0.95, 1] });
  const bunBand = mesh(new THREE.TorusGeometry(0.105, 0.03, 5, 10), gold, { pos: [0, 0.245, -0.035], rot: [HPI, 0, 0], cast: false });
  head.add(bun, bunBand);
  head.add(mesh(new THREE.TorusGeometry(0.242, 0.025, 6, 16), gold, { pos: [0, 0.095, 0.0], rot: [HPI, 0, 0], cast: false }));
  head.add(mesh(new THREE.OctahedronGeometry(0.045, 0), std('#b8322b', { roughness: 0.4 }), { pos: [0, 0.095, 0.262], scale: [1, 1.2, 0.6], cast: false }));
  // ribbon tails from the headband
  head.add(mesh(new THREE.BoxGeometry(0.045, 0.36, 0.022), terracotta, { pos: [-0.05, -0.06, -0.255], rot: [0.22, 0, 0.16], cast: false }));
  head.add(mesh(new THREE.BoxGeometry(0.04, 0.3, 0.022), terracotta, { pos: [0.01, -0.04, -0.26], rot: [0.3, 0, -0.08], cast: false }));

  /* ---- arms ---- */
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(0.335 * side, 0.82, 0);
    const sleeve = mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.25, 6), cream, { pos: [0, -0.1, 0] });
    const cuff = mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.045, 6), gold, { pos: [0, -0.215, 0], cast: false });
    const forearm = mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.35, 6), skin, { pos: [0, -0.405, 0] });
    const bangle = mesh(new THREE.TorusGeometry(0.078, 0.022, 5, 9), gold, { pos: [0, -0.245, 0], rot: [HPI, 0, 0], cast: false });
    const hand = mesh(new THREE.IcosahedronGeometry(0.095, 0), skin, { pos: [0, -0.61, 0.015] });
    pivot.add(sleeve, cuff, forearm, bangle, hand);
    return pivot;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL, armR);

  /* ---- Thai dha sword in the right hand ---- */
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0, -0.61, 0.03);
  armR.add(swordPivot);
  const sword = new THREE.Group();
  swordPivot.add(sword);

  sword.add(mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.28, 6), std('#4a2718', { roughness: 0.85 }), { pos: [0, 0, 0] }));
  sword.add(mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.028, 6), gold, { pos: [0, -0.07, 0], cast: false }));
  sword.add(mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.028, 6), gold, { pos: [0, 0.05, 0], cast: false }));
  sword.add(mesh(new THREE.OctahedronGeometry(0.08, 0), goldBright, { pos: [0, -0.17, 0], scale: [1, 1.15, 1] }));
  // tassel
  sword.add(mesh(new THREE.ConeGeometry(0.06, 0.24, 5), terracotta, { pos: [0, -0.32, 0.02], rot: [0.2, 0, 0], cast: false }));
  // guard
  sword.add(mesh(new THREE.BoxGeometry(0.27, 0.065, 0.1), gold, { pos: [0, 0.16, 0] }));
  sword.add(mesh(new THREE.ConeGeometry(0.055, 0.15, 5), gold, { pos: [-0.165, 0.18, 0], rot: [0, 0, 0.75] }));
  sword.add(mesh(new THREE.ConeGeometry(0.055, 0.15, 5), gold, { pos: [0.165, 0.18, 0], rot: [0, 0, -0.75] }));
  sword.add(mesh(new THREE.BoxGeometry(0.16, 0.09, 0.075), gold, { pos: [0, 0.225, 0] }));

  // gently curved dha blade
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.055, 0);
  bladeShape.lineTo(0.055, 0);
  bladeShape.quadraticCurveTo(0.085, 0.55, 0.058, 1.05);
  bladeShape.quadraticCurveTo(0.038, 1.34, -0.06, 1.52);
  bladeShape.quadraticCurveTo(0.0, 1.3, -0.015, 1.02);
  bladeShape.quadraticCurveTo(-0.055, 0.55, -0.055, 0);
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.03, bevelEnabled: false, curveSegments: 4 });
  bladeGeo.translate(0, 0, -0.015);
  const blade = mesh(bladeGeo, bladeMat, { pos: [0, 0.26, 0] });
  sword.add(blade);
  // golden spine inlay
  const spineGeo = new THREE.BoxGeometry(0.022, 0.55, 0.036);
  sword.add(mesh(spineGeo, goldBright, { pos: [-0.03, 0.55, 0], rot: [0, 0, 0.025], cast: false }));
  sword.add(mesh(new THREE.OctahedronGeometry(0.045, 0), std('#ffcf62'), { pos: [-0.02, 0.5, 0.0], cast: false }));

  // soft warm glint sprite near the hilt
  const glintMat = new THREE.SpriteMaterial({ map: makeGlowTexture('#ffe2a0'), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const glint = new THREE.Sprite(glintMat);
  glint.scale.setScalar(0.55);
  glint.position.set(0, 0.94, 0.05);
  sword.add(glint);

  root.scale.setScalar(0.88);

  return {
    group: root, body, torso, head, armL, armR, legL, legR, swordPivot, sword, blade, glint, glintMat,
    shadow: root.children[0],
    height: 2.15,
  };
}

/** Pose the player rig for the current gameplay state. */
export function animatePlayer(rig, s) {
  const t = s.time;
  const speed = s.speed || 0;
  const moving = speed > 0.25;
  const runAmt = clamp(speed / 5.2, 0, 1.35);
  const sprint = s.sprinting ? 1 : 0;
  const phase = s.phase || 0;

  // reset to neutral
  rig.body.position.set(0, 0, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.torso.position.set(0, 0.88, 0);
  rig.torso.rotation.set(0.04 + sprint * 0.13, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.legL.rotation.set(0, 0, 0);
  rig.legR.rotation.set(0, 0, 0);
  rig.armL.rotation.set(0.05, 0, 0.1);
  rig.armR.rotation.set(-0.12, 0, 0.15);
  rig.swordPivot.rotation.set(-0.3, 0, 0);

  if (s.dead) {
    const k = clamp((s.deadT || 0) / 0.7, 0, 1);
    const ease = 1 - Math.pow(1 - k, 3);
    rig.body.rotation.x = -ease * 1.35;
    rig.body.position.y = ease * 0.22;
    rig.body.position.z = -ease * 0.2;
    rig.armL.rotation.set(0.3, 0, 0.6);
    rig.armR.rotation.set(-0.3, 0, 0.7);
    rig.swordPivot.rotation.set(0.4, 0, 0);
    rig.legL.rotation.x = 0.25;
    rig.legR.rotation.x = 0.12;
    rig.head.rotation.x = 0.3;
    return;
  }

  if (s.dodgeT > 0 && s.dodgeDur > 0) {
    const p = clamp(1 - s.dodgeT / s.dodgeDur, 0, 1);
    const sn = Math.sin(p * Math.PI);
    rig.body.rotation.x = 0.7 * sn;
    rig.body.position.y = 0.08 * sn;
    rig.torso.rotation.x = 0.35 * sn + 0.1;
    rig.armL.rotation.set(-1.15 * sn + 0.05, 0, 0.25);
    rig.armR.rotation.set(-0.9 * sn - 0.1, 0, 0.2);
    rig.swordPivot.rotation.set(1.1, 0, 0);
    rig.legL.rotation.x = -0.85 * sn;
    rig.legR.rotation.x = 0.8 * sn;
    rig.head.rotation.x = -0.15 * sn;
    return;
  }

  if (s.action) {
    const p = clamp(s.action.t / s.action.dur, 0, 1);
    const swing = Math.sin(p * Math.PI * 2);
    const crouch = Math.sin(p * Math.PI);
    rig.torso.rotation.x = 0.24 + 0.18 * swing;
    rig.torso.rotation.y = 0.22 * swing;
    rig.body.position.y = -0.05 * crouch + 0.03 * Math.abs(swing);
    rig.armR.rotation.x = -1.35 + 0.95 * Math.sin(p * Math.PI * 2 - 0.8);
    rig.armR.rotation.z = 0.3;
    rig.swordPivot.rotation.x = 1.25;
    rig.armL.rotation.x = -0.55 - 0.25 * swing;
    rig.armL.rotation.z = 0.25;
    rig.legL.rotation.x = -0.25 * crouch;
    rig.legR.rotation.x = 0.3 * crouch;
    rig.head.rotation.x = 0.22 * crouch;
    return;
  }

  if (s.attackTime > 0) {
    const tA = clamp(s.attackTime / s.attackDur, 0, 1);
    const combo = (s.attackCombo || 0) % 2;
    if (combo === 0) {
      rig.torso.rotation.y = kf(tA, [[0, 0], [0.24, -0.62], [0.47, 0.6], [0.68, 0.44], [1, 0]]);
      rig.torso.rotation.x = kf(tA, [[0, 0.04], [0.24, 0.02], [0.47, 0.3], [1, 0.04]]);
      rig.armR.rotation.x = kf(tA, [[0, -0.12], [0.24, -2.38], [0.47, -0.92], [0.7, -0.82], [1, -0.12]]);
      rig.armR.rotation.z = kf(tA, [[0, 0.15], [0.24, 0.5], [0.47, -0.28], [1, 0.15]]);
      rig.swordPivot.rotation.x = kf(tA, [[0, -0.3], [0.24, 2.28], [0.47, 1.28], [0.7, 1.16], [1, -0.3]]);
      rig.armL.rotation.x = kf(tA, [[0, 0.05], [0.24, 0.6], [0.47, -0.4], [1, 0.05]]);
      rig.armL.rotation.z = kf(tA, [[0, 0.1], [0.24, 0.4], [0.47, 0.25], [1, 0.1]]);
      rig.legL.rotation.x = kf(tA, [[0, 0], [0.24, 0.24], [0.47, -0.48], [1, 0]]);
      rig.legR.rotation.x = kf(tA, [[0, 0], [0.24, -0.14], [0.47, 0.36], [1, 0]]);
    } else {
      rig.torso.rotation.y = kf(tA, [[0, 0.1], [0.22, 0.64], [0.47, -0.64], [0.7, -0.42], [1, 0]]);
      rig.torso.rotation.x = kf(tA, [[0, 0.04], [0.22, 0.06], [0.47, 0.27], [1, 0.04]]);
      rig.armR.rotation.x = kf(tA, [[0, -0.12], [0.22, -1.88], [0.47, -1.12], [0.72, -0.9], [1, -0.12]]);
      rig.armR.rotation.z = kf(tA, [[0, 0.15], [0.22, -0.62], [0.47, 0.72], [0.72, 0.5], [1, 0.15]]);
      rig.swordPivot.rotation.x = kf(tA, [[0, -0.3], [0.22, 1.95], [0.47, 1.35], [0.72, 1.2], [1, -0.3]]);
      rig.armL.rotation.x = kf(tA, [[0, 0.05], [0.22, -0.42], [0.47, 0.45], [1, 0.05]]);
      rig.armL.rotation.z = kf(tA, [[0, 0.1], [0.22, 0.72], [0.47, 0.3], [1, 0.1]]);
      rig.legL.rotation.x = kf(tA, [[0, 0], [0.22, -0.24], [0.47, 0.36], [1, 0]]);
      rig.legR.rotation.x = kf(tA, [[0, 0], [0.22, 0.22], [0.47, -0.36], [1, 0]]);
    }
    rig.body.position.y = kf(tA, [[0, 0], [0.24, 0.025], [0.47, -0.055], [0.75, -0.02], [1, 0]]);
    rig.head.rotation.x = kf(tA, [[0, 0], [0.24, -0.05], [0.47, -0.14], [1, 0]]);
    return;
  }

  if (s.hurtT > 0 && s.hurtDur > 0) {
    const p = clamp(1 - s.hurtT / s.hurtDur, 0, 1);
    const sn = Math.sin(p * Math.PI);
    rig.body.rotation.x -= 0.3 * sn;
    rig.body.position.z -= 0.08 * sn;
    rig.torso.rotation.x -= 0.22 * sn;
    rig.armL.rotation.z = 0.45 * sn + 0.1;
    rig.armR.rotation.z = 0.4 * sn + 0.15;
    rig.head.rotation.x -= 0.2 * sn;
    return;
  }

  if (moving) {
    const stride = Math.sin(phase);
    rig.legL.rotation.x = -stride * (0.68 + sprint * 0.16) * runAmt;
    rig.legR.rotation.x = stride * (0.64 + sprint * 0.16) * runAmt;
    rig.body.position.y = Math.abs(Math.sin(phase)) * (0.055 + sprint * 0.035) * runAmt;
    rig.torso.rotation.x = 0.055 + sprint * 0.14 + runAmt * 0.035;
    rig.torso.rotation.y = stride * 0.075 * runAmt;
    rig.torso.rotation.z = Math.cos(phase) * 0.025 * runAmt;
    rig.armL.rotation.x = stride * (0.72 + sprint * 0.18) * runAmt + 0.04;
    rig.armL.rotation.z = 0.12;
    rig.armR.rotation.x = -0.22 - stride * 0.16 * runAmt;
    rig.armR.rotation.z = 0.16;
    rig.swordPivot.rotation.x = -0.34;
    rig.head.rotation.x = -sprint * 0.07 - 0.02 * runAmt;
    rig.head.rotation.y = -stride * 0.04;
  } else {
    const breath = Math.sin(t * 2.1);
    rig.body.position.y = breath * 0.012;
    rig.torso.rotation.x = 0.035 + breath * 0.012;
    rig.torso.rotation.y = Math.sin(t * 0.8) * 0.03;
    rig.armL.rotation.x = 0.06 + Math.sin(t * 1.7 + 0.5) * 0.04;
    rig.armL.rotation.z = 0.12 + breath * 0.025;
    rig.armR.rotation.x = -0.14 + Math.sin(t * 2.0) * 0.035;
    rig.armR.rotation.z = 0.16 + breath * 0.02;
    rig.swordPivot.rotation.x = -0.3 + Math.sin(t * 2.0) * 0.03;
    rig.head.rotation.y = Math.sin(t * 0.65) * 0.12;
    rig.head.rotation.x = Math.sin(t * 1.1) * 0.02;
  }
}

/* ============================================================
   VILLAGERS / NPCs
   ============================================================ */
function makeVillagerHead(opts) {
  const { skinColor = '#c98b58', hairColor = '#1b1512', beard = false, bun = true, longHair = false, hat = false, band = false, old = false } = opts;
  const head = new THREE.Group();
  const skin = std(skinColor);
  const hair = std(hairColor, { roughness: 0.95 });
  const ivory = std('#f3ead7');
  head.add(mesh(new THREE.IcosahedronGeometry(0.23, 1), skin, { scale: [1, 1.06, 0.96] }));
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.03, 6, 5), hair, { pos: [0.08 * sx, 0.025, 0.198], scale: [1, 1.1, 0.6], cast: false }));
    if (old) head.add(mesh(new THREE.BoxGeometry(0.09, 0.03, 0.03), ivory, { pos: [0.08 * sx, 0.075, 0.205], rot: [0, 0, 0.12 * sx], cast: false }));
    else head.add(mesh(new THREE.BoxGeometry(0.08, 0.022, 0.022), hair, { pos: [0.08 * sx, 0.075, 0.207], rot: [0, 0, 0.14 * sx], cast: false }));
  }
  head.add(mesh(new THREE.BoxGeometry(0.045, 0.07, 0.07), std('#b37a4c'), { pos: [0, -0.01, 0.232], cast: false }));
  head.add(mesh(new THREE.BoxGeometry(0.075, 0.02, 0.022), std('#7e3526'), { pos: [0, -0.1, 0.205], cast: false }));
  if (beard) {
    const beardMesh = mesh(new THREE.ConeGeometry(0.13, 0.36, 5), ivory, { pos: [0, -0.26, 0.15], rot: [0.18, 0, 0], scale: [1, 1, 0.65] });
    head.add(beardMesh);
    head.add(mesh(new THREE.IcosahedronGeometry(0.08, 0), ivory, { pos: [-0.07, -0.12, 0.19], scale: [1, 0.5, 0.6], rot: [0, 0, 0.3], cast: false }));
    head.add(mesh(new THREE.IcosahedronGeometry(0.08, 0), ivory, { pos: [0.07, -0.12, 0.19], scale: [1, 0.5, 0.6], rot: [0, 0, -0.3], cast: false }));
  }
  // hair
  head.add(mesh(new THREE.SphereGeometry(0.248, 9, 6, 0, TAU, 0, Math.PI * 0.55), hair, { pos: [0, 0.015, -0.02], rot: [-0.38, 0, 0] }));
  if (longHair) {
    head.add(mesh(new THREE.ConeGeometry(0.2, 0.85, 6), hair, { pos: [0, -0.48, -0.14], rot: [Math.PI, 0, 0], scale: [1.2, 1, 0.75] }));
  }
  if (bun) {
    head.add(mesh(new THREE.IcosahedronGeometry(0.12, 1), hair, { pos: [bun === 'side' ? 0.08 : 0, 0.3, bun === 'side' ? -0.08 : -0.04] }));
    head.add(mesh(new THREE.TorusGeometry(0.095, 0.025, 5, 10), std('#e8ac44', { metalness: 0.35, roughness: 0.45 }), { pos: [bun === 'side' ? 0.07 : 0, 0.24, -0.03], rot: [HPI, 0, 0], cast: false }));
  }
  if (band) {
    head.add(mesh(new THREE.TorusGeometry(0.24, 0.024, 5, 14), std('#e8ac44', { metalness: 0.35, roughness: 0.45 }), { pos: [0, 0.085, 0], rot: [HPI, 0, 0], cast: false }));
  }
  if (hat) {
    const straw = std('#e8c36c');
    const strawDark = std('#c59a45');
    head.add(mesh(new THREE.ConeGeometry(0.62, 0.32, 9), straw, { pos: [0, 0.35, 0] }));
    head.add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.045, 12), strawDark, { pos: [0, 0.2, 0] }));
    head.add(mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.09, 8), std('#b5432b'), { pos: [0, 0.24, 0], cast: false }));
  }
  return head;
}

/**
 * Build a stylized villager. Roles: elder | merchant | child | farmer | grandma.
 * All face +Z in local space.
 */
export function createVillager(role = 'farmer', seed = 0) {
  const root = new THREE.Group();
  root.add(blobShadow(0.65, 0.3));
  const body = new THREE.Group();
  root.add(body);
  const parts = { group: root, body, role, phase: seed * 1.7 };

  let skinColor = '#c98b58';
  let torsoColor = '#e8d7b6';
  let wrapColor = '#2f4a64';
  let accent = '#b84a2b';
  let headOpts = { skinColor, bun: true, band: true };

  if (role === 'elder') {
    skinColor = '#c08b5f'; torsoColor = '#f0e2c4'; wrapColor = '#9b5a2d'; accent = '#8e2f26';
    headOpts = { skinColor, bun: true, beard: true, old: true, hairColor: '#d9d4ca' };
  } else if (role === 'merchant') {
    skinColor = '#d0996a'; torsoColor = '#1f7f84'; wrapColor = '#8f3f5a'; accent = '#e8b24a';
    headOpts = { skinColor, bun: 'side', longHair: true, hairColor: '#201613' };
  } else if (role === 'child') {
    skinColor = '#d19a6a'; torsoColor = '#f0b23f'; wrapColor = '#b53e2a'; accent = '#2c7e7a';
    headOpts = { skinColor, bun: false, hairColor: '#1b1512' };
  } else if (role === 'farmer') {
    skinColor = '#b97a4e'; torsoColor = '#2e5d86'; wrapColor = '#3a4650'; accent = '#d9c08c';
    headOpts = { skinColor, bun: false, hat: true, hairColor: '#1b1512' };
  } else if (role === 'grandma') {
    skinColor = '#c4936b'; torsoColor = '#6d4b82'; wrapColor = '#3f7a68'; accent = '#e8b24a';
    headOpts = { skinColor, bun: true, longHair: true, old: true, hairColor: '#d6d2c8' };
  }

  const skin = std(skinColor);
  const cloth = std(torsoColor);
  const wrap = std(wrapColor);
  const gold = std('#e8b24a', { roughness: 0.45, metalness: 0.35 });
  const accentMat = std(accent);
  const dark = std('#1b1512');

  const torso = new THREE.Group();
  torso.position.set(0, 0.86, 0);
  body.add(torso);
  parts.torso = torso;
  parts.head = makeVillagerHead(headOpts);
  parts.head.position.set(0, 1.1, 0.01);
  torso.add(parts.head);

  const isSkirt = role === 'elder' || role === 'merchant' || role === 'grandma';
  const isChild = role === 'child';

  if (isSkirt) {
    // long wrapped skirt (sinh / pha nung)
    const skirt = mesh(new THREE.CylinderGeometry(0.25, 0.37, 0.82, 7), wrap, { pos: [0, -0.12, 0] });
    const hem = mesh(new THREE.CylinderGeometry(0.365, 0.385, 0.14, 7), accentMat, { pos: [0, -0.48, 0], cast: false });
    const belt = mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.085, 8), gold, { pos: [0, 0.25, 0], cast: false });
    torso.add(skirt, hem, belt);
    // feet peeking out
    torso.add(mesh(new THREE.BoxGeometry(0.15, 0.08, 0.26), std('#3a2417'), { pos: [-0.13, -0.76, 0.08] }));
    torso.add(mesh(new THREE.BoxGeometry(0.15, 0.08, 0.26), std('#3a2417'), { pos: [0.13, -0.76, 0.08] }));
  } else {
    function leg(sx) {
      const pivot = new THREE.Group();
      pivot.position.set(0.14 * sx, 0.86, 0);
      pivot.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.5, 6), wrap, { pos: [0, -0.25, 0] }));
      pivot.add(mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.32, 6), skin, { pos: [0, -0.63, 0] }));
      pivot.add(mesh(new THREE.BoxGeometry(0.16, 0.09, 0.28), std('#3a2417'), { pos: [0, -0.81, 0.055] }));
      return pivot;
    }
    parts.legL = leg(-1);
    parts.legR = leg(1);
    body.add(parts.legL, parts.legR);
    torso.add(mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.3, 7), wrap, { pos: [0, 0.1, 0], scale: [1, 1, 0.86] }));
    torso.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.075, 8), accentMat, { pos: [0, 0.24, 0], scale: [1, 1, 0.86], cast: false }));
  }

  // torso & clothing
  const chest = mesh(new THREE.CylinderGeometry(0.275, 0.24, 0.56, 7), cloth, { pos: [0, 0.56, 0], scale: [1, 1, 0.8] });
  torso.add(chest);

  if (role === 'elder') {
    // saffron sabai across the chest, one bare shoulder
    const sabai = mesh(new THREE.BoxGeometry(0.15, 0.82, 0.05), std('#d4822b'), { pos: [0, 0.58, 0.225], rot: [0, 0, 0.65] });
    const shawl = mesh(new THREE.IcosahedronGeometry(0.21, 1), std('#c97424'), { pos: [-0.28, 0.83, 0.02], scale: [1.15, 0.55, 1.05] });
    torso.add(sabai, shawl);
    torso.add(mesh(new THREE.BoxGeometry(0.02, 0.84, 0.058), std('#f3d48a'), { pos: [-0.07, 0.58, 0.23], rot: [0, 0, 0.65], cast: false }));
    torso.add(mesh(new THREE.BoxGeometry(0.02, 0.84, 0.058), std('#f3d48a'), { pos: [0.07, 0.58, 0.23], rot: [0, 0, 0.65], cast: false }));
    // prayer beads
    torso.add(mesh(new THREE.TorusGeometry(0.16, 0.022, 5, 10), std('#5b3620'), { pos: [0, 0.74, 0.22], rot: [0.35, 0, 0], cast: false }));
  } else if (role === 'merchant') {
    const sash = mesh(new THREE.BoxGeometry(0.1, 0.74, 0.05), gold, { pos: [0, 0.58, 0.225], rot: [0, 0, -0.62], cast: false });
    torso.add(sash);
    torso.add(mesh(new THREE.TorusGeometry(0.13, 0.03, 5, 12), gold, { pos: [0, 0.84, 0.12], rot: [1.15, 0, 0], cast: false }));
    torso.add(mesh(new THREE.OctahedronGeometry(0.05, 0), std('#b8322b'), { pos: [0, 0.72, 0.245], cast: false }));
  } else if (role === 'farmer') {
    const sash = mesh(new THREE.BoxGeometry(0.55, 0.09, 0.05), std('#d9c08c'), { pos: [0, 0.3, 0.205], cast: false });
    torso.add(sash);
    torso.add(mesh(new THREE.BoxGeometry(0.07, 0.3, 0.04), std('#c4a56f'), { pos: [0.12, 0.57, 0.21], rot: [0, 0, 0.3], cast: false }));
  } else if (role === 'grandma') {
    const shawl = mesh(new THREE.BoxGeometry(0.6, 0.26, 0.3), accentMat, { pos: [0, 0.79, 0.0] });
    torso.add(shawl);
    torso.add(mesh(new THREE.BoxGeometry(0.11, 0.6, 0.05), std('#e3c176'), { pos: [0.02, 0.55, 0.22], rot: [0, 0, 0.55], cast: false }));
  } else if (role === 'child') {
    const sash = mesh(new THREE.BoxGeometry(0.09, 0.62, 0.05), accentMat, { pos: [0, 0.58, 0.22], rot: [0, 0, 0.58], cast: false });
    torso.add(sash);
    torso.add(mesh(new THREE.BoxGeometry(0.14, 0.04, 0.06), dark, { pos: [0, 0.28, 0.215], cast: false }));
  }

  // arms
  function arm(sx) {
    const pivot = new THREE.Group();
    pivot.position.set(0.31 * sx, 0.82, 0);
    pivot.add(mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.24, 6), role === 'elder' && sx < 0 ? cloth : cloth, { pos: [0, -0.11, 0] }));
    pivot.add(mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.34, 6), role === 'elder' && sx < 0 ? skin : skin, { pos: [0, -0.39, 0] }));
    pivot.add(mesh(new THREE.IcosahedronGeometry(0.085, 0), skin, { pos: [0, -0.58, 0.01] }));
    return pivot;
  }
  parts.armL = arm(-1);
  parts.armR = arm(1);
  if (role === 'merchant') {
    parts.armL.add(mesh(new THREE.TorusGeometry(0.073, 0.02, 5, 9), gold, { pos: [0, -0.25, 0], rot: [HPI, 0, 0], cast: false }));
    parts.armR.add(mesh(new THREE.TorusGeometry(0.073, 0.02, 5, 9), gold, { pos: [0, -0.25, 0], rot: [HPI, 0, 0], cast: false }));
  }
  torso.add(parts.armL, parts.armR);

  // props
  if (role === 'elder') {
    const staff = new THREE.Group();
    staff.position.set(0, -0.58, 0.06);
    staff.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.55, 6), std('#59361f'), { pos: [0, -0.35, 0] }));
    staff.add(mesh(new THREE.IcosahedronGeometry(0.1, 0), gold, { pos: [0, 0.45, 0] }));
    staff.add(mesh(new THREE.TorusGeometry(0.11, 0.025, 5, 10), gold, { pos: [0, 0.38, 0], rot: [HPI, 0, 0], cast: false }));
    parts.armR.add(staff);
    parts.staff = staff;
  }
  if (role === 'merchant' || role === 'grandma') {
    // little woven basket at the hip
    const basket = new THREE.Group();
    basket.position.set(-0.34, 0.02, 0.2);
    basket.add(mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.2, 8), std('#b88545'), { pos: [0, 0, 0] }));
    basket.add(mesh(new THREE.TorusGeometry(0.155, 0.02, 5, 9), std('#8a5a2c'), { pos: [0, 0.1, 0], rot: [HPI, 0, 0], cast: false }));
    parts.torso.add(basket);
    parts.basket = basket;
  }
  if (isChild) root.scale.setScalar(0.68);
  if (role === 'farmer') parts.armR.add(mesh(new THREE.CylinderGeometry(0.028, 0.035, 1.5, 5), std('#6b4426'), { pos: [0, -0.25, 0.02] }));
  if (role === 'elder') root.scale.setScalar(0.96);
  if (role === 'merchant') root.scale.setScalar(0.95);

  parts.height = role === 'child' ? 1.65 : role === 'elder' ? 2.1 : 2.05;
  return parts;
}

/** Gentle living idle for villagers; playerDist enables a friendly wave. */
export function animateVillager(npc, time, playerDist = 99) {
  const p = npc.parts;
  const t = time + p.phase;
  const role = npc.role;
  if (!p || !p.body) return;
  p.body.position.set(0, 0, 0);
  p.body.rotation.set(0, 0, 0);
  if (p.torso) p.torso.rotation.set(0, 0, 0);
  if (p.head) p.head.rotation.set(0, 0, 0);
  if (p.legL) p.legL.rotation.x = 0;
  if (p.legR) p.legR.rotation.x = 0;
  if (p.armL) p.armL.rotation.set(0.04, 0, 0.12);
  if (p.armR) p.armR.rotation.set(0.04, 0, 0.12);
  const waveNear = playerDist < 9.5;

  if (role === 'elder') {
    p.body.position.y = Math.sin(t * 1.5) * 0.012;
    p.torso.rotation.x = 0.06 + Math.sin(t * 1.5) * 0.015;
    p.head.rotation.y = Math.sin(t * 0.55) * 0.16 + Math.sin(t * 0.23) * 0.08;
    p.head.rotation.x = Math.sin(t * 1.2) * 0.025;
    p.armR.rotation.set(-0.62 + Math.sin(t * 1.5) * 0.04, 0, 0.16);
    p.armL.rotation.set(0.25 + Math.sin(t * 1.2) * 0.04, 0, -0.08);
  } else if (role === 'merchant') {
    p.body.position.y = Math.sin(t * 1.8) * 0.01;
    p.head.rotation.y = Math.sin(t * 0.7) * 0.2;
    p.head.rotation.z = Math.sin(t * 0.9) * 0.035;
    p.armL.rotation.set(0.12, 0, 0.16);
    if (waveNear) {
      p.armR.rotation.set(-0.55, 0, 2.05 + Math.sin(t * 6.5) * 0.28);
      p.torso.rotation.y = Math.sin(t * 0.8) * 0.05;
    } else {
      p.armR.rotation.set(0.2 + Math.sin(t * 1.6) * 0.05, 0, 0.28);
      p.torso.rotation.y = Math.sin(t * 0.6) * 0.08;
    }
  } else if (role === 'child') {
    const hop = Math.abs(Math.sin(t * 3.2));
    p.body.position.y = hop * 0.1;
    p.torso.rotation.x = 0.06;
    p.torso.rotation.z = Math.sin(t * 1.6) * 0.06;
    p.head.rotation.y = Math.sin(t * 1.1) * 0.3;
    p.head.rotation.z = Math.sin(t * 1.7) * 0.12;
    p.armL.rotation.set(-0.4, 0, 0.85 + Math.sin(t * 3.2) * 0.3);
    p.armR.rotation.set(-0.4, 0, -0.85 - Math.sin(t * 3.2) * 0.3);
    p.legL.rotation.x = Math.sin(t * 3.2) * 0.25;
    p.legR.rotation.x = -Math.sin(t * 3.2) * 0.25;
  } else if (role === 'farmer') {
    p.body.position.y = Math.sin(t * 1.6) * 0.01;
    p.torso.rotation.x = 0.12 + Math.sin(t * 1.7) * 0.03;
    p.torso.rotation.y = Math.sin(t * 0.5) * 0.12;
    p.head.rotation.y = Math.sin(t * 0.45) * 0.22;
    p.head.rotation.x = 0.08;
    p.armL.rotation.set(0.25 + Math.sin(t * 1.7) * 0.06, 0, 0.2);
    p.armR.rotation.set(0.18 + Math.sin(t * 1.7 + 0.5) * 0.05, 0, 0.16);
  } else if (role === 'grandma') {
    p.body.position.y = Math.sin(t * 1.3) * 0.01;
    p.torso.rotation.x = 0.1;
    p.head.rotation.y = Math.sin(t * 0.5 + 1) * 0.2;
    p.head.rotation.z = Math.sin(t * 0.8) * 0.05;
    p.armL.rotation.set(-0.25, 0, 0.3);
    p.armR.rotation.set(-0.35 + Math.sin(t * 2.2) * 0.15, 0, 0.25);
    if (waveNear) p.armR.rotation.set(-0.5, 0, 1.9 + Math.sin(t * 5) * 0.25);
  }
}

/* ============================================================
   WILD BOAR
   ============================================================ */
export function createBoarMesh() {
  const root = new THREE.Group();
  root.add(blobShadow(1.05, 0.32));
  const body = new THREE.Group();
  root.add(body);

  const fur = std('#6d4129', { roughness: 0.95 });
  const furDark = std('#45281c', { roughness: 0.95 });
  const furLight = std('#8d5b3b', { roughness: 0.95 });
  const snoutMat = std('#9d6b53', { roughness: 0.85 });
  const hoof = std('#261712', { roughness: 0.8 });
  const ivory = std('#fff2d2', { roughness: 0.4 });
  const eyeMat = std('#ffb347', { emissive: 0xff7b1c, emissiveIntensity: 0.7, roughness: 0.3 });

  const torso = mesh(new THREE.IcosahedronGeometry(0.68, 1), fur, { pos: [0, 0.98, 0], scale: [0.92, 0.86, 1.28] });
  const belly = mesh(new THREE.IcosahedronGeometry(0.52, 1), furLight, { pos: [0, 0.76, 0.02], scale: [0.85, 0.62, 1.12], cast: false });
  const rump = mesh(new THREE.IcosahedronGeometry(0.46, 1), fur, { pos: [0, 1.05, -0.58], scale: [0.95, 0.95, 0.9] });
  body.add(torso, belly, rump);

  // bristly mane running along the spine
  for (let i = 0; i < 6; i++) {
    const z = -0.55 + i * 0.22;
    const h = 0.34 + Math.sin((i / 5) * Math.PI) * 0.18;
    body.add(mesh(new THREE.ConeGeometry(0.11, h, 4), furDark, {
      pos: [0, 1.46 + Math.sin((i / 5) * Math.PI) * 0.12, z], rot: [-0.5, 0, 0], cast: false,
    }));
  }

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.07, 0.8);
  head.rotation.x = 0.08;
  body.add(head);
  head.add(mesh(new THREE.IcosahedronGeometry(0.43, 1), fur, { pos: [0, 0, 0.12], scale: [1.02, 0.95, 1.08] }));
  head.add(mesh(new THREE.IcosahedronGeometry(0.28, 1), furDark, { pos: [0, 0.24, 0.05], scale: [1.05, 0.55, 1.05], cast: false }));
  const snout = mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.44, 7), snoutMat, { pos: [0, -0.1, 0.56], rot: [HPI, 0, 0] });
  const nose = mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.07, 7), std('#3c251e'), { pos: [0, -0.1, 0.795], rot: [HPI, 0, 0] });
  head.add(snout, nose);
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.035, 5, 4), std('#120b08'), { pos: [0.07 * sx, -0.08, 0.835], cast: false }));
    head.add(mesh(new THREE.SphereGeometry(0.058, 6, 5), eyeMat, { pos: [0.245 * sx, 0.11, 0.37], scale: [1, 1.05, 0.75], cast: false }));
    head.add(mesh(new THREE.BoxGeometry(0.13, 0.045, 0.06), furDark, { pos: [0.235 * sx, 0.185, 0.36], rot: [0, 0, -0.35 * sx], cast: false }));
    // ears
    head.add(mesh(new THREE.ConeGeometry(0.15, 0.3, 4), furDark, { pos: [0.29 * sx, 0.32, 0.02], rot: [-0.25, 0, -0.55 * sx] }));
    // tusks curving upward
    head.add(mesh(new THREE.ConeGeometry(0.065, 0.36, 5), ivory, { pos: [0.24 * sx, -0.14, 0.58], rot: [-0.5, 0, -0.42 * sx] }));
    head.add(mesh(new THREE.ConeGeometry(0.045, 0.2, 4), ivory, { pos: [0.13 * sx, -0.24, 0.68], rot: [-0.2, 0, -0.25 * sx], cast: false }));
  }

  // legs
  const legs = [];
  const legDefs = [[-0.37, 0.7, 0.55], [0.37, 0.7, 0.55], [-0.37, 0.7, -0.55], [0.37, 0.7, -0.55]];
  for (const [x, y, z] of legDefs) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.add(mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.6, 5), furDark, { pos: [0, -0.3, 0] }));
    pivot.add(mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.13, 6), hoof, { pos: [0, -0.64, 0] }));
    body.add(pivot);
    legs.push(pivot);
  }
  // tail
  const tail = new THREE.Group();
  tail.position.set(0, 1.2, -0.9);
  tail.rotation.x = -0.7;
  tail.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 5), furDark, { pos: [0, 0.16, 0] }));
  tail.add(mesh(new THREE.ConeGeometry(0.09, 0.22, 5), furDark, { pos: [0, 0.36, 0] }));
  body.add(tail);

  // small shadow under the head for anchoring
  return { group: root, body, head, legs, tail, eyeMat, mats: collectMaterials(root), height: 2.25 };
}

/* ============================================================
   KRASUE GHOST — a stylized Thai folklore spirit
   ============================================================ */
export function createGhostMesh() {
  const root = new THREE.Group();
  root.add(blobShadow(0.75, 0.2));
  const float = new THREE.Group();
  float.position.y = 1.6;
  root.add(float);

  const skinMat = std('#c6f1e4', { roughness: 0.45, emissive: 0x2f9c90, emissiveIntensity: 0.5 });
  const hairMat = std('#141a2d', { roughness: 0.9, emissive: 0x0a1430, emissiveIntensity: 0.4 });
  const darkMat = std('#0f2224', { roughness: 0.8 });
  const eyeMat = std('#ffe27a', { emissive: 0xffb52e, emissiveIntensity: 2.2, roughness: 0.25 });
  const fangMat = std('#fff6dd', { roughness: 0.4 });
  const wispMatA = new THREE.MeshBasicMaterial({ color: 0x73f5df, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false });
  const wispMatB = new THREE.MeshBasicMaterial({ color: 0xb48cff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });

  // soft spectral aura
  const auraMat = new THREE.SpriteMaterial({ map: makeGlowTexture('#67e8d4'), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false });
  const aura = new THREE.Sprite(auraMat);
  aura.scale.set(4.0, 4.0, 1);
  aura.position.set(0, -0.15, -0.25);
  float.add(aura);
  const aura2Mat = new THREE.SpriteMaterial({ map: makeGlowTexture('#a27bff'), transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false });
  const aura2 = new THREE.Sprite(aura2Mat);
  aura2.scale.set(2.8, 2.8, 1);
  aura2.position.set(0.35, -0.55, -0.4);
  float.add(aura2);

  // trailing ectoplasm wisps
  const tailCones = [];
  for (const [x, y, z, rx, sc, matW] of [
    [0, -0.62, -0.35, -1.05, 1.0, wispMatA],
    [-0.24, -0.52, -0.28, -0.95, 0.72, wispMatB],
    [0.25, -0.58, -0.3, -1.1, 0.66, wispMatA],
  ]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 6, 1, true), matW);
    cone.position.set(x, y, z);
    cone.rotation.x = rx;
    cone.scale.setScalar(sc);
    float.add(cone);
    tailCones.push(cone);
  }

  // head
  const head = new THREE.Group();
  float.add(head);
  head.add(mesh(new THREE.IcosahedronGeometry(0.43, 1), skinMat, { scale: [0.95, 1.05, 0.9] }));
  // gaunt cheek shadows and chin
  head.add(mesh(new THREE.IcosahedronGeometry(0.16, 0), skinMat, { pos: [0, -0.33, 0.18], scale: [1.15, 0.8, 0.85], cast: false }));
  // eye sockets + burning eyes
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.135, 7, 6), darkMat, { pos: [0.165 * sx, 0.065, 0.315], scale: [1, 1.2, 0.42], cast: false }));
    head.add(mesh(new THREE.SphereGeometry(0.068, 7, 6), eyeMat, { pos: [0.16 * sx, 0.055, 0.39], scale: [1, 1.05, 0.6], cast: false }));
    head.add(mesh(new THREE.BoxGeometry(0.19, 0.045, 0.07), hairMat, { pos: [0.17 * sx, 0.21, 0.33], rot: [0, -0.2 * sx, -0.38 * sx], cast: false }));
  }
  // gaping mouth with fangs
  head.add(mesh(new THREE.IcosahedronGeometry(0.135, 1), std('#1a0e16', { roughness: 0.7 }), { pos: [0, -0.185, 0.335], scale: [1.35, 1.25, 0.5], cast: false }));
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.ConeGeometry(0.036, 0.13, 4), fangMat, { pos: [0.075 * sx, -0.135, 0.425], rot: [Math.PI, 0, 0.1 * sx], cast: false }));
    head.add(mesh(new THREE.ConeGeometry(0.03, 0.09, 4), fangMat, { pos: [0.045 * sx, -0.238, 0.42], cast: false }));
  }
  // spectral hands reaching forward
  const hands = [];
  for (const sx of [-1, 1]) {
    const hand = new THREE.Group();
    hand.position.set(0.5 * sx, -0.12, 0.18);
    hand.rotation.set(-0.25, 0.35 * sx, 0.2 * sx);
    hand.add(mesh(new THREE.IcosahedronGeometry(0.115, 0), skinMat, { scale: [0.95, 0.62, 1.3], cast: false }));
    for (let f = -1; f <= 1; f++) {
      hand.add(mesh(new THREE.ConeGeometry(0.035, 0.26, 4), skinMat, { pos: [f * 0.065, -0.03, 0.2], rot: [HPI, 0, 0], cast: false }));
    }
    float.add(hand);
    hands.push(hand);
  }

  // long flowing black hair (strands hang from the back and sides)
  const hair = new THREE.Group();
  float.add(hair);
  const hairSpecs = [
    [-0.37, -0.08, -0.1, 0.15, 1.5, 0.14, 0.22], [0.37, -0.08, -0.1, 0.15, 1.5, -0.22, 0.14],
    [-0.3, -0.1, -0.28, 0.25, 1.65, 0.12, -0.18], [0.3, -0.1, -0.28, 0.25, 1.65, -0.12, -0.18],
    [-0.13, -0.08, -0.37, 0.3, 1.75, 0.06, -0.25], [0.14, -0.08, -0.37, 0.3, 1.75, -0.06, -0.25],
    [0, 0.02, -0.32, 0.22, 1.85, 0, -0.2],
  ];
  for (const [x, y, z, rx, len, rz, rzz] of hairSpecs) {
    const strand = mesh(new THREE.ConeGeometry(0.135, len, 5), hairMat, {
      pos: [x, y - len * 0.4, z], rot: [Math.PI + rx, 0, rz], cast: false,
    });
    hair.add(strand);
  }
  // top hair crown + front side locks
  hair.add(mesh(new THREE.SphereGeometry(0.455, 9, 6, 0, TAU, 0, Math.PI * 0.58), hairMat, { pos: [0, 0.025, -0.03], rot: [-0.32, 0, 0], scale: [0.98, 1.02, 0.98], cast: false }));
  hair.add(mesh(new THREE.ConeGeometry(0.09, 1.15, 5), hairMat, { pos: [-0.41, -0.5, 0.14], rot: [Math.PI + 0.08, 0, 0.12], cast: false }));
  hair.add(mesh(new THREE.ConeGeometry(0.085, 1.0, 5), hairMat, { pos: [0.42, -0.46, 0.13], rot: [Math.PI + 0.08, 0, -0.12], cast: false }));

  // orbiting spectral flames
  const wisps = [];
  const wispColors = ['#6ff5df', '#b18aff', '#ffd66e'];
  for (let i = 0; i < 3; i++) {
    const wg = new THREE.Group();
    const wm = std(wispColors[i], { emissive: wispColors[i], emissiveIntensity: 2.0, roughness: 0.3 });
    const core = mesh(new THREE.OctahedronGeometry(0.1, 0), wm, { cast: false });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(wispColors[i]), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(0.85);
    wg.add(glow, core);
    float.add(wg);
    wisps.push(wg);
  }

  // cast orb (shown while winding up)
  const orb = new THREE.Group();
  const orbCore = mesh(new THREE.IcosahedronGeometry(0.24, 1), std('#a6fff0', { emissive: 0x4fe6d4, emissiveIntensity: 2.4, roughness: 0.2 }), { cast: false });
  const orbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture('#7cf7e1'), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  orbGlow.scale.setScalar(1.7);
  orb.add(orbGlow, orbCore);
  orb.position.set(0, -0.15, 0.95);
  orb.visible = false;
  float.add(orb);

  return {
    group: root, float, head, hair, hands, wisps, tailCones, orb, aura, aura2, auraMat, aura2Mat,
    mats: collectMaterials(root), eyeMat, skinMat, height: 2.95,
  };
}

/* ============================================================
   Simple ambient chickens for village life
   ============================================================ */
export function createChicken(color = '#f4ead6') {
  const g = new THREE.Group();
  const bodyMat = std(color, { roughness: 0.9 });
  const red = std('#cc3a2f');
  const body = new THREE.Group();
  g.add(body);
  body.add(mesh(new THREE.IcosahedronGeometry(0.19, 0), bodyMat, { pos: [0, 0.28, 0], scale: [0.85, 0.9, 1.15] }));
  body.add(mesh(new THREE.IcosahedronGeometry(0.12, 0), bodyMat, { pos: [0, 0.44, 0.14], cast: false }));
  body.add(mesh(new THREE.ConeGeometry(0.045, 0.13, 4), std('#e8a33c'), { pos: [0, 0.43, 0.27], rot: [HPI, 0, 0], cast: false }));
  body.add(mesh(new THREE.BoxGeometry(0.035, 0.1, 0.12), red, { pos: [0, 0.56, 0.14], cast: false }));
  body.add(mesh(new THREE.ConeGeometry(0.08, 0.22, 4), std('#d9c9a8'), { pos: [0, 0.36, -0.22], rot: [-0.6, 0, 0], cast: false }));
  for (const sx of [-1, 1]) {
    body.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 4), std('#d99a35'), { pos: [0.06 * sx, 0.09, 0.02], cast: false }));
  }
  return { group: g, body };
}
