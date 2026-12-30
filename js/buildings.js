import * as THREE from 'three';
import {
  mat, mesh, group, TAU, HPI, chofaShape, makeGlowTexture, makeSignTexture,
} from './utils.js';

const std = (color, opts = {}) => mat(color, opts);
export const GOLD = '#efb648';
export const GOLD_BRIGHT = '#ffd473';
const goldMatShared = () => std(GOLD, { metalness: 0.5, roughness: 0.34, emissive: 0x3a2200, emissiveIntensity: 0.3 });
const goldBrightShared = () => std(GOLD_BRIGHT, { metalness: 0.45, roughness: 0.3, emissive: 0x4a2c00, emissiveIntensity: 0.4 });

export function makeLantern(color = '#ff8a3a', scale = 1) {
  const g = new THREE.Group();
  const bodyMat = std(color, { emissive: color, emissiveIntensity: 0.9, roughness: 0.5 });
  const body = mesh(new THREE.SphereGeometry(0.26, 8, 6), bodyMat, { scale: [1, 1.15, 1], cast: false });
  body.scale.multiplyScalar(scale);
  g.add(body);
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.1, 8), std('#3a2216'), { pos: [0, 0.31 * scale, 0], cast: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.1, 8), std('#3a2216'), { pos: [0, -0.31 * scale, 0], cast: false }));
  g.add(mesh(new THREE.ConeGeometry(0.06, 0.24, 5), std('#d9a23c'), { pos: [0, -0.48 * scale, 0], cast: false }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(color), transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(2.0 * scale);
  g.add(glow);
  return { group: g, body, glow, mat: bodyMat };
}

/* ============================================================
   Layered Thai gable roof. Local origin = eave line (y = 0),
   ridge at y = rise, eaves at z = ±span.
   ============================================================ */
export function createGableRoof(opts) {
  const {
    width, span, rise, depth = span * 1.6,
    roofColor = '#b94a2c', roofDark = '#8f3520', wallColor = '#eedcba',
    gold = GOLD, trimColor = '#1f5a5b', overhangX = 1.0, finialH = 1.0,
    battens = 3, thickness = 0.16, gable = true,
  } = opts;
  const g = new THREE.Group();
  const totalW = width + overhangX * 2;
  const angle = Math.atan2(rise, span);
  const slopeLen = Math.hypot(span, rise);
  const roofMat = std(roofColor, { roughness: 0.84 });
  const roofDarkMat = std(roofDark, { roughness: 0.88 });
  const trimMat = std(trimColor, { roughness: 0.74 });
  const goldMat = std(gold, { metalness: 0.5, roughness: 0.34, emissive: 0x3a2200, emissiveIntensity: 0.3 });

  for (const side of [1, -1]) {
    const slope = new THREE.Group();
    slope.position.set(0, rise / 2, (side * span) / 2);
    slope.rotation.x = side * angle;
    slope.add(mesh(new THREE.BoxGeometry(totalW, thickness, slopeLen), roofMat, {}));
    for (let b = 1; b <= battens; b++) {
      const lz = -slopeLen / 2 + (b / (battens + 1)) * slopeLen;
      slope.add(mesh(new THREE.BoxGeometry(totalW + 0.02, 0.075, 0.1), roofDarkMat, { pos: [0, thickness / 2 + 0.028, lz], cast: false }));
    }
    const seams = Math.max(3, Math.round(totalW / 1.3));
    for (let s = 0; s <= seams; s++) {
      const lx = -totalW / 2 + (s / seams) * totalW;
      slope.add(mesh(new THREE.BoxGeometry(0.085, 0.065, slopeLen - 0.12), roofDarkMat, { pos: [lx, thickness / 2 + 0.02, 0], cast: false }));
    }
    const eaveSign = side;
    slope.add(mesh(new THREE.BoxGeometry(totalW + 0.06, 0.13, 0.17), trimMat, { pos: [0, 0.05, eaveSign * (slopeLen / 2 - 0.04)] }));
    slope.add(mesh(new THREE.BoxGeometry(totalW + 0.08, 0.045, 0.09), goldMat, { pos: [0, 0.125, eaveSign * (slopeLen / 2 - 0.02)], cast: false }));
    g.add(slope);
  }
  // ridge beam + gold caps
  g.add(mesh(new THREE.BoxGeometry(totalW + 0.25, 0.2, 0.25), roofDarkMat, { pos: [0, rise + 0.02, 0] }));
  g.add(mesh(new THREE.BoxGeometry(totalW + 0.3, 0.06, 0.29), goldMat, { pos: [0, rise + 0.14, 0], cast: false }));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.18, 0.3, 0.34), goldMat, { pos: [sx * (totalW / 2 + 0.1), rise + 0.02, 0] }));

  // golden chofa finials at both ends of the ridge
  const finGeo = new THREE.ExtrudeGeometry(chofaShape(finialH), { depth: 0.085, bevelEnabled: false });
  finGeo.translate(0, 0, -0.0425);
  for (const sx of [-1, 1]) {
    const fin = mesh(finGeo, goldMat, { pos: [sx * (totalW / 2 - 0.26), rise + 0.12, 0], scale: [sx, 1, 1] });
    g.add(fin);
  }

  if (gable && depth) {
    const baseY = (span - depth / 2) * Math.tan(angle) + 0.02;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([
      0, baseY, -depth / 2, 0, baseY, depth / 2, 0, rise - 0.07, 0,
    ], 3));
    tri.computeVertexNormals();
    const gableMat = std(wallColor, { side: THREE.DoubleSide, roughness: 0.92 });
    for (const sx of [-1, 1]) {
      const x = sx * (width / 2 - 0.04);
      g.add(mesh(tri, gableMat, { pos: [x, 0, 0] }));
      // carved gable ornament
      g.add(mesh(new THREE.BoxGeometry(0.09, 0.09, depth * 0.94), trimMat, { pos: [sx * (width / 2 + 0.02), baseY + 0.02, 0], cast: false }));
      const orn = mesh(new THREE.OctahedronGeometry(0.3, 0), goldMat, {
        pos: [sx * (width / 2 + 0.05), baseY + (rise - baseY) * 0.42, 0], rotation: [0, 0, 0],
      });
      orn.scale.set(0.42, 1, 0.8);
      g.add(orn);
    }
  }
  return { group: g, totalW, rise, span, angle, slopeLen };
}

