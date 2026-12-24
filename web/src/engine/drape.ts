/** Lets sewn cloth fall on the mannequin and come to rest. */
import { sampleField, type Field } from './body';
import { inside, lengthOf, type Pattern, type Sewn } from './mesh';

export interface Cloth {
  /** Resistance to folding, 0 (silk) to 1 (leather). */ stiff: number;
  /** Give along the threads, 0 to 1. */ give: number;
  /** cm between cloth and skin */ thick: number;
  grip: number;
}
export interface Rig { n: number; i: Uint32Array; j: Uint32Array; rest: Float32Array; soft: Float32Array; bend: Uint8Array }

/** The threads and folds that hold the net together. */
export function rig(net: Sewn, pattern: Pattern, cloth: Cloth, h: number): Rig {
  const side = new Map<number, { o: number; t: number; c: number }>(), N = net.pos.length / 3;
  const I: number[] = [], J: number[] = [], R: number[] = [], S: number[] = [], B: number[] = [];
  const T = net.tri, U = net.uv;
  const len = (t: number, a: number, b: number) => {
    const p = pattern.panels[net.piece[t]!]!, xa = U[t * 6 + a * 2]!, ya = U[t * 6 + a * 2 + 1]!, xb = U[t * 6 + b * 2]!, yb = U[t * 6 + b * 2 + 1]!;
    const k = p.tight?.((xa + xb) / 2, (ya + yb) / 2);
    return k ? Math.hypot((xa - xb) * k[0], (ya - yb) * k[1]) : Math.hypot(xa - xb, ya - yb);
  };
  const stiffAt = (t: number) => { const p = pattern.panels[net.piece[t]!]!; return p.stiff ? p.stiff((U[t * 6]! + U[t * 6 + 2]! + U[t * 6 + 4]!) / 3, (U[t * 6 + 1]! + U[t * 6 + 3]! + U[t * 6 + 5]!) / 3) : 1; };
  for (let t = 0; t < T.length / 3; t++) for (let e = 0; e < 3; e++) {
    const f = (e + 1) % 3, o = (e + 2) % 3, a = T[t * 3 + e]!, b = T[t * 3 + f]!, key = Math.min(a, b) * N + Math.max(a, b), l = len(t, e, f);
    const was = side.get(key);
    if (!was) { side.set(key, { o, t, c: I.length }); I.push(a); J.push(b); R.push(l); S.push(cloth.give); B.push(0); continue; }
    // Two pieces may pull a seam to different lengths: it settles between them.
    R[was.c] = (R[was.c]! + l) / 2;
    const x = T[was.t * 3 + was.o]!, y = T[t * 3 + o]!;
    if (x === y) continue;
    // Lay both triangles flat about the shared side to find how far apart the tips would be.
    const we = (was.o + 1) % 3, wf = (was.o + 2) % 3, l0 = len(was.t, we, wf) || h, p1 = len(was.t, we, was.o), p2 = len(was.t, wf, was.o);
    const swap = T[was.t * 3 + we] === a, q1 = swap ? len(t, e, o) : len(t, f, o), q2 = swap ? len(t, f, o) : len(t, e, o);
    const ax = (p1 * p1 - p2 * p2 + l0 * l0) / (2 * l0), ay = Math.sqrt(Math.max(0, p1 * p1 - ax * ax)), bx = (q1 * q1 - q2 * q2 + l0 * l0) / (2 * l0), by = Math.sqrt(Math.max(0, q1 * q1 - bx * bx));
    I.push(x); J.push(y); R.push(Math.hypot(ax - bx, ay + by)); S.push(Math.min(1, cloth.stiff * Math.max(stiffAt(t), stiffAt(was.t)))); B.push(1);
  }
  // Long ties: cloth can fold but no stretch of it can grow, which small links alone settle far too slowly.
  net.flat.forEach((f, pi) => {
    const p = pattern.panels[pi]!, rim = p.edges.flatMap((e) => (e.rev ? [...e.pts].reverse() : e.pts)), cell = h * 2, map = new Map<number, number[]>(), key = (x: number, y: number) => Math.floor(x / cell + 512) * 1024 + Math.floor(y / cell + 512);
    f.pts.forEach(([x, y], q) => { const k = key(x, y), c = map.get(k); if (c) c.push(q); else map.set(k, [q]); });
    f.pts.forEach(([x, y], q) => {
      for (const reach of [4, 9]) for (const [ux, uy] of [[1, 0], [0, 1], [0.7, 0.7], [-0.7, 0.7]] as const) {
        if (reach === 9 && (q & 1)) continue;
        const X = x + ux * reach * h, Y = y + uy * reach * h; let best = h * 1.2, at = -1;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of map.get(key(X + i * cell, Y + j * cell)) ?? []) { const d = Math.hypot(f.pts[o]![0] - X, f.pts[o]![1] - Y); if (d < best) { best = d; at = o; } }
        if (at < 0) continue;
        const [bx, by] = f.pts[at]!, mid = [0.25, 0.5, 0.75].every((t) => inside(rim, x + (bx - x) * t, y + (by - y) * t));
        if (!mid || f.at[q] === f.at[at]) continue;
        I.push(f.at[q]!); J.push(f.at[at]!); R.push(Math.hypot(bx - x, by - y) * (1 + cloth.give * 0.12)); S.push(reach === 4 ? cloth.stiff : -1); B.push(2);
      }
    });
    // Edges are taped, as a sewn neckline or hem is.
    for (const e of p.edges) {
      const run = e.rev ? [...e.pts].reverse() : e.pts, n = f.edge.get(e.id)!, step = lengthOf(run) / (n.length - 1);
      for (const s of [2, 5, 11]) for (let q = 0; q + s < n.length; q++) { if (n[q] === n[q + s]) continue; I.push(n[q]!); J.push(n[q + s]!); R.push(step * s * 1.01); S.push(-1); B.push(2); }
    }
  });
  return { n: I.length, i: new Uint32Array(I), j: new Uint32Array(J), rest: new Float32Array(R), soft: new Float32Array(S), bend: new Uint8Array(B) };
}

