/** Paints each pattern piece: cloth, print, artwork, ribs, seams, stitches and pockets, at real size. */
import { family, type Spec } from '../lib/model';
import type { Part, Garment } from './garment';
import type { P2 } from './mesh';
import { inside, lengthOf } from './mesh';
import type { Finish, Maps } from './render';

/** A picture with a known real size in cm. */
export interface Raster { w: number; h: number; wide: number; tall: number; rgba: Uint8Array | Uint8ClampedArray }
/** A photographed cloth: its colours, and how the threads slope (x, y, both -127 to 127). */
export interface Scan extends Raster { slope?: Int8Array; /** Take on the chosen colour rather than its own. */ dye: number }
export interface Paints { print?: Raster | null; art?: Raster | null; scan?: Scan | null }
type RGB = [number, number, number];

export const rgb = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const bright = (c: RGB) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
}

export const FINISH: Record<Spec['fabric'], Finish> = {
  cotton: { gloss: 0.08, fuzz: 0.25, thin: 0.06, weave: 'jersey' }, linen: { gloss: 0.06, fuzz: 0.15, thin: 0.08, weave: 'plain' }, denim: { gloss: 0.06, fuzz: 0.12, thin: 0, weave: 'twill' },
  knit: { gloss: 0.03, fuzz: 0.75, thin: 0.02, weave: 'knit' }, corduroy: { gloss: 0.1, fuzz: 0.6, thin: 0, weave: 'cord' }, leather: { gloss: 0.52, fuzz: 0, thin: 0, weave: 'skin' },
  silk: { gloss: 0.46, fuzz: 0.35, thin: 0.14, weave: 'satin' }, fleece: { gloss: 0.02, fuzz: 0.7, thin: 0, weave: 'fleece' },
  tweed: { gloss: 0.02, fuzz: 0.6, thin: 0, weave: 'none' }, velvet: { gloss: 0.12, fuzz: 1.9, thin: 0, weave: 'none' }, herringbone: { gloss: 0.03, fuzz: 0.5, thin: 0, weave: 'none' }, own: { gloss: 0.08, fuzz: 0.2, thin: 0.02, weave: 'none' },
};
/** Woven shirts and coats are not made of T-shirt cloth. */
export function finishOf(s: Spec): Finish {
  if (s.fabric === 'cotton' && !(s.kind === 'tee' || s.kind === 'jumper' || s.kind === 'hoodie')) return { ...FINISH.cotton, fuzz: s.kind === 'coat' ? 0.55 : 0.12, weave: s.kind === 'shirt' || s.kind === 'dress' ? 'plain' : 'twill' };
  return FINISH[s.fabric];
}