function addStackedRoofs(g, o) {
  const { W, D, wallTop, palette, mainOverhang = 1.0, upper = true, eaveLift = 0 } = o;
  const span = D / 2 + 1.65;
  const rise = o.rise ?? 2.75;
  const angle = Math.atan2(rise, span);
  const eaveY = wallTop - (span - D / 2) * Math.tan(angle) + eaveLift;
  const main = createGableRoof({
    width: W, span, rise, depth: D, roofColor: palette.roof, roofDark: palette.roofDark,
    wallColor: palette.wall, trimColor: palette.trim, overhangX: mainOverhang, finialH: 1.0, battens: 3,
  });
  main.group.position.y = eaveY;
  g.add(main.group);
  let topRidge = eaveY + rise;
  let topWidth = W;
  if (upper) {
    const spanU = D * 0.36 + 0.2;
    const riseU = o.riseU ?? 0.95;
    const eaveU = eaveY + rise - 0.3;
    const up = createGableRoof({
      width: W * 0.58, span: spanU, rise: riseU, depth: spanU * 1.15, roofColor: palette.roofUpper || palette.roof,
      roofDark: palette.roofDark, wallColor: palette.wall, trimColor: palette.trim,
      overhangX: 0.42, finialH: 0.72, battens: 1, thickness: 0.13,
    });
    up.group.position.y = eaveU;
    g.add(up.group);
    topRidge = eaveU + riseU;
    topWidth = W * 0.58;
    // small golden crown spire on the upper ridge
    g.add(mesh(new THREE.ConeGeometry(0.16, 0.8, 6), goldMatShared(), { pos: [0, topRidge + 0.55, 0] }));
    g.add(mesh(new THREE.OctahedronGeometry(0.17, 0), goldBrightShared(), { pos: [0, topRidge + 0.34, 0] }));
  }
  return { eaveY, topRidge, topWidth, roofLineAtWall: eaveY + (span - D / 2) * Math.tan(angle), span, angle, rise };
}

/* ============================================================
   Traditional raised Thai house (front faces local +Z)
   ============================================================ */
