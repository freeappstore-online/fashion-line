/** The mannequin: a smooth solid, kept as a grid of distances so cloth can be tested against it quickly. All lengths are cm, y is up, z is towards the front. */
export type Vec = [number, number, number];
export interface BodyShape {
  height: number;
  /** y, half width, half depth, centre z */
  rings: [number, number, number, number][];
  shoulder: Vec; elbow: Vec; wrist: Vec; armR: [number, number, number];
  hip: Vec; knee: Vec; ankle: Vec; legR: [number, number, number];
  neckY: number; hps: number; waistY: number; hipY: number; crotchY: number; bustY: number;
  bust: number; waist: number; hips: number; shoulderSpan: number; neckR: number;
}

const arm = (from: Vec, deg: number, upper: number, lower: number): [Vec, Vec] => {
  const a = (deg * Math.PI) / 180, b = ((deg - 5) * Math.PI) / 180;
  const e: Vec = [from[0] + Math.sin(a) * upper, from[1] - Math.cos(a) * upper, from[2] + 0.4];
  return [e, [e[0] + Math.sin(b) * lower, e[1] - Math.cos(b) * lower, e[2] + 3.4]];
};
const wa: Vec = [16.6, 137.6, -1.2], ma: Vec = [20.2, 145.2, -1.4];
const [we, ww] = arm(wa, 21, 28, 24), [me, mw] = arm(ma, 21, 31, 27);

export const SHAPES: Record<'women' | 'men', BodyShape> = {
  women: {
    height: 175,
    rings: [[74, 15.4, 9.6, -0.8], [80, 16.9, 10.8, -1], [87, 17.4, 11.4, -1.1], [95, 16, 10.1, -0.5], [101, 13.7, 8.8, 0], [107, 12.1, 8.2, 0.2], [113, 12.6, 8.6, 0.3], [119, 13.6, 9.6, 0.7], [125, 14.6, 11, 1.1], [130, 15.2, 10, 0.4], [135, 15.4, 8.2, -0.6], [140, 13.5, 6.4, -1.4], [145, 8, 5.2, -1.8]],
    shoulder: wa, elbow: we, wrist: ww, armR: [4.5, 3.8, 2.5],
    hip: [8.7, 82, -0.6], knee: [9.4, 47, 0], ankle: [10.4, 9, -1.6], legR: [8.6, 5.5, 3.5],
    neckY: 145, hps: 144.6, waistY: 107, hipY: 87, crotchY: 78, bustY: 125,
    bust: 88, waist: 68, hips: 95, shoulderSpan: 38, neckR: 5.5,
  },
  men: {
    height: 186,
    rings: [[80, 15.8, 10, -0.6], [86, 16.8, 11, -0.8], [92, 17, 11.4, -0.8], [100, 16.2, 10.6, -0.2], [108, 15.2, 10.2, 0.2], [114, 15.1, 10.2, 0.2], [121, 16, 10.8, 0.3], [128, 17.1, 11.7, 0.6], [134, 17.9, 12, 0.6], [140, 18.4, 10.6, -0.3], [146, 17.4, 8.2, -1.2], [151, 12.5, 6.4, -1.8], [155, 8.6, 6, -2]],
    shoulder: ma, elbow: me, wrist: mw, armR: [5.6, 4.6, 3],
    hip: [8.9, 88, -0.4], knee: [10, 50, 0], ankle: [11.4, 9.5, -1.6], legR: [9.2, 6, 3.9],
    neckY: 154, hps: 153.6, waistY: 111, hipY: 92, crotchY: 83, bustY: 134,
    bust: 100, waist: 82, hips: 98, shoulderSpan: 46, neckR: 6.5,
  },
};

const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** A capsule whose radius changes from one end to the other. */
function cone(px: number, py: number, pz: number, a: Vec, b: Vec, r1: number, r2: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = px - a[0], qy = py - a[1], qz = pz - a[2];
  const t = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz)));
  const dx = qx - bx * t, dy = qy - by * t, dz = qz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (r1 + (r2 - r1) * t);
}
function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const k0 = Math.hypot(x / rx, y / ry, z / rz), k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
function hermite(rings: BodyShape['rings'], y: number, c: 1 | 2 | 3) {
  const n = rings.length;
  if (y <= rings[0]![0]) return rings[0]![c];
  if (y >= rings[n - 1]![0]) return rings[n - 1]![c];
  let i = 0;
  while (y > rings[i + 1]![0]) i++;
  const p1 = rings[i]!, p2 = rings[i + 1]!, p0 = rings[Math.max(0, i - 1)]!, p3 = rings[Math.min(n - 1, i + 2)]!;
  const h = p2[0] - p1[0], t = (y - p1[0]) / h;
  const m1 = ((p2[c] - p0[c]) / (p2[0] - p0[0])) * h, m2 = ((p3[c] - p1[c]) / (p3[0] - p1[0])) * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[c] + (t3 - t2) * m2;
}
export const ringAt = (s: BodyShape, y: number) => ({ a: hermite(s.rings, y, 1), b: hermite(s.rings, y, 2), z: hermite(s.rings, y, 3) });