export interface Fall { steps: number; dt: number; damp: number; gravity?: number; /** Keep layers of the same piece apart. */ apart?: boolean; /** Cloth already worn underneath, as points and directions. */ under?: Under }
export interface Under { pos: Float32Array; nor: Float32Array; gap: number; cell: number; map: Map<number, number[]> }
const K = (x: number, y: number, z: number) => (Math.floor(x) + 512) * 1048576 + (Math.floor(y) + 512) * 1024 + Math.floor(z) + 512;
export function under(pos: Float32Array, nor: Float32Array, gap: number, cell = 2): Under {
  const map = new Map<number, number[]>();
  for (let i = 0; i < pos.length; i += 3) { const k = K(pos[i]! / cell, pos[i + 1]! / cell, pos[i + 2]! / cell), c = map.get(k); if (c) c.push(i); else map.set(k, [i]); }
  return { pos, nor, gap, cell, map };
}

export function fall(net: Sewn, r: Rig, cloth: Cloth, body: Field | null, f: Fall, h: number, arms: Field | null = body) {
  const P = net.pos, n = P.length / 3, V = new Float32Array(P.length), old = new Float32Array(P.length), H = net.hold, home = Float32Array.from(P), g = new Float64Array(3);
  const { i: I, j: J, rest: R, soft: S, bend: B } = r, dt = f.dt, grav = (f.gravity ?? 981) * dt * dt;
  // How much of each error is put right in one step
  const k = new Float32Array(r.n);
  for (let c = 0; c < r.n; c++) k[c] = B[c] === 2 ? 0.7 : B[c] ? 0.03 + 0.42 * S[c]! ** 1.6 : 0.98 - 0.45 * S[c]!;
  // Held points hardly give way to the weight that hangs from them.
  const M = new Float32Array(n);
  for (let i = 0; i < n; i++) M[i] = Math.max(0.004, (1 - H[i]!) ** 2);
  const rare = Math.max(1, Math.round(6)), size = h * 0.72;
  let pairs: number[] = [];
  for (let s = 0; s < f.steps; s++) {
    for (let a = 0; a < P.length; a += 3) {
      old[a] = P[a]!; old[a + 1] = P[a + 1]!; old[a + 2] = P[a + 2]!;
      P[a]! += V[a]!; P[a + 1]! += V[a + 1]! - grav; P[a + 2]! += V[a + 2]!;
    }
    const back = s & 1;
    for (let q = 0; q < r.n; q++) {
      const c = back ? r.n - 1 - q : q, a = I[c]! * 3, b = J[c]! * 3, x = P[a]! - P[b]!, y = P[a + 1]! - P[b + 1]!, z = P[a + 2]! - P[b + 2]!, l = Math.sqrt(x * x + y * y + z * z), rest = R[c]!;
      if (l < 1e-6) continue;
      let w = k[c]!;
      // A longer stretch of cloth also resists bending, which keeps small ripples out.
      if (B[c] === 2 && l < rest) { if (S[c]! < 0) continue; w = (0.012 + 0.16 * S[c]!) * Math.min(1, 1.4 / h); }
      // Cloth hardly resists being pushed together: it folds.
      if (!B[c] && l < rest) w *= 0.45;
      const wa = M[I[c]!]!, wb = M[J[c]!]!, e = ((l - rest) / l) * w / (wa + wb), m = e * wa, q2 = e * wb;
      P[a]! -= x * m; P[a + 1]! -= y * m; P[a + 2]! -= z * m; P[b]! += x * q2; P[b + 1]! += y * q2; P[b + 2]! += z * q2;
    }
    if (f.apart) {
      if (s % rare === 0) pairs = close(P, n, size, h, r);
      for (let q = 0; q < pairs.length; q += 2) {
        const a = pairs[q]! * 3, b = pairs[q + 1]! * 3, x = P[a]! - P[b]!, y = P[a + 1]! - P[b + 1]!, z = P[a + 2]! - P[b + 2]!, l = Math.sqrt(x * x + y * y + z * z);
        if (l >= size || l < 1e-6) continue;
        const m = ((size - l) / l) * 0.25;
        P[a]! += x * m; P[a + 1]! += y * m; P[a + 2]! += z * m; P[b]! -= x * m; P[b + 1]! -= y * m; P[b + 2]! -= z * m;
      }
    }
    for (let i = 0; i < n; i++) {
      const a = i * 3;
      let hit = false;
      const skin = net.limb[i] ? arms : body;
      if (skin) {
        const d = sampleField(skin, P[a]!, P[a + 1]!, P[a + 2]!, g) - cloth.thick;
        if (d < 0) { P[a]! -= g[0]! * d; P[a + 1]! -= g[1]! * d; P[a + 2]! -= g[2]! * d; hit = true; }
      }
      if (f.under) {
        const u = f.under, x = P[a]!, y = P[a + 1]!, z = P[a + 2]!, cx = x / u.cell, cy = y / u.cell, cz = z / u.cell;
        let best = 9, bi = -1;
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let t = -1; t <= 1; t++) for (const o of u.map.get(K(cx + p, cy + q, cz + t)) ?? []) { const d = (u.pos[o]! - x) ** 2 + (u.pos[o + 1]! - y) ** 2 + (u.pos[o + 2]! - z) ** 2; if (d < best) { best = d; bi = o; } }
        if (bi >= 0) {
          const e = (x - u.pos[bi]!) * u.nor[bi]! + (y - u.pos[bi + 1]!) * u.nor[bi + 1]! + (z - u.pos[bi + 2]!) * u.nor[bi + 2]! - u.gap;
          if (e < 0) { const m = Math.min(1.2, -e); P[a]! += u.nor[bi]! * m; P[a + 1]! += u.nor[bi + 1]! * m; P[a + 2]! += u.nor[bi + 2]! * m; hit = true; }
        }
      }
      if (H[i]! > 0) { const w = H[i]!; P[a]! += (home[a]! - P[a]!) * w; P[a + 1]! += (home[a + 1]! - P[a + 1]!) * w; P[a + 2]! += (home[a + 2]! - P[a + 2]!) * w; }
      if (P[a + 1]! < 0.3) P[a + 1] = 0.3;
      let vx = P[a]! - old[a]!, vy = P[a + 1]! - old[a + 1]!, vz = P[a + 2]! - old[a + 2]!;
      if (hit) {
        // Skin and cloth grip each other
        const m = 1 - cloth.grip; P[a] = old[a]! + vx * m + 0; P[a + 1] = old[a + 1]! + vy * m; P[a + 2] = old[a + 2]! + vz * m;
        if (skin) { const d = sampleField(skin, P[a]!, P[a + 1]!, P[a + 2]!, g) - cloth.thick; if (d < 0) { P[a]! -= g[0]! * d; P[a + 1]! -= g[1]! * d; P[a + 2]! -= g[2]! * d; } }
        vx *= m; vy *= m; vz *= m;
      }
      const v = Math.hypot(vx, vy, vz), top = h * 0.4, q = (v > top ? top / v : 1) * f.damp;
      V[a] = vx * q; V[a + 1] = vy * q; V[a + 2] = vz * q;
    }
  }
}
/** Pairs of points that are near each other in the room but not on the cloth. */
function close(P: Float32Array, n: number, size: number, h: number, r: Rig): number[] {
  const cell = size * 1.4, map = new Map<number, number[]>(), out: number[] = [];
  const next = (r as Rig & { near?: Set<number>[] }).near ??= (() => { const s: Set<number>[] = Array.from({ length: n }, () => new Set()); for (let c = 0; c < r.n; c++) { s[r.i[c]!]!.add(r.j[c]!); s[r.j[c]!]!.add(r.i[c]!); } return s; })();
  void h;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3]! / cell, y = P[i * 3 + 1]! / cell, z = P[i * 3 + 2]! / cell;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const j of map.get(K(x + a, y + b, z + c)) ?? []) {
      const d = (P[i * 3]! - P[j * 3]!) ** 2 + (P[i * 3 + 1]! - P[j * 3 + 1]!) ** 2 + (P[i * 3 + 2]! - P[j * 3 + 2]!) ** 2;
      if (d < cell * cell && !next[i]!.has(j)) out.push(i, j);
    }
    const k = K(x, y, z), c = map.get(k); if (c) c.push(i); else map.set(k, [i]);
  }
  return out;
}