export function createThaiHouse(opts = {}) {
  const W = opts.W ?? 7.1;
  const D = opts.D ?? 5.2;
  const floorY = opts.floorY ?? 1.12;
  const wallH = opts.wallH ?? 2.05;
  const palette = {
    roof: opts.roof ?? '#b94a2c', roofDark: opts.roofDark ?? '#8c3420', roofUpper: opts.roofUpper ?? '#cb5a33',
    wall: opts.wall ?? '#f0dfbf', trim: opts.trim ?? '#1f5c60', accent: opts.accent ?? GOLD,
  };
  const g = new THREE.Group();
  const wood = std('#5b3521', { roughness: 0.9 });
  const woodLight = std('#8a5a34', { roughness: 0.88 });
  const woodDark = std('#3f2416', { roughness: 0.92 });
  const wall = std(palette.wall, { roughness: 0.93 });
  const trim = std(palette.trim, { roughness: 0.75 });
  const gold = goldMatShared();
  const accent = std(palette.accent, { roughness: 0.82 });
  const glass = std('#17424b', { roughness: 0.3, metalness: 0.25, emissive: 0x0b262c, emissiveIntensity: 0.6 });
  const shutter = std(opts.shutter ?? '#b94a2c', { roughness: 0.85 });
  const verandaDepth = 1.45;
  const frontEdge = D / 2 + verandaDepth;
  const wallTop = floorY + 0.12 + wallH;

  // stilts under the platform
  for (const x of [-W / 2 + 0.35, 0, W / 2 - 0.35]) {
    for (const z of [-D / 2 + 0.3, 0.1, D / 2 - 0.2, frontEdge - 0.15]) {
      const h = z > D / 2 ? floorY - 0.35 : floorY;
      g.add(mesh(new THREE.CylinderGeometry(0.15, 0.19, h + 0.2, 6), woodDark, { pos: [x, (h + 0.2) / 2, z] }));
    }
  }
  // diagonal braces
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.11, 1.5, 0.11), wood, { pos: [sx * (W / 2 - 0.28), 0.55, -D / 2 + 0.2], rot: [0.55, 0, 0] }));
    g.add(mesh(new THREE.BoxGeometry(0.11, 1.5, 0.11), wood, { pos: [sx * (W / 2 - 0.28), 0.55, D / 2 - 0.1], rot: [-0.55, 0, 0] }));
  }
  // platform & veranda
  g.add(mesh(new THREE.BoxGeometry(W + 0.5, 0.2, D + 0.25), woodLight, { pos: [0, floorY - 0.05, 0], receive: true }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.5, 0.2, verandaDepth + 0.08), woodLight, { pos: [0, floorY - 0.05, D / 2 + verandaDepth / 2], receive: true }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.56, 0.1, 0.12), woodDark, { pos: [0, floorY - 0.04, frontEdge + 0.03], cast: false }));
  // plank lines on the veranda
  for (let i = 0; i < 5; i++) {
    g.add(mesh(new THREE.BoxGeometry(W + 0.3, 0.03, 0.04), woodDark, { pos: [0, floorY + 0.06, D / 2 + 0.18 + i * 0.27], cast: false }));
  }

  const wallBase = floorY + 0.07;
  const wallMid = wallBase + wallH / 2;
  // walls
  g.add(mesh(new THREE.BoxGeometry(W - 0.18, wallH, 0.16), wall, { pos: [0, wallMid, -D / 2 + 0.1], receive: true }));
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.16, wallH, D - 0.1), wall, { pos: [sx * (W / 2 - 0.08), wallMid, 0], receive: true }));
    // decorative lower wood panelling stripe
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.5, D - 0.25), wood, { pos: [sx * (W / 2 + 0.005), wallBase + 0.3, 0], cast: false }));
  }
  const doorW = 1.55;
  const sideW = (W - 0.2 - doorW) / 2;
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(sideW, wallH, 0.16), wall, { pos: [sx * (doorW / 2 + sideW / 2), wallMid, D / 2 - 0.1], receive: true }));
  }
  g.add(mesh(new THREE.BoxGeometry(doorW, wallH - 1.95, 0.16), wall, { pos: [0, wallBase + wallH - (wallH - 1.95) / 2, D / 2 - 0.1], receive: true }));
  // dark interior + warm inner glow
  g.add(mesh(new THREE.BoxGeometry(W - 0.45, wallH - 0.1, 0.1), std('#2a1810', { roughness: 0.95 }), { pos: [0, wallMid, -D / 2 + 0.3], cast: false }));
  g.add(mesh(new THREE.BoxGeometry(doorW - 0.1, wallH - 0.05, 0.08), std('#3c2416'), { pos: [0, wallMid, -D / 2 + 0.42], cast: false }));
  // door frame
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.17, 1.98, 0.22), woodDark, { pos: [sx * (doorW / 2 + 0.04), wallBase + 0.98, D / 2 - 0.03] }));
    g.add(mesh(new THREE.BoxGeometry(0.055, 1.9, 0.24), gold, { pos: [sx * (doorW / 2 - 0.08), wallBase + 0.98, D / 2 - 0.015], cast: false }));
  }
  g.add(mesh(new THREE.BoxGeometry(doorW + 0.55, 0.2, 0.25), woodDark, { pos: [0, wallBase + 2.02, D / 2 - 0.02] }));
  g.add(mesh(new THREE.BoxGeometry(doorW + 0.3, 0.05, 0.26), gold, { pos: [0, wallBase + 1.93, D / 2 - 0.01], cast: false }));
  // carved gold door panels (open door leaves folded outwards)
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(sx * (doorW / 2 + 0.04), wallBase + 0.98, D / 2 + 0.1);
    leaf.rotation.y = sx * 0.95;
    leaf.add(mesh(new THREE.BoxGeometry(0.62, 1.78, 0.06), std('#7a2d22', { roughness: 0.7 }), { pos: [sx * 0.34, 0, 0] }));
    leaf.add(mesh(new THREE.BoxGeometry(0.42, 0.55, 0.075), gold, { pos: [sx * 0.34, 0.45, 0.005], cast: false }));
    leaf.add(mesh(new THREE.BoxGeometry(0.42, 0.55, 0.075), gold, { pos: [sx * 0.34, -0.35, 0.005], cast: false }));
    leaf.add(mesh(new THREE.OctahedronGeometry(0.1, 0), std('#ffe39a'), { pos: [sx * 0.42, 0.05, 0.05], cast: false }));
    g.add(leaf);
  }

  // corner & trim beams
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.22, wallH + 0.2, 0.22), woodDark, { pos: [sx * (W / 2 - 0.09), wallBase + wallH / 2, sz * (D / 2 - 0.08)] }));
    }
    g.add(mesh(new THREE.BoxGeometry(0.17, wallH, 0.17), wood, { pos: [sx * 0.86, wallBase + wallH / 2, D / 2 + 0.01] }));
  }
  g.add(mesh(new THREE.BoxGeometry(W + 0.2, 0.2, 0.22), woodDark, { pos: [0, wallTop - 0.06, D / 2 + 0.01] }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.2, 0.2, 0.22), woodDark, { pos: [0, wallTop - 0.06, -D / 2 - 0.01] }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.06, 0.09, 0.07), gold, { pos: [0, wallBase + 0.06, D / 2 + 0.02], cast: false }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.06, 0.09, 0.07), gold, { pos: [0, wallBase + 0.06, -D / 2 - 0.02], cast: false }));

  // windows helper (attached flat on +Z or side walls)
  function addFrontWindow(cx) {
    g.add(mesh(new THREE.BoxGeometry(1.0, 1.0, 0.08), glass, { pos: [cx, wallBase + 1.35, D / 2 + 0.01], cast: false }));
    for (const [w, h, x, y] of [[1.2, 0.11, 0, 0.55], [1.2, 0.11, 0, -0.55], [0.11, 1.15, -0.55, 0], [0.11, 1.15, 0.55, 0], [0.055, 1.05, 0, 0], [1.1, 0.055, 0, 0]]) {
      g.add(mesh(new THREE.BoxGeometry(w, h, 0.11), woodDark, { pos: [cx + x, wallBase + 1.35 + y, D / 2 + 0.04], cast: false }));
    }
    // shutters folded open
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.36, 1.08, 0.07), shutter, { pos: [cx + sx * 0.78, wallBase + 1.35, D / 2 + 0.07], rot: [0, sx * 0.35, 0] }));
      g.add(mesh(new THREE.BoxGeometry(0.26, 0.05, 0.08), gold, { pos: [cx + sx * 0.78, wallBase + 1.35, D / 2 + 0.08], rot: [0, sx * 0.35, 0], cast: false }));
    }
    // window box with flowers
    g.add(mesh(new THREE.BoxGeometry(1.1, 0.16, 0.26), wood, { pos: [cx, wallBase + 0.74, D / 2 + 0.15] }));
    for (let i = -1; i <= 1; i++) {
      g.add(mesh(new THREE.IcosahedronGeometry(0.075, 0), std(i === 0 ? '#ff8b4a' : '#ffd05c'), { pos: [cx + i * 0.3, wallBase + 0.89, D / 2 + 0.18], cast: false }));
      g.add(mesh(new THREE.IcosahedronGeometry(0.08, 0), std('#4f9a4d'), { pos: [cx + i * 0.3 + 0.13, wallBase + 0.85, D / 2 + 0.17], cast: false }));
    }
  }
  addFrontWindow(-(doorW / 2 + sideW / 2));
  addFrontWindow(doorW / 2 + sideW / 2);

  function addSideWindow(sx) {
    const x = sx * (W / 2 + 0.0);
    const z = 0.1;
    g.add(mesh(new THREE.BoxGeometry(0.08, 1.0, 1.15), glass, { pos: [x, wallBase + 1.35, z], cast: false }));
    for (const [w, h, dy, dz] of [[0.11, 0.11, 0.55, 0], [0.11, 0.11, -0.55, 0], [0.11, 1.15, 0, -0.63], [0.11, 1.15, 0, 0.63], [0.11, 1.05, 0, 0], [0.11, 0.055, 0, 0]]) {
      g.add(mesh(new THREE.BoxGeometry(w, h, w === 0.11 && h === 1.05 ? 0.06 : (h === 0.055 ? 1.2 : 0.1)), woodDark, { pos: [x + sx * 0.035, wallBase + 1.35 + dy, z + dz], cast: false }));
    }
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.07, 1.08, 0.36), shutter, { pos: [x + sx * 0.07, wallBase + 1.35, z + sz * 0.86], rot: [0, 0, 0] }));
    }
  }
  addSideWindow(-1);
  addSideWindow(1);

  // veranda railing, leaving the centre open for the stairs
  const railY = floorY + 0.42;
  for (const sx of [-1, 1]) {
    const inner = 1.25;
    const outer = W / 2 + 0.12;
    const cx = sx * (inner + outer) / 2;
    const len = outer - inner;
    g.add(mesh(new THREE.BoxGeometry(len, 0.09, 0.12), woodDark, { pos: [cx, railY + 0.35, frontEdge - 0.08] }));
    g.add(mesh(new THREE.BoxGeometry(len, 0.07, 0.1), wood, { pos: [cx, railY, frontEdge - 0.08] }));
    for (let k = 0; k <= 3; k++) {
      const x = inner + (k / 3) * len;
      g.add(mesh(new THREE.BoxGeometry(0.11, 0.82, 0.11), wood, { pos: [sx * x, railY + 0.12, frontEdge - 0.08] }));
      g.add(mesh(new THREE.OctahedronGeometry(0.075, 0), gold, { pos: [sx * x, railY + 0.86, frontEdge - 0.08], cast: false }));
    }
    // side railings from the wall out to the veranda edge
    g.add(mesh(new THREE.BoxGeometry(0.12, 0.09, verandaDepth), woodDark, { pos: [sx * (W / 2 + 0.12), railY + 0.35, D / 2 + verandaDepth / 2 - 0.06] }));
    g.add(mesh(new THREE.BoxGeometry(0.12, 0.07, verandaDepth), wood, { pos: [sx * (W / 2 + 0.12), railY, D / 2 + verandaDepth / 2 - 0.06] }));
    for (let k = 1; k <= 2; k++) {
      g.add(mesh(new THREE.BoxGeometry(0.1, 0.82, 0.1), wood, { pos: [sx * (W / 2 + 0.12), railY + 0.12, D / 2 + k * (verandaDepth / 3)] }));
    }
  }
  // stairs
  for (let i = 0; i < 4; i++) {
    const stepY = floorY - 0.19 * (i + 0.5);
    const stepZ = frontEdge + 0.19 + i * 0.36;
    g.add(mesh(new THREE.BoxGeometry(2.3, 0.19, 0.38), woodLight, { pos: [0, stepY, stepZ] }));
    g.add(mesh(new THREE.BoxGeometry(2.34, 0.05, 0.07), woodDark, { pos: [0, stepY + 0.1, stepZ + 0.16], cast: false }));
  }
  // stair cheek posts
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), woodDark, { pos: [sx * 1.22, floorY - 0.38, frontEdge + 0.25] }));
    g.add(mesh(new THREE.OctahedronGeometry(0.1, 0), gold, { pos: [sx * 1.22, floorY + 0.15, frontEdge + 0.25], cast: false }));
  }

  // hanging lanterns on the veranda
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const lx = sx * (W / 2 - 0.3);
    const lz = frontEdge + 0.05;
    const lan = makeLantern(sx < 0 ? '#ff9a3d' : '#ff6f3f', 0.85);
    lan.group.position.set(lx, floorY + 1.85, lz);
    // hanging cord up to the eave
    g.add(mesh(new THREE.BoxGeometry(0.025, 1.1, 0.025), woodDark, { pos: [lx, floorY + 2.55, lz], cast: false }));
    g.add(lan.group);
    lanterns.push(lan);
  }
  // clay pots on the veranda corner
  for (const [px, pz, ps] of [[-W / 2 + 0.55, D / 2 + 0.55, 1], [-W / 2 + 0.5, D / 2 + 1.12, 0.72]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.18 * ps, 0.24 * ps, 0.45 * ps, 7), std('#b8653b'), { pos: [px, floorY + 0.28 * ps, pz] }));
    g.add(mesh(new THREE.TorusGeometry(0.19 * ps, 0.035 * ps, 5, 9), std('#8f4427'), { pos: [px, floorY + 0.5 * ps, pz], rot: [HPI, 0, 0], cast: false }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.2 * ps, 0), std('#4f9a4d'), { pos: [px, floorY + 0.62 * ps, pz], scale: [1.1, 0.65, 1.1], cast: false }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.07 * ps, 0), std('#ffbe4d'), { pos: [px + 0.1, floorY + 0.72 * ps, pz + 0.05], cast: false }));
  }

  // roof stack with an ornate upper frieze filling the space above the walls
  const roofInfo = addStackedRoofs(g, { W, D, wallTop, palette, eaveLift: 0.86 });
  const gapH = Math.max(0.2, roofInfo.roofLineAtWall - wallTop);
  g.add(mesh(new THREE.BoxGeometry(W + 0.06, gapH + 0.1, D + 0.06), wall, { pos: [0, wallTop + gapH / 2 - 0.03, 0], receive: true }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.24, 0.15, D + 0.24), woodDark, { pos: [0, wallTop + 0.03, 0] }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.3, 0.07, D + 0.3), gold, { pos: [0, wallTop + 0.12, 0], cast: false }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.24, 0.15, D + 0.24), woodDark, { pos: [0, wallTop + gapH - 0.02, 0] }));
  // decorative teal frieze panels on all four sides
  const panelY = wallTop + gapH / 2 + 0.05;
  const nFront = Math.max(3, Math.round(W / 1.35));
  for (let i = 0; i < nFront; i++) {
    const x = -W / 2 + 0.45 + (i / (nFront - 1)) * (W - 0.9);
    if (Math.abs(x) < 0.55) continue;
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.62, gapH * 0.55, 0.07), trim, { pos: [x, panelY, sz * (D / 2 + 0.05)], cast: false }));
      g.add(mesh(new THREE.OctahedronGeometry(0.1, 0), gold, { pos: [x, panelY, sz * (D / 2 + 0.09)], cast: false }));
    }
  }
  for (const sx of [-1, 1]) {
    for (const z of [-1.20, 0.05, 1.25]) {
      g.add(mesh(new THREE.BoxGeometry(0.07, gapH * 0.55, 0.66), trim, { pos: [sx * (W / 2 + 0.05), panelY, z], cast: false }));
      g.add(mesh(new THREE.OctahedronGeometry(0.1, 0), gold, { pos: [sx * (W / 2 + 0.09), panelY, z], cast: false }));
    }
  }

  // warm glow sprites inside door & windows
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('#ffb45e'), transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  doorGlow.scale.set(2.4, 2.8, 1);
  doorGlow.position.set(0, wallBase + 1.1, D / 2 + 0.3);
  g.add(doorGlow);

  return {
    group: g, W, D, floorY, wallTop, frontEdge, roofInfo, lanterns,
    footprint: { xMin: -W / 2 - 0.15, xMax: W / 2 + 0.15, zMin: -D / 2 - 0.2, zMax: frontEdge + 0.5 },
    doorLocal: { x: 0, z: frontEdge + 1.55 },
  };
}

