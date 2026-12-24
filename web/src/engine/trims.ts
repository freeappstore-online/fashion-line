/** Collars, hoods, buttons, zip pulls and belts: the parts laid on the hanging cloth. */
import { family } from '../lib/model';
import type { Part, Garment } from './garment';
import type { Sewn, P2 } from './mesh';
import { normals, type Mesh, type Maps } from './render';
import { sampleField, type Field } from './body';
import { Table, rgb, finishOf, lay, scan, type Paints, type Painted } from './surface';

type V = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); }, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Finds the nearest cloth surface to a point. */
class Skin {
  private map = new Map<number, number[]>();
  constructor(private pos: Float32Array, private nor: Float32Array, private cell = 2.5) { for (let i = 0; i < pos.length; i += 3) { const k = this.key(pos[i]!, pos[i + 1]!, pos[i + 2]!), c = this.map.get(k); if (c) c.push(i); else this.map.set(k, [i]); } }
  private key(x: number, y: number, z: number) { const c = this.cell; return (Math.floor(x / c) + 256) * 262144 + (Math.floor(y / c) + 256) * 512 + Math.floor(z / c) + 256; }
  /** The surface height under p (cm along the cloth's own outward direction) and that direction. */
  near(p: V, facing?: V): { d: number; n: V } | null {
    const c = this.cell; let sw = 0, d = 0, n: V = [0, 0, 0], best = 1e9; const hit: [number, number][] = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) for (const i of this.map.get(this.key(p[0] + a * c, p[1] + b * c, p[2] + e * c)) ?? []) {
      if (facing && this.nor[i]! * facing[0] + this.nor[i + 1]! * facing[1] + this.nor[i + 2]! * facing[2] < 0.1) continue;
      const q = (p[0] - this.pos[i]!) ** 2 + (p[1] - this.pos[i + 1]!) ** 2 + (p[2] - this.pos[i + 2]!) ** 2; if (q < best) best = q; hit.push([i, q]);
    }
    if (!hit.length) return null;
    for (const [i, q] of hit) { if (q > best + 2.2) continue; const w = Math.exp(-(q - best) / 0.5); sw += w; n = add(n, [this.nor[i]!, this.nor[i + 1]!, this.nor[i + 2]!], w); d += w * ((p[0] - this.pos[i]!) * this.nor[i]! + (p[1] - this.pos[i + 1]!) * this.nor[i + 1]! + (p[2] - this.pos[i + 2]!) * this.nor[i + 2]!); }
    return { d: d / sw, n: unit(n) };
  }
}

/** A sheet of points, `cols` across and `rows` down, with its flat size for the weave and stitches. */
function sheet(rows: V[][], flat: P2[][], maps: Maps | null, finish: Mesh['finishes'][number], both = false): Mesh {
  const c = rows[0]!.length, r = rows.length, pos = new Float32Array(r * c * 3), tri: number[] = [], uv: number[] = [];
  rows.forEach((row, j) => row.forEach((p, i) => pos.set(p, (j * c + i) * 3)));
  const put = (a: number, b: number, d: number) => { tri.push(a, b, d); for (const q of [a, b, d]) uv.push(...flat[Math.floor(q / c)]![q % c]!); };
  for (let j = 0; j < r - 1; j++) for (let i = 0; i < c - 1; i++) { const p = j * c + i; put(p, p + c, p + 1); put(p + 1, p + c, p + c + 1); }
  void both;
  const t = new Uint32Array(tri); return { pos, tri: t, nor: normals(pos, t), uv: new Float32Array(uv), piece: new Uint8Array(t.length / 3), maps: [maps], finishes: [finish], colour: [0.5, 0.5, 0.5] };
}

