/** Turns flat pattern pieces into triangles and sews them together. */
import type { Vec } from './body';
export type P2 = [number, number];

/** One stretch of a pattern outline. Points run in the order the sewing goes; `rev` says the outline walks it backwards. */
export interface Edge { id: string; pts: P2[]; rev?: boolean }
export interface Panel {
  name: string;
  /** Shown pieces share a surface: left and right sleeves, for example, are separate panels with separate surfaces. */
  edges: Edge[];
  /** Where a point of the flat piece starts off in the room before the cloth falls. */
  place: (x: number, y: number) => Vec;
  /** Cloth is cut smaller here (1 = as cut), across and down: ribs, elastic, waistbands. */
  tight?: (x: number, y: number) => [number, number];
  /** Fold lines that points must follow. */
  lines?: P2[][];
  /** Held in place, 0 to 1. */
  hold?: (x: number, y: number) => number;
  /** Goes round an arm, so it must clear the arms as well as the trunk. */
  limb?: boolean;
  /** How much stiffer than the rest of the cloth. */
  stiff?: (x: number, y: number) => number;
}
export interface Seam { a: string; ea: string; b: string; eb: string }
export interface Pattern { panels: Panel[]; seams: Seam[] }

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lengthOf = (pts: P2[]) => { let l = 0; for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1]!, pts[i]!); return l; };
export function resample(pts: P2[], n: number): P2[] {
  const total = lengthOf(pts), out: P2[] = [pts[0]!];
  let i = 1, gone = 0;
  for (let k = 1; k < n; k++) {
    const want = (total * k) / n;
    while (i < pts.length - 1 && gone + dist(pts[i - 1]!, pts[i]!) < want) { gone += dist(pts[i - 1]!, pts[i]!); i++; }
    const a = pts[i - 1]!, b = pts[i]!, l = dist(a, b) || 1, t = Math.min(1, (want - gone) / l);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  out.push(pts.at(-1)!);
  return out;
}
export function inside(poly: P2[], x: number, y: number): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r;
  }
  return r;
}

/** Delaunay triangles through a set of points. */
export function delaunay(p: P2[]): number[] {
  const n = p.length;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const m = Math.max(x1 - x0, y1 - y0) * 20, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = new Float64Array(n + 3), Y = new Float64Array(n + 3);
  // A hair of movement keeps points that sit exactly in a row or a circle from confusing the search.
  for (let i = 0; i < n; i++) { X[i] = p[i]![0] + Math.sin(i * 12.9898) * 1e-5; Y[i] = p[i]![1] + Math.sin(i * 78.233) * 1e-5; }
  X[n] = cx - m; Y[n] = cy - m; X[n + 1] = cx + m; Y[n + 1] = cy - m; X[n + 2] = cx; Y[n + 2] = cy + m;
  const T: number[] = [n, n + 1, n + 2], N: number[] = [-1, -1, -1], dead: boolean[] = [false];
  const orient = (a: number, b: number, x: number, y: number) => (X[b]! - X[a]!) * (y - Y[a]!) - (Y[b]! - Y[a]!) * (x - X[a]!);
  const inCircle = (t: number, x: number, y: number) => {
    const a = T[t * 3]!, b = T[t * 3 + 1]!, c = T[t * 3 + 2]!;
    const ax = X[a]! - x, ay = Y[a]! - y, bx = X[b]! - x, by = Y[b]! - y, dx = X[c]! - x, dy = Y[c]! - y;
    return (ax * ax + ay * ay) * (bx * dy - dx * by) - (bx * bx + by * by) * (ax * dy - dx * ay) + (dx * dx + dy * dy) * (ax * by - bx * ay) > 0;
  };
  let last = 0;
  const mark = new Int32Array(n * 8 + 64);
  const cell = Math.max(1, Math.sqrt(((x1 - x0) * (y1 - y0)) / Math.max(1, n)) * 3);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => { const r = Math.floor((Y[a]! - y0) / cell), q = Math.floor((Y[b]! - y0) / cell); return r - q || (r & 1 ? X[b]! - X[a]! : X[a]! - X[b]!); });
  let stamp = 0;
  for (const i of order) {
    const x = X[i]!, y = Y[i]!;
    let t = last;
    for (let guard = 0; guard < 100000; guard++) {
      let go = -1;
      for (let e = 0; e < 3; e++) if (orient(T[t * 3 + e]!, T[t * 3 + ((e + 1) % 3)]!, x, y) < 0) { go = N[t * 3 + e]!; break; }
      if (go < 0) break;
      t = go;
    }
    stamp++;
    const bad = [t], rim: [number, number, number][] = [];
    mark[t] = stamp;
    for (let q = 0; q < bad.length; q++) {
      const b = bad[q]!;
      for (let e = 0; e < 3; e++) {
        const o = N[b * 3 + e]!;
        if (o >= 0 && mark[o] === stamp) continue;
        if (o >= 0 && inCircle(o, x, y)) { mark[o] = stamp; bad.push(o); } else rim.push([T[b * 3 + e]!, T[b * 3 + ((e + 1) % 3)]!, o]);
      }
    }
    for (const b of bad) dead[b] = true;
    const start = new Map<number, number>(), first = dead.length, made: number[] = [];
    for (const [a, b, o] of rim) {
      const id = bad.length ? bad.pop()! : dead.length;
      T[id * 3] = a; T[id * 3 + 1] = b; T[id * 3 + 2] = i; N[id * 3] = o; dead[id] = false; made.push(id);
      if (o >= 0) for (let e = 0; e < 3; e++) if (T[o * 3 + e] === b && T[o * 3 + ((e + 1) % 3)] === a) N[o * 3 + e] = id;
      start.set(a, id);
    }
    void first;
    for (const id of made) { const next = start.get(T[id * 3 + 1]!)!; N[id * 3 + 1] = next; N[next * 3 + 2] = id; }
    last = made[0]!;
  }
  const out: number[] = [];
  for (let t = 0; t < dead.length; t++) if (!dead[t] && T[t * 3]! < n && T[t * 3 + 1]! < n && T[t * 3 + 2]! < n) out.push(T[t * 3]!, T[t * 3 + 1]!, T[t * 3 + 2]!);
  return out;
}

