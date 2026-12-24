/** The mannequin that you see: a sculpted display figure with a face, hands and feet. It stays just inside the plainer shape in body.ts, which is the one the cloth falls against. */
import { bodyDistance, bodyMesh, SHAPES, type BodyShape, type Field, type Vec } from './body';

type Form = 'women' | 'men';
export interface Solid { pos: Float32Array; nor: Float32Array; tri: Uint32Array }
const { hypot, abs, min, max, sqrt } = Math;
const join = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const carve = (a: number, b: number, k: number) => -join(-a, b, k);
function cone(px: number, py: number, pz: number, a: Vec, b: Vec, r1: number, r2: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = px - a[0], qy = py - a[1], qz = pz - a[2];
  const t = max(0, min(1, (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz)));
  return sqrt((qx - bx * t) ** 2 + (qy - by * t) ** 2 + (qz - bz * t) ** 2) - (r1 + (r2 - r1) * t);
}
function egg(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const k0 = hypot(x / rx, y / ry, z / rz), k1 = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
/** A smooth run of values through rows sorted by their first number. */
function along(rows: number[][], y: number, c: number) {
  const n = rows.length;
  if (y <= rows[0]![0]!) return rows[0]![c]!;
  if (y >= rows[n - 1]![0]!) return rows[n - 1]![c]!;
  let i = 0; while (y > rows[i + 1]![0]!) i++;
  const p1 = rows[i]!, p2 = rows[i + 1]!, p0 = rows[max(0, i - 1)]!, p3 = rows[min(n - 1, i + 2)]!, h = p2[0]! - p1[0]!, t = (y - p1[0]!) / h;
  const m1 = ((p2[c]! - p0[c]!) / (p2[0]! - p0[0]!)) * h, m2 = ((p3[c]! - p1[c]!) / (p3[0]! - p1[0]!)) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[c]! + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[c]! + (t3 - t2) * m2;
}
/** Distance from a limb or trunk given as ovals: height, centre x, centre z, half width, half depth. */
function tube(rows: number[][], x: number, y: number, z: number, p = 2) {
  const lo = rows[0]![0]!, hi = rows[rows.length - 1]![0]!, q = max(lo, min(hi, y)), a = along(rows, q, 3), b = along(rows, q, 4), u = abs(x - along(rows, q, 1)) / a, v = abs(z - along(rows, q, 2)) / b;
  const k = p === 2 ? sqrt(u * u + v * v) : (u ** p + v ** p) ** (1 / p), g = k < 1e-4 ? 1 : hypot(u ** (p - 1) / a, v ** (p - 1) / b) * k ** (1 - p);
  const d = k < 1e-4 ? -min(a, b) : (k - 1) / g, cap = max(lo - y, y - hi);
  return min(max(d, cap), 0) + hypot(max(d, 0), max(cap, 0));
}

interface Build { /** From the ankle up: the two legs, which grow together at the hips and go on as the trunk */ rows: number[][]; arm: [number, number][]; face: number; hand: number }
const BUILDS: Record<Form, Build> = {
  women: {
    rows: [[6, 10.2, -2.6, 3, 3.9], [10, 10.3, -2.4, 2.75, 3.5], [16, 10.2, -2.4, 3, 3.8], [24, 10, -2.7, 4.1, 4.9], [33, 9.8, -2.9, 5.1, 5.7], [40, 9.6, -2, 4.8, 5.2], [46, 9.4, -0.6, 4.7, 5.1], [51, 9.3, -0.1, 5, 5.5], [60, 9.2, -0.1, 6, 6.4], [70, 9, -0.3, 7.2, 7.5], [77, 8.8, -0.9, 8.3, 9.2], [82, 7.7, -1.1, 9.9, 10.3], [87, 5.7, -1.2, 12, 10.9], [92, 3.4, -0.9, 13.2, 10.5], [97, 1.4, -0.3, 13.3, 9.4], [101, 0.4, 0, 12.9, 8.6], [104, 0, 0.1, 12.3, 8.2], [107, 0, 0.2, 11.9, 8], [113, 0, 0.3, 12.4, 8.3], [119, 0, 0.5, 13.4, 9.1], [125, 0, 0.5, 14.4, 9.6], [130, 0, 0.1, 15, 9.2], [135, 0, -0.7, 14.8, 7.8], [139, 0, -1.5, 11.8, 6.2], [142.5, 0, -1.9, 7.2, 5], [146, 0, -1.7, 4, 3.8], [150, 0, -1.1, 1.5, 1.5]],
    arm: [[0, 3.5], [0.12, 4.05], [0.26, 3.9], [0.42, 3.45], [0.54, 3.2], [0.64, 3.3], [0.76, 2.95], [0.9, 2.35], [1, 2.15]],
    face: 1, hand: 1,
  },
  men: {
    rows: [[6, 11.2, -2.6, 3.5, 4.5], [10, 11.3, -2.4, 3.2, 4], [17, 11.2, -2.4, 3.5, 4.3], [26, 10.9, -2.7, 4.6, 5.5], [36, 10.5, -3, 5.6, 6.3], [43, 10.2, -2, 5.3, 5.8], [49, 10, -0.5, 5.3, 5.8], [55, 9.9, 0.1, 5.7, 6.3], [65, 9.6, -0.1, 6.6, 6.9], [76, 9.2, -0.3, 7.7, 7.9], [83, 8.9, -0.7, 8.7, 9.5], [88, 7.8, -0.8, 10, 10.4], [93, 5.7, -0.8, 12, 10.8], [98, 3.2, -0.5, 13.2, 10.6], [102, 1.4, -0.2, 14, 10.1], [106, 0.4, 0, 14.6, 9.9], [109, 0, 0.1, 14.9, 9.8], [114, 0, 0.1, 14.8, 9.8], [121, 0, 0.2, 15.7, 10.3], [128, 0, 0.4, 16.8, 11], [134, 0, 0.4, 17.6, 11.2], [140, 0, -0.3, 17.9, 10.2], [146, 0, -1.2, 16.4, 8], [150, 0, -1.8, 12, 6.6], [153, 0, -2, 8, 5.6], [156, 0, -1.9, 4.8, 4.4], [160, 0, -1.2, 1.5, 1.5]],
    arm: [[0, 4.5], [0.12, 5.2], [0.26, 5], [0.42, 4.5], [0.53, 4], [0.63, 4.15], [0.75, 3.75], [0.9, 2.9], [1, 2.65]],
    face: 1.06, hand: 1.13,
  },
};

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: Vec): Vec => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
type Bone = [Vec, Vec, number, number];
/** A relaxed hand, palm towards the thigh and thumb to the front. */
function hand(s: BodyShape, k: number): { palm: Bone[]; digits: Bone[][] } {
  const D = unit([s.wrist[0] - s.elbow[0] - 1.5, s.wrist[1] - s.elbow[1], s.wrist[2] - s.elbow[2]]), t0: Vec = [0.18, 0, 1], dd = t0[0] * D[0] + t0[1] * D[1] + t0[2] * D[2], T = unit(add(t0, D, -dd)), N = unit(cross(T, D));
  if (N[0] > 0) { N[0] *= -1; N[1] *= -1; N[2] *= -1; }
  const at = (d: number, t: number, n: number): Vec => add(add(add(s.wrist, D, d * k), T, t * k), N, n * k);
  const palm: Bone[] = [], digits: Bone[][] = [];
  // Knuckle: how far down, how far across, finger length, thickness, curl
  const row: [number, number, number, number, number][] = [[8.9, 2.55, 7.1, 0.84, 0.13], [9.2, 0.85, 7.9, 0.86, 0.17], [8.8, -0.85, 7.3, 0.82, 0.22], [8, -2.4, 5.8, 0.72, 0.28]];
  row.forEach(([d, t, len, r, curl], i) => {
    palm.push([at(0.4, t * 0.5, 0), at(d, t, -0.1), 1.35 * k, 1.02 * k]);
    let p = at(d, t, -0.1), bend = 0.1 + curl * 0.5; const fan = t * 0.018, out: Bone[] = [];
    [0.44, 0.31, 0.25].forEach((share, j) => {
      const q = add(add(add(p, D, Math.cos(bend) * len * share * k), N, Math.sin(bend) * len * share * k), T, fan * len * share * k);
      out.push([p, q, r * (1 - j * 0.07) * k, r * (0.93 - j * 0.09) * k]); p = q; bend += curl * (j ? 1.1 : 1.6);
    });
    digits[i] = out;
  });
  const a = at(1.6, 1.7, 0.5), b = at(4.7, 4, 1.3), c = at(7.4, 5, 1.7), e = at(9.6, 5.3, 1.9);
  palm.push([a, b, 1.5 * k, 1.15 * k]); digits.push([[b, c, 1.1 * k, 0.92 * k], [c, e, 0.9 * k, 0.72 * k]]);
  return { palm, digits };
}
const HANDS: Partial<Record<Form, ReturnType<typeof hand>>> = {};