/** Takes out ripples no bigger than the grid, as pressing would, and keeps the size. */
export function iron(net: Sewn, times: number) {
  const P = net.pos, n = P.length / 3, sum = new Float32Array(P.length), many = new Uint16Array(n), rim = new Map<number, number>(), T = net.tri, edge = new Uint8Array(n);
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e]!, b = T[t + ((e + 1) % 3)]!, k = a < b ? a * n + b : b * n + a; rim.set(k, (rim.get(k) ?? 0) + 1); }
  const links: number[] = []; for (const [k, c] of rim) { const a = Math.floor(k / n), b = k % n; if (c === 1) { edge[a] = 1; edge[b] = 1; } links.push(a, b, c); }
  const N = new Float32Array(P.length);
  for (let r = 0; r < times * 2; r++) {
    // Only in and out, never sideways, or straight seams would start to wander.
    if (r % 4 === 0) N.set(facing(P, T));
    const k = r % 2 ? -0.53 : 0.5; sum.fill(0); many.fill(0);
    for (let l = 0; l < links.length; l += 3) { const a = links[l]!, b = links[l + 1]!, c = links[l + 2]!;
      // Points on a cut edge only follow that edge.
      if (!edge[a] || c === 1) { many[a]!++; for (let q = 0; q < 3; q++) sum[a * 3 + q]! += P[b * 3 + q]!; }
      if (!edge[b] || c === 1) { many[b]!++; for (let q = 0; q < 3; q++) sum[b * 3 + q]! += P[a * 3 + q]!; } }
    for (let i = 0; i < n; i++) if (many[i]) { const e = i * 3; let d = 0; for (let q = 0; q < 3; q++) d += (sum[e + q]! / many[i]! - P[e + q]!) * N[e + q]!; for (let q = 0; q < 3; q++) P[e + q]! += k * d * N[e + q]!; }
  }
}