/* ============================================================
   Open pavilion (sala) with multi-tier roof, home of the elder
   ============================================================ */
export function createSala() {
  const g = new THREE.Group();
  const W = 5.8, D = 4.6, floorY = 0.65, postH = 2.45;
  const wood = std('#7a2c24', { roughness: 0.8 });
  const woodDark = std('#4d1c18', { roughness: 0.85 });
  const gold = goldMatShared();
  const stone = std('#d9cdb7', { roughness: 0.92 });
  const trim = std('#1f5b5e', { roughness: 0.76 });
  const palette = { roof: '#a8392b', roofDark: '#7c281f', roofUpper: '#c5522f', wall: '#e9d6b2', trim: '#1f5b5e' };

  // stepped stone base + wooden floor
  g.add(mesh(new THREE.BoxGeometry(W + 0.9, 0.24, D + 0.9), stone, { pos: [0, 0.12, 0], receive: true }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.35, 0.22, D + 0.35), std('#c5b8a0'), { pos: [0, 0.34, 0], receive: true }));
  g.add(mesh(new THREE.BoxGeometry(W, 0.14, D), std('#8f5b33'), { pos: [0, floorY - 0.02, 0], receive: true }));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(W - 0.1, 0.025, 0.04), woodDark, { pos: [0, floorY + 0.06, -D / 2 + 0.5 + i * 0.9], cast: false }));

  // pillars
  const px = W / 2 - 0.32, pz = D / 2 - 0.32;
  const postPositions = [];
  for (const x of [-px, 0, px]) for (const z of [-pz, pz]) postPositions.push([x, z]);
  for (const z of [-0.55, 0.55]) for (const x of [-px, px]) postPositions.push([x, z]);
  const postH2 = 2.62;
  for (const [x, z] of postPositions) {
    g.add(mesh(new THREE.BoxGeometry(0.24, postH2, 0.24), wood, { pos: [x, floorY + 0.05 + postH2 / 2, z] }));
    g.add(mesh(new THREE.BoxGeometry(0.34, 0.22, 0.34), stone, { pos: [x, floorY + 0.17, z] }));
    g.add(mesh(new THREE.BoxGeometry(0.3, 0.08, 0.3), gold, { pos: [x, floorY + 0.4, z], cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), trim, { pos: [x, floorY + 2.38, z] }));
    g.add(mesh(new THREE.BoxGeometry(0.31, 0.045, 0.31), gold, { pos: [x, floorY + 2.28, z], cast: false }));
  }
  // top beams around the pavilion
  const beamY = floorY + postH2 - 0.02;
  for (const z of [-pz - 0.25, pz + 0.25]) g.add(mesh(new THREE.BoxGeometry(W + 0.9, 0.25, 0.24), trim, { pos: [0, beamY, z] }));
  for (const x of [-px - 0.25, px + 0.25]) g.add(mesh(new THREE.BoxGeometry(0.24, 0.25, D + 0.9), trim, { pos: [x, beamY, 0] }));
  for (const z of [-pz - 0.25, pz + 0.25]) g.add(mesh(new THREE.BoxGeometry(W + 0.94, 0.06, 0.27), gold, { pos: [0, beamY + 0.14, z], cast: false }));

  // low railings between pillars (leave front centre open)
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(px - 0.25, 0.09, 0.1), woodDark, { pos: [sx * (px / 2 + 0.12), floorY + 0.72, pz], cast: false }));
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.09, 0.07, 0.85), woodDark, { pos: [sx * px, floorY + 0.55, sz * (pz * 0.7)], cast: false }));
    }
  }

  // front steps
  for (let i = 0; i < 3; i++) {
    g.add(mesh(new THREE.BoxGeometry(2.2, 0.18, 0.4), stone, { pos: [0, floorY - 0.02 - 0.19 * i, D / 2 + 0.55 + i * 0.4], receive: true }));
  }
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.26, 0.55, 0.26), stone, { pos: [sx * 1.22, 0.3, D / 2 + 0.55] }));
    g.add(mesh(new THREE.OctahedronGeometry(0.12, 0), gold, { pos: [sx * 1.22, 0.65, D / 2 + 0.55], cast: false }));
  }

  // offering table, cushions, alms bowl, candles
  g.add(mesh(new THREE.BoxGeometry(1.7, 0.12, 0.75), woodDark, { pos: [0, floorY + 0.5, -D / 2 + 1.0] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.45, 0.1), wood, { pos: [sx * 0.72, floorY + 0.26, -D / 2 + 1.0 + sz * 0.28] }));
  g.add(mesh(new THREE.SphereGeometry(0.22, 9, 6, 0, TAU, 0, Math.PI * 0.55), gold, { pos: [0, floorY + 0.59, -D / 2 + 1.0], cast: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.23, 0.16, 0.08, 9), gold, { pos: [0, floorY + 0.57, -D / 2 + 1.0], cast: false }));
  for (const [cx, c] of [[-0.58, '#ffb347'], [0.58, '#ffb347'], [0.22, '#ff7a4a']]) {
    g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 6), std('#f5e6c4'), { pos: [cx, floorY + 0.71, -D / 2 + 1.0], cast: false }));
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(c), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.scale.setScalar(0.55);
    flame.position.set(cx, floorY + 0.93, -D / 2 + 1.0);
    g.add(flame);
  }
  // marigold garland on the table
  for (let i = 0; i < 8; i++) {
    g.add(mesh(new THREE.IcosahedronGeometry(0.07, 0), std(i % 2 ? '#ffb23e' : '#ff8a3a'), { pos: [-0.7 + i * 0.2, floorY + 0.6, -D / 2 + 1.3], cast: false }));
  }
  for (const [cx, cz, c] of [[-0.7, 0.2, '#b8442b'], [0.7, 0.2, '#d19a3c']]) {
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.16, 8), std(c, { roughness: 0.9 }), { pos: [cx, floorY + 0.16, cz], cast: false }));
    g.add(mesh(new THREE.TorusGeometry(0.44, 0.04, 5, 12), gold, { pos: [cx, floorY + 0.25, cz], rot: [HPI, 0, 0], cast: false }));
  }
  // hanging bell
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), woodDark, { pos: [0, beamY - 0.32, 0.65], cast: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.36, 8), gold, { pos: [0, beamY - 0.72, 0.65], cast: false }));
  g.add(mesh(new THREE.SphereGeometry(0.07, 6, 5), std('#ffe6a8'), { pos: [0, beamY - 0.92, 0.65], cast: false }));

  // roof with a decorative frieze band resting on the pillars
  const wallTop = floorY + postH2 + 0.05;
  const roofInfo = addStackedRoofs(g, { W, D, wallTop, palette, mainOverhang: 1.05, upper: true, rise: 2.25, riseU: 0.82, eaveLift: 0.62 });
  const friezeH = Math.max(0.35, roofInfo.roofLineAtWall - beamY + 0.1);
  for (const sz of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(W + 0.45, friezeH, 0.18), trim, { pos: [0, beamY + friezeH / 2, sz * (pz + 0.18)] }));
    g.add(mesh(new THREE.BoxGeometry(W + 0.6, 0.1, 0.24), gold, { pos: [0, beamY + friezeH - 0.02, sz * (pz + 0.18)], cast: false }));
    for (let i = 0; i < 8; i++) {
      const x = -W / 2 + 0.5 + i * ((W - 1.0) / 7);
      g.add(mesh(new THREE.BoxGeometry(0.07, friezeH - 0.18, 0.22), gold, { pos: [x, beamY + friezeH / 2 + 0.02, sz * (pz + 0.18)], cast: false }));
      g.add(mesh(new THREE.BoxGeometry(0.42, friezeH - 0.3, 0.23), std('#8d3027'), { pos: [x + 0.25, beamY + friezeH / 2 + 0.02, sz * (pz + 0.18)], cast: false }));
    }
  }
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.18, friezeH, D + 0.45), trim, { pos: [sx * (px + 0.18), beamY + friezeH / 2, 0] }));
    g.add(mesh(new THREE.BoxGeometry(0.24, 0.1, D + 0.6), gold, { pos: [sx * (px + 0.18), beamY + friezeH - 0.02, 0], cast: false }));
    for (let i = 0; i < 5; i++) {
      const z = -D / 2 + 0.45 + i * ((D - 0.9) / 4);
      g.add(mesh(new THREE.BoxGeometry(0.22, friezeH - 0.18, 0.07), gold, { pos: [sx * (px + 0.18), beamY + friezeH / 2 + 0.02, z], cast: false }));
    }
  }
  // lanterns at the front eave
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const lan = makeLantern('#ff923d', 0.85);
    lan.group.position.set(sx * 2.2, beamY - 0.52, pz + 0.4);
    g.add(mesh(new THREE.BoxGeometry(0.025, 0.45, 0.025), woodDark, { pos: [sx * 2.2, beamY - 0.2, pz + 0.4], cast: false }));
    g.add(lan.group);
    lanterns.push(lan);
  }
  return { group: g, W, D, floorY, wallTop, roofInfo, lanterns };
}