export interface Sewn {
  /** Cloth points: position in the room. */
  pos: Float32Array;
  tri: Uint32Array;
  /** Flat position of each triangle corner. */
  uv: Float32Array;
  /** Panel of each triangle. */
  piece: Uint8Array;
  /** Per panel: its flat points and which cloth point each became. */
  flat: { pts: P2[]; at: number[]; tri: number[]; /** Cloth points along each edge, in outline order. */ edge: Map<string, number[]> }[];
  hold: Float32Array;
  limb: Uint8Array;
}

export function sew(pattern: Pattern, h: number): Sewn {
  const { panels, seams } = pattern;
  const key = (p: string, e: string) => `${p}/${e}`;
  // Edges that are sewn together get the same number of points, also through chains of seams.
  const count = new Map<string, number>();
  for (const p of panels) for (const e of p.edges) count.set(key(p.name, e.id), Math.max(1, Math.round(lengthOf(e.pts) / h)));
  for (let again = 0; again < 4; again++) for (const s of seams) {
    const a = key(s.a, s.ea), b = key(s.b, s.eb), m = Math.max(count.get(a)!, count.get(b)!);
    count.set(a, m); count.set(b, m);
  }
  const all: { panel: number; p: P2 }[] = [], parent: number[] = [];
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; } return i; };
  const edgeAt = new Map<string, number[]>(), flats: { pts: P2[]; ids: number[]; tri: number[] }[] = [];
  panels.forEach((panel, pi) => {
    const pts: P2[] = [], ids: number[] = [], rim: P2[] = [];
    const put = (p: P2) => { pts.push(p); ids.push(all.length); parent.push(all.length); all.push({ panel: pi, p }); return pts.length - 1; };
    let first = -1, prev = -1;
    panel.edges.forEach((e, ei) => {
      const run = resample(e.pts, count.get(key(panel.name, e.id))!);
      if (e.rev) run.reverse();
      const mine: number[] = [];
      run.forEach((p, i) => {
        if (i === 0 && prev >= 0) mine.push(prev);
        else if (i === run.length - 1 && ei === panel.edges.length - 1 && first >= 0) mine.push(first);
        else { mine.push(put(p)); rim.push(p); }
      });
      if (first < 0) first = mine[0]!;
      prev = mine.at(-1)!;
      const run2 = mine.map((i) => ids[i]!);
      edgeAt.set(key(panel.name, e.id), e.rev ? run2.reverse() : run2);
    });
    // Points inside, on a grid of even triangles, kept clear of the edge.
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of rim) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const near: P2[] = [...rim];
    const cell = new Map<number, P2[]>(), ck = (x: number, y: number) => Math.floor((x - x0) / h + 2) * 4096 + Math.floor((y - y0) / h + 2);
    const add = (p: P2) => { const k = ck(p[0], p[1]); const c = cell.get(k); if (c) c.push(p); else cell.set(k, [p]); };
    near.forEach(add);
    const clear = (x: number, y: number, d: number) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cell.get(ck(x + i * h, y + j * h)) ?? []) if (Math.hypot(q[0] - x, q[1] - y) < d) return false;
      return true;
    };
    for (const l of panel.lines ?? []) for (const p of resample(l, Math.max(1, Math.round(lengthOf(l) / h)))) if (inside(rim, p[0], p[1]) && clear(p[0], p[1], h * 0.45)) { put(p); add(p); }
    const dy = h * 0.866, mid = (x0 + x1) / 2;
    for (let r = 0, y = y0 + dy * 0.5; y < y1; y += dy, r++) for (let i = -Math.ceil((x1 - x0) / 2 / h) - 1; mid + i * h < x1 + h; i++) {
      const k = i * 7919 + r * 104729 + pi * 31;
      const x = mid + (i + (r & 1 ? 0.5 : 0)) * h + Math.sin(k * 1.17) * h * 0.13, yy = y + Math.cos(k * 2.31) * h * 0.13;
      if (inside(rim, x, yy) && clear(x, yy, h * 0.62)) put([x, yy]);
    }
    const tri = delaunay(pts), keep: number[] = [];
    for (let t = 0; t < tri.length; t += 3) {
      const a = pts[tri[t]!]!, b = pts[tri[t + 1]!]!, c = pts[tri[t + 2]!]!;
      if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-3 * h * h) continue;
      if (inside(rim, (a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) keep.push(tri[t]!, tri[t + 1]!, tri[t + 2]!);
    }
    flats.push({ pts, ids, tri: keep });
  });
  for (const s of seams) {
    const a = edgeAt.get(key(s.a, s.ea))!, b = edgeAt.get(key(s.b, s.eb))!;
    for (let i = 0; i < a.length; i++) { const p = find(a[i]!), q = find(b[i]!); if (p !== q) parent[q] = p; }
  }
  const idx = new Map<number, number>(), sum: number[] = [], hold: number[] = [], n: number[] = [], limb: number[] = [];
  const at = all.map(({ panel, p }, i) => {
    const r = find(i);
    let k = idx.get(r);
    if (k === undefined) { k = n.length; idx.set(r, k); n.push(0); sum.push(0, 0, 0); hold.push(0); limb.push(0); }
    const q = panels[panel]!.place(p[0], p[1]);
    sum[k * 3]! += q[0]; sum[k * 3 + 1]! += q[1]; sum[k * 3 + 2]! += q[2]; n[k]!++;
    hold[k] = Math.max(hold[k]!, panels[panel]!.hold?.(p[0], p[1]) ?? 0);
    if (panels[panel]!.limb) limb[k] = 1;
    return k;
  });
  const pos = new Float32Array(sum.length);
  for (let i = 0; i < pos.length; i++) pos[i] = sum[i]! / n[(i / 3) | 0]!;
  const tri: number[] = [], uv: number[] = [], piece: number[] = [];
  const flat = flats.map((f, pi) => {
    const to = f.ids.map((i) => at[i]!);
    for (let t = 0; t < f.tri.length; t += 3) {
      const a = f.tri[t]!, b = f.tri[t + 1]!, c = f.tri[t + 2]!;
      tri.push(to[a]!, to[b]!, to[c]!);
      uv.push(...f.pts[a]!, ...f.pts[b]!, ...f.pts[c]!);
      piece.push(pi);
    }
    const edge = new Map(panels[pi]!.edges.map((e) => { const l = edgeAt.get(key(panels[pi]!.name, e.id))!.map((i) => at[i]!); return [e.id, e.rev ? l.reverse() : l] as const; }));
    return { pts: f.pts, at: to, tri: f.tri, edge };
  });
  const T = new Uint32Array(tri), U = new Float32Array(uv);
  turn(pos, T, U, piece, panels.length);
  return { pos, tri: T, uv: U, piece: new Uint8Array(piece), flat, hold: new Float32Array(hold), limb: new Uint8Array(limb) };
}