/** One piece of cloth on the table, with tools to work on it. All lengths in cm. */
export class Table {
  readonly w: number; readonly h: number; readonly rgba: Uint8Array; readonly lift: Float32Array; slope?: Int8Array;
  private d: Float32Array; private s: Float32Array;
  constructor(readonly t: number, readonly ox: number, readonly oy: number, wide: number, tall: number) {
    this.w = Math.ceil(wide * t) + 2; this.h = Math.ceil(tall * t) + 2;
    const n = this.w * this.h; this.rgba = new Uint8Array(n * 4); this.lift = new Float32Array(n); this.d = new Float32Array(n).fill(1e9); this.s = new Float32Array(n);
  }
  maps(): Maps { return { t: this.t, ox: this.ox, oy: this.oy, w: this.w, h: this.h, rgba: this.rgba, lift: this.lift, slope: this.slope }; }
  fill(c: RGB | ((x: number, y: number) => RGB)) {
    const f = typeof c === 'function' ? c : null, one = f ? null : (c as RGB);
    for (let j = 0, p = 0; j < this.h; j++) for (let i = 0; i < this.w; i++, p += 4) { const q = one ?? f!(this.ox + (i + 0.5) / this.t, this.oy + (j + 0.5) / this.t); this.rgba[p] = Math.min(255, q[0]); this.rgba[p + 1] = Math.min(255, q[1]); this.rgba[p + 2] = Math.min(255, q[2]); this.rgba[p + 3] = 255; }
  }
  /** Repeats a print over the cloth, turned by `turn` radians. */
  print(r: Raster, turn: number, where: (x: number, y: number) => boolean, dx = 0, dy = 0) {
    const c = Math.cos(turn), s = Math.sin(turn), kx = r.w / r.wide, ky = r.h / r.tall, R = r.rgba, few = Math.max(1, Math.round(Math.max(kx, ky) / this.t));
    for (let j = 0, p = 0; j < this.h; j++) for (let i = 0; i < this.w; i++, p += 4) {
      const x = this.ox + (i + 0.5) / this.t, y = this.oy + (j + 0.5) / this.t;
      if (!where(x, y)) continue;
      const X = x - dx, Y = y - dy, u = (X * c + Y * s) * kx, v = (-X * s + Y * c) * ky;
      let a = 0, q0 = 0, q1 = 0, q2 = 0;
      const n = few > 1 ? Math.min(4, few) : 1;
      if (n === 1) {
        const fu = Math.floor(u - 0.5), fv = Math.floor(v - 0.5), au = u - 0.5 - fu, av = v - 0.5 - fv;
        for (let m = 0; m < 4; m++) { const iu = (((fu + (m & 1)) % r.w) + r.w) % r.w, iv = (((fv + (m >> 1)) % r.h) + r.h) % r.h, k = (iv * r.w + iu) * 4, w = ((m & 1 ? au : 1 - au) * (m >> 1 ? av : 1 - av) * R[k + 3]!) / 255; a += w; q0 += w * R[k]!; q1 += w * R[k + 1]!; q2 += w * R[k + 2]!; }
      } else {
        const st = few / n;
        for (let e = 0; e < n; e++) for (let f = 0; f < n; f++) { const U = u + (e - (n - 1) / 2) * st, V = v + (f - (n - 1) / 2) * st, iu = ((Math.floor(U) % r.w) + r.w) % r.w, iv = ((Math.floor(V) % r.h) + r.h) % r.h, k = (iv * r.w + iu) * 4, w = R[k + 3]! / 255 / (n * n); a += w; q0 += w * R[k]!; q1 += w * R[k + 1]!; q2 += w * R[k + 2]!; }
      }
      if (a <= 0.002) continue;
      this.rgba[p] = this.rgba[p]! * (1 - a) + q0; this.rgba[p + 1] = this.rgba[p + 1]! * (1 - a) + q1; this.rgba[p + 2] = this.rgba[p + 2]! * (1 - a) + q2;
    }
  }
  /** One picture, centred, turned. Printing ink lies a hair above the cloth. */
  stamp(r: Raster, cx: number, cy: number, turn: number) {
    const c = Math.cos(turn), s = Math.sin(turn), R = r.rgba, reach = Math.hypot(r.wide, r.tall) / 2;
    const i0 = Math.max(0, Math.floor((cx - reach - this.ox) * this.t)), i1 = Math.min(this.w - 1, Math.ceil((cx + reach - this.ox) * this.t)), j0 = Math.max(0, Math.floor((cy - reach - this.oy) * this.t)), j1 = Math.min(this.h - 1, Math.ceil((cy + reach - this.oy) * this.t));
    const kx = r.w / r.wide, ky = r.h / r.tall, n = Math.max(1, Math.min(4, Math.round(kx / this.t)));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let a = 0, q0 = 0, q1 = 0, q2 = 0;
      for (let e = 0; e < n; e++) for (let f = 0; f < n; f++) {
        const x = this.ox + (i + (e + 0.5) / n) / this.t - cx, y = this.oy + (j + (f + 0.5) / n) / this.t - cy, u = Math.floor((x * c + y * s + r.wide / 2) * kx), v = Math.floor((-x * s + y * c + r.tall / 2) * ky);
        if (u < 0 || v < 0 || u >= r.w || v >= r.h) continue;
        const k = (v * r.w + u) * 4, w = R[k + 3]! / 255 / (n * n); a += w; q0 += w * R[k]!; q1 += w * R[k + 1]!; q2 += w * R[k + 2]!;
      }
      if (a <= 0.002) continue;
      const p = (j * this.w + i) * 4;
      this.rgba[p] = this.rgba[p]! * (1 - a) + q0; this.rgba[p + 1] = this.rgba[p + 1]! * (1 - a) + q1; this.rgba[p + 2] = this.rgba[p + 2]! * (1 - a) + q2;
      this.lift[p >> 2]! += 0.12 * a;
    }
  }
  /** Works out how far each dot is from a line, and how far along it. Then `each` is run on every dot within reach. */
  along(line: P2[], reach: number, each: (d: number, s: number, at: number, x: number, y: number) => void, side = 0) {
    const { d, s: S, w, h, t, ox, oy } = this;
    let [bx0, by0, bx1, by1] = [w, h, -1, -1], run = 0;
    const seg: [number, number, number, number, number, number][] = [];
    for (let q = 1; q < line.length; q++) {
      const a = line[q - 1]!, b = line[q]!, ux = b[0] - a[0], uy = b[1] - a[1], l = Math.hypot(ux, uy);
      if (l < 1e-6) continue;
      seg.push([a[0], a[1], ux / l, uy / l, l, run]); run += l;
    }
    for (const [ax, ay, ux, uy, l, from] of seg) {
      const x0 = Math.max(0, Math.floor((Math.min(ax, ax + ux * l) - reach - ox) * t)), x1 = Math.min(w - 1, Math.ceil((Math.max(ax, ax + ux * l) + reach - ox) * t)), y0 = Math.max(0, Math.floor((Math.min(ay, ay + uy * l) - reach - oy) * t)), y1 = Math.min(h - 1, Math.ceil((Math.max(ay, ay + uy * l) + reach - oy) * t));
      bx0 = Math.min(bx0, x0); bx1 = Math.max(bx1, x1); by0 = Math.min(by0, y0); by1 = Math.max(by1, y1);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const x = ox + (i + 0.5) / t - ax, y = oy + (j + 0.5) / t - ay, k = clamp(x * ux + y * uy, 0, l), e = Math.hypot(x - ux * k, y - uy * k), p = j * w + i;
        if (e < Math.abs(d[p]!)) { d[p] = side && x * uy - y * ux < 0 ? -e : e; S[p] = from + k; }
      }
    }
    for (let j = by0; j <= by1; j++) for (let i = bx0; i <= bx1; i++) { const p = j * w + i, v = d[p]!; if (Math.abs(v) <= reach) each(v, S[p]!, p, ox + (i + 0.5) / t, oy + (j + 0.5) / t); d[p] = 1e9; }
  }
  tint(at: number, c: RGB, a: number) { const p = at * 4, R = this.rgba; R[p] = R[p]! + (c[0] - R[p]!) * a; R[p + 1] = R[p + 1]! + (c[1] - R[p + 1]!) * a; R[p + 2] = R[p + 2]! + (c[2] - R[p + 2]!) * a; }
  shade(at: number, k: number) { const p = at * 4, R = this.rgba; R[p] = clamp(R[p]! * k, 0, 255); R[p + 1] = clamp(R[p + 1]! * k, 0, 255); R[p + 2] = clamp(R[p + 2]! * k, 0, 255); }
  /** Where two pieces are sewn together, or a layer ends. */
  seam(line: P2[], deep = 0.9, wide = 0.12) {
    this.along(line, wide * 4, (d, s, at) => { const e = Math.exp(-((d / wide) ** 2)), soft = Math.exp(-((d / (wide * 3)) ** 2)); this.lift[at]! -= deep * 0.55 * e + 0.35 * soft * (0.6 + 0.8 * noise(s * 1.3, 3)); this.shade(at, 1 - 0.2 * e); });
  }
  /** A row of stitches, `off` cm from the line. */
  stitch(line: P2[], off: number, c: RGB, side = 0, long = 0.27, gap = 0.09) {
    const half = 0.042, r = Math.abs(off) + 0.45, want = side ? off : Math.abs(off);
    this.along(line, r, (d, s, at) => {
      const e = d - want, q = s / (long + gap), f = (q - Math.floor(q)) * (long + gap), on = clamp((Math.min(f, long - f)) * this.t + 0.5), a = clamp((half - Math.abs(e)) * this.t + 0.55) * on;
      // The thread pulls the cloth down and puckers it a little.
      this.lift[at]! += -0.42 * Math.exp(-((e / 0.13) ** 2)) - 0.3 * Math.exp(-((e / 0.35) ** 2)) * noise(s * 1.7, 9) + 0.5 * a;
      if (a > 0) this.tint(at, c, a * 0.92);
    }, side);
  }
  /** Ribbed knitting that runs out from a line. */
  rib(line: P2[], wide: number, c: RGB, pitch = 0.42) {
    this.along(line, wide + 0.35, (d, s, at) => {
      const a = clamp((wide - d) * this.t + 0.5), w = 0.5 + 0.5 * Math.cos((s / pitch) * Math.PI * 2);
      if (a > 0) { this.tint(at, c, a); this.shade(at, 1 - a * 0.2 * (1 - w)); if (this.slope) { this.slope[at * 2] = 0; this.slope[at * 2 + 1] = 0; } }
      this.lift[at]! += a * (0.6 * w - 0.15) - 0.75 * Math.exp(-(((d - wide) / 0.13) ** 2));
    });
  }
  /** Plain band in another colour, such as a cuff or waistband. */
  band(line: P2[], wide: number, c: RGB | null, up = 0.7) {
    this.along(line, wide + 0.4, (d, _s, at) => { const a = clamp((wide - d) * this.t + 0.5); if (c && a > 0) this.tint(at, c, a); this.lift[at]! += up * a - 0.5 * Math.exp(-(((d - wide - 0.05) / 0.1) ** 2)); if (Math.abs(d - wide) < 0.12) this.shade(at, 0.8); });
  }
  /** Cloth gathered into a line: fine folds that die away. */
  gather(line: P2[], reach: number, deep = 1.6, pitch = 1.1) {
    this.along(line, reach, (d, s, at) => { const k = (1 - d / reach) ** 1.4, n = noise(s / pitch, d * 0.09) + 0.5 * noise(s / pitch * 2.3 + 7, d * 0.12) - 0.75; this.lift[at]! += deep * k * n; });
  }
  /** Another layer of cloth on top: a pocket, a flap, a placket. */
  patch(shape: P2[], o: { up?: number; colour?: RGB | null; stitch?: RGB | null; twice?: boolean; open?: boolean } = {}) {
    const ring = [...shape, shape[0]!], up = o.up ?? 0.9;
    const xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]), t = this.t, i0 = Math.max(0, Math.floor((Math.min(...xs) - this.ox) * t)), i1 = Math.min(this.w - 1, Math.ceil((Math.max(...xs) - this.ox) * t)), j0 = Math.max(0, Math.floor((Math.min(...ys) - this.oy) * t)), j1 = Math.min(this.h - 1, Math.ceil((Math.max(...ys) - this.oy) * t));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside(shape, this.ox + (i + 0.5) / t, this.oy + (j + 0.5) / t)) { const at = j * this.w + i; this.lift[at]! += up; if (o.colour) this.tint(at, o.colour, 1); }
    // A soft shadow outside its edge, as thick cloth casts.
    this.along(ring, 0.5, (d, _s, at, x, y) => { const out = !inside(shape, x, y); if (out) { this.shade(at, 1 - 0.34 * Math.exp(-((d / 0.16) ** 2))); this.lift[at]! -= 0.4 * Math.exp(-((d / 0.12) ** 2)); } else this.shade(at, 1 + 0.05 * Math.exp(-((d / 0.08) ** 2))); });
    if (o.stitch) for (const off of o.twice ? [0.15, 0.75] : [0.2]) this.stitch(shrink(shape, off), 0, o.stitch);
  }
}
/** A shape drawn `by` cm smaller all round. */
export function shrink(shape: P2[], by: number): P2[] {
  const n = shape.length; let area = 0;
  for (let i = 0; i < n; i++) { const a = shape[i]!, b = shape[(i + 1) % n]!; area += a[0] * b[1] - b[0] * a[1]; }
  const s = area > 0 ? 1 : -1, line = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * s, (b[0] - a[0]) / l * s] as P2; };
  const out = shape.map((p, i): P2 => { const a = line(shape[(i + n - 1) % n]!, p), b = line(p, shape[(i + 1) % n]!), k = by / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k]; });
  return [...out, out[0]!];
}
const rounded = (x: number, y: number, w: number, h: number, r: number, point = 0): P2[] => {
  const out: P2[] = [[x - w / 2, y], [x + w / 2, y]];
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; out.push([x + w / 2 - r + r * Math.cos(a), y + h - r + r * Math.sin(a)]); }
  if (point) out.push([x, y + h + point]);
  for (let i = 5; i >= 0; i--) { const a = (i / 5) * Math.PI / 2; out.push([x - w / 2 + r - r * Math.cos(a), y + h - r + r * Math.sin(a)]); }
  return out;
};
const flip = (s: P2[]): P2[] => s.map(([x, y]) => [-x, y]);

