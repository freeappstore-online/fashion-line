/** A small photographic renderer. It needs no graphics card, so a piece looks the same in every browser, on every phone and in files. */

import { CREASE, crease } from './wrinkle';

/** The surface of one pattern piece: its colours and how far threads, folds and seams stand up (mm), at `t` dots per cm. */
export interface Maps { t: number; ox: number; oy: number; w: number; h: number; rgba: Uint8Array; lift: Float32Array; /** Extra slope of the threads from a scanned cloth, two numbers a dot. */ slope?: Int8Array }
export interface Finish {
  /** 0 matte to 1 glossy */ gloss: number; /** soft fuzz at the edges */ fuzz: number; /** light passing through */ thin: number;
  weave: 'plain' | 'jersey' | 'twill' | 'knit' | 'cord' | 'skin' | 'satin' | 'fleece' | 'rib' | 'none'; metal?: boolean;
}
export interface Mesh {
  pos: Float32Array; nor: Float32Array; tri: Uint32Array;
  /** Pattern position (cm) for each corner of each triangle: six numbers a triangle. */
  uv?: Float32Array;
  /** Which pattern piece each triangle belongs to. */
  piece?: Uint8Array;
  /** How the cloth is squeezed at each corner of each triangle; see wrinkle.ts. */
  tight?: Float32Array; /** How far apart its creases are (cm), and how strong. */ creases?: [number, number];
  maps?: (Maps | null)[]; finishes: Finish[]; colour: [number, number, number];
  /** Light reaching each corner from each lamp position, front and back. Filled in by `expose`. */
  seen?: Uint8Array;
  /** Drawn, but does not darken other things. */
  ghost?: boolean;
  /** Tiny hard parts such as buttons borrow the light of the nearest cloth. */
  flat?: boolean;
  /** Counts as this many cm further away, so rough cloth over it stays whole. */
  back?: number;
}
export interface Camera { yaw: number; pitch: number; cx: number; cy: number; cz: number; /** cm shown top to bottom */ tall: number }

const DIST = 420;
export function directions(n: number): Float32Array {
  const d = new Float32Array(n * 3), g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * g; d[i * 3] = Math.cos(a) * r; d[i * 3 + 1] = y; d[i * 3 + 2] = Math.sin(a) * r; }
  return d;
}