/** Distance from the mannequin's skin, negative inside. */
export function bodyDistance(s: BodyShape, form: 'women' | 'men', x0: number, y: number, z: number, arms = true): number {
  const x = Math.abs(x0), lo = s.rings[0]![0], hi = s.rings.at(-1)![0];
  const r = ringAt(s, Math.max(lo, Math.min(hi, y)));
  // A slightly squared oval, as a real rib cage is.
  const p = 2.35, u = x / r.a, v = Math.abs(z - r.z) / r.b;
  const k = (u ** p + v ** p) ** (1 / p);
  const g = k < 1e-4 ? 1 : Math.hypot((u ** (p - 1)) / r.a, (v ** (p - 1)) / r.b) * k ** (1 - p);
  let d = k < 1e-4 ? -Math.min(r.a, r.b) : (k - 1) / g;
  if (y < lo) d = Math.hypot(Math.max(d, 0), lo - y) + Math.min(d, 0) * 0.2;
  else if (y > hi) d = Math.hypot(Math.max(d, 0), y - hi) + Math.min(d, 0) * 0.2;
  if (form === 'women') d = smin(d, ellipsoid(x - 7.3, y - s.bustY + 0.6, z - 7.6, 6.2, 6.4, 5.3), 5);
  // Shoulders, neck and head
  const sh = s.shoulder;
  d = smin(d, cone(x, y, z, [4, s.neckY - 6.2, -1.8], [sh[0] - 0.5, sh[1] - 0.5, sh[2]], 4.6, s.armR[0] + 0.1), 4);
  d = smin(d, cone(x, y, z, [0, s.neckY - 6, -2], [0, s.neckY + 9, 0.6], s.neckR + 0.3, s.neckR), 3);
  const hy = s.height - 11.6;
  d = smin(d, ellipsoid(x, y - hy, z - 1.4, 7.5, 11.4, 9.4), 3.5);
  // Arms
  const a = Math.min(cone(x, y, z, sh, s.elbow, s.armR[0], s.armR[1]), cone(x, y, z, s.elbow, s.wrist, s.armR[1], s.armR[2]));
  const w = s.wrist, ux = w[0] - s.elbow[0], uy = w[1] - s.elbow[1], uz = w[2] - s.elbow[2], ul = Math.hypot(ux, uy, uz);
  const palm: Vec = [w[0] + (ux / ul) * 9, w[1] + (uy / ul) * 9, w[2] + (uz / ul) * 9 + 0.6], tips: Vec = [palm[0] - 0.6, palm[1] - 8, palm[2] + 1.6];
  const hand = smin(cone(x, y, z, w, palm, 2.4, 3), cone(x, y, z, palm, tips, 2.8, 1.4), 2);
  if (arms) d = smin(d, smin(a, hand + Math.abs(x - palm[0]) * 0.12, 2), 3.2);
  // Without its arms the mannequin keeps the top of each, as a tailor's dummy does.
  else { const q: Vec = [sh[0] + (s.elbow[0] - sh[0]) * 0.3, sh[1] + (s.elbow[1] - sh[1]) * 0.3, sh[2]]; d = smin(d, cone(x, y, z, sh, q, s.armR[0], s.armR[0] - 0.4), 3.2); }
  // Legs and feet
  const l = smin(cone(x, y, z, s.hip, s.knee, s.legR[0], s.legR[1]), cone(x, y, z, s.knee, s.ankle, s.legR[1] + 0.2, s.legR[2]), 3);
  const calf = ellipsoid(x - (s.knee[0] + 0.4), y - (s.knee[1] - 13), z + 2.6, 5, 13, 5.2);
  const foot = cone(x, y, z, [s.ankle[0], 4.6, -3], [s.ankle[0] + 2.4, 3, 14], 4.2, 3);
  return Math.max(smin(d, smin(smin(l, calf, 4), foot, 4), 4.5), -y);
}