/** Where buttons, zip pullers and the like go, on the flat pieces. */
export interface Spot { panel: string; x: number; y: number; r: number; kind: 'button' | 'pull' | 'snap' }

/** Print units of the pattern drawings, in cm. */
export const PRINT = 0.2;
export const repeatOf = (s: Spec) => PRINT * (0.35 + s.patternScale * 1.9);

export interface Painted { maps: Maps[]; spots: Spot[] }
export function paint(g: Garment, p: Paints, t = 12): Painted {
  const { spec: s, cut } = g, spots: Spot[] = [], f = family(s.kind), body = rgb(s.body), sleeves = rgb(s.sleeves), trim = rgb(s.trim), detail = rgb(s.detail);
  const denim = s.fabric === 'denim' || s.fabric === 'leather';
  const thread = (on: RGB): RGB => (denim && s.fabric === 'denim' ? detail : bright(on) > 0.55 ? mix(on, [40, 38, 44], 0.16) : mix(on, [255, 255, 255], 0.22));
  const angle = Math.round(s.patternAngle * 180) * Math.PI / 180;
  const knitted = s.kind === 'tee' || s.kind === 'jumper' || s.kind === 'hoodie';
  const maps = (g.pattern.panels as Part[]).map((panel) => {
    const pts = panel.edges.flatMap((e) => e.pts), x0 = Math.min(...pts.map((q) => q[0])) - 0.5, x1 = Math.max(...pts.map((q) => q[0])) + 0.5, y0 = Math.min(...pts.map((q) => q[1])) - 0.5, y1 = Math.max(...pts.map((q) => q[1])) + 0.5;
    const T = new Table(t, x0, y0, x1 - x0, y1 - y0), base = panel.zone === 'sleeve' ? sleeves : body, own = s.fabric === 'own' && p.scan;
    const E = (id: string) => panel.edges.find((e) => e.id === id)?.pts;
    lay(T, s, base);
    const printed = s.pattern !== 'none' && p.print && (s.patternOn === 'all' || (s.patternOn === 'sleeves') === (panel.zone === 'sleeve'));
    if (printed) T.print(p.print!, angle, () => true, 0, 0);
    if (p.scan) scan(T, p.scan, !!own);
    if (p.art && s.art !== 'none') artwork(T, panel, g, p.art);
    const st = thread(base), on = s.topstitch;
    if (panel.name.startsWith('skirt')) skirt(T, panel, E, st);
    else if (panel.zone === 'body') top(T, panel, E, st);
    else if (panel.zone === 'sleeve') sleeve(T, E, st);
    else if (panel.zone === 'leg') leg(T, panel, E, st);
    void on;
    return T.maps();
  });
  return { maps, spots };

  function hem(T: Table, line: P2[], st: RGB, deep: number) {
    if (s.topstitch) { T.stitch(line, deep, st); if (knitted) T.stitch(line, deep - 0.55, st); }
    else T.along(line, deep + 0.4, (d, _q, at) => { T.lift[at]! -= 0.3 * Math.exp(-(((d - deep) / 0.18) ** 2)); });
    T.along(line, 0.35, (d, _q, at) => { T.shade(at, 1 - 0.16 * Math.exp(-((d / 0.1) ** 2))); });
  }
  function top(T: Table, panel: Part, E: (id: string) => P2[] | undefined, st: RGB) {
    const front = panel.side === 'front', split = s.kind === 'dress' && s.waist !== 'none', sides = ['R', 'L'];
    for (const q of sides) {
      const arm = E(`arm${q}`), sh = E(`sh${q}`), side = E(`side${q}`);
      if (arm) { if (s.sleeve > 0.02) { T.seam(arm); if (s.topstitch && !knitted) T.stitch(arm, 0.6, st); } else { T.along(arm, 1, (d, _x, at) => { T.lift[at]! += 0.3 * clamp((0.9 - d) * 6); }); T.stitch(arm, 0.8, st); } }
      if (sh) { T.seam(sh, 0.7); if (s.topstitch) T.stitch(sh, 0.5, st); }
      if (side) T.seam(side, 0.7);
    }
    const waistY = Math.min(41, cut.length * 0.6);
    // Yokes and shaping seams
    const wov = s.kind === 'shirt' || s.kind === 'jacket';
    if (wov && s.fabric !== 'knit' && s.fabric !== 'fleece') {
      const W = cut.shoulder / 2 + 6;
      if (!front) { const y = s.kind === 'shirt' ? 11 : 13, l: P2[] = [[-W, y + 0.6], [0, y], [W, y + 0.6]]; T.seam(l, 0.9); if (s.topstitch) T.stitch(l, 0.35, st, 1); if (s.kind === 'shirt') { T.seam([[-1.6, y], [-1.6, y + 26]], 0.5, 0.12); T.seam([[1.6, y], [1.6, y + 26]], 0.5, 0.12); } }
      if (s.kind === 'jacket' && s.fabric === 'denim') {
        const L = cut.length - (s.hem === 'rib' ? 6 : 4.5), a: P2[][] = front ? [[[7, 24], [4.6, L]], [[14.5, 24], [11.5, L]]] : [[[9, 13.5], [6, L]]];
        if (front) { const y: P2[] = [[-W, 22], [W, 22]]; T.seam(y, 0.9); T.stitch(y, 0.35, st, 1); }
        for (const l of a) for (const m of [l, flip(l)]) { T.seam(m, 0.8); T.stitch(m, 0.32, st); }
        if (s.hem !== 'rib') { const y: P2[] = [[-60, L], [60, L]]; T.seam(y, 0.9); T.stitch(y, -0.3, st, 1); T.stitch(y, 0.3, st, 1); }
      }
    }
    if (s.waist === 'seam' && !split && cut.length > waistY + 8) { const l: P2[] = [[-70, waistY], [70, waistY]]; T.seam(l, 0.9); if (s.topstitch) T.stitch(l, 0.35, st, 1); }
    if (s.waist === 'elastic' && !split && cut.length > waistY + 5) { const l: P2[] = [[-70, waistY], [70, waistY]]; T.gather(l, 9, 2.2, 1.5); T.stitch(l, 0.9, st, 1); T.stitch(l, -0.9, st, 1); }
    if (split) { const l = E('hem')!; T.seam(l, 0.9); if (s.waist === 'elastic') T.gather(l, 8, 2, 1.4); }
    // Closures, only on fronts
    if (front) closure(T, panel, E, st, 0, cut.length, s.neck === 'v' || s.neck === 'lapel' || s.neck === 'collar' ? cut.neckDrop : cut.neckDrop);
    if (front) pockets(T, panel, st);
    if (!split) {
      const h = E('hem') ?? [...(E('hemR') ?? []), ...(E('hemL') ?? [])];
      if (s.hem === 'rib') T.rib(h, 6, trim); else if (!(s.kind === 'jacket' && s.fabric === 'denim')) hem(T, h, st, s.hem === 'curved' ? 0.9 : s.kind === 'coat' ? 4 : 2.4);
    }
    // Necklines without a collar. Collars cover theirs.
    const neck = E('neck'), parts = neck ? [neck] : [E('neckR'), E('neckL')].filter((q): q is P2[] => !!q);
    for (const n of parts) {
      if (s.neck === 'crew' && (knitted || s.kind === 'dress' && s.fabric === 'knit')) { T.rib(n, 1.9, trim); if (s.topstitch) T.stitch(n, 2.15, st); }
      else if ((s.neck === 'v' || s.neck === 'scoop' || s.neck === 'boat' || s.neck === 'square') && knitted) { T.rib(n, 1.5, trim, 0.36); if (s.topstitch) T.stitch(n, 1.75, st); }
      else if (s.neck === 'crew' || s.neck === 'v' || s.neck === 'scoop' || s.neck === 'boat' || s.neck === 'square') { T.band(n, 0.8, s.trim !== s.body ? trim : null, 0.35); }
      else T.seam(n, 0.8);
    }
  }
  function closure(T: Table, panel: Part, E: (id: string) => P2[] | undefined, st: RGB, _x: number, bottom: number, drop: number) {
    const y0 = drop - 0.4, end = s.hem === 'rib' && s.front !== 'zip' ? bottom : bottom;
    if (s.front === 'open') { const l = E('cf'); if (l) { T.band(l, 3.4, null, 0.4); T.along(l, 0.4, (d, _q, at) => T.shade(at, 1 - 0.2 * Math.exp(-((d / 0.1) ** 2)))); if (s.topstitch) T.stitch(l, 0.6, st); } return; }
    if (s.front === 'half') {
      const to = Math.min(bottom - 8, drop + 17); T.patch([[-1.6, y0 - 4], [1.6, y0 - 4], [1.6, to], [-1.6, to]], { up: 0.9, stitch: s.topstitch ? st : null });
      const n = s.neck === 'collar' || s.neck === 'band' ? 3 : 3; for (let i = 0; i < n; i++) button(panel.name, 0, drop + 3 + (i * (to - drop - 5.5)) / (n - 1), 0.55);
    }
    if (s.front === 'buttons') {
      const big = s.kind === 'coat' ? 1.35 : s.kind === 'jacket' ? 0.85 : 0.55, w = big > 1 ? 2.6 : 1.7, edge: P2[] = [[-w, y0 - 5], [-w, end + 4]];
      T.patch([[-w, y0 - 5], [w, y0 - 5], [w, end + 6], [-w, end + 6]], { up: 0.9 });
      if (s.topstitch) { T.stitch(edge, -0.4, st, 1); T.stitch([[w, y0 - 5], [w, end + 4]], 0.4, st, 1); }
      const gap = big > 1 ? 13 : 8.8, from = drop + (big > 1 ? 1.8 : 1.6), n = Math.max(2, Math.round((end - 7 - from) / gap) + 1), step = (end - 7 - from) / (n - 1);
      for (let i = 0; i < n; i++) button(panel.name, 0, from + i * step, big);
    }
    if (s.front === 'double') {
      const w = s.kind === 'coat' ? 7.5 : 6, l: P2[] = [[-w - 2, y0 - 2], [-w - 2, end + 4]];
      // One front lies over the other: a clear edge with thickness
      T.along(l, 1.2, (d, _q, at) => { T.lift[at]! += d < 0 ? 1.2 : 0; if (d > 0) T.shade(at, 1 - 0.36 * Math.exp(-((d / 0.2) ** 2))); }, 1);
      if (s.topstitch) T.stitch(l, -0.6, st, 1);
      const from = drop + 1.5, n = s.kind === 'coat' ? 3 : 3, room = Math.min(26, end - from - 14);
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) button(panel.name, q * w, from + (i * room) / Math.max(1, n - 1), s.kind === 'coat' ? 1.3 : 1);
    }
    if (s.front === 'zip') {
      const l: P2[] = [[0, y0 - 5], [0, end + 2]];
      T.along(l, 1.3, (d, q, at) => {
        const tape = clamp((0.95 - d) * T.t + 0.5); if (tape) { T.tint(at, mix(trim, [30, 30, 34], 0.35), tape); T.lift[at]! -= 0.8 * tape; }
        const tooth = clamp((0.3 - d) * T.t + 0.5) * clamp((0.13 - Math.abs(((q / 0.32) % 1) * 0.32 - 0.16)) * T.t + 0.6); if (tooth) { T.tint(at, detail, tooth); T.lift[at]! += 1.2 * tooth; }
        T.shade(at, 1 - 0.3 * Math.exp(-(((d - 1) / 0.1) ** 2)));
      });
      if (s.topstitch) T.stitch(l, 1.35, st);
      spots.push({ panel: panel.name, x: 0, y: drop + 1.6, r: 1, kind: 'pull' });
    }
  }
  function button(panel: string, x: number, y: number, r: number) { spots.push({ panel, x, y, r, kind: s.kind === 'jacket' && denim ? 'snap' : 'button' }); }
  function pockets(T: Table, panel: Part, st: RGB) {
    const hip = Math.min(cut.length - 25, 52), low = Math.max(cut.neckDrop + 20, hip), S = st, wide = s.kind === 'coat' ? 16.5 : 15, x = Math.max(10.5, Math.min(cut.chest / 4 - wide / 2 - 2, 14)), fold = (q: P2[]) => [q, flip(q)];
    if (s.pocket === 'chest') { const q = rounded(9.5, 21, 11, 11.5, 0.6, 1.3); T.patch(q, { up: 1, stitch: S }); const l: P2[] = [[4, 23], [15, 23]]; T.stitch(l, 0, S); }
    if (s.pocket === 'patch') for (const q of fold(rounded(x, low, wide, 17, 2.2))) { T.patch(q, { up: 1.1, stitch: S, twice: denim }); const X = (q[0]![0] + q[1]![0]) / 2; T.stitch([[X - wide / 2, low + 2.4], [X + wide / 2, low + 2.4]], 0, S); }
    if (s.pocket === 'flap') {
      const high = s.kind === 'jacket' && cut.length < 74 && s.neck !== 'lapel', w = high ? 11.5 : wide, X = high ? 11 : x, Y = high ? 22.5 : low;
      for (const q of fold(rounded(X, Y, w, high ? 5 : 5.8, 0.8, high ? 1.6 : 0))) T.patch(q, { up: 1.4, stitch: s.topstitch || high ? S : null });
      if (high) for (const q of [X, -X]) button(panel.name, q, Y + 4.6, 0.8);
    }
    if (s.pocket === 'kangaroo') {
      const bottom = cut.length - (s.hem === 'rib' ? 6 : 2.4), W = Math.min(17, cut.chest / 4 - 5), h = Math.min(20, bottom - cut.neckDrop - 12), slope: P2[] = [];
      for (let i = 0; i <= 8; i++) { const a = i / 8; slope.push([W * 0.6 + (W * 0.4) * ease(a) , bottom - h + (h - 5) * a]); }
      const half: P2[] = [[0, bottom - h], ...slope, [W, bottom]], q: P2[] = [...half, ...flip(half).reverse().slice(0, -1)];
      T.patch(q, { up: 1.6, stitch: S });
      for (const m of fold(slope)) { T.stitch(m, 1.6, S); T.seam(m, 0.5); }
      if (s.front === 'zip') T.along([[0, bottom - h], [0, bottom]], 0.95, (_d, _q, at) => { T.lift[at]! -= 1.4; });
    }
  }
  function sleeve(T: Table, E: (id: string) => P2[] | undefined, st: RGB) {
    const F = E('capF')!, B = E('capB')!, h = E('hem')!, puff = s.sleeveStyle === 'puff', len = h[0]![1];
    T.seam(F); T.seam(B); T.seam(E('inF')!, 0.6); T.seam(E('inB')!, 0.6);
    if (puff) { T.gather(F, 9, 2.6, 1.3); T.gather(B, 9, 2.6, 1.3); T.gather(h, 7, 2.2, 1.3); T.band(h, 1.4, trim, 0.4); return; }
    if (s.cuff === 'rib') { if (len > 14) T.rib(h, 6, trim); else T.rib(h, 1.8, trim, 0.36); }
    else if (s.cuff === 'button' && len > 26) {
      const sx = Math.sign(h[0]![0]) || 1, x = -sx * Math.abs(h[0]![0]) * 0.45; // towards the back of the arm
      T.gather([[-60, len - 6.5], [60, len - 6.5]], 4, 0.9, 1.7);
      T.band(h, 6.5, s.trim !== s.body ? trim : null, 0.9); if (s.topstitch) { T.stitch(h, 6.1, st); T.stitch(h, 0.5, st); }
      T.patch([[x - 1.1, len - 17], [x + 1.1, len - 17], [x + 1.1, len - 6.6], [x - 1.1, len - 6.6]], { up: 0.7, stitch: s.topstitch ? st : null });
      T.along([[x + 1.4 * sx, len - 6.5], [x + 1.4 * sx, len]], 0.4, (d, _q, at) => T.shade(at, 1 - 0.4 * Math.exp(-((d / 0.1) ** 2))));
      spots.push({ panel: sx > 0 ? 'sleeveR' : 'sleeveL', x, y: len - 3.2, r: s.kind === 'coat' ? 0.9 : s.kind === 'jacket' ? 0.8 : 0.5, kind: s.kind === 'jacket' && denim ? 'snap' : 'button' });
    } else if (s.cuff === 'button') { T.band(h, 3.2, s.trim !== s.body ? trim : null, 1.2); }
    else hem(T, h, st, s.kind === 'coat' ? 3.5 : 2.2);
  }
  function skirt(T: Table, panel: Part, E: (id: string) => P2[] | undefined, st: RGB) {
    const topE = E('top')!, h = E('hem')!, W = 3.6, elastic = s.waist === 'elastic';
    if (s.pleats === 'gathered' || elastic) T.gather(topE, 16, 2.6, 1.5);
    for (const c of panel.creases ?? []) T.along(c, 2.4, (d, q, at) => { const k = ease(q / 9) * 0.75 + 0.25; T.lift[at]! += d > 0 ? 2.6 * k * Math.exp(-d / 0.9) : -1.2 * k * Math.exp(d / 0.35); if (d < 0) T.shade(at, 1 - 0.3 * k * Math.exp(d / 0.25)); }, 1);
    T.seam(E('sideR')!, 0.6); T.seam(E('sideL')!, 0.6);
    hem(T, h, st, 3);
    const len = lengthOf([topE[24]!, h[24]!]);
    if (s.front === 'buttons' && panel.side === 'front') {
      T.patch([[-1.8, -1], [1.8, -1], [1.8, len + 1], [-1.8, len + 1]], { up: 0.9, stitch: s.topstitch ? st : null });
      if (!panel.joined || true) { const n = Math.max(3, Math.round((len - 8) / 8.5) + 1); for (let i = 0; i < n; i++) button(panel.name, 0, (panel.joined ? 4 : 1.8) + (i * (len - 8)) / (n - 1), 0.75); }
    }
    if (panel.joined) { T.seam(topE, 0.9); return; }
    T.band(topE, W, trim, 1);
    if (elastic) T.gather(topE, W, 2.4, 0.7); else if (s.topstitch) { T.stitch(topE, W - 0.35, st); T.stitch(topE, 0.35, st); }
  }
  function leg(T: Table, panel: Part, E: (id: string) => P2[] | undefined, st: RGB) {
    const w = E('waist')!, out = E('out')!, h = E('hem')!, rise = E('rise')!, k = panel.half, front = panel.side === 'front', elastic = s.waist === 'elastic', W = 4, len = h[0]![1];
    const a = w[0]!, b = w.at(-1)!, X = (u: number) => b[0] + (a[0] - b[0]) * u, Y = (u: number) => b[1] + (a[1] - b[1]) * u; // u: 0 at the side, 1 at the middle
    T.seam(out, 0.8); T.seam(E('inn')!, 0.7); T.seam(rise, 0.8);
    if (s.topstitch) { T.stitch(out, 0.4, st); T.stitch(rise, 0.4, st); if (!front) T.stitch(rise, 0.95, st); }
    if (s.crease) { const m: P2[] = [[(out.at(-1)![0] + E('inn')!.at(-1)![0]) / 2, len], [(out.at(-1)![0] + E('inn')!.at(-1)![0]) / 2 , -4]]; T.along(m, 1.6, (d, q, at) => { const z = ease((len + 4 - q) / 14); T.lift[at]! += 1.9 * z * Math.exp(-d / 0.45); T.shade(at, 1 + 0.05 * z * Math.exp(-((d / 0.08) ** 2))); }); }
    const hipX = (y: number) => { let i = 0; while (i < out.length - 2 && out[i + 1]![1] < y) i++; const p = out[i]!, q = out[i + 1]!; return p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1] || 1); };
    if (s.legPocket === 'side' || (s.legPocket === 'cargo')) {
      if (front) {
        // Slanted for trousers, scooped for jeans
        const top_ = Y(0.42) + W, down = top_ + 15, l: P2[] = [];
        for (let i = 0; i <= 10; i++) { const q = i / 10, y = top_ + (denim ? 8.5 * q ** 2.2 : 15 * q); l.push([X(0.42) + (hipX(denim ? top_ + 8.5 : down) - X(0.42)) * (denim ? q ** 0.7 : q), y]); }
        T.seam(l, 1.2, 0.18); T.stitch(l, 0.35, st); if (denim) T.stitch(l, 0.95, st);
      } else {
        const cx = X(0.47), y = Y(0.47) + W + (denim ? 4 : 6);
        if (denim || s.legPocket === 'cargo') T.patch(rounded(cx, y, 13, 13, 0.6, 1.6), { up: 1, stitch: st, twice: denim });
        else { T.patch(rounded(cx, y, 12.5, 1.2, 0.1), { up: 0.7, stitch: null }); T.seam([[cx - 6.25, y + 0.6], [cx + 6.25, y + 0.6]], 1.2, 0.1); }
      }
    }
    if (s.legPocket === 'cargo' && len > 30) {
      const y = 9, e = hipX(y), q: P2[] = [[e - k * 0, y], [e + k * 8.5, y], [e + k * 8.5, y + 19], [e, y + 19]]; T.patch(q, { up: 1.8, stitch: st });
      T.patch([[e, y - 1], [e + k * 9, y - 1], [e + k * 9, y + 5], [e, y + 6]], { up: 1.6, stitch: st });
      if (front) button(panel.name, e + k * 5.5, y + 3.4, 0.7);
    }
    // Fly
    if (front && !elastic && s.kind !== 'skirt' && k > 0) { const l: P2[] = [], mid = rise[0]!; for (let i = 0; i <= 12; i++) { const q = i / 12, y = mid[1] + W + 14 * q; l.push([mid[0] - k * 3.6 * Math.sqrt(Math.max(0, 1 - Math.max(0, (q - 0.55) / 0.45) ** 2)), y]); } T.stitch(l, 0, st); }
    if (s.cuff === 'rib' && len > 20 || s.hem === 'rib') T.rib(h, len > 20 ? 6 : 3, trim); else if (s.cuff === 'button' && len > 4) T.band(h, 4, null, 1.2); else hem(T, h, st, len > 30 ? 3 : 2.5);
    if (elastic) { T.band(w, W, trim, 1); T.gather(w, W, 2.4, 0.65); T.gather(w, 14, 1.7, 1.4); if (front && k > 0) return; return; }
    T.band(w, W, trim, 1); if (s.topstitch || denim) { T.stitch(w, W - 0.3, st); T.stitch(w, 0.3, st); }
    for (const u of front ? [0.5] : [0.3, 1]) T.patch([[X(u) - 0.6, Y(u) - 0.2], [X(u) + 0.6, Y(u) - 0.2], [X(u) + 0.6, Y(u) + W + 0.8], [X(u) - 0.6, Y(u) + W + 0.8]], { up: 1.6, colour: trim, stitch: null });
    if (front && k > 0) button(panel.name, X(1) - k * 1.4, Y(1) + W / 2, denim ? 0.85 : 0.75);
  }
  function artwork(T: Table, panel: Part, g: Garment, art: Raster) {
    if (panel.side !== s.artSide || panel.half < 0 && f !== 'legs') return;
    if (f === 'legs') { if (panel.half < 0) return; const e = panel.edges.find((q) => q.id === 'out')!.pts.at(-1)!, i = panel.edges.find((q) => q.id === 'inn')!.pts.at(-1)!, m = (e[0] + i[0]) / 2; T.stamp(art, m + (s.artX - 0.5) * 16, 2 + s.artY * Math.max(4, g.cut.inseam - 8), turnOf(s)); return; }
    if (f === 'dress' && s.waist !== 'none' ? panel.name.startsWith('skirt') : false) return;
    const c = artPlace(g); T.stamp(art, c.x, c.y, turnOf(s));
  }
}
const turnOf = (s: Spec) => ((s.artAngle > 0.5 ? s.artAngle - 1 : s.artAngle) * Math.PI * 2);
/** Width in cm across which artwork can sit. */
export const artWidth = (g: Garment) => { const f = family(g.spec.kind); return f === 'legs' ? 16 : f === 'skirt' ? g.cut.hip / 2 * 0.72 : Math.min(g.cut.chest / 2 * 0.72, 52); };
export function artPlace(g: Garment) {
  const s = g.spec, f = family(s.kind), w = artWidth(g), y0 = f === 'skirt' ? 8 : (s.artSide === 'back' ? g.cut.neckBack : Math.min(g.cut.neckDrop, 16)) + 5, y1 = f === 'skirt' ? g.cut.length - 6 : f === 'dress' ? 40 : g.cut.length - 8;
  return { x: (s.artX - 0.5) * w * 1.15, y: y0 + (y1 - y0) * s.artY };
}