/* ============================================================
   Golden chedi (stupa)
   ============================================================ */
export function createChedi() {
  const g = new THREE.Group();
  const stone = std('#e7ddc8', { roughness: 0.9 });
  const stoneDark = std('#c9bda5', { roughness: 0.93 });
  const ivory = std('#f6eedb', { roughness: 0.82 });
  const gold = std(GOLD, { metalness: 0.55, roughness: 0.3, emissive: 0x4a2c00, emissiveIntensity: 0.32 });
  const goldBright = std(GOLD_BRIGHT, { metalness: 0.4, roughness: 0.28, emissive: 0x5a3600, emissiveIntensity: 0.45 });

  g.add(mesh(new THREE.CylinderGeometry(3.15, 3.3, 0.42, 10), stoneDark, { pos: [0, 0.21, 0], receive: true }));
  g.add(mesh(new THREE.CylinderGeometry(2.82, 2.95, 0.32, 10), stone, { pos: [0, 0.55, 0], receive: true }));
  g.add(mesh(new THREE.CylinderGeometry(2.5, 2.6, 0.28, 10), ivory, { pos: [0, 0.82, 0], receive: true }));
  // gold lotus petals around the base
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    g.add(mesh(new THREE.ConeGeometry(0.34, 0.82, 4), gold, {
      pos: [Math.sin(a) * 2.38, 0.95, Math.cos(a) * 2.38], rot: [0.45 * Math.cos(a), a, -0.45 * Math.sin(a)], cast: false,
    }));
  }
  // bell-shaped dome
  const profile = [
    new THREE.Vector2(2.05, 0.95), new THREE.Vector2(2.14, 1.28), new THREE.Vector2(2.06, 1.82),
    new THREE.Vector2(1.82, 2.4), new THREE.Vector2(1.46, 2.92), new THREE.Vector2(1.06, 3.32),
    new THREE.Vector2(0.84, 3.48),
  ];
  const dome = new THREE.LatheGeometry(profile, 12);
  g.add(mesh(dome, ivory, { pos: [0, 0, 0] }));
  g.add(mesh(new THREE.TorusGeometry(2.09, 0.09, 6, 18), gold, { pos: [0, 1.04, 0], rot: [HPI, 0, 0], cast: false }));
  g.add(mesh(new THREE.TorusGeometry(1.8, 0.065, 6, 16), gold, { pos: [0, 2.42, 0], rot: [HPI, 0, 0], cast: false }));
  g.add(mesh(new THREE.TorusGeometry(0.87, 0.075, 6, 14), gold, { pos: [0, 3.48, 0], rot: [HPI, 0, 0], cast: false }));
  // four small shrines / niches on the cardinal faces
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const nic = new THREE.Group();
    nic.position.set(Math.sin(a) * 2.02, 1.55, Math.cos(a) * 2.02);
    nic.rotation.y = a;
    nic.add(mesh(new THREE.BoxGeometry(0.62, 0.9, 0.36), stoneDark, { pos: [0, 0, 0] }));
    nic.add(mesh(new THREE.BoxGeometry(0.44, 0.66, 0.08), std('#8a5a36', { roughness: 0.8 }), { pos: [0, 0, 0.17], cast: false }));
    nic.add(mesh(new THREE.ConeGeometry(0.46, 0.4, 4), gold, { pos: [0, 0.66, 0.02] }));
    nic.add(mesh(new THREE.BoxGeometry(0.72, 0.08, 0.42), gold, { pos: [0, -0.48, 0], cast: false }));
    g.add(nic);
  }
  // conical spire with stacked rings
  const spireBase = 3.5;
  for (let i = 0; i < 5; i++) {
    const r = 0.72 - i * 0.1;
    g.add(mesh(new THREE.TorusGeometry(r, 0.065, 6, 14), gold, { pos: [0, spireBase + 0.15 + i * 0.27, 0], rot: [HPI, 0, 0], cast: false }));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.17, 0.36, 1.2, 8), gold, { pos: [0, spireBase + 1.0, 0] }));
  g.add(mesh(new THREE.ConeGeometry(0.36, 2.4, 8), gold, { pos: [0, spireBase + 2.65, 0] }));
  g.add(mesh(new THREE.OctahedronGeometry(0.24, 0), goldBright, { pos: [0, spireBase + 3.95, 0], scale: [1, 1.4, 1] }));
  // tiny umbrella (chatra) rings near the tip
  for (let i = 0; i < 3; i++) {
    g.add(mesh(new THREE.TorusGeometry(0.2 - i * 0.05, 0.025, 5, 10), goldBright, { pos: [0, spireBase + 3.35 + i * 0.22, 0], rot: [HPI, 0, 0], cast: false }));
  }
  // hanging bells at the corners
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    g.add(mesh(new THREE.ConeGeometry(0.09, 0.22, 5), goldBright, { pos: [Math.sin(a) * 2.65, 0.98, Math.cos(a) * 2.65], cast: false }));
  }
  // prayer flags on a pole beside the chedi
  const flagPole = group([
    mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.6, 6), std('#6b4426'), { pos: [0, 2.3, 0] }),
    mesh(new THREE.OctahedronGeometry(0.11, 0), gold, { pos: [0, 4.65, 0] }),
  ], { pos: [2.9, 0, 1.9] });
  g.add(flagPole);
  const flagColors = ['#d84a35', '#f2b340', '#2d8a8c', '#f6ead0'];
  for (let i = 0; i < 4; i++) {
    const a = 0.35 + i * 0.18;
    g.add(mesh(new THREE.BoxGeometry(0.42, 0.03, 0.68), std(flagColors[i], { side: THREE.DoubleSide, roughness: 0.85 }), {
      pos: [2.9 + 0.34 + i * 0.45, 4.35 - i * 0.2, 1.9 - (i + 0.5) * 0.42], rot: [0, -a, 0], cast: false,
    }));
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture('#ffd27a'), transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(6, 8, 1);
  glow.position.set(0, 5.5, 0.2);
  g.add(glow);
  return { group: g, glow };
}

