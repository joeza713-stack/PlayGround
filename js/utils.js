import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const TAU = Math.PI * 2;
export const HPI = Math.PI / 2;

export function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function dampAngle(current, target, lambda, dt) {
  return current + angleDelta(current, target) * (1 - Math.exp(-lambda * dt));
}

export function fmt(n) {
  return Math.round(n).toLocaleString('en-US');
}

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------
   Materials & mesh helpers
   ------------------------------------------------------------ */
export function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0,
    flatShading: true,
    ...opts,
  });
}

export function mesh(geo, material, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  const p = opts.pos || [0, 0, 0];
  const r = opts.rot || [0, 0, 0];
  m.position.set(p[0], p[1], p[2]);
  m.rotation.set(r[0], r[1], r[2]);
  if (opts.scale) {
    if (Array.isArray(opts.scale)) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    else m.scale.setScalar(opts.scale);
  }
  m.castShadow = opts.cast !== false;
  m.receiveShadow = !!opts.receive;
  return m;
}

export function group(children = [], opts = {}) {
  const g = new THREE.Group();
  for (const c of children) if (c) g.add(c);
  if (opts.pos) g.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) g.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) g.scale.setScalar(opts.scale);
  return g;
}

export function blobShadow(radius = 0.7, opacity = 0.28) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 18),
    new THREE.MeshBasicMaterial({
      color: 0x1a1008,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.035;
  m.renderOrder = 1;
  return m;
}

export function collectMaterials(root) {
  const set = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) set.add(m);
  });
  return [...set];
}

/* ------------------------------------------------------------
   Procedural textures (no external image files required)
   ------------------------------------------------------------ */