/** The plain cloth itself, before any print. Denim is never one even blue. */
export function lay(T: Table, s: Spec, base: RGB) {
  if (s.fabric === 'denim') T.fill((x, y) => { const k = 0.9 + 0.1 * noise(x * 7, y * 0.5) + 0.1 * noise(x * 16, y * 1.1), w = 0.05 * noise(x * 0.12 + 5, y * 0.1); return mix([base[0] * k, base[1] * k, base[2] * k], [215, 225, 238], w); });
  else T.fill(base);
}
/** Lays a photographed cloth over the piece. Dyed cloth keeps the light and dark of its threads and takes the colour already there. */
export function scan(T: Table, c: Scan, own: boolean) {
  let m0 = 0, m1 = 0, m2 = 0; const n = c.w * c.h;
  for (let i = 0; i < n * 4; i += 4) { m0 += c.rgba[i]!; m1 += c.rgba[i + 1]!; m2 += c.rgba[i + 2]!; }
  m0 /= n; m1 /= n; m2 /= n;
  const kx = c.w / c.wide, ky = c.h / c.tall; if (c.slope) T.slope = new Int8Array(T.w * T.h * 2);
  const dye = own ? 0 : c.dye;
  for (let j = 0, p = 0; j < T.h; j++) for (let i = 0; i < T.w; i++, p += 4) {
    const u = (T.ox + (i + 0.5) / T.t) * kx - 0.5, v = (T.oy + (j + 0.5) / T.t) * ky - 0.5, fu = Math.floor(u), fv = Math.floor(v), au = u - fu, av = v - fv;
    let r = 0, g = 0, b = 0, sx = 0, sy = 0;
    for (let m = 0; m < 4; m++) { const k = ((((fv + (m >> 1)) % c.h) + c.h) % c.h) * c.w + (((fu + (m & 1)) % c.w) + c.w) % c.w, w = (m & 1 ? au : 1 - au) * (m >> 1 ? av : 1 - av); r += w * c.rgba[k * 4]!; g += w * c.rgba[k * 4 + 1]!; b += w * c.rgba[k * 4 + 2]!; if (c.slope) { sx += w * c.slope[k * 2]!; sy += w * c.slope[k * 2 + 1]!; } }
    const R = T.rgba, lum = (r * 0.3 + g * 0.59 + b * 0.11) / (m0 * 0.3 + m1 * 0.59 + m2 * 0.11), ownR = r, ownG = g, ownB = b;
    R[p] = clamp(R[p]! * lum * dye + ownR * (1 - dye), 0, 255); R[p + 1] = clamp(R[p + 1]! * lum * dye + ownG * (1 - dye), 0, 255); R[p + 2] = clamp(R[p + 2]! * lum * dye + ownB * (1 - dye), 0, 255);
    if (T.slope) { T.slope[p >> 1] = sx; T.slope[(p >> 1) + 1] = sy; }
  }
}