/* ============================================================
   Woven rice barn
   ============================================================ */
export function createRiceBarn() {
  const g = new THREE.Group();
  const wood = std('#5d3a22');
  const woven = std('#c99b57', { roughness: 0.95 });
  const wovenDark = std('#9a6f36', { roughness: 0.95 });
  const gold = std(GOLD, { metalness: 0.45, roughness: 0.35 });
  g.add(mesh(new THREE.CylinderGeometry(2.2, 2.35, 0.3, 10), std('#c8bca4'), { pos: [0, 0.15, 0], receive: true }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.75, 6), wood, { pos: [Math.sin(a) * 1.5, 0.6, Math.cos(a) * 1.5] }));
  }
  g.add(mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.2, 10), std('#8c5a33'), { pos: [0, 1.0, 0], receive: true }));
  g.add(mesh(new THREE.CylinderGeometry(1.62, 1.72, 2.05, 10), woven, { pos: [0, 2.1, 0] }));
  for (const y of [1.3, 1.85, 2.4, 2.95]) {
    g.add(mesh(new THREE.TorusGeometry(1.69, 0.06, 5, 14), wovenDark, { pos: [0, y, 0], rot: [HPI, 0, 0], cast: false }));
  }
  // woven diamond pattern strips
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    g.add(mesh(new THREE.BoxGeometry(0.09, 1.3, 0.05), wovenDark, {
      pos: [Math.sin(a) * 1.7, 2.1, Math.cos(a) * 1.7], rot: [0, a, i % 2 ? 0.55 : -0.55], cast: false,
    }));
  }
  // thatched conical roof
  g.add(mesh(new THREE.ConeGeometry(2.38, 2.1, 10), std('#d8a84e', { roughness: 0.96 }), { pos: [0, 4.08, 0] }));
  g.add(mesh(new THREE.ConeGeometry(2.05, 1.25, 10), std('#c5923f', { roughness: 0.96 }), { pos: [0, 4.75, 0] }));
  g.add(mesh(new THREE.TorusGeometry(2.25, 0.08, 5, 14), wovenDark, { pos: [0, 3.15, 0], rot: [HPI, 0, 0], cast: false }));
  g.add(mesh(new THREE.TorusGeometry(2.32, 0.06, 5, 14), std('#e7ba5d'), { pos: [0, 3.08, 0], rot: [HPI, 0, 0], cast: false }));
  g.add(mesh(new THREE.ConeGeometry(0.16, 1.0, 6), gold, { pos: [0, 5.75, 0] }));
  g.add(mesh(new THREE.OctahedronGeometry(0.17, 0), std(GOLD_BRIGHT), { pos: [0, 5.25, 0] }));
  // little door
  g.add(mesh(new THREE.BoxGeometry(0.9, 1.35, 0.12), std('#5c371f'), { pos: [0, 2.0, 1.66] }));
  g.add(mesh(new THREE.BoxGeometry(1.04, 0.1, 0.16), gold, { pos: [0, 2.72, 1.68], cast: false }));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, 1.45, 0.16), wood, { pos: [sx * 0.52, 2.0, 1.68] }));
  // grain baskets
  for (const [x, z, s] of [[-2.25, 1.1, 0.9], [2.2, 1.25, 0.75]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.42 * s, 0.32 * s, 0.52 * s, 8), std('#b18044'), { pos: [x, 0.42 * s, z] }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.38 * s, 0), std('#edd27b'), { pos: [x, 0.72 * s, z], scale: [1, 0.45, 1], cast: false }));
  }
  return { group: g };
}