/** A plain, featureless head, as on shop mannequins: the clothes are what should be looked at. */
function head(x: number, y: number, z: number, s: BodyShape, k: number) {
  const Y = (y - (s.height - 11.6)) / k, X = x / k, Z = (z - 1.6) / k;
  let d = egg(X, Y - 2.6, Z + 0.9, 7.3, 8.8, 9.1);
  d = join(d, egg(X, Y + 2.4, Z - 2.4, 5.7, 8.8, 6.3), 5);
  // The line of the jaw and chin, and the least hint of a nose
  d = join(d, egg(X, Y + 7.8, Z - 4.4, 3, 2.9, 3.4), 4);
  d = join(d, cone(X, Y, Z, [0, 3, 7.5], [0, -2.2, 8.2], 0.4, 0.5), 4);
  return d * k;
}

/** Distance from the figure that is shown. `part` leaves out what cannot be near. */
export function figureDistance(form: Form, x0: number, y: number, z: number): number {
  const s = SHAPES[form], b = BUILDS[form], x = abs(x0), sh = s.shoulder, n = s.neckY;
  if (y > n + 17) return head(x, y, z, s, b.face);
  const lean = along(b.rows, y, 1), p = 2 + 0.3 * max(0, min(1, (y - s.crotchY) / 18));
  let d = tube(b.rows, x, y, z, p);
  if (lean > 0.04 && y > 40) d = join(d, tube(b.rows, -x, y, z, p), lean * 0.45);
  if (y > 60) {
    if (form === 'women') d = join(d, egg(x - 7.2, y - s.bustY + 0.9, z - 6.6, 6, 6.2, 5.6), 5.5);
    else d = join(d, egg(x - 7.6, y - 133, z - 6.4, 7.6, 5.6, 4.6), 5);
    d = join(d, egg(x - 6.9, y - s.hipY + 2.5, z + 6.4, 6.6, 7.4, 5.2), 5);
    // The slope from the neck to the shoulder, and the neck
    d = join(d, cone(x, y, z, [3.5, n - 4.6, -2.6], [sh[0] - 1.2, sh[1] - 0.2, sh[2]], 3.4, s.armR[0] - 0.7), 4.5);
    const R = s.neckR - 0.35;
    d = join(d, cone(x, y, z, [0, n - 6, -2.2], [0, n + 9, 0.6], R + 0.2, R - 0.35), 4.5);
    if (y > n) d = join(d, head(x, y, z, s, b.face), 3);
  } else {
    // Kneecap
    const kn = b.rows[6]!; d = join(d, egg(x - kn[1]!, y - kn[0]! - 1, z - kn[2]! - kn[4]! + 1.7, 2.7, 3.4, 2.1), 2.8);
    if (y < 16) d = join(d, foot(x, y, z, b.rows[0]!, form === 'men' ? 1.1 : 1), 2.6);
  }
  // Arm
  const e = s.elbow, w = s.wrist, up = hypot(e[0] - sh[0], e[1] - sh[1], e[2] - sh[2]), lo = hypot(w[0] - e[0], w[1] - e[1], w[2] - e[2]), all = up + lo;
  if (y > w[1] - 30 && x > sh[0] - 12) {
    const seg = (a: Vec, c: Vec, from: number, len: number) => {
      const t = max(0, min(1, ((x - a[0]) * (c[0] - a[0]) + (y - a[1]) * (c[1] - a[1]) + (z - a[2]) * (c[2] - a[2])) / (len * len)));
      return hypot(x - a[0] - (c[0] - a[0]) * t, y - a[1] - (c[1] - a[1]) * t, z - a[2] - (c[2] - a[2]) * t) - along(b.arm, (from + len * t) / all, 1);
    };
    let a = join(seg(sh, e, 0, up), seg(e, w, up, lo), 0.5);
    if (y < w[1] + 6) {
      const h = (HANDS[form] ??= hand(s, b.hand)); let m = 1e9;
      for (const q of h.palm) m = join(m, cone(x, y, z, ...q), 1.6 * b.hand);
      for (const f of h.digits) { let q1 = 1e9; for (const q of f) q1 = join(q1, cone(x, y, z, ...q), 0.35); m = join(m, q1, 0.75); }
      a = join(a, m, 2.2);
    }
    d = join(d, a, 3);
  }
  // Never outside the shape that the cloth rests on
  if (y < n && y > 14) {
    const free = 4 * max(0, (y - n + 9) / 9) + 4 * max(0, (20 - y) / 6) + (x > sh[0] ? 4 * max(0, (w[1] + 8 - y) / 6) : 0);
    if (free < 4) d = carve(d, 0.05 + free - bodyDistance(s, form, x, y, z), 1.4);
  }
  return max(d, -y);
}
function foot(x: number, y: number, z: number, ankle: number[], k: number) {
  const X = (x - ankle[1]!) / k, Y = y / k, Z = (z - ankle[2]!) / k, q = X - max(0, Z) * 0.13;
  let d = egg(X, Y - 2.7, Z + 0.9, 2.8, 3, 3.2);
  d = join(d, cone(q, Y, Z, [0, 5.6, 0.6], [0.2, 2.5, 11.5], 2.6, 1.7), 3);
  d = join(d, egg(q - 0.2, Y - 1.7, Z - 11.6, 4.2, 1.75, 4.6), 2.6);
  // Toes
  const toes: [number, number, number, number][] = [[-2.6, 15.2, 1.35, 2.6], [-0.6, 15.4, 0.95, 2.3], [0.95, 14.9, 0.88, 2.1], [2.35, 14.1, 0.82, 1.9], [3.6, 13.1, 0.76, 1.7]];
  for (const [tx, tz, r, len] of toes) d = join(d, cone(q, Y, Z, [tx, 1.35, tz - len], [tx, r * 0.95, tz + 0.9], r * 0.98, r * 0.86), 0.55);
  return d * k;
}