/** Pieces are drawn flat, some mirror-wise. This makes them all face outward, starting from the first, which is a front. */
function turn(pos: Float32Array, T: Uint32Array, U: Float32Array, piece: number[], n: number) {
  const N = pos.length / 3, side = new Map<number, number>(), agree = new Map<number, number>(), flip = new Int8Array(n);
  let z = 0;
  for (let t = 0; t < T.length; t += 3) {
    const p = piece[t / 3]!, a = T[t]! * 3, b = T[t + 1]! * 3, c = T[t + 2]! * 3;
    if (p === 0) z += (pos[b]! - pos[a]!) * (pos[c + 1]! - pos[a + 1]!) - (pos[b + 1]! - pos[a + 1]!) * (pos[c]! - pos[a]!);
    for (let e = 0; e < 3; e++) {
      const i = T[t + e]!, j = T[t + ((e + 1) % 3)]!, back = side.get(j * N + i), same = side.get(i * N + j);
      for (const [q, v] of [[back, 1], [same, -1]] as const) if (q !== undefined && q !== p) { const k = Math.min(p, q) * 64 + Math.max(p, q); agree.set(k, (agree.get(k) ?? 0) + v); }
      side.set(i * N + j, p);
    }
  }
  flip[0] = z < 0 ? -1 : 1;
  for (let again = 0; again < n; again++) for (const [k, v] of agree) { const p = k >> 6, q = k & 63; if (flip[p] && !flip[q]) flip[q] = v > 0 ? flip[p]! : -flip[p]! as 1; else if (flip[q] && !flip[p]) flip[p] = v > 0 ? flip[q]! : -flip[q]! as 1; }
  for (let t = 0; t < T.length; t += 3) if (flip[piece[t / 3]!]! < 0) {
    const b = T[t + 1]!; T[t + 1] = T[t + 2]!; T[t + 2] = b;
    for (const o of [0, 1]) { const u = U[t * 2 + 2 + o]!; U[t * 2 + 2 + o] = U[t * 2 + 4 + o]!; U[t * 2 + 4 + o] = u; }
  }
}