/** Run a hand along the cut edges, so that a neckline or hem reads as one clean line. */
export function hemline(net: Sewn, times: number, seams = false) {
  const P = net.pos, n = P.length / 3, T = net.tri, rim = new Map<number, number>(), near = new Map<number, number[]>();
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e]!, b = T[t + ((e + 1) % 3)]!, k = a < b ? a * n + b : b * n + a; rim.set(k, (rim.get(k) ?? 0) + 1); }
  const side = new Map<number, number>(), join = new Set<number>(), split = new Set<number>();
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e]!, b = T[t + ((e + 1) % 3)]!, k = a < b ? a * n + b : b * n + a, was = side.get(k), now = net.piece[t / 3]!; if (was === undefined) side.set(k, now); else if (was !== now) { split.add(k); join.add(a); join.add(b); } }
  for (const [k, c] of rim) if (seams ? split.has(k) : c === 1) { const a = Math.floor(k / n), b = k % n; for (const [p, q] of [[a, b], [b, a]] as const) { const l = near.get(p); if (l) l.push(q); else near.set(p, [q]); } }
  const at = (i: number): [number, number, number] => [P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!];
  // A real corner, such as the bottom of a front opening, stays a corner: look a few points along to tell it from a wobble.
  const walk = (i: number, first: number, far: number) => { let was = i, now = first; for (let s = 1; s < far; s++) { const l = near.get(now)!; if (l.length !== 2) break; const next = l[0] === was ? l[1]! : l[0]!; was = now; now = next; } return at(now); };
  const free: number[] = [], start = new Float32Array(P);
  for (const [i, l] of near) if (l.length === 2) { const c = at(i), a = walk(i, l[0]!, 4), b = walk(i, l[1]!, 4), u = a.map((v, q) => v - c[q]!), v = b.map((w, q) => w - c[q]!), cos = (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / ((Math.hypot(...u) * Math.hypot(...v)) || 1); if (cos < -0.45 || (!seams && join.has(i) && cos < 0.3)) free.push(i); }
  const next = new Float32Array(free.length * 3);
  for (let r = 0; r < times * 2; r++) {
    const k = r % 2 ? -0.51 : 0.5;
    free.forEach((i, f) => { const [a, b] = near.get(i)!; for (let q = 0; q < 3; q++) next[f * 3 + q] = P[i * 3 + q]! + k * ((P[a! * 3 + q]! + P[b! * 3 + q]!) / 2 - P[i * 3 + q]!); });
    free.forEach((i, f) => { for (let q = 0; q < 3; q++) P[i * 3 + q] = next[f * 3 + q]!; });
  }
  // The cloth just inside follows, less and less over three rows.
  const move = new Float32Array(P.length), weight = new Float32Array(n).fill(-1); for (const i of near.keys()) { weight[i] = 1; for (let q = 0; q < 3; q++) move[i * 3 + q] = P[i * 3 + q]! - start[i * 3 + q]!; }
  for (const w of [0.7, 0.4, 0.15]) {
    const sum = new Map<number, number[]>();
    for (const k of rim.keys()) { const a = Math.floor(k / n), b = k % n; for (const [p, q] of [[a, b], [b, a]] as const) if (weight[p]! < 0 && weight[q]! >= 0) { const s = sum.get(p) ?? [0, 0, 0, 0], g = weight[q]! || 1; s[0]! += move[q * 3]! / g; s[1]! += move[q * 3 + 1]! / g; s[2]! += move[q * 3 + 2]! / g; s[3]!++; sum.set(p, s); } }
    for (const [i, s] of sum) { weight[i] = w; for (let q = 0; q < 3; q++) { move[i * 3 + q] = (s[q]! / s[3]!) * w; P[i * 3 + q]! += move[i * 3 + q]!; } }
  }
}