export interface Field { nx: number; ny: number; nz: number; ox: number; oy: number; oz: number; s: number; d: Float32Array }
/** The distances on a grid. Only one side is worked out; the other is its mirror image. */
export function bodyField(form: 'women' | 'men', step = 1.25, arms = true): Field {
  const s = SHAPES[form], hx = Math.ceil(56 / step), nx = hx * 2 + 1, ny = Math.ceil((s.height + 12) / step) + 1, nz = Math.ceil(52 / step) + 1;
  const f: Field = { nx, ny, nz, ox: -hx * step, oy: -4, oz: -24, s: step, d: new Float32Array(nx * ny * nz) };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= hx; i++) {
    const v = bodyDistance(s, form, i * step, f.oy + j * step, f.oz + k * step, arms);
    f.d[(k * ny + j) * nx + hx + i] = v;
    f.d[(k * ny + j) * nx + hx - i] = v;
  }
  return f;
}
export function sampleField(f: Field, x: number, y: number, z: number, out: Float64Array): number {
  const gx = Math.max(0.001, Math.min(f.nx - 1.001, (x - f.ox) / f.s)), gy = Math.max(0.001, Math.min(f.ny - 1.001, (y - f.oy) / f.s)), gz = Math.max(0.001, Math.min(f.nz - 1.001, (z - f.oz) / f.s));
  const i = gx | 0, j = gy | 0, k = gz | 0, u = gx - i, v = gy - j, w = gz - k;
  const p = (k * f.ny + j) * f.nx + i, q = p + f.nx, r = p + f.nx * f.ny, t = r + f.nx, d = f.d;
  const a0 = d[p]!, a1 = d[p + 1]!, b0 = d[q]!, b1 = d[q + 1]!, c0 = d[r]!, c1 = d[r + 1]!, e0 = d[t]!, e1 = d[t + 1]!;
  const a = a0 + (a1 - a0) * u, b = b0 + (b1 - b0) * u, c = c0 + (c1 - c0) * u, e = e0 + (e1 - e0) * u;
  const m = a + (b - a) * v, n = c + (e - c) * v;
  out[0] = ((a1 - a0) * (1 - v) + (b1 - b0) * v) * (1 - w) + ((c1 - c0) * (1 - v) + (e1 - e0) * v) * w;
  out[1] = (b - a) * (1 - w) + (e - c) * w;
  out[2] = n - m;
  const l = Math.hypot(out[0]!, out[1]!, out[2]!) || 1;
  out[0]! /= l; out[1]! /= l; out[2]! /= l;
  return m + (n - m) * w;
}

/** The mannequin's surface as triangles (surface nets). */
export function bodyMesh(f: Field): { pos: Float32Array; nor: Float32Array; tri: Uint32Array } {
  const { nx, ny, nz, d } = f, at = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], tri: number[] = [];
  const I = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] as const;
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]] as const;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    const v = corner.map(([a, b, c]) => { const q = d[I(i + a, j + b, k + c)]!; if (q < 0) neg++; return q; });
    if (neg === 0 || neg === 8) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of edges) {
      const p = v[a]!, q = v[b]!;
      if (p < 0 === q < 0) continue;
      const t = p / (p - q), ca = corner[a], cb = corner[b];
      x += ca[0] + (cb[0] - ca[0]) * t; y += ca[1] + (cb[1] - ca[1]) * t; z += ca[2] + (cb[2] - ca[2]) * t; n++;
    }
    at[I(i, j, k)] = pos.length / 3;
    pos.push(f.ox + (i + x / n) * f.s, f.oy + (j + y / n) * f.s, f.oz + (k + z / n) * f.s);
  }
  const quad = (a: number, b: number, c: number, e: number, turn: boolean) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (turn) tri.push(a, c, b, a, e, c); else tri.push(a, b, c, a, c, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = d[I(i, j, k)]! < 0;
    if (here !== d[I(i + 1, j, k)]! < 0) quad(at[I(i, j - 1, k - 1)]!, at[I(i, j, k - 1)]!, at[I(i, j, k)]!, at[I(i, j - 1, k)]!, !here);
    if (here !== d[I(i, j + 1, k)]! < 0) quad(at[I(i - 1, j, k - 1)]!, at[I(i - 1, j, k)]!, at[I(i, j, k)]!, at[I(i, j, k - 1)]!, !here);
    if (here !== d[I(i, j, k + 1)]! < 0) quad(at[I(i - 1, j - 1, k)]!, at[I(i, j - 1, k)]!, at[I(i, j, k)]!, at[I(i - 1, j, k)]!, !here);
  }
  const P = new Float32Array(pos), N = new Float32Array(pos.length), g = new Float64Array(3);
  for (let i = 0; i < P.length; i += 3) { sampleField(f, P[i]!, P[i + 1]!, P[i + 2]!, g); N[i] = g[0]!; N[i + 1] = g[1]!; N[i + 2] = g[2]!; }
  return { pos: P, nor: N, tri: new Uint32Array(tri) };
}