/* ============================================================
   Village market stall
   ============================================================ */
export function createMarketStall() {
  const g = new THREE.Group();
  const wood = std('#7b4a2a', { roughness: 0.88 });
  const woodDark = std('#4c2a18', { roughness: 0.9 });
  const gold = goldMatShared();
  const postH = 2.95;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.15, postH, 0.15), woodDark, { pos: [sx * 1.72, postH / 2, sz * 0.5] }));
      g.add(mesh(new THREE.BoxGeometry(0.27, 0.16, 0.27), std('#d4c6ad'), { pos: [sx * 1.72, 0.08, sz * 0.5] }));
    }
  }
  // beams
  g.add(mesh(new THREE.BoxGeometry(3.7, 0.16, 0.16), wood, { pos: [0, postH - 0.15, 0.5] }));
  g.add(mesh(new THREE.BoxGeometry(3.7, 0.16, 0.16), wood, { pos: [0, postH - 0.15, -0.5] }));
  // counter
  g.add(mesh(new THREE.BoxGeometry(3.5, 0.9, 0.62), wood, { pos: [0, 0.5, 0.32] }));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.18, 1.0, 0.7), woodDark, { pos: [sx * 1.72, 0.5, 0.32] }));
  g.add(mesh(new THREE.BoxGeometry(3.6, 0.12, 0.9), std('#c89654', { roughness: 0.8 }), { pos: [0, 1.01, 0.22] }));
  g.add(mesh(new THREE.BoxGeometry(3.42, 0.1, 0.05), gold, { pos: [0, 0.78, 0.64], cast: false }));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(0.06, 0.62, 0.05), std('#5f351e'), { pos: [-1.25 + i * 0.625, 0.5, 0.645], cast: false }));
  // striped awning sloping down toward customers (local +Z)
  const stripeCols = ['#c3462c', '#f3e1bd', '#c3462c', '#f3e1bd', '#2a7f83', '#f3e1bd'];
  const awning = new THREE.Group();
  awning.position.set(0, postH + 0.16, 0.0);
  awning.rotation.x = 0.34;
  const stripeW = 3.95 / stripeCols.length;
  stripeCols.forEach((c, i) => {
    awning.add(mesh(new THREE.BoxGeometry(stripeW + 0.01, 0.085, 2.1), std(c, { roughness: 0.9, side: THREE.DoubleSide }), {
      pos: [-1.975 + stripeW * (i + 0.5), 0.02 * (i % 2), 0.05],
    }));
  });
  // scalloped valance at the front edge
  stripeCols.forEach((c, i) => {
    const x = -1.975 + stripeW * (i + 0.5);
    awning.add(mesh(new THREE.ConeGeometry(0.27, 0.42, 4), std(c, { roughness: 0.9, side: THREE.DoubleSide }), {
      pos: [x, -0.2, 1.12], rot: [Math.PI, Math.PI / 4, 0], cast: false,
    }));
  });
  g.add(awning);
  // sign board
  const signTex = makeSignTexture('ตลาด', 'FRESH GOODS & SEEDS', { bgTop: '#1f4f4b', bgBottom: '#123330', gold: '#ffd57c' });
  const signGroup = new THREE.Group();
  signGroup.position.set(0, postH + 0.86, 0.56);
  signGroup.rotation.x = -0.1;
  signGroup.add(mesh(new THREE.BoxGeometry(2.25, 0.82, 0.1), woodDark, {}));
  const signFront = mesh(new THREE.PlaneGeometry(2.1, 0.7), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }), { pos: [0, 0, 0.056], cast: false });
  signGroup.add(signFront);
  g.add(signGroup);
  for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), woodDark, { pos: [sx * 1.7, postH + 0.42, 0.52], cast: false }));

  // goods on the counter: baskets of produce and pottery
  const produce = [
    ['#f2b53c', '#ffd56a'], ['#e5542f', '#ff8a4a'], ['#5da34a', '#88c659'], ['#c34a8b', '#ef7fb6'],
  ];
  for (let b = 0; b < 4; b++) {
    const bx = -1.22 + b * 0.81;
    g.add(mesh(new THREE.CylinderGeometry(0.33, 0.26, 0.24, 8), std('#b98545', { roughness: 0.95 }), { pos: [bx, 1.19, 0.24] }));
    g.add(mesh(new THREE.TorusGeometry(0.33, 0.035, 5, 10), std('#8a5a2c'), { pos: [bx, 1.31, 0.24], rot: [HPI, 0, 0], cast: false }));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + b;
      g.add(mesh(new THREE.IcosahedronGeometry(0.115, 0), std(k % 2 ? produce[b][0] : produce[b][1]), {
        pos: [bx + Math.cos(a) * 0.15, 1.37 + (k % 2) * 0.03, 0.24 + Math.sin(a) * 0.15], scale: [1, 0.95, 1], cast: false,
      }));
    }
  }
  // hanging lanterns, garlands and bunches of herbs
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const lan = makeLantern('#ff8a3d', 0.75);
    lan.group.position.set(sx * 1.58, postH - 0.55, 0.64);
    g.add(mesh(new THREE.BoxGeometry(0.025, 0.42, 0.025), woodDark, { pos: [sx * 1.58, postH - 0.18, 0.64], cast: false }));
    g.add(lan.group);
    lanterns.push(lan);
  }
  for (let i = 0; i < 9; i++) {
    const x = -1.5 + i * 0.375;
    const y = postH - 0.28 - Math.sin((i / 8) * Math.PI) * 0.3;
    g.add(mesh(new THREE.IcosahedronGeometry(0.085, 0), std(i % 2 ? '#ffb23e' : '#ff8a3a'), { pos: [x, y, 0.68], cast: false }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.065, 0), std('#4f9a4d'), { pos: [x + 0.08, y + 0.05, 0.68], cast: false }));
  }
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      g.add(mesh(new THREE.ConeGeometry(0.07, 0.42, 4), std(k === 1 ? '#b24a2e' : '#5d9a4a'), { pos: [sx * 1.45 + k * 0.12, postH - 0.95, 0.74], rot: [Math.PI, 0, 0], cast: false }));
    }
  }
  // hanging cloth bolts
  for (let i = 0; i < 3; i++) {
    g.add(mesh(new THREE.BoxGeometry(0.32, 0.85, 0.06), std(['#2b8b8b', '#e6b142', '#b74866'][i]), { pos: [-0.75 + i * 0.45, 1.65, 0.64], cast: false }));
  }
  // baskets on the ground
  for (const [x, z, c] of [[-1.95, 0.25, '#f0b33c'], [1.95, 0.15, '#d14a35']]) {
    g.add(mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.4, 8), std('#b38247'), { pos: [x, 0.2, z] }));
    g.add(mesh(new THREE.IcosahedronGeometry(0.3, 0), std(c), { pos: [x, 0.4, z], scale: [1, 0.5, 1], cast: false }));
  }
  return { group: g, lanterns };
}

