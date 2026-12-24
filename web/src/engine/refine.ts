/** Makes a finished mesh rounder for its picture: every triangle becomes four that follow the curve of the cloth. */
import type { Mesh } from './render';

export function refine(m: Mesh): Mesh {
  const P = m.pos, N = m.nor, T = m.tri, c = P.length / 3, nt = T.length / 3, mid = new Map<number, number>(), ends: number[] = [];
  const half = (a: number, b: number) => { const k = a < b ? a * c + b : b * c + a; let i = mid.get(k); if (i === undefined) { i = c + ends.length / 2; mid.set(k, i); ends.push(a, b); } return i; };
  const tri = new Uint32Array(nt * 12);
  for (let t = 0, o = 0; t < T.length; t += 3) {
    const a = T[t]!, b = T[t + 1]!, e = T[t + 2]!, x = half(a, b), y = half(b, e), z = half(e, a);
    for (const q of [a, x, z, x, b, y, z, y, e, x, y, z]) tri[o++] = q;
  }
  const n = c + ends.length / 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), S = m.seen, nd = S ? S.length / c : 0, seen = S ? new Uint8Array(n * nd) : undefined;
  pos.set(P); nor.set(N); seen?.set(S!);
  for (let i = 0; i < ends.length; i += 2) {
    const a = ends[i]! * 3, b = ends[i + 1]! * 3, o = (c + i / 2) * 3;
    const dx = P[b]! - P[a]!, dy = P[b + 1]! - P[a + 1]!, dz = P[b + 2]! - P[a + 2]!, da = (dx * N[a]! + dy * N[a + 1]! + dz * N[a + 2]!) * 0.5, db = -(dx * N[b]! + dy * N[b + 1]! + dz * N[b + 2]!) * 0.5;
    // A sharp fold stays where it is; a gentle one bulges to a round line
    const turn = N[a]! * N[b]! + N[a + 1]! * N[b + 1]! + N[a + 2]! * N[b + 2]!, k = 0.36 * Math.max(0, Math.min(1, (turn + 0.1) * 1.6));
    let x = 0, y = 0, z = 0;
    for (let q = 0; q < 3; q++) pos[o + q] = (P[a + q]! + P[b + q]!) / 2 - k * (da * N[a + q]! + db * N[b + q]!);
    x = N[a]! + N[b]!; y = N[a + 1]! + N[b + 1]!; z = N[a + 2]! + N[b + 2]!; const l = Math.hypot(x, y, z) || 1; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l;
    if (seen) { const s = (c + i / 2) * nd, u = ends[i]! * nd, v = ends[i + 1]! * nd; for (let q = 0; q < nd; q++) seen[s + q] = (S![u + q]! + S![v + q]!) >> 1; }
  }
  // Numbers kept for each corner of each triangle
  const corners = (V: Float32Array | undefined, w: number) => {
    if (!V) return undefined; const out = new Float32Array(V.length * 4);
    for (let t = 0; t < nt; t++) for (let q = 0; q < w; q++) {
      const a = V[t * 3 * w + q]!, b = V[(t * 3 + 1) * w + q]!, e = V[(t * 3 + 2) * w + q]!, x = (a + b) / 2, y = (b + e) / 2, z = (e + a) / 2, l = [a, x, z, x, b, y, z, y, e, x, y, z];
      for (let i = 0; i < 12; i++) out[(t * 12 + i) * w + q] = l[i]!;
    }
    return out;
  };
  const piece = m.piece && new Uint8Array(nt * 4); if (piece) for (let t = 0; t < nt * 4; t++) piece[t] = m.piece![t >> 2]!;
  return { ...m, pos, nor, tri, seen, uv: corners(m.uv, 2), tight: corners(m.tight, 3), piece };
}

/** Evens out the light between neighbouring corners, so a shadow does not end in teeth. */
export function soften(m: Mesh, times: number) {
  const S = m.seen; if (!S) return;
  const c = m.pos.length / 3, nd = S.length / c, T = m.tri;
  for (let r = 0; r < times; r++) {
    const sum = new Uint16Array(S.length), n = new Uint16Array(c);
    const put = (a: number, b: number) => { if (n[a]! > 200) return; n[a]!++; for (let q = 0, x = a * nd, y = b * nd; q < nd; q++, x++, y++) sum[x] = sum[x]! + S[y]!; };
    for (let t = 0; t < T.length; t += 3) { const a = T[t]!, b = T[t + 1]!, e = T[t + 2]!; put(a, b); put(b, e); put(e, a); }
    for (let i = 0; i < c; i++) if (n[i]) for (let q = 0, x = i * nd; q < nd; q++, x++) S[x] = (S[x]! + sum[x]! / n[i]!) / 2;
  }
}

/** Evens out the light over the space around each corner, also where two separate parts of the figure meet. */
export function even(m: Mesh, size: number) {
  const S = m.seen; if (!S) return;
  const P = m.pos, c = P.length / 3, nd = S.length / c, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const q = i % 3; if (P[i]! < lo[q]!) lo[q] = P[i]!; if (P[i]! > hi[q]!) hi[q] = P[i]!; }
  const nx = Math.ceil((hi[0]! - lo[0]!) / size) + 2, ny = Math.ceil((hi[1]! - lo[1]!) / size) + 2, nz = Math.ceil((hi[2]! - lo[2]!) / size) + 2, cell = new Int32Array(nx * ny * nz).fill(-1);
  const at = new Int32Array(c * 8), part = new Float32Array(c * 8); let used = 0;
  for (let i = 0; i < c; i++) {
    const x = (P[i * 3]! - lo[0]!) / size, y = (P[i * 3 + 1]! - lo[1]!) / size, z = (P[i * 3 + 2]! - lo[2]!) / size, a = Math.floor(x), b = Math.floor(y), e = Math.floor(z), u = x - a, v = y - b, w = z - e;
    for (let q = 0; q < 8; q++) { const X = q & 1, Y = (q >> 1) & 1, Z = q >> 2, k = ((e + Z) * ny + b + Y) * nx + a + X; if (cell[k]! < 0) cell[k] = used++; at[i * 8 + q] = cell[k]!; part[i * 8 + q] = (X ? u : 1 - u) * (Y ? v : 1 - v) * (Z ? w : 1 - w); }
  }
  const sum = new Float32Array(used * nd), n = new Float32Array(used);
  for (let i = 0; i < c * 8; i++) { const w = part[i]!, o = at[i]! * nd, s = (i >> 3) * nd; n[at[i]!]! += w; for (let q = 0; q < nd; q++) sum[o + q]! += S[s + q]! * w; }
  for (let i = 0; i < used; i++) { const k = 1 / (n[i]! || 1); for (let q = i * nd; q < (i + 1) * nd; q++) sum[q]! *= k; }
  const now = new Float32Array(nd);
  for (let i = 0; i < c; i++) { now.fill(0); for (let e = i * 8; e < i * 8 + 8; e++) { const w = part[e]!, o = at[e]! * nd; for (let q = 0; q < nd; q++) now[q]! += sum[o + q]! * w; } for (let q = 0; q < nd; q++) S[i * nd + q] = now[q]!; }
}