/** Cloth cannot turn a tighter corner than its weight allows: round off any sharper ridge. */
export function soften(net: Sewn, most: number, times: number) {
  const P = net.pos, n = P.length / 3, T = net.tri, rim = new Map<number, number>();
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e]!, b = T[t + ((e + 1) % 3)]!, k = a < b ? a * n + b : b * n + a; rim.set(k, (rim.get(k) ?? 0) + 1); }
  const edge = new Uint8Array(n), links: number[] = []; for (const [k, c] of rim) { const a = Math.floor(k / n), b = k % n; links.push(a, b); if (c === 1) edge[a] = edge[b] = 1; }
  const sum = new Float32Array(P.length), many = new Uint16Array(n); for (const i of links) many[i]!++;
  let N = facing(P, T);
  for (let r = 0; r < times; r++) {
    if (r && r % 12 === 0) N = facing(P, T);
    sum.fill(0);
    for (let l = 0; l < links.length; l += 2) { const a = links[l]! * 3, b = links[l + 1]! * 3; for (let q = 0; q < 3; q++) { sum[a + q]! += P[b + q]!; sum[b + q]! += P[a + q]!; } }
    for (let i = 0; i < n; i++) if (!edge[i] && many[i]) { const e = i * 3, m = many[i]!, d = (sum[e]! / m - P[e]!) * N[e]! + (sum[e + 1]! / m - P[e + 1]!) * N[e + 1]! + (sum[e + 2]! / m - P[e + 2]!) * N[e + 2]!, o = Math.abs(d) - most; if (o > 0) { const k = 0.6 * Math.sign(d) * o; P[e]! += N[e]! * k; P[e + 1]! += N[e + 1]! * k; P[e + 2]! += N[e + 2]! * k; } }
  }
}
/** Which way each point of the cloth looks. */
function facing(P: Float32Array, T: Uint32Array): Float32Array {
  const N = new Float32Array(P.length);
  for (let t = 0; t < T.length; t += 3) { const a = T[t]! * 3, b = T[t + 1]! * 3, c = T[t + 2]! * 3, ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!, vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { N[i]! += x; N[i + 1]! += y; N[i + 2]! += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i]!, N[i + 1]!, N[i + 2]!) || 1; N[i]! /= l; N[i + 1]! /= l; N[i + 2]! /= l; }
  return N;
}
/** Nothing of the figure may show through the cloth. */
export function clear(net: Sewn, trunk: Field, arms: Field, gap: number) {
  const P = net.pos, g = new Float64Array(3);
  for (let i = 0; i < P.length / 3; i++) { const a = i * 3, d = sampleField(net.limb[i] ? arms : trunk, P[a]!, P[a + 1]!, P[a + 2]!, g) - gap; if (d < 0) for (let q = 0; q < 3; q++) P[a + q]! -= g[q]! * d; }
}
/** Everything that happens once the cloth hangs still. */
export function press(net: Sewn, cloth: Cloth, trunk: Field, arms: Field) {
  hemline(net, 8, true); soften(net, 0.1, 60); hemline(net, 12); hemline(net, 14, true); iron(net, 6); clear(net, trunk, arms, Math.max(0.35, cloth.thick * 0.8));
}