/** Works out, for every corner of the cloth, which parts of the room it can see. This is what makes folds go dark softly. */
export function expose(meshes: Mesh[], dirs: Float32Array, size = 288, floor = 0) {
  const n = dirs.length / 3;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) {
    const x = m.pos[i]!, y = m.pos[i + 1]!, z = m.pos[i + 2]!;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, R = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1;
  const depth = new Float32Array(size * size), k = size / (2 * R);
  for (const m of meshes) m.seen = new Uint8Array((m.pos.length / 3) * n);
  let most = 0; for (const m of meshes) most = Math.max(most, m.pos.length / 3);
  const sx = new Float32Array(most), sy = new Float32Array(most), sz = new Float32Array(most);
  for (let q = 0; q < n; q++) {
    const dx = dirs[q * 3]!, dy = dirs[q * 3 + 1]!, dz = dirs[q * 3 + 2]!;
    // Two directions across the view
    let ax = -dz, az = dx; const l = Math.hypot(ax, az);
    if (l < 1e-4) { ax = 1; az = 0; } else { ax /= l; az /= l; }
    const bx = -az * dy, by = az * dx - ax * dz, bz = ax * dy; // d x a, up to sign
    depth.fill(-1e9);
    for (const m of meshes) {
      if (m.ghost) continue;
      const P = m.pos, T = m.tri, c = P.length / 3;
      for (let i = 0; i < c; i++) {
        const x = P[i * 3]! - cx, y = P[i * 3 + 1]! - cy, z = P[i * 3 + 2]! - cz;
        sx[i] = (x * ax + z * az + R) * k; sy[i] = (x * bx + y * by + z * bz + R) * k; sz[i] = x * dx + y * dy + z * dz;
      }
      for (let t = 0; t < T.length; t += 3) {
        const a = T[t]!, b = T[t + 1]!, e = T[t + 2]!;
        const xa = sx[a]!, ya = sy[a]!, xb = sx[b]!, yb = sy[b]!, xc = sx[e]!, yc = sy[e]!;
        const area = (xb - xa) * (yc - ya) - (yb - ya) * (xc - xa);
        if (area > -1e-6 && area < 1e-6) continue;
        const inv = 1 / area, za = sz[a]!, zb = sz[b]!, zc = sz[e]!;
        const u0 = Math.max(0, Math.ceil(Math.min(xa, xb, xc) - 0.5)), u1 = Math.min(size - 1, Math.floor(Math.max(xa, xb, xc) - 0.5));
        const v0 = Math.max(0, Math.ceil(Math.min(ya, yb, yc) - 0.5)), v1 = Math.min(size - 1, Math.floor(Math.max(ya, yb, yc) - 0.5));
        for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
          const px = u + 0.5, py = v + 0.5;
          const w1 = ((px - xa) * (yc - ya) - (py - ya) * (xc - xa)) * inv, w2 = ((xb - xa) * (py - ya) - (yb - ya) * (px - xa)) * inv;
          if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
          const z = za + (zb - za) * w1 + (zc - za) * w2, at = v * size + u;
          if (z > depth[at]!) depth[at] = z;
        }
      }
    }
    for (const m of meshes) {
      const P = m.pos, N = m.nor, S = m.seen!, c = P.length / 3;
      for (let i = 0; i < c; i++) {
        const nx = N[i * 3]!, ny = N[i * 3 + 1]!, nz = N[i * 3 + 2]!, cos = nx * dx + ny * dy + nz * dz, side = cos > 0 ? 0.7 : -0.7;
        const x = P[i * 3]! + nx * side - cx, y = P[i * 3 + 1]! + ny * side - cy, z = P[i * 3 + 2]! + nz * side - cz;
        const u = (x * ax + z * az + R) * k - 0.5, v = (x * bx + y * by + z * bz + R) * k - 0.5, w = x * dx + y * dy + z * dz + 0.35 + 0.5 * (1 - Math.abs(cos));
        const iu = Math.max(0, Math.min(size - 2, u | 0)), iv = Math.max(0, Math.min(size - 2, v | 0)), fu = u - iu, fv = v - iv, p = iv * size + iu;
        let s = 0;
        if (w >= depth[p]!) s += (1 - fu) * (1 - fv);
        if (w >= depth[p + 1]!) s += fu * (1 - fv);
        if (w >= depth[p + size]!) s += (1 - fu) * fv;
        if (w >= depth[p + size + 1]!) s += fu * fv;
        S[i * n + q] = Math.max(0, Math.min(255, s * 255));
      }
    }
  }
  void floor;
}

/** The studio, as seen from the camera: a large soft lamp up on the left, a weaker one on the right, two strips behind. */
interface Lamp { d: [number, number, number]; tight: number; c: [number, number, number] }
const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const LAMPS: Lamp[] = [
  { d: unit(-0.8, 0.66, 0.5), tight: 11, c: [7.1, 6.9, 6.55] },
  { d: unit(0.95, 0.25, 0.5), tight: 5, c: [0.62, 0.66, 0.72] },
  { d: unit(0.85, 0.45, -0.6), tight: 14, c: [2.3, 2.35, 2.45] },
  { d: unit(-0.9, 0.2, -0.65), tight: 14, c: [1.3, 1.3, 1.35] },
  { d: unit(0, 1, 0.15), tight: 5, c: [0.9, 0.9, 0.92] },
];
function room(x: number, y: number, z: number, out: Float64Array) {
  const a = 0.29 + 0.13 * y;
  let r = a * 0.99, g = a, b = a * 1.03;
  for (const l of LAMPS) { const c = x * l.d[0] + y * l.d[1] + z * l.d[2], e = Math.exp((c - 1) * l.tight); r += l.c[0] * e; g += l.c[1] * e; b += l.c[2] * e; }
  out[0] = r; out[1] = g; out[2] = b;
}

export interface Shot { w: number; h: number; rgba: Uint8ClampedArray }
export interface RenderOptions { /** Smooth edges: every dot is looked at in 16 places. */ fine: boolean; /** 0..1 */ exposure?: number }