interface Rim { p: V[]; t: V[]; out: V[]; n: V[]; s: number[]; len: number }
/** The neck edge from the middle front, over one shoulder, round the back and home again. */
function neckRim(net: Sewn, g: Garment, skin: Skin, body: Field, count: number): Rim | null {
  const line: V[] = [], P = net.pos;
  const take = (name: string, id: string) => { const i = g.pattern.panels.findIndex((q) => q.name === name); if (i < 0) return []; const f = net.flat[i]!, e = f.edge.get(id); if (!e) return []; return e.map((c) => { const at = f.at.indexOf(c); return { x: at < 0 ? 0 : f.pts[at]![0], c }; }); };
  const down = (l: { x: number; c: number }[]) => (l.length && l[0]!.x < l.at(-1)!.x ? l.slice().reverse() : l);
  const whole = take('front', 'neck');
  let R: number[], L: number[];
  if (whole.length) { const d = down(whole).map((q) => q.c), mid = whole.length >> 1, dd = down(whole); let m = 0; dd.forEach((q, i) => { if (Math.abs(q.x) < Math.abs(dd[m]!.x)) m = i; }); void mid; R = d.slice(0, m + 1).reverse(); L = d.slice(m).reverse(); }
  else { const a = down(take('frontR', 'neckR').length ? take('frontR', 'neckR') : take('frontR', 'neck')), b = down(take('frontL', 'neckL').length ? take('frontL', 'neckL') : take('frontL', 'neck')); if (!a.length || !b.length) return null; R = a.map((q) => q.c).reverse(); L = b.map((q) => q.c).reverse(); }
  const back = down(take('back', 'neck')).map((q) => q.c), ids: number[] = [];
  for (const c of [...R, ...back, ...L]) if (ids.at(-1) !== c) ids.push(c);
  for (const c of ids) line.push([P[c * 3]!, P[c * 3 + 1]!, P[c * 3 + 2]!]);
  // Even steps, then smoothed so that a collar runs in one clean curve
  const run = [0]; for (let i = 1; i < line.length; i++) run.push(run[i - 1]! + Math.hypot(...add(line[i]!, line[i - 1]!, -1)));
  const len = run.at(-1)!; let p: V[] = [];
  for (let i = 0, k = 0; i < count; i++) { const s = (i / (count - 1)) * len; while (k < line.length - 2 && run[k + 1]! < s) k++; const q = (s - run[k]!) / (run[k + 1]! - run[k]! || 1); p.push([0, 1, 2].map((a) => lerp(line[k]![a]!, line[k + 1]![a]!, q)) as V); }
  for (let r = 0; r < 14; r++) p = p.map((q, i) => (i === 0 || i === count - 1 ? q : [0, 1, 2].map((a) => q[a]! * 0.5 + (p[i - 1]![a]! + p[i + 1]![a]!) * 0.25) as V));
  if (whole.length || true) for (let i = 0; i < count / 2; i++) { const a = p[i]!, b = p[count - 1 - i]!, x = (a[0] - b[0]) / 2, y = (a[1] + b[1]) / 2, z = (a[2] + b[2]) / 2; p[i] = [x, y, z]; p[count - 1 - i] = [-x, y, z]; }
  const t = p.map((_, i) => unit(add(p[Math.min(count - 1, i + 1)]!, p[Math.max(0, i - 1)]!, -1)));
  const g3 = new Float64Array(3);
  let n = p.map((q) => { sampleField(body, q[0], q[1], q[2], g3); const c = skin.near(q)?.n ?? ([0, 1, 0] as V); return unit(add(unit([g3[0]!, g3[1]!, g3[2]!]), c, 0.6)); });
  const soften = (l: V[], times: number) => { for (let r = 0; r < times; r++) l = l.map((q, i) => unit(add(add(q, l[Math.max(0, i - 1)]!, 0.5), l[Math.min(l.length - 1, i + 1)]!, 0.5))); return l; };
  n = soften(n, 14); const out = soften(p.map((_, i) => unit(cross(n[i]!, t[i]!))), 8);
  // Away from the opening, which lies towards the neck
  const c: V = [0, 0, 0]; for (const q of p) { c[0] += q[0] / count; c[1] += q[1] / count; c[2] += q[2] / count; }
  const sign = out.reduce((a, o, i) => a + dot(o, add(p[i]!, c, -1)), 0) > 0 ? 1 : -1;
  return { p, t, n, out: out.map((o) => [o[0] * sign, o[1] * sign, o[2] * sign] as V), s: p.map((_, i) => (i / (count - 1)) * len), len };
}