type Box = [number, number, number, number, number, number];
function part(form: Form, box: Box, step: number): Solid {
  const nx = Math.ceil((box[3] - box[0]) / step) + 1, ny = Math.ceil((box[4] - box[1]) / step) + 1, nz = Math.ceil((box[5] - box[2]) / step) + 1, f: Field = { nx, ny, nz, ox: box[0], oy: box[1], oz: box[2], s: step, d: new Float32Array(nx * ny * nz) };
  // Coarse look first: far from the surface nothing needs working out exactly.
  const B = 4, far = Math.sqrt(3) * (B / 2) * step * 1.7;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const about = figureDistance(form, f.ox + (i + B / 2 - 0.5) * step, f.oy + (j + B / 2 - 0.5) * step, f.oz + (k + B / 2 - 0.5) * step), skip = abs(about) > far;
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) f.d[(c * ny + b) * nx + a] = skip ? about : figureDistance(form, f.ox + a * step, f.oy + b * step, f.oz + c * step);
  }
  return finish(form, bodyMesh(f));
}
/** Moves each point onto the true surface and gives it the true slope there. */
function finish(form: Form, m: Solid): Solid {
  const { pos: P, nor: N } = m, e = 0.06;
  for (let i = 0; i < P.length; i += 3) for (let turn = 0; turn < 2; turn++) {
    const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!, d = figureDistance(form, x, y, z);
    let a = figureDistance(form, x + e, y, z) - d, b = figureDistance(form, x, y + e, z) - d, c = figureDistance(form, x, y, z + e) - d; const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    N[i] = a; N[i + 1] = b; N[i + 2] = c;
    if (!turn) { const q = max(-0.5, min(0.5, d * (e / l))); P[i] = x - a * q; P[i + 1] = y - b * q; P[i + 2] = z - c * q; }
  }
  return m;
}
/** Ends a part exactly at a plane, so that two parts meet instead of lying over each other. `side` 1 keeps what is above it. */
function cut(form: Form, m: Solid, axis: 0 | 1, at: number, side: 1 | -1): Solid {
  const P = m.pos, N = m.nor, other = axis ? 0 : 1, e = 0.06, tri: number[] = [], over = (i: number) => (P[i * 3 + axis]! - at) * side <= 0;
  for (let t = 0; t < m.tri.length; t += 3) { const a = m.tri[t]!, b = m.tri[t + 1]!, c = m.tri[t + 2]!; if (!(over(a) && over(b) && over(c))) tri.push(a, b, c); }
  for (let i = 0; i < P.length; i += 3) {
    if (!over(i / 3)) continue; P[i + axis] = at;
    for (let turn = 0; turn < 3; turn++) {
      const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!, d = figureDistance(form, x, y, z), g = [figureDistance(form, x + e, y, z) - d, figureDistance(form, x, y + e, z) - d, figureDistance(form, x, y, z + e) - d], l = hypot(g[0]!, g[1]!, g[2]!) || 1, flat = (g[other]! ** 2 + g[2]! ** 2) / e || 1;
      for (let q = 0; q < 3; q++) N[i + q] = g[q]! / l;
      if (turn < 2) { const k = max(-0.6, min(0.6, (d * hypot(g[other]!, g[2]!)) / flat)) / (hypot(g[other]!, g[2]!) || 1); P[i + other] = P[i + other]! - g[other]! * k; P[i + 2] = P[i + 2]! - g[2]! * k; }
    }
    if (!axis) N[i] = 0;
  }
  return { pos: P, nor: N, tri: Uint32Array.from(tri) };
}
const flip = (m: Solid): Solid => { const pos = m.pos.slice(), nor = m.nor.slice(), tri = m.tri.slice(); for (let i = 0; i < pos.length; i += 3) { pos[i]! *= -1; nor[i]! *= -1; } for (let i = 0; i < tri.length; i += 3) { const a = tri[i + 1]!; tri[i + 1] = tri[i + 2]!; tri[i + 2] = a; } return { pos, nor, tri }; };
function merge(list: Solid[]): Solid {
  let p = 0, t = 0; for (const m of list) { p += m.pos.length; t += m.tri.length; }
  const pos = new Float32Array(p), nor = new Float32Array(p), tri = new Uint32Array(t); p = t = 0;
  for (const m of list) { pos.set(m.pos, p); nor.set(m.nor, p); for (let i = 0; i < m.tri.length; i++) tri[t + i] = m.tri[i]! + p / 3; p += m.pos.length; t += m.tri.length; }
  return { pos, nor, tri };
}
/** The whole figure: hands, feet and face in finer steps than the rest. One side is worked out, the other is its mirror image. */
export function figureMesh(form: Form): Solid {
  const s = SHAPES[form], w = s.wrist, n = s.neckY, wide = form === 'men' ? 27 : 23;
  const hips = w[1] - 2.05, neck = n + 1.3, shin = 13.65, mid = (m: Solid) => cut(form, m, 0, 0, 1);
  const half = [
    mid(cut(form, cut(form, part(form, [-2.6, 13, -16, wide, w[1] - 1.4, 17], 1.3), 1, shin - 0.6, 1), 1, hips + 0.6, -1)), mid(cut(form, cut(form, part(form, [-2.6, w[1] - 2.7, -16, w[0] + 8, n + 2, 17], 1.3), 1, hips - 0.6, 1), 1, neck + 0.6, -1)),
    mid(cut(form, part(form, [-1.24, n + 0.6, -13, 13, s.height + 4, 17], form === 'men' ? 0.62 : 0.58), 1, neck - 0.6, 1)),
    cut(form, part(form, [w[0] - 9.5, w[1] - 23, w[2] - 8, w[0] + 9, w[1] - 1.4, w[2] + 12], 0.46), 1, hips + 0.6, -1), cut(form, part(form, [2, -0.6, -10, 20, 14.3, 18], 0.66), 1, shin + 0.6, -1),
  ];
  const one = merge(half);
  return merge([one, flip(one)]);
}