export function makeGlowTexture(hex = '#ffffff', softness = 2.4) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(hex);
  const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(255,255,255,1)`);
  grad.addColorStop(0.18, `rgba(${r},${g},${b},0.95)`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},0.38)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeSoftDiscTexture(hex = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(hex);
  const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},0.85)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeSignTexture(title, subtitle = '', opts = {}) {
  const w = 768, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const bg = opts.bg || '#173c3a';
  const gold = opts.gold || '#f6cd77';
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, opts.bgTop || bg);
  grad.addColorStop(1, opts.bgBottom || bg);
  ctx.fillStyle = grad;
  roundRect(ctx, 6, 6, w - 12, h - 12, 26);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = gold;
  roundRect(ctx, 16, 16, w - 32, h - 32, 20);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(246,205,119,.55)';
  roundRect(ctx, 30, 30, w - 60, h - 60, 14);
  ctx.stroke();
  // little diamonds at both ends
  ctx.fillStyle = gold;
  for (const x of [56, w - 56]) {
    ctx.save();
    ctx.translate(x, h / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = gold;
  ctx.font = '700 74px Georgia, "FreeSerif", "Times New Roman", serif';
  ctx.fillText(title, w / 2, subtitle ? h / 2 - 24 : h / 2 + 3);
  if (subtitle) {
    ctx.font = '600 30px "Trebuchet MS", "DejaVu Sans", sans-serif';
    ctx.fillStyle = 'rgba(255,240,205,.86)';
    ctx.fillText(subtitle, w / 2, h / 2 + 54);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------
   Collision helpers
   ------------------------------------------------------------ */
export function addCircle(colliders, x, z, r, tag = '') {
  const c = { type: 'circle', x, z, r, tag };
  colliders.push(c);
  return c;
}

export function addBox(colliders, cx, cz, hx, hz, tag = '') {
  const c = { type: 'box', minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, tag };
  colliders.push(c);
  return c;
}

export function collidesAt(x, z, radius, colliders) {
  for (const c of colliders) {
    if (c.disabled) continue;
    if (c.type === 'box') {
      const nx = clamp(x, c.minX, c.maxX);
      const nz = clamp(z, c.minZ, c.maxZ);
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < radius * radius) return true;
    } else {
      const dx = x - c.x, dz = z - c.z, rr = radius + c.r;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
  }
  return false;
}

/** Push a point {x,z} out of every collider and keep it inside the world. */
export function resolveCollisions(p, radius, colliders, bounds = 67) {
  for (let iter = 0; iter < 2; iter++) {
    for (const c of colliders) {
      if (c.disabled) continue;
      if (c.type === 'box') {
        const nx = clamp(p.x, c.minX, c.maxX);
        const nz = clamp(p.z, c.minZ, c.maxZ);
        let dx = p.x - nx, dz = p.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            p.x = nx + (dx / d) * radius;
            p.z = nz + (dz / d) * radius;
          } else {
            const dl = p.x - c.minX, dr = c.maxX - p.x;
            const dt = p.z - c.minZ, db = c.maxZ - p.z;
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) p.x = c.minX - radius;
            else if (m === dr) p.x = c.maxX + radius;
            else if (m === dt) p.z = c.minZ - radius;
            else p.z = c.maxZ + radius;
          }
        }
      } else {
        const dx = p.x - c.x, dz = p.z - c.z;
        const rr = radius + c.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 0.0001;
          const push = (rr - d) / d;
          p.x += dx * push;
          p.z += dz * push;
        }
      }
    }
  }
  const br = Math.hypot(p.x, p.z);
  if (br > bounds) {
    p.x *= bounds / br;
    p.z *= bounds / br;
  }
  return p;
}

/** Find a non-colliding position around (x,z); nudges outward in a spiral. */
export function findFreeSpot(x, z, radius, colliders, bounds = 66) {
  if (!collidesAt(x, z, radius, colliders) && Math.hypot(x, z) < bounds) return { x, z };
  for (let ring = 1; ring <= 14; ring++) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + ring * 0.37;
      const nx = x + Math.cos(a) * ring * 0.55;
      const nz = z + Math.sin(a) * ring * 0.55;
      if (Math.hypot(nx, nz) < bounds && !collidesAt(nx, nz, radius, colliders)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

/* ------------------------------------------------------------
   Small geometry builders
   ------------------------------------------------------------ */
/**
 * Low-poly curved leaf / blade shape as a flat polygon in XY, base at origin,
 * pointing along +Y. Used for palm fronds, banana leaves, roof finials, etc.
 */
export function leafShape(length = 2.4, width = 0.55, curve = 0.15, points = 8) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const left = [], right = [];
  for (let i = 1; i <= points; i++) {
    const t = i / points;
    const w = Math.sin(Math.pow(t, 0.72) * Math.PI) * width * 0.5;
    const cx = Math.sin(t * Math.PI * 0.5) * curve;
    const y = t * length;
    left.push([cx - w, y]);
    right.push([cx + w, y]);
  }
  for (const [x, y] of left) shape.lineTo(x, y);
  for (let i = right.length - 1; i >= 0; i--) shape.lineTo(right[i][0], right[i][1]);
  shape.lineTo(0, 0);
  return shape;
}

/** A curved flame-like finial (chofa) silhouette, origin at bottom centre. */
export function chofaShape(height = 1.0) {
  const h = height;
  const s = new THREE.Shape();
  s.moveTo(-0.085 * h, 0);
  s.quadraticCurveTo(0.02 * h, 0.28 * h, 0.12 * h, 0.56 * h);
  s.quadraticCurveTo(0.3 * h, 0.86 * h, 0.66 * h, 1.05 * h);
  s.quadraticCurveTo(0.34 * h, 0.74 * h, 0.21 * h, 0.54 * h);
  s.quadraticCurveTo(0.16 * h, 0.26 * h, 0.09 * h, 0);
  s.closePath();
  return s;
}

/** Instanced mesh builder with per-instance transforms and colors. */
export function buildInstanced(scene, geometry, material, transforms, colors = null, opts = {}) {
  const count = transforms.length;
  if (!count) return null;
  const im = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const t = transforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    const s = t.s || 1;
    if (Array.isArray(s)) dummy.scale.set(s[0], s[1], s[2]);
    else dummy.scale.setScalar(s);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
    if (colors && colors[i]) im.setColorAt(i, colors[i]);
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = opts.cast !== false;
  im.receiveShadow = !!opts.receive;
  im.frustumCulled = opts.frustumCulled !== false;
  scene.add(im);
  return im;
}

/** Fan of triangles for a low-poly grass tuft, base at origin. */
export function tuftGeometry() {
  const positions = [];
  const blades = 4;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI + 0.3;
    const dx = Math.cos(a) * 0.16, dz = Math.sin(a) * 0.16;
    const lean = (i % 2 ? 0.18 : -0.16);
    const tipX = Math.cos(a + 1.57) * lean, tipZ = Math.sin(a + 1.57) * lean;
    const h = 0.62 + (i % 3) * 0.16;
    // front and back faces so the blade is visible from both sides
    positions.push(-dx, 0, -dz, dx, 0, dz, tipX, h, tipZ);
    positions.push(dx, 0, dz, -dx, 0, -dz, tipX, h, tipZ);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}