export interface Trim { mesh: Mesh; }
export function trims(g: Garment, net: Sewn, nor: Float32Array, body: Field, painted: Painted, p: Paints, dots = 12): Mesh[] {
  const { spec: s, cut } = g, f = family(s.kind), out: Mesh[] = [], skin = new Skin(net.pos, nor), finish = finishOf(s), tmp = new Float64Array(3);
  const cloth = rgb(s.body), trim = rgb(s.trim), thick = Math.max(0.18, Math.min(0.6, g.cloth.thick));
  const thread: [number, number, number] = s.fabric === 'denim' ? rgb(s.detail) : ((c) => { const b = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255; const q = b > 0.55 ? [40, 38, 44] : [255, 255, 255]; return [0, 1, 2].map((i) => c[i]! + (q[i]! - c[i]!) * 0.24) as [number, number, number]; })(trim);
  /** Cloth for a collar: colour, print and stitches near its outer edge. */
  const cover = (wide: number, tall: number, edge: P2[] | null, colour = trim, rib = false, off = 0.5) => {
    const T = new Table(dots, -1, -1, wide + 2, tall + 2); if (rib) T.fill(colour); else lay(T, s, colour);
    if (p.print && !rib && s.trim === s.body && s.patternOn !== 'sleeves') T.print(p.print, (Math.round(s.patternAngle * 180) * Math.PI) / 180, () => true);
    if (p.scan && !rib) scan(T, p.scan, s.fabric === 'own');
    if (rib) T.along([[-1, tall / 2], [wide + 1, tall / 2]], tall, (_d, q, at) => { const w = 0.5 + 0.5 * Math.cos((q / 0.42) * Math.PI * 2); T.shade(at, 1 - 0.2 * (1 - w)); T.lift[at]! += 0.85 * w; });
    if (edge) { if (s.topstitch) T.stitch(edge, off, thread); T.along(edge, 0.5, (d, _q, at) => { T.lift[at]! -= 0.7 * Math.exp(-d / 0.14); T.shade(at, 1 - 0.14 * Math.exp(-((d / 0.08) ** 2))); }); }
    return T.maps();
  };
  /** Steps over the cloth from a starting point, always staying `gap` outside it. */
  const walk = (from: V, dir: V, n0: V, far: number, gap: (k: number) => number, steps: number): V[] => {
    const path: V[] = [add(from, n0, gap(0))]; let q = path[0]!, d = dir, n = n0; const h = far / steps;
    for (let i = 1; i <= steps; i++) {
      q = add(q, d, h); const hit = skin.near(q, n);
      if (hit) { q = add(q, hit.n, gap(i / steps) - hit.d); n = hit.n; }
      d = unit(add(d, n, -dot(d, n))); path.push(q);
    }
    return path;
  };
  const N = 97, rim = (f === 'top' || f === 'dress') && ['collar', 'band', 'lapel', 'roll', 'hood'].includes(s.neck) ? neckRim(net, g, skin, body, N) : null;
  /** A point `up` cm above the rim, standing `gap` cm off the neck. */
  const stand = (i: number, up: number, gap: number, lean = 1): V => {
    const b = rim!.p[i]!; let q: V = [b[0], b[1] + up, b[2]];
    const k = ease(up / 2.5) * lean;
    for (let r = 0; r < 3; r++) { const d = sampleField(body, q[0], q[1], q[2], tmp); const move = d < gap ? gap - d : (gap - d) * k; const l = Math.hypot(tmp[0]!, tmp[2]!) || 1; q = [q[0] + (tmp[0]! / l) * move, q[1], q[2] + (tmp[2]! / l) * move]; }
    return q;
  };
  const relax = (rows: V[][], times: number, from = 1) => { for (let r = 0; r < times; r++) for (let j = from; j < rows.length; j++) { const w = rows[j]!; rows[j] = w.map((q, i) => (i === 0 || i === w.length - 1 ? q : [0, 1, 2].map((a) => q[a]! * 0.5 + (w[i - 1]![a]! + w[i + 1]![a]!) * 0.25) as V)); } };

  if (rim && (s.neck === 'collar' || s.neck === 'band')) {
    const heavy = s.kind === 'coat' || s.kind === 'jacket', open = s.front === 'open' || s.front === 'zip', H = s.neck === 'band' ? (s.cuff === 'rib' ? 3.6 : 3.2) : heavy ? 3 : 2.8, ribbed = s.neck === 'band' && s.cuff === 'rib';
    const at = (i: number) => { const q = Math.min(i, N - 1 - i) / (N - 1); return q; }; // 0 at the front, .5 at the back
    const high = (i: number) => H * (s.neck === 'band' ? 0.86 + 0.14 * ease(at(i) * 4) : 0.45 + 0.55 * ease(at(i) * 3.2));
    // Stand
    const rows: V[][] = [], flat: P2[][] = [], R = 8;
    for (let j = 0; j <= R; j++) { const v = j / R; rows.push(rim.p.map((_, i) => stand(i, high(i) * v - 0.3 * (1 - v), 0.55 + (ribbed ? 0.2 : 0)))); flat.push(rim.s.map((q) => [q, H - high(0) * 0 - v * H] as P2)); }
    relax(rows, 6);
    if (s.neck === 'band') { // a second layer inside, so the edge has thickness
      const m = cover(rim.len, H, ribbed ? null : [[0, 0], [rim.len, 0]], trim, ribbed, 0.4), inner = rows.at(-1)!.map((q, i) => { sampleField(body, q[0], q[1], q[2], tmp); void i; return [q[0] - tmp[0]! * 0.25, q[1] - 0.05, q[2] - tmp[2]! * 0.25] as V; });
      out.push(sheet([...rows, inner], [...flat, rim.s.map((q) => [q, 0.1] as P2)], m, finish));
      if (!open && s.front !== 'plain') { const q = rows[4]![0]!; out.push(disc([0, q[1], q[2]], unit([0, 0.1, 1]), s.kind === 'coat' ? 1 : 0.55, false)); }
    } else {
      out.push(sheet(rows, flat, cover(rim.len, H, null), finish));
      const F = heavy ? 6.6 : 5, point = heavy ? 8.6 : 7.4, spread = open ? 0.75 : 0.62, C = 16, top = rows.at(-1)!;
      const wide = (i: number) => F + (point - F) * (1 - ease(at(i) * 5)), fall: V[][] = Array.from({ length: C + 1 }, () => []), ff: P2[][] = Array.from({ length: C + 1 }, () => []);
      for (let i = 0; i < N; i++) {
        const w = wide(i), hs = high(i), side = i < N / 2 ? 1 : -1, turn = spread * (1 - ease(at(i) * 6.5)), o = rim.out[i]!, t = rim.t[i]!;
        const dir = unit(add([o[0] * Math.cos(turn), o[1] * Math.cos(turn), o[2] * Math.cos(turn)], t, Math.sin(turn) * side));
        const reach = Math.max(1, w - hs * 0.85), path = walk(rim.p[i]!, dir, rim.n[i]!, reach, () => thick * 0.5 + 0.35, C);
        for (let j = 0; j <= C; j++) { const v = j / C, a = top[i]!, b = path[j]!, k = (1 - v) ** 1.7, puff = 0.42 * Math.min(1, v * 6) * k + 0.55 * Math.sin(Math.min(1, v * 1.6) * Math.PI) * (hs / 3);
          fall[j]!.push([lerp(b[0], a[0] + (b[0] - path[0]![0]) * 0.7, k) + rim.n[i]![0] * 0 + o[0] * puff, lerp(b[1], a[1] + (b[1] - path[0]![1]) * 0.35 + 0.25 * Math.sin(Math.min(1, v * 6) * Math.PI), k), lerp(b[2], a[2] + (b[2] - path[0]![2]) * 0.7, k) + o[2] * puff]);
          ff[j]!.push([rim.s[i]!, v * w]); }
      }
      relax(fall, 3, 2);
      const edge: P2[] = [[0, 0], ...rim.s.map((q, i) => [q, wide(i)] as P2), [rim.len, 0]];
      out.push(rounded(fall, ff, cover(rim.len, point, edge, trim, false, heavy ? 0.7 : 0.5), finish, thick * 0.35));
    }
  }
  if (rim && s.neck === 'roll') {
    const up = 7.2, rows: V[][] = [], flat: P2[][] = [], M = cover(rim.len, 17, null, trim, true);
    for (let j = 0; j <= 10; j++) { const v = j / 10; rows.push(rim.p.map((_, i) => stand(i, up * v * (0.94 + 0.06 * Math.sin(i * 0.4)), 0.7))); flat.push(rim.s.map((q) => [q, v * up] as P2)); }
    for (let j = 1; j <= 14; j++) { const a = j / 14, bend = Math.min(1, a * 3.2), y = up + 0.45 * Math.sin(bend * Math.PI) - Math.max(0, a - 0.16) * (up * 0.98); rows.push(rim.p.map((_, i) => stand(i, y * (0.95 + 0.05 * Math.sin(i * 0.33 + 1)), 0.7 + 0.95 * Math.sin((bend * Math.PI) / 2) + 0.18 * Math.sin(i * 0.52 + a * 2) * a))); flat.push(rim.s.map((q) => [q, up + a * up] as P2)); }
    // The ring is closed at the front
    for (const r of rows) { const m = r[0]!.map((v, a) => (v + r.at(-1)![a]!) / 2) as V; r[0] = m; r[r.length - 1] = [...m]; }
    relax(rows, 5); out.push(sheet(rows, flat, M, { ...finish, weave: 'none' }));
  }
  if (rim && s.neck === 'lapel') {
    const coat = s.kind === 'coat', C = 16, H = 2.8, L = coat ? 10.5 : 8.8, F = coat ? 7 : 5.4, at = (i: number) => Math.min(i, N - 1 - i) / (N - 1);
    // Where along the edge the lapel gives way to the collar: a little below the shoulder
    let sh = 0; for (let i = 0; i < N / 2; i++) if (rim.p[i]![2] > 1.5) sh = i; const front = at(sh), gorge = front * 0.72;
    const rise = (i: number) => H * ease((at(i) - gorge * 0.55) / (0.5 - gorge * 0.55) * 1.7), top = rim.p.map((_, i) => stand(i, rise(i) - 0.15, 0.6));
    const flapOf = (wide: (q: number) => number, skew: (q: number) => number, lo: number, hi: number, lift: number, map: 'collar' | 'lapel') => { for (const side of map === 'collar' ? [0] : [1, -1]) {
      const A = Array.from({ length: map === 'collar' ? 90 : 46 }, (_, k, ) => { const u = k / (map === 'collar' ? 89 : 45); return side === 0 ? (u < 0.5 ? lo + (0.5 - lo) * u * 2 : 1 - (lo + (0.5 - lo) * (1 - u) * 2)) : side > 0 ? lo + (hi - lo) * u : 1 - (lo + (hi - lo) * u); });
      const rows: V[][] = Array.from({ length: C + 1 }, () => []), flat: P2[][] = Array.from({ length: C + 1 }, () => []), edge: P2[] = [];
      for (const q of A) {
        const x = q * (N - 1), i = Math.min(N - 2, Math.floor(x)), e = x - i, m = (l: V[]) => [0, 1, 2].map((a) => lerp(l[i]![a]!, l[i + 1]![a]!, e)) as V, base = m(rim.p), o = unit(m(rim.out)), t = unit(m(rim.t)), n = unit(m(rim.n)), T = m(top), u = Math.min(q, 1 - q), w = Math.max(0.05, wide(u)), hs = Math.max(0, T[1] - base[1]) * ease(u * 4), a = skew(u), sd = q < 0.5 ? 1 : -1;
        const dir = unit(add([o[0] * Math.cos(a), o[1] * Math.cos(a), o[2] * Math.cos(a)], t, Math.sin(a) * sd)), reach = Math.max(w * 0.3, w - hs * 0.85), path = walk(base, dir, n, reach, (k) => thick * 0.5 + lift + 0.5 * Math.sin(Math.min(1, k * 1.5 + 0.05) * Math.PI) * clamp(w / 6), C), r = q * rim.len;
        for (let j = 0; j <= C; j++) { const v = j / C, b = path[j]!, k = (1 - v) ** 1.7 * clamp(hs / 1.2), pf = 0.42 * Math.min(1, v * 6) * k + 0.4 * Math.sin(Math.min(1, v * 1.6) * Math.PI) * (hs / 3); rows[j]!.push([lerp(b[0], T[0] + (b[0] - path[0]![0]) * 0.7, k) + o[0] * pf, lerp(b[1], T[1] + (b[1] - path[0]![1]) * 0.35, k), lerp(b[2], T[2] + (b[2] - path[0]![2]) * 0.7, k) + o[2] * pf]); flat[j]!.push([r, v * w]); }
        edge.push([r, w]);
      }
      relax(rows, 1, 1);
      const ends: P2[] = [[A[0]! * rim.len, 0], ...edge, [A.at(-1)! * rim.len, 0]];
      out.push(rounded(rows, flat, cover(rim.len, L + 6, ends, map === 'collar' ? trim : s.trim !== s.body ? trim : cloth, false, coat ? 0.8 : 0.45), finish, thick * 0.35));
    } };
    // Stand behind the neck
    const st: V[][] = [], sf: P2[][] = []; for (let j = 0; j <= 6; j++) { st.push(rim.p.map((b, i) => (rise(i) > 0.05 ? stand(i, (rise(i) * j) / 6 - 0.15, 0.6) : b))); sf.push(rim.s.map((q) => [q, (j / 6) * H] as P2)); } out.push(sheet(st, sf, cover(rim.len, H, null), finish));
    flapOf((u) => { const v = u / (gorge * 1.02); return L * Math.min(1, v * 1.02) ** 0.82; }, (u) => 0.05 + 0.42 * ease(u / gorge), 0.004, gorge * 1.02, 0.12, 'lapel');
    flapOf((u) => lerp(L * 0.72, F, ease((u - gorge) / (0.5 - gorge) * 2.2)), (u) => -0.1 + 0.42 * (1 - ease((u - gorge) / 0.14)), gorge * 0.98, 0.5, 0.42, 'collar');
  }
  if (rim && s.neck === 'hood') {
    // Worn down: a deep fold of cloth round the neck that falls into a soft pouch on the back.
    const C = 34, at = (i: number) => Math.min(i, N - 1 - i) / (N - 1), rows: V[][] = [], flat: P2[][] = [], zip = s.front === 'zip', back = (i: number) => ease((at(i) - 0.17) / 0.27), high = (i: number) => (zip ? 5 : 4.2) + 2.4 * ease(at(i) * 3) - 0.6 * back(i);
    const long = (i: number) => lerp(5.2, 24, Math.sin(back(i) * Math.PI / 2) ** 1.6), puff = (v: number, i: number) => lerp(1.9, 4.6, back(i)) * Math.sin(Math.min(1, v * 1.02 + 0.02) ** 0.72 * Math.PI) ** 0.75;
    for (let j = 0; j <= 9; j++) { const v = j / 9; rows.push(rim.p.map((_, i) => stand(i, high(i) * v - 0.3 * (1 - v), 0.9 + 1.5 * v * v, 1 - 0.55 * v))); flat.push(rim.s.map((q) => [q, v * 6] as P2)); }
    const top = rows.at(-1)!, fall: V[][] = Array.from({ length: C }, () => []);
    for (let i = 0; i < N; i++) {
      const o = rim.out[i]!, b = back(i), side = i < N / 2 ? 1 : -1, inward: V = [-Math.sign(rim.p[i]![0]) * 0.34 * b * Math.min(1, Math.abs(rim.p[i]![0]) / 5), 0, 0], fr = -(1 - ease(at(i) * 6)) * 0.25, dir = unit(add(add(o, inward), rim.t[i]!, side * fr)), w = long(i), path = walk(rim.p[i]!, dir, rim.n[i]!, w * 0.9, (k) => thick + 0.3 + puff(k, i), C);
      for (let j = 1; j <= C; j++) { const v = j / C, a = top[i]!, q = path[j]!, k = (1 - Math.min(1, v * lerp(1.15, 2.6, b))) ** 1.6, wob = 0.35 * Math.sin(i * 0.31 + v * 5) * Math.sin(v * Math.PI) + 0.25 * Math.sin(i * 0.77 - v * 9) * Math.sin(v * Math.PI) * b;
        fall[j - 1]!.push([lerp(q[0], a[0] + o[0] * v * 5.5, k) + rim.n[i]![0] * wob, lerp(q[1], a[1] + 0.9 * Math.sin(Math.min(1, v * 7) * Math.PI) - v * 2, k) + rim.n[i]![1] * wob, lerp(q[2], a[2] + o[2] * v * 5.5, k) + rim.n[i]![2] * wob]); }
    }
    for (let j = 1; j <= C; j++) { rows.push(fall[j - 1]!); flat.push(rim.s.map((q, i) => [q, 6 + (j / C) * long(i)] as P2)); }
    relax(rows, 4, 2);
    const T = new Table(dots, -1, -1, rim.len + 2, 36); lay(T, s, cloth); if (p.print && s.patternOn !== 'sleeves') T.print(p.print, 0, () => true); if (p.scan) scan(T, p.scan, s.fabric === 'own');
    if (s.topstitch) T.stitch([[0, 8.2], [rim.len, 8.2]], 0, thread);
    T.seam([[rim.len / 2 - 4.2, 6], [rim.len / 2 - 4.2, 34]], 0.5); T.seam([[rim.len / 2 + 4.2, 6], [rim.len / 2 + 4.2, 34]], 0.5);
    out.push(sheet(rows, flat, T.maps(), finish));
    for (const side of [1, -1]) { // drawcords
      const i = side > 0 ? 4 : N - 5, j = 9 + Math.round(C * 0.55), a = rows[j]![i]!, l: V[] = [a]; let q: V = add(a, [0, 0, 0.35]); const n = 26, drop = side > 0 ? 17 : 15.5;
      for (let k = 1; k <= n; k++) { q = [q[0] + side * 0.05 + 0.05 * Math.sin(k * 0.5 + side), q[1] - drop / n, q[2]]; const h = skin.near(q, [0, 0, 1]); q = h ? add(q, h.n, Math.max(-0.6, Math.min(0.6, 0.32 - h.d))) : q; l.push(q); }
      out.push(tube(l, 0.24, s.trim, 'cord')); out.push(tube([l.at(-1)!, add(l.at(-1)!, [0, -1.6, 0.02])], 0.27, s.detail, 'metal'));
    }
  }
  // Buttons and pulls
  const find = (panel: string, x: number, y: number): { p: V; n: V; up: V } | null => {
    const pi = g.pattern.panels.findIndex((q) => q.name === panel), fl = net.flat[pi]; if (!fl) return null;
    let best: [number, number, number, number, number] | null = null;
    for (let t = 0; t < fl.tri.length; t += 3) { const a = fl.pts[fl.tri[t]!]!, b = fl.pts[fl.tri[t + 1]!]!, c = fl.pts[fl.tri[t + 2]!]!, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]), u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d, m = Math.min(u, v, 1 - u - v); if (!best || m > best[0]) { best = [m, t, u, v, 0]; if (m >= 0) break; } }
    if (!best || best[0] < -0.8) return null;
    const [, t, u, v] = best, q = [0, 1, 2].map((k) => fl.at[fl.tri[t + k]!]!), w = [1 - u - v, u, v], P = net.pos, mixed = (A: Float32Array) => [0, 1, 2].map((a) => w.reduce((r, k, e) => r + k * A[q[e]! * 3 + a]!, 0)) as V;
    return { p: mixed(P), n: unit(mixed(nor)), up: [0, 1, 0] };
  };
  for (const b of painted.spots) { const h = find(b.panel, b.x, b.y); if (!h) continue;
    if (b.kind === 'pull') { const q = add(h.p, h.n, 0.35), e = add(q, [0, -2.6, 0.1]); out.push(tube([add(q, [0, 0.5, 0]), e], 0.3, s.detail, 'metal', 0.45)); }
    else out.push(disc(add(h.p, h.n, 0.12), h.n, b.r, b.kind === 'snap')); }
  if (s.waist === 'belt') belt();
  return out;

  function disc(c: V, n: V, r: number, snap: boolean): Mesh {
    const a = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), b = cross(n, a), ring = snap ? [[0, 0.3], [0.5, 0.3], [0.62, 0.22], [0.8, 0.26], [0.94, 0.16], [1, 0]] : [[0, 0.16], [0.62, 0.16], [0.74, 0.24], [0.9, 0.24], [1, 0.12], [1, 0]], S = 22, rows: V[][] = [], flat: P2[][] = [];
    for (const [q, h] of ring) { const row: V[] = [], fl: P2[] = []; for (let i = 0; i <= S; i++) { const t = (i / S) * Math.PI * 2, x = Math.cos(t) * r * q!, y = Math.sin(t) * r * q!; row.push(add(add(add(c, a, x), b, y), n, h! * Math.min(1, r))); fl.push([x, y]); } rows.push(row); flat.push(fl); }
    const T = new Table(46, -r - 0.1, -r - 0.1, r * 2 + 0.2, r * 2 + 0.2), col = rgb(s.detail); T.fill((x, y) => { const m = 0.94 + 0.1 * Math.sin(x * 3 + Math.sin(y * 4) * 1.4); return [col[0] * m, col[1] * m, col[2] * m]; });
    if (!snap) { const e = r * 0.2, k = r * 0.1; for (const [x, y] of [[-e, -e], [e, -e], [-e, e], [e, e]] as P2[]) T.along([[x, y], [x + 0.001, y]], k * 1.6, (d, _q, at) => { if (d < k) { T.tint(at, [22, 20, 22], 0.75); } }); T.along([[-e, -e], [e, e]], r * 0.05, (_d, _q, at) => T.tint(at, thread, 0.5)); T.along([[-e, e], [e, -e]], r * 0.05, (_d, _q, at) => T.tint(at, thread, 0.5)); }
    const m = sheet(rows, flat, T.maps(), { gloss: snap ? 0.9 : 0.4, fuzz: 0, thin: 0, weave: 'none', metal: snap }); facing(m, n); m.flat = true; return m;
  }
  function tube(line: V[], r: number, colour: string, kind: 'cord' | 'metal', squash = 1): Mesh {
    const S = 10, rows: V[][] = [], flat: P2[][] = []; let run = 0;
    line.forEach((q, i) => { const d = unit(add(line[Math.min(line.length - 1, i + 1)]!, line[Math.max(0, i - 1)]!, -1)), a = unit(cross(d, [0, 0, 1])), b = cross(d, a), row: V[] = [], fl: P2[] = []; if (i) run += Math.hypot(...add(q, line[i - 1]!, -1)); for (let k = 0; k <= S; k++) { const t = (k / S) * Math.PI * 2; row.push(add(add(q, a, Math.cos(t) * r), b, Math.sin(t) * r * squash)); fl.push([(k / S) * r * 6.28, run]); } rows.push(row); flat.push(fl); });
    const T = new Table(20, -0.2, -0.2, r * 6.28 + 0.4, run + 0.4), c = rgb(colour); T.fill(c); if (kind === 'cord') for (let i = 0; i < T.h; i++) for (let j = 0; j < T.w; j++) { const v = Math.sin((i + j * 1.2) * 1.1); T.lift[i * T.w + j]! += 0.4 * v; T.shade(i * T.w + j, 0.93 + 0.07 * v); }
    const m = sheet(rows, flat, T.maps(), kind === 'metal' ? { gloss: 0.9, fuzz: 0, thin: 0, weave: 'none', metal: true } : { gloss: 0.05, fuzz: 0.3, thin: 0, weave: 'none' });
    let flip = 0; for (let i = 0; i < m.pos.length; i += 3) { const l = line[Math.floor(i / 3 / (S + 1))]!; flip += (m.pos[i]! - l[0]) * m.nor[i]! + (m.pos[i + 1]! - l[1]) * m.nor[i + 1]! + (m.pos[i + 2]! - l[2]) * m.nor[i + 2]!; } if (flip < 0) turnOver(m); m.flat = true; return m;
  }
  function belt() {
    const legs = f === 'legs', skirt = f === 'skirt' || (s.kind === 'dress'), tall = legs ? 3.4 : s.kind === 'coat' ? 4.6 : 3.2, want: number[] = [];
    // Height of the waist, from the cloth points nearest to it
    let y = 0, n = 0; g.pattern.panels.forEach((q, pi) => { const pt = q as Part, F = net.flat[pi]!; F.pts.forEach((v, i) => { const level = legs || (skirt && q.name.startsWith('skirt')) ? null : Math.min(41, cut.length * 0.6); if (pt.zone === 'sleeve' || (level === null ? false : Math.abs(v[1] - level) > 1.4)) return; want.push(F.at[i]!); if (level !== null) { y += net.pos[F.at[i]! * 3 + 1]!; n++; } }); });
    if (!n) { let hi = -1e9; for (const c of want) hi = Math.max(hi, net.pos[c * 3 + 1]!); if (s.kind === 'dress') { const i = g.pattern.panels.findIndex((q) => q.name === 'skirt-front'); hi = -1e9; for (const c of net.flat[Math.max(0, i)]!.at) hi = Math.max(hi, net.pos[c * 3 + 1]!); y = hi - 0.2; } else y = hi - (legs ? 2.3 : 2); } else y /= n;
    const S = 96, rows: V[][] = [], flat: P2[][] = [], K = 7;
    for (let j = 0; j <= K; j++) { const h = y + tall * (0.5 - j / K); let rad = new Array<number>(S).fill(0); for (let i = 0; i < net.pos.length; i += 3) { if (net.limb[i / 3] && !legs) continue; if (Math.abs(net.pos[i + 1]! - h) > 1.1) continue; const a = Math.atan2(net.pos[i]!, net.pos[i + 2]!), k = Math.round((a / (2 * Math.PI) + 1) * S) % S; rad[k] = Math.max(rad[k]!, Math.hypot(net.pos[i]!, net.pos[i + 2]!)); }
      for (let r = 0; r < 4; r++) rad = rad.map((v, k) => v || Math.max(rad[(k + 1) % S]!, rad[(k + S - 1) % S]!)); for (let r = 0; r < 5; r++) rad = rad.map((v, k) => Math.max(v * 0.995, v * 0.4 + 0.3 * (rad[(k + 1) % S]! + rad[(k + S - 1) % S]!)));
      rows.push(Array.from({ length: S + 1 }, (_, k) => { const a = (k % S) / S * 2 * Math.PI, q = rad[k % S]! + 0.45; return [Math.sin(a) * q, h, Math.cos(a) * q] as V; })); }
    const round = rows[0]!.reduce((a, q, k) => (k ? a + Math.hypot(...add(q, rows[0]![k - 1]!, -1)) : 0), 0); for (let j = 0; j <= K; j++) flat.push(Array.from({ length: S + 1 }, (_, k) => [(k / S) * round, (j / K) * tall] as P2));
    const hide = legs, colour = hide ? '#3a2a20' : s.trim, fin = hide ? { gloss: 0.5, fuzz: 0, thin: 0, weave: 'skin' as const } : finish, T = new Table(dots, -1, -1, round + 2, tall + 2); T.fill(rgb(colour)); if (p.scan && !hide) scan(T, p.scan, s.fabric === 'own'); for (const l of [0.35, tall - 0.35]) T.stitch([[0, l], [round, l]], 0, thread);
    const b = sheet(rows, flat, T.maps(), fin); outward(b); out.push(b);
    const mid = rows[K >> 1]![0]!, c: V = [mid[0], mid[1], mid[2] + 0.5];
    if (hide || s.kind === 'jacket') { const w = 2.6, h = tall / 2 + 0.7; for (const l of [[add(c, [-w, h, 0]), add(c, [w, h, 0])], [add(c, [-w, -h, 0]), add(c, [w, -h, 0])], [add(c, [-w, h, 0]), add(c, [-w, -h, 0])], [add(c, [w, h, 0]), add(c, [w, -h, 0])], [add(c, [-w, 0, 0.3]), add(c, [w, 0, 0.3])]] as V[][]) out.push(tube(l, 0.24, s.detail, 'metal')); return; }
    // Tied: a knot with two hanging ends
    const knot: V[][] = [], kf: P2[][] = []; for (let j = 0; j <= 12; j++) { const a = (j / 12) * Math.PI, r: V[] = [], fl: P2[] = []; for (let i = 0; i <= 20; i++) { const t = (i / 20) * Math.PI * 2; r.push(add(c, [Math.sin(a) * Math.cos(t) * 2.3, Math.cos(a) * tall * 0.56, Math.sin(a) * Math.sin(t) * 1.3 + 0.3])); fl.push([i * 0.4, j * 0.4]); } knot.push(r); kf.push(fl); }
    const km = sheet(knot, kf, T.maps(), fin); outward(km, c); out.push(km);
    for (const side of [1, -1]) { const w = tall * 0.92, L = side > 0 ? 30 : 25, R = 30, rs: V[][] = [], rf: P2[][] = []; for (let j = 0; j <= R; j++) { const v = j / R, r: V[] = [], fl: P2[] = []; for (let i = 0; i <= 8; i++) { const e = (i / 8 - 0.5) * w * (0.62 + 0.38 * ease(v * 3)); let q: V = [c[0] + side * (0.7 + 2.6 * v ** 0.8) + e, c[1] - 0.6 - v * L, c[2] + 0.2]; const h = skin.near(q, [0, 0, 1]); if (h) q = [q[0], q[1], q[2] + Math.max(-1.2, 0.55 - h.d) * 0.9]; q[2] += 0.35 * Math.sin((i / 8) * Math.PI * 2 + v * 3) * (1 - v * 0.5); r.push(q); fl.push([e + 5, 1 + v * L]); } rs.push(r); rf.push(fl); }
      for (let r = 0; r < 6; r++) for (let j = 1; j < R; j++) for (let i = 0; i <= 8; i++) rs[j]![i]![2] = rs[j]![i]![2] * 0.5 + 0.25 * (rs[j - 1]![i]![2] + rs[j + 1]![i]![2]);
      const X = new Table(dots, 0, 0, 10, L + 2); X.fill(rgb(colour)); if (p.scan && !hide) scan(X, p.scan, s.fabric === 'own'); for (const e of [-w / 2 + 0.35, w / 2 - 0.35]) X.stitch([[5 + e, 0], [5 + e, L + 1]], 0, thread); out.push(sheet(rs, rf, X.maps(), fin)); }
  }
}
/** Rounds the edge of a collar and gives it an underside, so it has thickness. */
function rounded(rows: V[][], flat: P2[][], maps: Maps, finish: Mesh['finishes'][number], t: number): Mesh {
  const m = sheet(rows, flat, maps, finish), c = rows[0]!.length, last = rows.length - 1; let up = 0; for (let i = 0; i < c; i++) up += m.nor[(last * c + i) * 3 + 1]! + m.nor[(last * c + i) * 3 + 2]! * 0;
  const under = (j: number, k: number) => rows[j]!.map((q, i) => { const e = (j * c + i) * 3, sg = up < 0 ? -1 : 1; return [q[0] - m.nor[e]! * k * sg, q[1] - m.nor[e + 1]! * k * sg, q[2] - m.nor[e + 2]! * k * sg] as V; });
  return sheet([...rows, under(last, t), under(last - 2, t * 2)], [...flat, flat[last]!, flat[last - 2]!], maps, finish);
}
function turnOver(m: Mesh) { for (let i = 0; i < m.nor.length; i++) m.nor[i] = -m.nor[i]!; const u = m.uv!; for (let t = 0; t < m.tri.length; t += 3) { const a = m.tri[t + 1]!; m.tri[t + 1] = m.tri[t + 2]!; m.tri[t + 2] = a; const k = t * 2; for (const q of [0, 1]) { const b = u[k + 2 + q]!; u[k + 2 + q] = u[k + 4 + q]!; u[k + 4 + q] = b; } } }
function facing(m: Mesh, n: V) { let d = 0; for (let i = 0; i < m.nor.length; i += 3) d += m.nor[i]! * n[0] + m.nor[i + 1]! * n[1] + m.nor[i + 2]! * n[2]; if (d < 0) turnOver(m); }
function outward(m: Mesh, c: V = [0, NaN, 0]) { let d = 0; for (let i = 0; i < m.nor.length; i += 3) d += m.nor[i]! * (m.pos[i]! - c[0]) + m.nor[i + 2]! * (m.pos[i + 2]! - c[2]); if (d < 0) turnOver(m); }
