/** The small creases. A net of points a centimetre apart cannot fold any tighter than that, but it does show where the cloth is squeezed. That is where real cloth creases, across the squeeze. */

/** Squeeze and stretch at each corner of each triangle, three numbers a corner: across, slanted, along (pattern directions). */
export function squeeze(pos: Float32Array, tri: Uint32Array, uv: Float32Array, piece: Uint8Array): Float32Array {
  const n = tri.length, at = new Int32Array(n), seen = new Map<number, number>();
  for (let c = 0; c < n; c++) { const k = tri[c]! * 256 + piece[(c / 3) | 0]!; let i = seen.get(k); if (i === undefined) seen.set(k, (i = seen.size)); at[c] = i; }
  const m = seen.size; let E = new Float32Array(m * 3); const W = new Float32Array(m);
  for (let t = 0; t < n; t += 3) {
    const a = tri[t]! * 3, b = tri[t + 1]! * 3, c = tri[t + 2]! * 3, q = t * 2;
    const du1 = uv[q + 2]! - uv[q]!, dv1 = uv[q + 3]! - uv[q + 1]!, du2 = uv[q + 4]! - uv[q]!, dv2 = uv[q + 5]! - uv[q + 1]!, det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-5) continue;
    let A = 0, B = 0, C = 0;
    for (let i = 0; i < 3; i++) { const e1 = pos[b + i]! - pos[a + i]!, e2 = pos[c + i]! - pos[a + i]!, x = (e1 * dv2 - e2 * dv1) / det, y = (e2 * du1 - e1 * du2) / det; A += x * x; B += x * y; C += y * y; }
    const w = Math.abs(det), hold = (v: number) => Math.max(-0.35, Math.min(0.35, v));
    for (let i = 0; i < 3; i++) { const p = at[t + i]!; E[p * 3]! += hold((A - 1) / 2) * w; E[p * 3 + 1]! += hold(B / 2) * w; E[p * 3 + 2]! += hold((C - 1) / 2) * w; W[p]! += w; }
  }
  for (let p = 0; p < m; p++) { const w = 1 / (W[p]! || 1); E[p * 3]! *= w; E[p * 3 + 1]! *= w; E[p * 3 + 2]! *= w; }
  // Evened out over the neighbours, so that one odd triangle makes no crease
  for (let turn = 0; turn < 3; turn++) {
    const S = E.slice(), K = new Float32Array(m).fill(1);
    for (let t = 0; t < n; t += 3) for (let i = 0; i < 3; i++) { const p = at[t + i]!, q = at[t + ((i + 1) % 3)]!; for (let j = 0; j < 3; j++) { S[p * 3 + j]! += E[q * 3 + j]! * 0.5; S[q * 3 + j]! += E[p * 3 + j]! * 0.5; } K[p]! += 0.5; K[q]! += 0.5; }
    for (let p = 0; p < m; p++) for (let j = 0; j < 3; j++) S[p * 3 + j]! /= K[p]!;
    E = S;
  }
  const out = new Float32Array(n * 3);
  for (let c = 0; c < n; c++) for (let j = 0; j < 3; j++) out[c * 3 + j] = E[at[c]! * 3 + j]!;
  return out;
}

const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
/** Smooth bumps and their slopes. */
const N = new Float64Array(3);
function bumps(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10), ds = 30 * u * u * (u - 1) * (u - 1), dt = 30 * v * v * (v - 1) * (v - 1);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1), k = a - b - c + d;
  N[0] = a + (b - a) * s + (c - a) * t + k * s * t; N[1] = ds * (b - a + k * t); N[2] = dt * (c - a + k * s);
}
const WAYS = 8, DIR = Array.from({ length: WAYS }, (_, i) => [Math.cos((i * Math.PI) / WAYS), Math.sin((i * Math.PI) / WAYS)] as const);
/** Height (cm) and slopes of the creases at a point of the pattern; `wide` is how far apart they are for this cloth (cm). */
export const CREASE = new Float64Array(3);
export function crease(u: number, v: number, e0: number, e1: number, e2: number, wide: number, strong: number) {
  CREASE[0] = CREASE[1] = CREASE[2] = 0;
  const mid = (e0 + e2) / 2, r = Math.hypot((e0 - e2) / 2, e1), low = mid - r, tight = -low - 0.008;
  if (tight <= 0) return;
  // The way the cloth is squeezed, and the two nearest of the fixed ways
  const way = 0.5 * Math.atan2(2 * e1, e0 - e2) + Math.PI / 2, q = ((way / Math.PI) * WAYS % WAYS + WAYS) % WAYS, k0 = Math.floor(q) % WAYS, f = q - Math.floor(q);
  // Equal squeeze both ways has no clear direction, and makes softer dents.
  const sure = Math.min(1, r / 0.02), a = strong * 1.5 * Math.sqrt(Math.min(0.12, tight)) * (0.45 + 0.55 * sure);
  for (let n = 0; n < 2; n++) {
    const w = n ? f : 1 - f; if (w < 0.02) continue;
    const g = w * w * (3 - 2 * w), k = (k0 + n) % WAYS, d = DIR[k]!, x = (u * d[0] + v * d[1]) / wide, y = (-u * d[1] + v * d[0]) / (wide * 5.5);
    for (let o = 0; o < 2; o++) {
      const z = o ? 2.3 : 1, amp = (a * g * (o ? 0.42 : 1)) / 1.4;
      bumps(x * z + k * 31.7 + o * 9.1, y * z * (o ? 0.8 : 1) + k * 17.3);
      const across = N[1]! * amp, along = (N[2]! * amp * (o ? 0.8 : 1)) / 5.5;
      CREASE[0]! += (N[0]! * amp * wide) / z; CREASE[1]! += across * d[0] - along * d[1]; CREASE[2]! += across * d[1] + along * d[0];
    }
  }
}