const toSrgb = new Uint8Array(4097);
for (let i = 0; i <= 4096; i++) { const v = i / 4096; toSrgb[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }
export const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
/** Keeps bright cloth from burning out, as film does. */
const film = (x: number) => (x <= 0 ? 0 : x < 0.6 ? x : 0.6 + 0.4 * (1 - Math.exp(-(x - 0.6) / 0.4)));

const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
}
/** Height of the threads at a point, and how dark the gaps are. u and v in cm. */
function thread(kind: Finish['weave'], u: number, v: number): number {
  switch (kind) {
    case 'plain': { const s = 14; const a = Math.sin(u * s * Math.PI), b = Math.sin(v * s * Math.PI); return 0.5 + 0.25 * (a * a - b * b) * (((Math.floor(u * s) + Math.floor(v * s)) & 1) ? 1 : -1) + 0.4 * (noise(u * 3, v * 26) + noise(u * 26, v * 3) - 1); }
    case 'twill': { const s = 11, q = (u + v) * s; const f = q - Math.floor(q); return Math.sin(f * Math.PI) * 0.8 + 0.5 * noise(u * 30, v * 5); }
    case 'jersey': { const s = 11, a = u * s, f = Math.abs(a - Math.floor(a) - 0.5) * 2; const w = (v * s * 1.3 + f * 0.6); return 0.35 + 0.4 * (1 - f * f) + 0.2 * Math.sin(w * Math.PI * 2) + 0.25 * (noise(u * 18, v * 18) - 0.5); }
    case 'knit': { const s = 2.6, a = u * s, f = Math.abs(a - Math.floor(a) - 0.5) * 2, w = v * s * 1.35 + f * 0.7, g = w - Math.floor(w); return (1 - Math.abs(f - 0.5) * 2) ** 0.7 * (0.55 + 0.45 * Math.sin(g * Math.PI)) + 0.2 * noise(u * 24, v * 24); }
    case 'rib': { const a = u * 1.9, f = a - Math.floor(a); return Math.sin(f * Math.PI) ** 0.8 + 0.12 * noise(u * 20, v * 20); }
    case 'cord': { const a = u * 3.1, f = a - Math.floor(a); return Math.sin(f * Math.PI) ** 0.6 + 0.12 * noise(u * 30, v * 12); }
    case 'fleece': return 0.6 * noise(u * 7, v * 7) + 0.5 * noise(u * 19, v * 19);
    case 'skin': { const n = Math.abs(noise(u * 5, v * 5) - 0.5) * 2; return 0.7 * n ** 0.5 + 0.3 * noise(u * 13, v * 13); }
    case 'satin': return 0.25 * noise(u * 2, v * 40);
    default: return 0.5;
  }
}
const DEPTH: Record<Finish['weave'], number> = { plain: 0.17, twill: 0.24, jersey: 0.18, knit: 1.1, rib: 0.9, cord: 0.9, fleece: 0.32, skin: 0.16, satin: 0.02, none: 0 };
const GRAIN: Record<Finish['weave'], number> = { plain: 0.085, twill: 0.07, jersey: 0.06, knit: 0.1, rib: 0.06, cord: 0.05, fleece: 0.09, skin: 0, satin: 0.02, none: 0 };
/** Threads in a cm, so that detail too small to see is left out instead of turning into noise. */
const COUNT: Record<Finish['weave'], number> = { plain: 14, twill: 11, jersey: 11, knit: 3, rib: 1.9, cord: 3.1, fleece: 9, skin: 7, satin: 20, none: 1 };