/* ============================================================
   Ornate northern gate — threshold of the Mystic Wood
   ============================================================ */
export function createForestGate() {
  const g = new THREE.Group();
  const wood = std('#4d2d1c', { roughness: 0.88 });
  const woodDark = std('#332014', { roughness: 0.92 });
  const trim = std('#1e5052', { roughness: 0.75 });
  const gold = goldMatShared();
  const goldBright = goldBrightShared();
  for (const sx of [-1, 1]) {
    const x = sx * 3.15;
    g.add(mesh(new THREE.BoxGeometry(0.8, 0.5, 0.8), std('#c4b69f'), { pos: [x, 0.25, 0] }));
    g.add(mesh(new THREE.BoxGeometry(0.52, 5.0, 0.52), wood, { pos: [x, 2.7, 0] }));
    for (const y of [1.2, 2.3, 3.4, 4.5]) g.add(mesh(new THREE.BoxGeometry(0.6, 0.14, 0.6), gold, { pos: [x, y, 0], cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.66, 0.25, 0.66), trim, { pos: [x, 5.08, 0] }));
  }
  // cross beam
  g.add(mesh(new THREE.BoxGeometry(7.9, 0.46, 0.62), trim, { pos: [0, 5.28, 0] }));
  g.add(mesh(new THREE.BoxGeometry(8.1, 0.09, 0.7), gold, { pos: [0, 5.54, 0], cast: false }));
  g.add(mesh(new THREE.BoxGeometry(8.05, 0.07, 0.68), gold, { pos: [0, 5.04, 0], cast: false }));
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.24, 0.5, 0.8), gold, { pos: [sx * 3.95, 5.28, 0] }));
    g.add(mesh(new THREE.OctahedronGeometry(0.2, 0), goldBright, { pos: [sx * 4.05, 5.75, 0] }));
  }
  // little roof over the gate
  const roof = createGableRoof({
    width: 7.9, span: 1.25, rise: 0.92, depth: 1.2, roofColor: '#b3472c', roofDark: '#86311f',
    wallColor: '#e7d5b5', trimColor: trim ? '#1e5052' : '#1e5052', overhangX: 0.42, finialH: 0.85, battens: 1, thickness: 0.14, gable: true,
  });
  roof.group.position.y = 5.72;
  g.add(roof.group);

  // hanging sign (both sides)
  const signTex = makeSignTexture('THE MYSTIC WOOD', ' spirits dwell beyond ', { bgTop: '#1c4b48', bgBottom: '#102f2d', gold: '#ffd57c' });
  const sign = new THREE.Group();
  sign.position.set(0, 4.27, 0);
  sign.add(mesh(new THREE.BoxGeometry(3.85, 1.22, 0.15), woodDark, {}));
  sign.add(mesh(new THREE.BoxGeometry(3.98, 0.09, 0.2), gold, { pos: [0, 0.62, 0], cast: false }));
  sign.add(mesh(new THREE.BoxGeometry(3.98, 0.09, 0.2), gold, { pos: [0, -0.62, 0], cast: false }));
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
  sign.add(mesh(new THREE.PlaneGeometry(3.64, 1.06), signMat, { pos: [0, 0, 0.081], cast: false }));
  const signBack = mesh(new THREE.PlaneGeometry(3.64, 1.06), signMat, { pos: [0, 0, -0.081], rot: [0, Math.PI, 0], cast: false });
  sign.add(signBack);
  g.add(sign);
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.5, 0.07), woodDark, { pos: [sx * 1.35, 5.15, 0], cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.5, 0.07), woodDark, { pos: [sx * 1.35, 5.15, -0.3], cast: false }));
    g.add(mesh(new THREE.BoxGeometry(0.07, 1.2, 0.07), woodDark, { pos: [sx * 2.7, 4.6, 0], rot: [0, 0, -sx * 0.38], cast: false }));
  }

  // lanterns and marigold swags
  const lanterns = [];
  for (const sx of [-1, 1]) {
    const lan = makeLantern(sx < 0 ? '#ff9a3d' : '#ff7f3f', 1.0);
    lan.group.position.set(sx * 2.65, 4.15, 0.48);
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.72, 0.03), woodDark, { pos: [sx * 2.65, 4.75, 0.48], cast: false }));
    g.add(lan.group);
    lanterns.push(lan);
    // swag of marigolds
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const x = sx * (1.95 + t * 0.95);
      const y = 4.78 - Math.sin(t * Math.PI) * 0.34;
      g.add(mesh(new THREE.IcosahedronGeometry(0.095, 0), std(i % 2 ? '#ffb23e' : '#ff8a3a'), { pos: [x, y, 0.48], cast: false }));
      if (i % 2 === 0) g.add(mesh(new THREE.IcosahedronGeometry(0.075, 0), std('#549b4d'), { pos: [x + 0.08, y + 0.07, 0.46], cast: false }));
    }
  }
  // carved naga-style guardians at the post tops
  for (const sx of [-1, 1]) {
    const finGeo = new THREE.ExtrudeGeometry(chofaShape(0.95), { depth: 0.12, bevelEnabled: false });
    finGeo.translate(0, 0, -0.06);
    g.add(mesh(finGeo, gold, { pos: [sx * 3.15, 5.45, 0], scale: [sx, 1, 1] }));
  }
  return { group: g, lanterns };
}