/** Starts a finer net off from where a coarser one came to rest. */
export function carry(from: Sewn, to: Sewn) {
  const sum = new Float64Array(to.pos.length), n = new Float64Array(to.pos.length / 3);
  from.flat.forEach((c, pi) => {
    const f = to.flat[pi]!;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of c.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const g = 4, w = Math.ceil((x1 - x0) / g) + 1, H = Math.ceil((y1 - y0) / g) + 1, bins: number[][] = Array.from({ length: w * H }, () => []);
    for (let t = 0; t < c.tri.length; t += 3) {
      const q = [c.pts[c.tri[t]!]!, c.pts[c.tri[t + 1]!]!, c.pts[c.tri[t + 2]!]!];
      const i0 = Math.floor((Math.min(q[0]![0], q[1]![0], q[2]![0]) - x0) / g), i1 = Math.floor((Math.max(q[0]![0], q[1]![0], q[2]![0]) - x0) / g), j0 = Math.floor((Math.min(q[0]![1], q[1]![1], q[2]![1]) - y0) / g), j1 = Math.floor((Math.max(q[0]![1], q[1]![1], q[2]![1]) - y0) / g);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) bins[j * w + i]!.push(t);
    }
    f.pts.forEach(([x, y], i) => {
      const bi = Math.max(0, Math.min(w - 1, Math.floor((x - x0) / g))), bj = Math.max(0, Math.min(H - 1, Math.floor((y - y0) / g)));
      let best = -1e9, bt = -1, b1 = 0, b2 = 0;
      for (let r = 0; r < 3 && best < -0.6; r++) for (let j = Math.max(0, bj - r); j <= Math.min(H - 1, bj + r); j++) for (let k = Math.max(0, bi - r); k <= Math.min(w - 1, bi + r); k++) for (const t of bins[j * w + k]!) {
        const a = c.pts[c.tri[t]!]!, b = c.pts[c.tri[t + 1]!]!, d = c.pts[c.tri[t + 2]!]!;
        const det = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
        const u = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / det, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / det;
        const m = Math.min(u, v, 1 - u - v);
        if (m > best) { best = m; bt = t; b1 = u; b2 = v; }
      }
      if (bt < 0) return;
      const A = c.at[c.tri[bt]!]! * 3, B = c.at[c.tri[bt + 1]!]! * 3, D = c.at[c.tri[bt + 2]!]! * 3, b0 = 1 - b1 - b2, o = f.at[i]!;
      for (let k = 0; k < 3; k++) sum[o * 3 + k]! += from.pos[A + k]! * b0 + from.pos[B + k]! * b1 + from.pos[D + k]! * b2;
      n[o]!++;
    });
  });
  for (let i = 0; i < n.length; i++) if (n[i]! > 0) for (let k = 0; k < 3; k++) to.pos[i * 3 + k] = sum[i * 3 + k]! / n[i]!;
}