export function render(meshes: Mesh[], dirs: Float32Array, cam: Camera, w: number, h: number, opt: RenderOptions): Shot {
  const ss = opt.fine ? 4 : 1, W = w * ss, H = h * ss, nd = dirs.length / 3;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  // Camera axes in the room
  const Rx = cy, Rz = -sy, Fx = sy * cp, Fy = sp, Fz = cy * cp, Ux = -sy * sp, Uy = cp, Uz = -cy * sp;
  const scale = (H / cam.tall) * DIST;
  // Light from every direction, turned with the camera.
  const L = new Float32Array(nd * 3), tmp = new Float64Array(3), wt = 4 / nd;
  for (let i = 0; i < nd; i++) {
    const x = dirs[i * 3]!, y = dirs[i * 3 + 1]!, z = dirs[i * 3 + 2]!;
    room(x * Rx + z * Rz, y, x * sy + z * cy, tmp);
    L[i * 3] = tmp[0]! * wt; L[i * 3 + 1] = tmp[1]! * wt; L[i * 3 + 2] = tmp[2]! * wt;
  }
  // Open-air light by direction, fitted once so small bumps can be lit cheaply.
  const sh = new Float64Array(9);
  const basis = (x: number, y: number, z: number, o: Float64Array) => { o[0] = 0.282095; o[1] = 0.488603 * y; o[2] = 0.488603 * z; o[3] = 0.488603 * x; o[4] = 1.092548 * x * y; o[5] = 1.092548 * y * z; o[6] = 0.315392 * (3 * z * z - 1); o[7] = 1.092548 * x * z; o[8] = 0.546274 * (x * x - y * y); };
  const bs = new Float64Array(9), A = [3.1416, 2.0944, 2.0944, 2.0944, 0.7854, 0.7854, 0.7854, 0.7854, 0.7854];
  for (let i = 0; i < nd; i++) { basis(dirs[i * 3]!, dirs[i * 3 + 1]!, dirs[i * 3 + 2]!, bs); for (let q = 0; q < 9; q++) sh[q]! += bs[q]! * L[i * 3 + 1]!; }
  for (let q = 0; q < 9; q++) sh[q]! *= A[q]!;
  const openAir = (x: number, y: number, z: number) => Math.max(0.05, sh[0]! * 0.282095 + 0.488603 * (sh[1]! * y + sh[2]! * z + sh[3]! * x) + 1.092548 * (sh[4]! * x * y + sh[5]! * y * z + sh[7]! * x * z) + 0.315392 * sh[6]! * (3 * z * z - 1) + 0.546274 * sh[8]! * (x * x - y * y));

  // Worked out in strips, so that a large picture needs little memory.
  const strip = opt.fine ? 48 : h, SH = strip * ss, zb = new Float32Array(W * SH), id = new Int32Array(W * SH), b1 = new Float32Array(W * SH), b2 = new Float32Array(W * SH);
  const lit: Float32Array[] = [], base: number[] = [];
  let count = 0;
  const flatXY: [Float32Array, Float32Array, Float32Array][] = [], span: [number, number][] = [];
  meshes.forEach((m) => {
    const P = m.pos, N = m.nor, T = m.tri, S = m.seen!, c = P.length / 3;
    // Front and back light for each corner, and how open it is.
    const E = new Float32Array(c * 8);
    for (let i = 0; i < c; i++) {
      const nx = N[i * 3]!, ny = N[i * 3 + 1]!, nz = N[i * 3 + 2]!;
      let r = 0, g = 0, b = 0, r2 = 0, g2 = 0, b2_ = 0, o = 0, ot = 0, p = 0, pt = 0;
      for (let q = 0, a = i * nd, k = 0; q < nd; q++, a++, k += 3) {
        const cos = nx * dirs[k]! + ny * dirs[k + 1]! + nz * dirs[k + 2]!, v = S[a]! / 255;
        if (cos > 0) { const e = cos * v; r += e * L[k]!; g += e * L[k + 1]!; b += e * L[k + 2]!; o += e; ot += cos; } else { const e = -cos * v; r2 += e * L[k]!; g2 += e * L[k + 1]!; b2_ += e * L[k + 2]!; p += e; pt -= cos; }
      }
      const at = i * 8; E[at] = r; E[at + 1] = g; E[at + 2] = b; E[at + 3] = o / (ot || 1); E[at + 4] = r2; E[at + 5] = g2; E[at + 6] = b2_; E[at + 7] = p / (pt || 1);
    }
    lit.push(E); base.push(count);
    const X = new Float32Array(c), Y = new Float32Array(c), Z = new Float32Array(c);
    for (let i = 0; i < c; i++) {
      const x = P[i * 3]! - cam.cx, y = P[i * 3 + 1]! - cam.cy, z = P[i * 3 + 2]! - cam.cz;
      const d = DIST - (x * Fx + y * Fy + z * Fz), k = scale / d;
      X[i] = W / 2 + (x * Rx + z * Rz) * k; Y[i] = H / 2 - (x * Ux + y * Uy + z * Uz) * k; Z[i] = 1 / (d + (m.back ?? 0));
    }
    flatXY.push([X, Y, Z]);
    let hi = 1e9, lo = -1e9; for (let i = 0; i < c; i++) { if (Y[i]! < hi) hi = Y[i]!; if (Y[i]! > lo) lo = Y[i]!; } span.push([hi, lo]);
    count += T.length / 3;
  });

  const out = new Uint8ClampedArray(w * h * 4), px = new Float64Array(3), exposure = (opt.exposure ?? 1) * 0.5;
  const dot = (h / cam.tall) * (ss > 1 ? 1.4 : 1); // dots per cm on the picture
  const shade = (at: number) => {
    const n = id[at]!;
    let mi = 0; while (mi + 1 < base.length && base[mi + 1]! <= n) mi++;
    const m = meshes[mi]!, t = n - base[mi]!, T = m.tri, i0 = T[t * 3]!, i1 = T[t * 3 + 1]!, i2 = T[t * 3 + 2]!;
    const q1 = b1[at]!, q2 = b2[at]!, q0 = 1 - q1 - q2, P = m.pos, N = m.nor, E = lit[mi]!;
    let nx = N[i0 * 3]! * q0 + N[i1 * 3]! * q1 + N[i2 * 3]! * q2, ny = N[i0 * 3 + 1]! * q0 + N[i1 * 3 + 1]! * q1 + N[i2 * 3 + 1]! * q2, nz = N[i0 * 3 + 2]! * q0 + N[i1 * 3 + 2]! * q1 + N[i2 * 3 + 2]! * q2;
    const nl = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= nl; ny *= nl; nz *= nl;
    const x = P[i0 * 3]! * q0 + P[i1 * 3]! * q1 + P[i2 * 3]! * q2, y = P[i0 * 3 + 1]! * q0 + P[i1 * 3 + 1]! * q1 + P[i2 * 3 + 1]! * q2, z = P[i0 * 3 + 2]! * q0 + P[i1 * 3 + 2]! * q1 + P[i2 * 3 + 2]! * q2;
    let vx = cam.cx + Fx * DIST - x, vy = cam.cy + Fy * DIST - y, vz = cam.cz + Fz * DIST - z;
    const vl = 1 / Math.hypot(vx, vy, vz); vx *= vl; vy *= vl; vz *= vl;
    // Which face we look at comes from the triangle itself.
    const e1x = P[i1 * 3]! - P[i0 * 3]!, e1y = P[i1 * 3 + 1]! - P[i0 * 3 + 1]!, e1z = P[i1 * 3 + 2]! - P[i0 * 3 + 2]!, e2x = P[i2 * 3]! - P[i0 * 3]!, e2y = P[i2 * 3 + 1]! - P[i0 * 3 + 1]!, e2z = P[i2 * 3 + 2]! - P[i0 * 3 + 2]!;
    const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
    const front = gx * vx + gy * vy + gz * vz > 0, o = front ? 0 : 4;
    const i08 = i0 * 8 + o, i18 = i1 * 8 + o, i28 = i2 * 8 + o;
    let er = E[i08]! * q0 + E[i18]! * q1 + E[i28]! * q2, eg = E[i08 + 1]! * q0 + E[i18 + 1]! * q1 + E[i28 + 1]! * q2, eb = E[i08 + 2]! * q0 + E[i18 + 2]! * q1 + E[i28 + 2]! * q2;
    const open = E[i08 + 3]! * q0 + E[i18 + 3]! * q1 + E[i28 + 3]! * q2;
    const oo = 4 - o, thru = E[i0 * 8 + oo + 1]! * q0 + E[i1 * 8 + oo + 1]! * q1 + E[i2 * 8 + oo + 1]! * q2;
    if (!front) { nx = -nx; ny = -ny; nz = -nz; }
    const piece = m.piece ? m.piece[t]! : 0, fin = m.finishes[piece] ?? m.finishes[0]!, map = m.maps?.[piece];
    let ar = m.colour[0], ag = m.colour[1], ab = m.colour[2], cav = 1, bx = nx, by = ny, bz = nz;
    const facing = nx * vx + ny * vy + nz * vz, near0 = dot * Math.max(0.12, Math.min(1, facing * 1.25));
    if (m.uv) {
      const U = m.uv, k = t * 6, ua = U[k]!, va = U[k + 1]!, du1 = U[k + 2]! - ua, dv1 = U[k + 3]! - va, du2 = U[k + 4]! - ua, dv2 = U[k + 5]! - va;
      const u = ua + du1 * q1 + du2 * q2, v = va + dv1 * q1 + dv2 * q2;
      let hu = 0, hv = 0;
      if (map) {
        const fx = Math.max(1, Math.min(map.w - 2.01, (u - map.ox) * map.t - 0.5)), fy = Math.max(1, Math.min(map.h - 2.01, (v - map.oy) * map.t - 0.5)), ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, p = iy * map.w + ix, C = map.rgba, mw = map.w;
        const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b, p4 = p * 4, r4 = mw * 4;
        ar = LIN[C[p4]!]! * w00 + LIN[C[p4 + 4]!]! * w10 + LIN[C[p4 + r4]!]! * w01 + LIN[C[p4 + r4 + 4]!]! * w11;
        ag = LIN[C[p4 + 1]!]! * w00 + LIN[C[p4 + 5]!]! * w10 + LIN[C[p4 + r4 + 1]!]! * w01 + LIN[C[p4 + r4 + 5]!]! * w11;
        ab = LIN[C[p4 + 2]!]! * w00 + LIN[C[p4 + 6]!]! * w10 + LIN[C[p4 + r4 + 2]!]! * w01 + LIN[C[p4 + r4 + 6]!]! * w11;
        const D = map.lift, h00 = D[p]!, h10 = D[p + 1]!, h01 = D[p + mw]!, h11 = D[p + mw + 1]!;
        // mm of lift over cm of cloth
        hu = ((h10 - h00) * (1 - b) + (h11 - h01) * b) * map.t * 0.1; hv = ((h01 - h00) * (1 - a) + (h11 - h10) * a) * map.t * 0.1;
        if (map.slope) { const k = p * 2, near = Math.min(1, near0 / 6) / 127, Q = map.slope; hu += (Q[k]! * (1 - a) + Q[k + 2]! * a) * near; hv += (Q[k + 1]! * (1 - b) + Q[k + mw * 2 + 1]! * b) * near; }
        const steep = Math.hypot(hu, hv); if (steep > 1.2) { hu *= 1.2 / steep; hv *= 1.2 / steep; }
        cav = 1 - Math.min(0.5, Math.max(0, -(h00 + h11 + h10 + h01) * 0.25) * 0.5);
      }
      if (m.tight && near0 > 1.5) {
        const G = m.tight, j = t * 9, [wide, strong] = m.creases!;
        crease(u, v, G[j]! * q0 + G[j + 3]! * q1 + G[j + 6]! * q2, G[j + 1]! * q0 + G[j + 4]! * q1 + G[j + 7]! * q2, G[j + 2]! * q0 + G[j + 5]! * q1 + G[j + 8]! * q2, wide, strong);
        hu += CREASE[1]!; hv += CREASE[2]!; const deep = CREASE[0]! / wide; cav *= 1 + (deep < 0 ? 0.2 : 0.07) * Math.tanh(deep * 3.5);
      }
      const kind = fin.weave, see = Math.min(1, Math.max(0, (near0 / COUNT[kind] - 1.9) / 1.6));
      if (kind !== 'none') {
        const k0 = thread(kind, u, v);
        if (see > 0) { const e = 0.02, dp = DEPTH[kind] * see * 0.1; hu += ((thread(kind, u + e, v) - k0) / e) * dp; hv += ((thread(kind, u, v + e) - k0) / e) * dp; }
        cav *= 1 - (0.5 - Math.min(1, k0)) * 0.3 * see * (kind === 'satin' ? 0.3 : 1);
        // No thread is as thick as the next, which gives plain cloth its fine grain
        const rough = GRAIN[kind] * Math.min(1, dot / 9);
        if (rough > 0) cav *= 1 + rough * (noise(u * 5.3, v * 0.7) + noise(u * 0.8 + 31, v * 5.7) + 0.7 * noise(u * 11, v * 11) - 1.35);
      }
      if (hu !== 0 || hv !== 0) {
        const det = du1 * dv2 - du2 * dv1;
        if (Math.abs(det) > 1e-9) {
          const f = 1 / det, tx = (e1x * dv2 - e2x * dv1) * f, ty = (e1y * dv2 - e2y * dv1) * f, tz = (e1z * dv2 - e2z * dv1) * f, sx = (e2x * du1 - e1x * du2) * f, sy_ = (e2y * du1 - e1y * du2) * f, sz = (e2z * du1 - e1z * du2) * f;
          const flip = front ? 1 : -0.4;
          bx = nx - (tx * hu + sx * hv) * flip; by = ny - (ty * hu + sy_ * hv) * flip; bz = nz - (tz * hu + sz * hv) * flip;
          const bl = 1 / (Math.hypot(bx, by, bz) || 1); bx *= bl; by *= bl; bz *= bl;
        }
      }
    }
    if (!front && !m.flat) { ar *= 0.86; ag *= 0.86; ab *= 0.86; }
    const ratio = Math.max(0.3, Math.min(2.2, openAir(bx, by, bz) / openAir(nx, ny, nz)));
    // Light bounced from the cloth's own folds keeps shadows the colour of the cloth.
    const lum = (er + eg + eb) / 3, fill = (1 - open) * (0.3 + lum * 0.35) * (front ? 1 : 1.9), stray = (1 - open) * (front ? 0.05 : 0.34);
    er = er * ratio * cav + fill * ar * 1.1 + stray; eg = eg * ratio * cav + fill * ag * 1.1 + stray; eb = eb * ratio * cav + fill * ab * 1.1 + stray;
    const pass = fin.thin * thru;
    let r = ar * (er + pass * (0.4 + ar * 0.6)), g = ag * (eg + pass * (0.4 + ag * 0.6)), b = ab * (eb + pass * (0.4 + ab * 0.6));
    const nv = Math.max(0, bx * vx + by * vy + bz * vz);
    // Even black cloth throws back a little of the room on its inside
    if (!front && !m.flat) { const s = 0.014 + 0.03 * open; r += s; g += s; b += s; }
    if (fin.fuzz > 0) { const f = fin.fuzz * (1 - Math.max(0, facing * 0.75 + nv * 0.25)) ** 3 * lum * 0.55; r += f * (0.35 + ar * 0.65); g += f * (0.35 + ag * 0.65); b += f * (0.35 + ab * 0.65); }
    if (fin.gloss > 0) {
      // What the lamps look like in a surface this smooth
      const rx = 2 * nv * bx - vx, ry = 2 * nv * by - vy, rz = 2 * nv * bz - vz;
      const qx = rx * Rx + rz * Rz, qy = ry, qz = rx * sy + rz * cy, fres = (fin.metal ? 0.6 : 0.045) + (fin.metal ? 0.4 : 0.06 + fin.gloss * 0.7) * (1 - nv) ** 5, soft = 0.12 + fin.gloss * fin.gloss * 2.4;
      let sr = 0.35, sg = 0.35, sb = 0.36;
      for (const l of LAMPS) { const c = qx * l.d[0] + qy * l.d[1] + qz * l.d[2], e = Math.exp((c - 1) * l.tight * soft) * Math.min(3.2, 0.5 + soft); sr += l.c[0] * e; sg += l.c[1] * e; sb += l.c[2] * e; }
      const k = fres * fin.gloss * 3.2 * open * open;
      if (fin.metal) { r = r * 0.35 + sr * k * (0.2 + ar); g = g * 0.35 + sg * k * (0.2 + ag); b = b * 0.35 + sb * k * (0.2 + ab); } else { r += sr * k; g += sg * k; b += sb * k; }
    }
    px[0] = film(r * exposure); px[1] = film(g * exposure); px[2] = film(b * exposure);
  };
  const draw = (top: number, end: number) => {
    zb.fill(-1e9); id.fill(-1);
    meshes.forEach((m, mi) => {
    const T = m.tri, [X, Y, Z] = flatXY[mi]!, from = base[mi]!; if (span[mi]![1] < top || span[mi]![0] > end) return;
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t]!, b = T[t + 1]!, e = T[t + 2]!;
      const ya = Y[a]!, yb = Y[b]!, yc = Y[e]!; if ((ya < top && yb < top && yc < top) || (ya > end && yb > end && yc > end)) continue;
      const xa = X[a]!, xb = X[b]!, xc = X[e]!, area = (xb - xa) * (yc - ya) - (yb - ya) * (xc - xa);
      if (area > -1e-7 && area < 1e-7) continue;
      const u0 = Math.max(0, Math.ceil(Math.min(xa, xb, xc) - 0.5)), u1 = Math.min(W - 1, Math.floor(Math.max(xa, xb, xc) - 0.5));
      const v0 = Math.max(top, Math.ceil(Math.min(ya, yb, yc) - 0.5)), v1 = Math.min(end - 1, Math.floor(Math.max(ya, yb, yc) - 0.5));
      if (u0 > u1 || v0 > v1) continue;
      const inv = 1 / area, za = Z[a]!, zq = Z[b]!, zc = Z[e]!, n = from + t / 3;
      const s1 = (yc - ya) * inv, s2 = -(yb - ya) * inv;
      for (let v = v0; v <= v1; v++) {
        const py = v + 0.5; let w1 = ((u0 + 0.5 - xa) * (yc - ya) - (py - ya) * (xc - xa)) * inv, w2 = ((xb - xa) * (py - ya) - (yb - ya) * (u0 + 0.5 - xa)) * inv;
        for (let u = u0, at = (v - top) * W + u0; u <= u1; u++, at++, w1 += s1, w2 += s2) {
          if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
          const z = za + (zq - za) * w1 + (zc - za) * w2;
          if (z > zb[at]!) { zb[at] = z; id[at] = n; b1[at] = (w1 * zq) / z; b2[at] = (w2 * zc) / z; }
        }
      }
    }
    });
  };
  const spots = [0, 3, 6, 9, 12, 15, 1, 4, 11, 14], few = [5, 10, 3, 12];
  for (let first = 0; first < h; first += strip) {
    const last = Math.min(h, first + strip); draw(first * ss, last * ss);
    for (let v = first; v < last; v++) for (let u = 0; u < w; u++) {
      const o = (v * w + u) * 4, a = (v - first) * ss * W + u * ss;
      if (ss === 1) {
        if (id[a]! < 0) continue;
        shade(a);
        out[o] = toSrgb[(px[0]! * 4096) | 0]!; out[o + 1] = toSrgb[(px[1]! * 4096) | 0]!; out[o + 2] = toSrgb[(px[2]! * 4096) | 0]!; out[o + 3] = 255;
        continue;
      }
      // Where nothing changes within the dot, four looks are enough. At an edge it takes more.
      let hit = 0, near = -1e9, off = 1e9;
      for (let q = 0; q < 16; q++) { const p = a + (q >> 2) * W + (q & 3), z = zb[p]!; if (id[p]! < 0) continue; hit++; if (z > near) near = z; if (z < off) off = z; }
      if (!hit) continue;
      let r = 0, g = 0, b = 0, n = 0;
      const look = (q: number) => { const p = a + (q >> 2) * W + (q & 3); if (id[p]! < 0) return; shade(p); r += px[0]!; g += px[1]!; b += px[2]!; n++; };
      if (hit === 16 && 1 / off - 1 / near < 0.5 + 6 / dot * ss) for (const q of few) look(q);
      else { for (const q of spots) look(q); if (!n) for (let q = 0; q < 16; q++) look(q); }
      out[o] = toSrgb[((r / n) * 4096) | 0]!; out[o + 1] = toSrgb[((g / n) * 4096) | 0]!; out[o + 2] = toSrgb[((b / n) * 4096) | 0]!; out[o + 3] = (hit * 255) / 16;
    }
  }
  return { w, h, rgba: out };
}

export function normals(pos: Float32Array, tri: Uint32Array, out = new Float32Array(pos.length)): Float32Array {
  out.fill(0);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t]! * 3, b = tri[t + 1]! * 3, c = tri[t + 2]! * 3;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { out[i]! += x; out[i + 1]! += y; out[i + 2]! += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = 1 / (Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1); out[i]! *= l; out[i + 1]! *= l; out[i + 2]! *= l; }
  return out;
}
