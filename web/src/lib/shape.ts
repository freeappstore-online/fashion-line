/**
 * Turns a design into drawn layers. Everything is drawn on one standing figure, with x = 0 down the
 * middle and y from the crown (40) to the soles (870), so any saved pieces can be worn together.
 */
import { cutOf, nearSliders } from '../engine/cut';
import { family, LENGTH_RANGE, type Form, type Spec } from './model';

export type Pt = [number, number];
export type Run = Pt[];
export type Role = 'body' | 'sleeves' | 'trim' | 'inside';
export type Layer =
  | { t: 'fill'; role: Role; d: string; shade?: 'round' | 'sleeve' | 'none'; tone?: number }
  | { t: 'line'; d: string; look: 'seam' | 'stitch' | 'fold' | 'light' | 'rib' | 'detail' | 'zip' }
  | { t: 'button'; x: number; y: number; r: number }
  | { t: 'art' };
export interface Drawing { back: Layer[]; front: Layer[]; bodyPath: string; box: [number, number, number, number]; artBox: [number, number, number, number]; frame: Frame }
/** Where the drawing's own widths sit, so that it can be brought to the measurements. */
interface Frame { half: (y: number) => number; top: number; hem: number; nx?: number; tx?: number; ty?: number; ay?: number; leg?: number }

export interface BodyForm { neck: number; sh: number; chest: number; waist: number; hip: number; yNeck: number; ySh: number; yArm: number; yWaist: number; yHip: number; yCrotch: number; yKnee: number; yAnkle: number }
export const BODIES: Record<Form, BodyForm> = {
  women: { neck: 15, sh: 57, chest: 46, waist: 35, hip: 52, yNeck: 158, ySh: 177, yArm: 236, yWaist: 336, yHip: 418, yCrotch: 456, yKnee: 634, yAnkle: 822 },
  men: { neck: 19, sh: 70, chest: 57, waist: 47, hip: 51, yNeck: 158, ySh: 179, yArm: 242, yWaist: 346, yHip: 424, yCrotch: 462, yKnee: 638, yAnkle: 822 },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const smax = (a: number, b: number, k = 160) => (a + b + Math.sqrt((a - b) ** 2 + k)) / 2;
const f1 = (n: number) => String(Math.round(n * 10) / 10);
const flip = (run: Run): Run => run.map(([x, y]) => [-x, y] as Pt).reverse();

/** A smooth curve through the points, without the opening move. */
function curve(run: Run): string {
  if (run.length < 3) return run.slice(1).map((p) => `L${f1(p[0])} ${f1(p[1])}`).join('');
  let d = '';
  for (let i = 0; i < run.length - 1; i++) {
    const p0 = run[Math.max(0, i - 1)]!, p1 = run[i]!, p2 = run[i + 1]!, p3 = run[Math.min(run.length - 1, i + 2)]!;
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}
export const open = (run: Run) => `M${f1(run[0]![0])} ${f1(run[0]![1])}${curve(run)}`;
export function closed(...runs: Run[]): string {
  let d = open(runs[0]!);
  let last = runs[0]!.at(-1)!;
  for (const run of runs.slice(1)) {
    if (Math.hypot(run[0]![0] - last[0], run[0]![1] - last[1]) > 0.05) d += `L${f1(run[0]![0])} ${f1(run[0]![1])}`;
    d += curve(run);
    last = run.at(-1)!;
  }
  return `${d}Z`;
}
const both = (run: Run) => open(run) + open(flip(run));

/** The arm, from shoulder (0) to wrist (1). */
export function armAt(b: BodyForm, t: number): { p: Pt; n: Pt } {
  const s: Pt = [b.sh - 9, b.ySh + 8], w: Pt = [b.sh + 37, 456], e: Pt = [b.sh + 21, 326];
  const c: Pt = [2 * e[0] - (s[0] + w[0]) / 2, 2 * e[1] - (s[1] + w[1]) / 2];
  const p: Pt = [(1 - t) ** 2 * s[0] + 2 * t * (1 - t) * c[0] + t * t * w[0], (1 - t) ** 2 * s[1] + 2 * t * (1 - t) * c[1] + t * t * w[1]];
  const dx = 2 * (1 - t) * (c[0] - s[0]) + 2 * t * (w[0] - c[0]), dy = 2 * (1 - t) * (c[1] - s[1]) + 2 * t * (w[1] - c[1]);
  const len = Math.hypot(dx, dy);
  return { p, n: [dy / len, -dx / len] };
}
export const armWidth = (b: BodyForm, t: number) => lerp(b.sh > 60 ? 16 : 13, b.sh > 60 ? 9.5 : 7.5, t);

/** Half-width of the body itself at a height below the armpit. */
export function bodyX(b: BodyForm, y: number): number {
  const marks: Pt[] = [[b.yArm, b.chest], [b.yWaist, b.waist], [b.yHip, b.hip], [b.yCrotch + 30, b.hip - 1], [b.yKnee, b.hip - 14], [900, b.hip - 20]];
  if (y <= b.yArm) return b.chest;
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1]!, z = marks[i]!;
    if (y <= z[0]) return lerp(a[1], z[1], ease((y - a[0]) / (z[0] - a[0])));
  }
  return marks.at(-1)![1];
}

function neckline(kind: Spec['neck'], n: number, y0: number, back: boolean, grow = 0): Run[] {
  const oval = (w: number, d: number): Run[] => {
    const run: Run = [];
    for (let i = 0; i <= 12; i++) { const a = Math.PI * (1 - i / 12); run.push([(w + grow) * Math.cos(a), y0 + (d + grow) * Math.sin(a) ** 0.8]); }
    return [run];
  };
  const wide = { crew: n + 6, v: n + 7, scoop: n + 17, square: n + 21, boat: n + 27, roll: n + 5, band: n + 5, collar: n + 5, lapel: n + 7, hood: n + 7 }[kind];
  if (back) return oval(wide, kind === 'scoop' || kind === 'square' ? 16 : 7);
  switch (kind) {
    case 'v': return [[[-wide - grow, y0], [0, y0 + 62 + grow * 1.6]], [[0, y0 + 62 + grow * 1.6], [wide + grow, y0]]];
    case 'lapel': return [[[-wide, y0], [0, y0 + 104]], [[0, y0 + 104], [wide, y0]]];
    case 'collar': return [[[-wide, y0], [0, y0 + 30]], [[0, y0 + 30], [wide, y0]]];
    case 'square': return [[[-wide - grow, y0], [-wide + 3 - grow, y0 + 44 + grow]], [[-wide + 3 - grow, y0 + 44 + grow], [wide - 3 + grow, y0 + 44 + grow]], [[wide - 3 + grow, y0 + 44 + grow], [wide + grow, y0]]];
    case 'scoop': return oval(wide, 52);
    case 'boat': return oval(wide, 12);
    case 'roll': case 'band': return oval(wide, 12);
    case 'hood': return oval(wide, 24);
    default: return oval(wide, 19);
  }
}

interface Upper { neck: Run[]; shoulder: Run; arm: Run; A: Pt; T: Pt; yN: number; nx: number; half: (y: number) => number }

/** Shoulders, armholes and the sides of a top or a bodice. */
function upper(s: Spec, b: BodyForm, back: boolean, sideBelow: (y: number, waistX: number) => number): Upper {
  const sleeved = s.sleeve > 0.02;
  const outer = s.kind === 'coat' || s.kind === 'jacket' ? 5 : 0;
  const loose = s.fit;
  const neckY = b.yNeck;
  const neck = neckline(s.neck, b.neck, 0, back);
  const nx = neck.at(-1)!.at(-1)![0];
  const T: Pt = sleeved ? [b.sh + 1 + outer * 0.6 + loose * 15, b.ySh + loose * 9 - outer * 0.3] : [Math.max(nx + 9, b.sh - 9 + loose * 6), b.ySh - 5 + loose * 3];
  const shoulderY = (x: number) => lerp(neckY - 1, T[1], Math.max(0, (x - b.neck)) / (T[0] - b.neck));
  const yN = shoulderY(nx);
  for (const run of neck) for (const p of run) p[1] += yN;
  const A: Pt = [b.chest + 2 + outer + loose * 27, b.yArm + (sleeved ? loose * 22 + outer : -8 + loose * 24)];
  const boxy = Math.min(1, loose * 1.5 + outer * 0.03);
  const waistX = lerp(b.waist + 3 + outer, A[0] - 1, boxy);
  const half = (y: number) => {
    if (y <= A[1]) return A[0];
    if (y <= b.yWaist) return lerp(A[0], waistX, ease((y - A[1]) / (b.yWaist - A[1])));
    return sideBelow(y, waistX);
  };
  const arm: Run = sleeved
    ? [T, [Math.min(T[0], A[0]) - 4, lerp(T[1], A[1], 0.5)], [A[0] - 3, A[1] - 7], A]
    : [T, [T[0] - 6, lerp(T[1], A[1], 0.45)], [lerp(T[0], A[0], 0.45) - 1, lerp(T[1], A[1], 0.82)], A];
  return { neck, shoulder: [[nx, yN], T], arm, A, T, yN, nx, half };
}

const sample = (from: number, to: number, x: (y: number) => number, steps = 16): Run =>
  Array.from({ length: steps + 1 }, (_, i) => { const y = lerp(from, to, i / steps); return [x(y), y] as Pt; });

/** A hem from right to left, with the cloth falling in waves when it is full. */
function hemRun(x: number, y: number, arc: number, wave: number, folds: number, curved = false): Run {
  const n = wave > 0.5 ? folds * 8 : 14;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = 1 - (2 * i) / n;
    const rise = curved ? -26 * Math.abs(u) ** 3.2 + 8 : arc * (1 - u * u);
    return [x * u, y + rise + wave * (Math.cos(u * Math.PI * folds) - Math.cos(Math.PI * folds)) * (1 - 0.25 * u * u)] as Pt;
  });
}

interface SleeveShape { d: string; outer: Run; inner: Run; at: (t: number) => { o: Pt; i: Pt; hw: number }; end: number }
function sleeve(s: Spec, b: BodyForm, u: Upper): SleeveShape {
  const end = lerp(0.27, 1.02, s.sleeve);
  const extra = (s.kind === 'coat' || s.kind === 'jacket' ? 5 : 2) + s.sleeveWidth * 17;
  const wide = (t: number) => {
    const k = t / end;
    let w = armWidth(b, t) + extra * (1 - 0.35 * t);
    if (s.sleeveStyle === 'puff') w += (5 + 17 * s.sleeveWidth) * Math.sin(Math.PI * Math.min(1, k ** 0.8)) - extra * 0.75 * ease((k - 0.75) / 0.25);
    if (s.sleeveStyle === 'bell') w += (8 + 26 * s.sleeveWidth) * k ** 3 - extra * 0.4 * (1 - k);
    if (s.sleeveStyle === 'set' && s.cuff !== 'plain' && s.sleeve > 0.6) w -= extra * 0.55 * ease((k - 0.86) / 0.14);
    return w;
  };
  const lift = s.sleeveStyle === 'puff' ? 7 * s.sleeveWidth + 3 : 0;
  const at = (t: number) => {
    const { p, n } = armAt(b, t);
    const hw = wide(t);
    const o = mix([u.T[0], u.T[1]], [p[0] + n[0] * hw, p[1] + n[1] * hw], ease(t / 0.2));
    o[1] -= lift * Math.sin(Math.PI * Math.min(1, t / 0.24));
    const i = mix(u.A, [p[0] - n[0] * hw, p[1] - n[1] * hw], ease((t - 0.1) / 0.2));
    return { o, i, hw };
  };
  const outer: Run = [], inner: Run = [];
  for (let i = 0; i <= 14; i++) outer.push(at((i / 14) * end).o);
  for (let i = 0; i <= 11; i++) inner.push(at(lerp(0.1, end, i / 11)).i);
  const d = closed(outer, [outer.at(-1)!, inner.at(-1)!], [...inner].reverse(), [u.A, [u.A[0] - 16, u.A[1] - 10]], [[u.A[0] - 16, u.A[1] - 10], [u.T[0] - 18, u.T[1] + 9]]);
  return { d, outer, inner, at, end };
}

function add(list: Layer[], ...items: (Layer | false | null | undefined)[]) { for (const item of items) if (item) list.push(item); }
const fill = (role: Role, d: string, shade: 'round' | 'sleeve' | 'none' = 'none', tone = 0): Layer => ({ t: 'fill', role, d, shade, tone });
const line = (look: Extract<Layer, { t: 'line' }>['look'], d: string): Layer => ({ t: 'line', look, d });

/** A band of even height across the garment, such as a waistband or a ribbed hem. */
const band = (x: (y: number) => number, y0: number, y1: number, sag = 0): string =>
  closed([[-x(y0), y0], [0, y0 + sag], [x(y0), y0]], [[x(y0), y0], [x(y1), y1]], [[x(y1), y1], [0, y1 + sag], [-x(y1), y1]], [[-x(y1), y1], [-x(y0), y0]]);
const ribs = (x: number, y0: number, y1: number, gap = 5): string => {
  let d = '';
  for (let i = -x + gap; i < x - 1; i += gap) d += `M${f1(i)} ${f1(y0)}L${f1(i)} ${f1(y1)}`;
  return d;
};

function sleeveLayers(s: Spec, sl: SleeveShape): Layer[] {
  const out: Layer[] = [];
  add(out, fill('sleeves', sl.d + mirrorPath(sl), 'sleeve'));
  const long = sl.end > 0.7;
  if (long) {
    const m = sl.at(0.52), m2 = sl.at(0.6);
    add(out, line('fold', both([m.i, mix(m.i, m.o, 0.35), mix(m.i, m2.o, 0.6)])), line('fold', both([m2.i, mix(m2.i, m2.o, 0.4)])));
    const lo = sl.at(sl.end * 0.82), lo2 = sl.at(sl.end * 0.88);
    add(out, line('fold', both([lo.o, mix(lo.o, lo2.i, 0.45)])));
  }
  if (s.sleeveStyle === 'puff') {
    for (const k of [0.2, 0.4, 0.62, 0.82]) {
      const a = mix(sl.at(0.02).o, sl.at(0.12).i, k), z = mix(sl.at(0.2).o, sl.at(0.26).i, k);
      add(out, line('fold', both([a, mix(a, z, 0.7)])));
      const e = sl.at(sl.end), f = sl.at(sl.end * 0.84);
      add(out, line('fold', both([mix(e.o, e.i, k), mix(f.o, f.i, k)])));
    }
  }
  if (s.sleeveStyle === 'bell') for (const k of [0.3, 0.55, 0.78]) {
    const e = sl.at(sl.end), f = sl.at(sl.end * 0.6);
    add(out, line('fold', both([mix(e.o, e.i, k), mix(f.o, f.i, 0.4 + k * 0.2)])));
  }
  const e = sl.at(sl.end);
  if (s.cuff === 'rib' || s.cuff === 'button') {
    const deep = s.cuff === 'rib' ? 15 : 19;
    const f = sl.at(Math.max(0.1, sl.end - deep / 285));
    const shape: Run[] = [[f.o, e.o], [e.o, e.i], [e.i, f.i], [f.i, f.o]];
    add(out, fill('trim', closed(...shape) + closed(...shape.map((r) => r.map(([x, y]) => [-x, y] as Pt))), 'none'));
    if (s.cuff === 'rib') { let d = ''; for (let k = 0.12; k < 0.95; k += 0.14) d += both([mix(f.o, f.i, k), mix(e.o, e.i, k)]); add(out, line('rib', d)); }
    else if (long) { const m = mix(mix(f.o, f.i, 0.72), mix(e.o, e.i, 0.72), 0.5); add(out, { t: 'button', x: m[0], y: m[1], r: 2 }, { t: 'button', x: -m[0], y: m[1], r: 2 }); }
  } else if (s.topstitch) {
    const f = sl.at(sl.end - 6 / 285);
    add(out, line('stitch', both([f.o, f.i])));
  }
  return out;
}
const mirrorPath = (sl: SleeveShape): string => {
  const m = (run: Run): Run => run.map(([x, y]) => [-x, y] as Pt);
  const A = sl.inner[0]!, T = sl.outer[0]!;
  return closed(m(sl.outer), m([sl.outer.at(-1)!, sl.inner.at(-1)!]), m([...sl.inner].reverse()), m([A, [A[0] - 16, A[1] - 10]]), m([[A[0] - 16, A[1] - 10], [T[0] - 18, T[1] + 9]]));
};

function bow(y: number): string {
  return `M8 ${y}C22 ${y - 12} 34 ${y - 10} 32 ${y + 1}C30 ${y + 8} 18 ${y + 6} 8 ${y}ZM8 ${y}C-6 ${y - 12} -16 ${y - 8} -14 ${y + 2}C-11 ${y + 8} 0 ${y + 6} 8 ${y}ZM6 ${y + 2}C4 ${y + 20} 0 ${y + 32} -5 ${y + 46}L3 ${y + 48}C7 ${y + 32} 10 ${y + 18} 10 ${y + 2}ZM9 ${y + 2}C14 ${y + 18} 17 ${y + 30} 17 ${y + 42}L25 ${y + 40}C22 ${y + 26} 18 ${y + 14} 12 ${y + 1}Z`;
}

function neckLayers(s: Spec, b: BodyForm, u: Upper, isBack: boolean, back: Layer[], front: Layer[]) {
  const y = u.yN, n = b.neck;
  if (s.neck === 'crew' || s.neck === 'v' || s.neck === 'scoop' || s.neck === 'square' || s.neck === 'boat') {
    const wide = s.kind === 'jumper' || s.kind === 'hoodie' ? 9 : 5.5;
    const outer = neckline(s.neck, n, 0, isBack, wide);
    const ox = outer.at(-1)!.at(-1)![0];
    const drop = lerp(0, u.T[1] - y, (ox - u.nx) / (u.T[0] - u.nx));
    for (const run of outer) for (const p of run) p[1] += y + drop * (Math.abs(p[0]) / ox) ** 4;
    add(front, fill('trim', closed(...outer, ...[...u.neck].reverse().map((r) => [...r].reverse()))));
    if (wide > 6) { let d = ''; for (let i = 1; i < 24; i++) { const a = i / 24; const p = along(outer, a), q = along(u.neck, a); d += open([p, q]); } add(front, line('rib', d)); }
    else if (s.topstitch) { const st = neckline(s.neck, n, 0, isBack, wide + 2.5); for (const run of st) for (const p of run) p[1] += y + drop * (Math.abs(p[0]) / ox) ** 4; add(front, line('stitch', st.map(open).join(''))); }
  }
  if (s.neck === 'roll') {
    const w = n + 6, top = y - 27;
    add(back, fill('inside', closed([[-w + 1, top], [0, top - 5], [w - 1, top]], [[w - 1, top], [0, top + 8], [-w + 1, top]])));
    add(front, fill('trim', closed([[-w + 1, top], [0, top + 6], [w - 1, top]], [[w - 1, top], [w, y - 8], [w + 4, y + 2]], [[w + 4, y + 2], [0, y + 15], [-w - 4, y + 2]], [[-w - 4, y + 2], [-w, y - 8], [-w + 1, top]]), 'round'));
    add(front, line('seam', open([[-w - 1, y - 9], [0, y - 1], [w + 1, y - 9]])), line('rib', ribs(w - 1, top + 7, y - 4, 5)));
  }
  if (s.neck === 'band') {
    const w = n + 6;
    add(back, fill('inside', closed([[-w, y + 1], [-w + 1, y - 13], [0, y - 17], [w - 1, y - 13], [w, y + 1]], [[w, y + 1], [0, y + 12], [-w, y + 1]])));
    if (isBack) add(front, fill('trim', closed([[-w + 1, y - 13], [0, y - 10], [w - 1, y - 13]], [[w - 1, y - 13], [w + 1, y + 2]], [[w + 1, y + 2], [0, y + 9], [-w - 1, y + 2]], [[-w - 1, y + 2], [-w + 1, y - 13]])));
    else {
      const half: Run[] = [[[1.5, y + 1], [w * 0.6, y - 4], [w - 1, y - 13]], [[w - 1, y - 13], [w + 2, y + 2]], [[w + 2, y + 2], [w * 0.62, y + 12], [1.5, y + 15]], [[1.5, y + 15], [1.5, y + 1]]];
      add(front, fill('trim', closed(...half) + closed(...half.map((r) => r.map(([x, q]) => [-x, q] as Pt)))));
    }
  }
  if (s.neck === 'collar') {
    const w = n + 5;
    add(back, fill('trim', closed([[-w, y + 2], [-w + 2, y - 13], [0, y - 17], [w - 2, y - 13], [w, y + 2]], [[w, y + 2], [0, y + 8], [-w, y + 2]]), 'none', -0.16));
    if (isBack) add(front, fill('trim', closed([[-w + 2, y - 13], [0, y - 16], [w - 2, y - 13]], [[w - 2, y - 13], [w + 9, y + 9]], [[w + 9, y + 9], [0, y + 15], [-w - 9, y + 9]], [[-w - 9, y + 9], [-w + 2, y - 13]])));
    else {
      const half: Run[] = [[[1, y + 29], [n - 3, y + 4], [w - 2, y - 13]], [[w - 2, y - 13], [w + 8, y - 2], [w + 13, y + 8]], [[w + 13, y + 8], [w + 7, y + 41]], [[w + 7, y + 41], [1, y + 29]]];
      add(front, fill('trim', closed(...half) + closed(...half.map((r) => r.map(([x, q]) => [-x, q] as Pt)))));
      if (s.topstitch) add(front, line('stitch', both([[w + 10, y + 10], [w + 5, y + 37], [5, y + 28]].map((p) => p as Pt).slice(0, 2)) + both([[w + 4, y + 37], [5, y + 27]])));
    }
  }
  if (s.neck === 'lapel') {
    const w = n + 7;
    add(back, fill('trim', closed([[-w, y + 2], [-w + 2, y - 12], [0, y - 16], [w - 2, y - 12], [w, y + 2]], [[w, y + 2], [0, y + 8], [-w, y + 2]]), 'none', -0.16));
    if (isBack) add(front, fill('trim', closed([[-w + 2, y - 12], [0, y - 15], [w - 2, y - 12]], [[w - 2, y - 12], [w + 10, y + 10]], [[w + 10, y + 10], [0, y + 14], [-w - 10, y + 10]], [[-w - 10, y + 10], [-w + 2, y - 12]])));
    else {
      const m = (run: Run[]) => run.map((r) => r.map(([x, q]) => [-x, q] as Pt));
      const lap: Run[] = [[[0, y + 106], [w - 8, y + 34], [w + 1, y + 16]], [[w + 1, y + 16], [w + 14, y + 37]], [[w + 14, y + 37], [w + 27, y + 31]], [[w + 27, y + 31], [w + 18, y + 72], [0, y + 106]]];
      const col: Run[] = [[[w - 2, y - 12], [w - 4, y + 4], [w - 5, y + 27]], [[w - 5, y + 27], [w + 14, y + 37]], [[w + 14, y + 37], [w + 23, y + 20]], [[w + 23, y + 20], [w + 11, y + 2], [w - 2, y - 12]]];
      add(front, fill('trim', closed(...lap) + closed(...m(lap))), fill('trim', closed(...col) + closed(...m(col)), 'none', -0.04));
    }
  }
  if (s.neck === 'hood') {
    const w = n + 7;
    add(back, fill('trim', closed([[-w - 16, y + 12], [-w - 13, y - 20], [-w + 2, y - 37], [0, y - 42], [w - 2, y - 37], [w + 13, y - 20], [w + 16, y + 12]], [[w + 16, y + 12], [0, y + 20], [-w - 16, y + 12]]), 'round', -0.1));
    add(back, fill('inside', closed([[-w - 3, y + 6], [-w - 2, y - 16], [0, y - 31], [w + 2, y - 16], [w + 3, y + 6]], [[w + 3, y + 6], [0, y + 22], [-w - 3, y + 6]])));
    if (isBack) add(front, fill('trim', closed([[-w - 15, y + 4], [-w - 8, y - 22], [0, y - 34], [w + 8, y - 22], [w + 15, y + 4]], [[w + 15, y + 4], [w * 0.6, y + 34], [0, y + 46], [-w * 0.6, y + 34], [-w - 15, y + 4]]), 'round'), line('seam', open([[0, y - 33], [1, y + 5], [0, y + 45]])));
    else {
      const half: Run[] = [[[0, y + 25], [w - 6, y + 17], [w - 1, y - 2], [w + 3, y - 20]], [[w + 3, y - 20], [w + 15, y - 8], [w + 17, y + 12]], [[w + 17, y + 12], [w + 2, y + 30], [0, y + 38]], [[0, y + 38], [0, y + 25]]];
      add(front, fill('trim', closed(...half) + closed(...half.map((r) => r.map(([x, q]) => [-x, q] as Pt)))));
      add(front, line('detail', `M-9 ${f1(y + 33)}C-11 ${f1(y + 56)} -10 ${f1(y + 72)} -12 ${f1(y + 88)}M9 ${f1(y + 33)}C12 ${f1(y + 54)} 10 ${f1(y + 66)} 13 ${f1(y + 80)}`));
    }
  }
}
/** The point a share of the way along a chain of runs. */
function along(runs: Run[], k: number): Pt {
  const pts = runs.flat();
  const i = k * (pts.length - 1), a = Math.floor(i);
  return mix(pts[a]!, pts[Math.min(pts.length - 1, a + 1)]!, i - a);
}

function skirtFolds(s: Spec, yTop: number, yHem: number, xTop: number, half: (y: number) => number): Layer[] {
  const out: Layer[] = [];
  if (s.pleats === 'knife') {
    let d = '', soft = '';
    for (let i = -5; i <= 5; i++) {
      const k = i / 6, run: Run = [];
      for (let j = 0; j <= 6; j++) { const y = lerp(yTop, yHem + 3, j / 6); run.push([half(y) * k, y]); }
      d += open(run);
      soft += closed(run, [...run].reverse().map(([x, y]) => [x + 5 + (y - yTop) * 0.012, y] as Pt));
    }
    add(out, line('seam', d), line('fold', soft));
  } else {
    const folds = Math.round(2 + s.flare * 4);
    let d = '', light = '';
    for (let i = -folds; i <= folds; i++) {
      const k = i / (folds + 0.7);
      if (s.flare < 0.2 && Math.abs(i) !== folds) continue;
      const from = lerp(yTop, yHem, 0.16 + 0.12 * Math.abs(Math.sin(i * 5.3)));
      const run: Run = [];
      for (let j = 0; j <= 5; j++) { const y = lerp(from, yHem - 1, j / 5); run.push([half(y) * k * lerp(0.9, 1, j / 5), y]); }
      if (i % 2 === 0) d += open(run); else light += open(run);
    }
    add(out, line('fold', d), light !== '' && line('light', light));
  }
  if (s.pleats === 'gathered') {
    let d = '';
    for (let i = 0; i < 13; i++) { const k = (i - 6) / 6.6; const len = 14 + 16 * Math.abs(Math.sin(i * 2.1)); d += open([[xTop * k, yTop + 1], [half(yTop + len) * k * 1.02, yTop + len]]); }
    add(out, line('fold', d));
  }
  return out;
}

const box4 = (paths: string[]): [number, number, number, number] => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const d of paths) {
    const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    for (let i = 0; i + 1 < nums.length; i += 2) { x0 = Math.min(x0, nums[i]!); x1 = Math.max(x1, nums[i]!); y0 = Math.min(y0, nums[i + 1]!); y1 = Math.max(y1, nums[i + 1]!); }
  }
  return [x0, y0, x1, y1];
};

function drawUpper(s: Spec, view: 'front' | 'back'): Drawing {
  const b = BODIES[s.form];
  const isBack = view === 'back';
  const isDress = family(s.kind) === 'dress';
  const [l0, l1] = LENGTH_RANGE[s.kind];
  const hemY = lerp(l0, l1, s.length);
  const full = isDress ? s.flare : s.flare * 0.5;
  const loose = s.fit;
  const u = upper(s, b, isBack, (y, waistX) => {
    const down = y - b.yWaist;
    const over = lerp(3, waistX - b.hip, Math.min(1, loose * 1.6));
    const hug = bodyX(b, y) + Math.max(3, over);
    const drape = waistX + down * (0.05 + full * 0.42) * (1 - Math.min(0.28, down / 2400));
    const start = ease(down / 64);
    return lerp(waistX, y > b.yHip && isDress && s.flare < 0.08 ? hug : smax(hug, drape), start);
  });
  const back: Layer[] = [], front: Layer[] = [];
  const hx = u.half(hemY);
  const wave = isDress || s.kind === 'coat' ? full * 7 : 0;
  const folds = Math.round(2 + full * 4);
  const hem = hemRun(hx, hemY, 3 + full * 12, wave, folds, s.hem === 'curved');
  const side = sample(u.A[1], hem[0]![1], u.half, 18);
  const left = (r: Run) => flip(r);
  const whole = closed(...u.neck, u.shoulder, u.arm, side, hem, left(side), left(u.arm), left(u.shoulder));
  const hasSleeve = s.sleeve > 0.02;
  const isOpen = s.front === 'open' && !isBack;
  let bodyPath = whole;

  // The inside of the back, seen through the neck or an open front.
  const backNeck = neckline(s.neck, b.neck, u.yN, true).flat();
  if (isOpen) {
    add(back, fill('inside', closed(backNeck, u.shoulder, u.arm, side, hemRun(hx, hemY - 4, 1, 0, 1), left(side), left(u.arm), left(u.shoulder))));
  } else if (!isBack && ['crew', 'v', 'scoop', 'square', 'boat'].includes(s.neck)) {
    add(back, fill('inside', closed(backNeck, ...[...u.neck].reverse().map((r) => [...r].reverse()))));
    const y = u.yN; add(back, line('seam', `M-6 ${f1(y + 11)}h12v7h-12z`));
  }

  let sl: SleeveShape | null = null;
  if (hasSleeve) { sl = sleeve(s, b, u); add(front, ...sleeveLayers(s, sl)); }

  if (isOpen) {
    const neckPts = u.neck.flat();
    const g0 = s.neck === 'lapel' ? 5 : 8, g1 = 30;
    const yTop = Math.max(...neckPts.map((p) => p[1]));
    const run: Run = neckPts.filter((p) => p[0] >= g0);
    const start: Pt = [g0, s.neck === 'lapel' ? yTop - 5 : yTop];
    const hemHalf = hem.filter((p) => p[0] >= g1);
    const edge: Run = [[g1, hemHalf.at(-1)![1]], [lerp(g1, g0, 0.45), lerp(hemY, yTop, 0.5)], start];
    const part: Run[] = [[start, ...run], u.shoulder, u.arm, side, hemHalf, edge];
    bodyPath = closed(...part) + closed(...part.map((r) => r.map(([x, y]) => [-x, y] as Pt)));
    add(front, fill('body', bodyPath, 'round'));
    const inner = edge.map(([x, y]) => [x + 7, y] as Pt);
    if (s.topstitch) add(front, line('stitch', both(inner)));
  } else add(front, fill('body', whole, 'round'));

  // Where the neckline crosses the middle, whatever its shape.
  const line0 = u.neck.flat();
  const mid = Math.max(u.yN, ...line0.slice(1).flatMap((q, i) => { const p = line0[i]!; return p[0] <= 0 && q[0] >= 0 && q[0] > p[0] ? [lerp(p[1], q[1], -p[0] / (q[0] - p[0]))] : []; }));
  const clear = (y: number) => y > mid + 6;

  // Folds in the cloth
  const wy = b.yWaist;
  if (!isDress) {
    const w = u.half(Math.min(wy, hemY - 20));
    add(front, line('fold', both([[u.A[0] - 4, u.A[1] + 5], [u.A[0] - 15, u.A[1] + 17], [u.A[0] - 24, u.A[1] + 22]])));
    if (hemY > wy + 25) add(front, line('fold', both([[w - 1, wy - 12], [w - 13, wy - 2], [w - 26, wy + 1]]) + both([[w - 1, wy + 9], [w - 10, wy + 15], [w - 18, wy + 16]])));
    if (hemY > 520) add(front, line('fold', both([[hx * 0.62, hemY - 3], [hx * 0.55, hemY - 70], [hx * 0.5, wy + 60]])));
  } else {
    add(front, ...skirtFolds(s, wy, hemY, u.half(wy), u.half));
    add(front, line('fold', both([[b.chest * 0.72, u.A[1] + 42], [b.chest * 0.62, u.A[1] + 66], [b.waist * 0.62, wy - 3]])));
  }
  if (isBack && (s.kind === 'shirt' || s.kind === 'jacket' || s.kind === 'coat')) add(front, line('seam', open([[-u.T[0] + 5, u.T[1] + 25], [0, u.T[1] + 30], [u.T[0] - 5, u.T[1] + 25]])));
  if (isBack && isDress) add(front, line('detail', `M0 ${f1(u.yN + 14)}L0 ${f1(wy + 40)}`));

  add(front, { t: 'art' });

  // Hem
  if (s.hem === 'rib') {
    const deep = 17;
    add(front, fill('trim', closed([[-u.half(hemY - deep), hemY - deep], [0, hemY - deep + 3], [u.half(hemY - deep), hemY - deep]], [[u.half(hemY - deep), hemY - deep], [hx - 3, hemY]], [[hx - 3, hemY], [0, hemY + 4], [-hx + 3, hemY]], [[-hx + 3, hemY], [-u.half(hemY - deep), hemY - deep]])), line('rib', ribs(hx - 3, hemY - deep + 3, hemY + 1)));
  } else if (s.topstitch) add(front, line('stitch', open(hem.map(([x, y]) => [x * 0.99, y - 7] as Pt))));

  // Front fastening
  if (!isBack && !isOpen) {
    const end = s.hem === 'curved' ? hemY + 7 : hemY + 2;
    const from = s.neck === 'roll' ? u.yN + 14 : mid;
    if (s.front === 'half') {
      const to = Math.min(hemY - 30, from + 78);
      add(front, line('seam', `M-6 ${f1(from)}V${f1(to)}H6V${f1(from)}`));
      for (let y = from + 12; y < to - 6; y += 24) add(front, { t: 'button', x: 0, y, r: 2.6 });
    }
    if (s.front === 'buttons') {
      add(front, line('seam', `M7 ${f1(from)}V${f1(end)}`), s.topstitch && line('stitch', `M-7 ${f1(from + 2)}V${f1(end)}`));
      const big = s.kind === 'coat' ? 4.6 : s.kind === 'jacket' || s.kind === 'jumper' ? 3.8 : 2.7;
      const n = Math.max(2, Math.round((end - from - 24) / (big > 3 ? 46 : 36)));
      for (let i = 0; i < Math.min(n, 14); i++) add(front, { t: 'button', x: 0, y: lerp(from + 10, end - (s.hem === 'rib' ? 9 : 26), i / Math.max(1, n - 1)), r: big });
    }
    if (s.front === 'zip') add(front, line('seam', `M-5 ${f1(from)}V${f1(end)}M5 ${f1(from)}V${f1(end)}`), line('zip', `M0 ${f1(from)}V${f1(end)}`), line('detail', `M0 ${f1(from + 4)}v12`));
    if (s.front === 'double') {
      add(front, line('seam', open([[2, from], [23, from + 26], [25, from + 70], [26, end]])));
      const last = Math.min(from + 150, end - 40);
      for (let i = 0; i < 3; i++) { const y = lerp(from + 24, last, i / 2); add(front, { t: 'button', x: -15, y, r: 4.8 }, { t: 'button', x: 15, y, r: 4.8 }); }
    }
  }

  // Waist
  if (s.waist !== 'none' && hemY > wy + 24) {
    if (s.waist === 'seam') add(front, line('seam', open([[-u.half(wy), wy], [0, wy + 4], [u.half(wy), wy]])));
    if (s.waist === 'belt') {
      add(front, fill('trim', band(u.half, wy - 7, wy + 8, 3), 'round'));
      if (!isBack) add(front, fill('trim', bow(wy + 3), 'none', -0.05));
    }
    if (s.waist === 'elastic') { let d = ''; for (let i = -9; i <= 9; i++) d += `M${f1((u.half(wy) - 3) * (i / 9.5))} ${f1(wy - 9 + 5 * Math.abs(Math.sin(i * 3)))}V${f1(wy + 13 - 5 * Math.abs(Math.sin(i * 4)))}`; add(front, line('fold', d), line('stitch', open([[-u.half(wy), wy], [0, wy + 3], [u.half(wy), wy]]))); }
  }

  // Pockets
  if (!isBack && s.pocket !== 'none') {
    const cx = Math.min(u.A[0] - 21, 30);
    if (s.pocket === 'chest' && clear(u.A[1] - 6)) {
      const y = u.A[1] - 8;
      add(front, fill('body', `M${f1(cx - 13)} ${f1(y)}h28v28l-14 7l-14 -7z`), s.topstitch && line('stitch', `M${f1(cx - 13)} ${f1(y + 6)}h28`));
    }
    const low = Math.min(hemY - 58, wy + (isDress ? 34 : 44));
    if ((s.pocket === 'patch' || s.pocket === 'flap') && low > u.A[1] + 24) {
      const w = 34, x = Math.max(isOpen ? 24 : 12, u.half(low) - w - (isDress ? 4 : 9)), h = s.kind === 'coat' ? 46 : 38;
      const at = (sx: number) => `M${f1(sx)} ${f1(low)}h${w}v${h - 5}q0 5 -5 5h-${w - 10}q-5 0 -5 -5z`;
      add(front, fill('body', at(x) + at(-x - w)));
      const flapAt = (sx: number) => `M${f1(sx - 1.5)} ${f1(low - 3)}h${w + 3}v11l-${(w + 3) / 2} 5l-${(w + 3) / 2} -5z`;
      if (s.pocket === 'flap') { add(front, fill('trim', flapAt(x) + flapAt(-x - w))); for (const sx of [x, -x - w]) add(front, { t: 'button', x: sx + w / 2, y: low + 7, r: 2.4 }); }
      else if (s.topstitch) add(front, line('stitch', `M${f1(x)} ${f1(low + 7)}h${w}M${f1(-x - w)} ${f1(low + 7)}h${w}`));
    }
    if (s.pocket === 'kangaroo') {
      const y1 = hemY - (s.hem === 'rib' ? 17 : 8), y0 = Math.max(u.A[1] + 20, y1 - 62), w = Math.min(46, u.half(y1) - 10);
      const split = s.front === 'zip' || s.front === 'buttons' || isOpen;
      const right = `M${split ? 8 : 0} ${f1(y0)}L${f1(w * 0.6)} ${f1(y0)}Q${f1(w * 0.72)} ${f1(lerp(y0, y1, 0.4))} ${f1(w)} ${f1(lerp(y0, y1, 0.55))}L${f1(w)} ${f1(y1)}L${split ? 8 : 0} ${f1(y1)}`;
      const leftP = `L${split ? 8 : 0} ${f1(y0)}Z`;
      const m = `M${split ? -8 : 0} ${f1(y0)}L${f1(-w * 0.6)} ${f1(y0)}Q${f1(-w * 0.72)} ${f1(lerp(y0, y1, 0.4))} ${f1(-w)} ${f1(lerp(y0, y1, 0.55))}L${f1(-w)} ${f1(y1)}L${split ? -8 : 0} ${f1(y1)}`;
      if (split) add(front, fill('body', right + leftP + m + 'Z'));
      else add(front, fill('body', `M${f1(-w * 0.6)} ${f1(y0)}L${f1(w * 0.6)} ${f1(y0)}Q${f1(w * 0.72)} ${f1(lerp(y0, y1, 0.4))} ${f1(w)} ${f1(lerp(y0, y1, 0.55))}L${f1(w)} ${f1(y1)}L${f1(-w)} ${f1(y1)}L${f1(-w)} ${f1(lerp(y0, y1, 0.55))}Q${f1(-w * 0.72)} ${f1(lerp(y0, y1, 0.4))} ${f1(-w * 0.6)} ${f1(y0)}Z`));
    }
  }
  if (s.slit && isDress) add(front, line('detail', open([[hx * 0.46, hemY + 2], [u.half(lerp(wy, hemY, 0.62)) * 0.46, lerp(wy, hemY, 0.6)]])));

  neckLayers(s, b, u, isBack, back, front);

  const all = [...back, ...front].flatMap((l) => (l.t === 'fill' ? [l.d] : []));
  const absolute = all.filter((d) => !/[a-z]/.test(d.replace(/Z/g, '')));
  return { back: back, front: front, bodyPath, box: box4(absolute), artBox: [-u.A[0], u.yN + 6, u.A[0], isDress ? hemY : Math.max(hemY, u.yN + 150)], frame: { half: u.half, top: b.yNeck, hem: hemY, nx: u.nx, tx: u.T[0], ty: u.T[1], ay: u.A[1] } };
}

function drawLower(s: Spec, view: 'front' | 'back'): Drawing {
  const b = BODIES[s.form];
  const isBack = view === 'back';
  const [l0, l1] = LENGTH_RANGE[s.kind];
  // Even the shortest pair keeps a little leg below the crotch.
  const hemY = Math.max(lerp(l0, l1, s.length), family(s.kind) === 'legs' ? b.yCrotch + 4 + s.fit * 20 + 22 : 0);
  const back: Layer[] = [], front: Layer[] = [];
  const isSkirt = s.kind === 'skirt';
  const top = isSkirt ? b.yWaist : lerp(b.yWaist + 34, b.yWaist - 12, s.rise);
  const bandH = s.waist === 'none' && isSkirt ? 9 : 14;
  const slack = 2 + s.fit * 10;
  const waistX = bodyX(b, Math.max(top, b.yWaist)) + 2 + s.fit * 3;
  const yb = top + bandH;
  let bodyPath: string;
  let half: (y: number) => number;
  let leg = 0;

  if (isSkirt) {
    half = (y) => {
      const down = y - top;
      const hug = bodyX(b, y) + slack;
      const drape = waistX + down * (0.03 + s.flare * 0.46) * (1 - Math.min(0.28, down / 2400));
      return lerp(waistX, y > b.yHip && s.flare < 0.08 ? hug : smax(hug, drape), ease(down / 36));
    };
    const hx = half(hemY);
    const full = s.pleats === 'knife' ? 0 : s.flare;
    let hem = hemRun(hx, hemY, 4 + s.flare * 13, full * 7, Math.round(2 + s.flare * 4));
    if (s.pleats === 'knife') { hem = []; for (let i = 6; i > -6; i--) { const k = i / 6, k2 = (i - 1) / 6, y = (u: number) => hemY + (4 + s.flare * 13) * (1 - u * u); hem.push([hx * k, y(k) + 3], [hx * lerp(k, k2, 0.92), y(k2) - 1]); } hem.push([-hx, hemY + 3]); }
    const side = sample(top, hemY, half, 18);
    bodyPath = closed([[-waistX, top], [0, top + 3], [waistX, top]], side, hem, flip(side));
    if (s.pleats === 'knife') bodyPath = `${open([[-waistX, top], [0, top + 3], [waistX, top]])}${curve(side)}${hem.map((p) => `L${f1(p[0])} ${f1(p[1])}`).join('')}${curve(flip(side))}Z`;
    add(back, fill('inside', closed([[-waistX, top], [0, top - 4], [waistX, top]], [[waistX, top], [0, top + 4], [-waistX, top]])));
    add(front, fill('body', bodyPath, 'round'), ...skirtFolds(s, yb, hemY, half(yb), half));
    if (s.slit) add(front, line('detail', open([[hx * 0.46, hemY + 2], [half(lerp(top, hemY, 0.62)) * 0.46, lerp(top, hemY, 0.58)]])));
    if (s.topstitch) add(front, line('stitch', open(hemRun(hx * 0.99, hemY - 7, 4 + s.flare * 13, full * 7, Math.round(2 + s.flare * 4)))));
    if (s.front === 'buttons' && !isBack) for (let y = yb + 14; y < hemY - 8; y += 34) add(front, { t: 'button', x: 0, y, r: 3.4 });
    if (s.front === 'buttons' && !isBack) add(front, line('seam', `M8 ${f1(yb)}V${f1(hemY + 5 + s.flare * 12)}`));
  } else {
    const crotch = b.yCrotch + 4 + s.fit * 20;
    const kneeW = 15 + s.legWidth * 31, hemW = lerp(kneeW * 0.72, kneeW * 1.75, s.legFlare);
    const thigh = Math.max(b.hip / 2 + 1, kneeW * 0.98);
    const cx = (y: number) => lerp(b.hip / 2 + 1, 27, ease((y - crotch) / (b.yKnee - crotch))) + Math.max(0, (hemW + kneeW) / 2 - 27) * 0.55 * ease((y - crotch) / 160);
    const legW = (y: number) => {
      const t = (y - crotch) / (b.yKnee - crotch);
      if (t <= 1) return lerp(thigh, kneeW, ease(t));
      return lerp(kneeW, hemW, ((y - b.yKnee) / (836 - b.yKnee)) ** 1.25);
    };
    const shortHem = hemY < b.yKnee ? s.legFlare * 9 : 0;
    const out = (y: number) => (y < b.yHip ? lerp(waistX, b.hip + slack, ease((y - top) / (b.yHip - top))) : y < crotch ? lerp(b.hip + slack, smax(cx(crotch) + legW(crotch), b.hip + slack, 20), ease((y - b.yHip) / (crotch - b.yHip))) : smax(cx(y) + legW(y) + shortHem * ((y - crotch) / Math.max(1, hemY - crotch)), lerp(b.hip + slack, 0, ease((y - crotch) / 150)), 30));
    const inn = (y: number) => Math.max(1 + Math.min(5, (y - crotch) * 0.05), lerp(0.8, cx(y) - legW(y), ease((y - crotch) / 60)));
    half = out;
    const outer = sample(top, hemY, out, 22), inner = sample(crotch, hemY, inn, 18);
    const ho = out(hemY), hi = inn(hemY);
    const bottom: Run = [[ho, hemY], [(ho + hi) / 2, hemY + 3], [hi, hemY]];
    const up: Run = [...inner].reverse();
    bodyPath = `${closed([[-waistX, top], [0, top + 3], [waistX, top]], outer, bottom, up, [[1, crotch], [-1, crotch]], flip(up), flip(bottom), flip(outer))}`;
    add(back, fill('inside', closed([[-waistX, top], [0, top - 4], [waistX, top]], [[waistX, top], [0, top + 4], [-waistX, top]])));
    add(front, fill('body', bodyPath, 'round'));
    add(front, line('fold', both([[2, crotch + 2], [18, crotch - 8], [34, crotch - 11]]) + both([[3, crotch + 12], [16, crotch + 8], [28, crotch + 10]])));
    if (hemY > b.yKnee + 30) add(front, line('fold', both([[inn(b.yKnee) + 1, b.yKnee], [cx(b.yKnee) - 4, b.yKnee + 6], [cx(b.yKnee) + 6, b.yKnee + 5]]) + both([[out(b.yKnee + 14) - 1, b.yKnee + 14], [cx(b.yKnee) + 9, b.yKnee + 22]]) + both([[inn(hemY - 24) + 1, hemY - 24], [cx(hemY) + 2, hemY - 16]])));
    if (s.crease) add(front, line('light', both(sample(yb + 26, hemY - 1, (y) => (out(y) + (y > crotch ? inn(y) : 2)) / 2, 8))), line('fold', both(sample(yb + 26, hemY - 1, (y) => (out(y) + (y > crotch ? inn(y) : 2)) / 2 + 1.4, 8))));
    if (!isBack) {
      add(front, line('seam', `M0 ${f1(top)}V${f1(crotch)}`));
      if (s.waist !== 'elastic') add(front, line('stitch', `M9 ${f1(yb)}V${f1(crotch - 34)}Q9 ${f1(crotch - 20)} 1 ${f1(crotch - 15)}`));
      if (s.legPocket !== 'none') { const p: Run = [[waistX * 0.56, yb], [waistX * 0.68, yb + 20], [out(yb + 36) - 0.5, yb + 34]]; add(front, line('seam', both(p)), s.topstitch && line('stitch', both(p.map(([x, y]) => [x - 2.5, y + 2.5] as Pt)))); }
    } else {
      add(front, line('seam', `M0 ${f1(top)}V${f1(crotch)}`), line('seam', both([[0, yb + 24], [out(yb + 14), yb + 13]])));
      if (s.legPocket !== 'none') { const x = 12, y = yb + 32; const q = (sx: number) => `M${sx} ${f1(y)}h26v24l-13 7l-13 -7z`; add(front, fill('body', q(x) + q(-x - 26)), s.topstitch && line('stitch', `M${x} ${f1(y + 5)}h26M${-x - 26} ${f1(y + 5)}h26`)); }
    }
    if (s.legPocket === 'cargo' && hemY > crotch + 95) {
      const y = crotch + 34, w = 25, x = out(y + 15) - w + 3;
      const q = (sx: number) => `M${f1(sx)} ${f1(y)}h${w}v36h-${w}z`, f = (sx: number) => `M${f1(sx - 1.5)} ${f1(y - 4)}h${w + 3}v12h-${w + 3}z`;
      add(front, fill('body', q(x) + q(-x - w)), fill('trim', f(x) + f(-x - w)), { t: 'button', x: x + w / 2, y: y + 3, r: 2 }, { t: 'button', x: -x - w / 2, y: y + 3, r: 2 });
    }
    if (s.hem === 'rib') { const f = (y: number): [number, number] => [out(y), inn(y)]; const [a, c] = f(hemY - 16); const cuff: Run[] = [[[a, hemY - 16], [ho - 2, hemY - 1]], [[ho - 2, hemY - 1], [(ho + hi) / 2, hemY + 4], [hi + 2, hemY]], [[hi + 2, hemY], [c, hemY - 16]], [[c, hemY - 16], [a, hemY - 16]]]; add(front, fill('trim', closed(...cuff) + closed(...cuff.map((r) => r.map(([x, y]) => [-x, y] as Pt))))); }
    else if (s.topstitch) add(front, line('stitch', both([[ho - 1, hemY - 9], [(ho + hi) / 2, hemY - 4], [hi + 1, hemY - 7]])));
    leg = ho - hi;
  }

  // Waistband
  if (s.waist === 'elastic') {
    add(front, fill('trim', band(half, top, yb, 3), 'round'));
    add(front, line('rib', ribs(waistX - 1, top + 4, yb + 2, 4)));
    if (!isBack && !isSkirt) add(front, line('detail', `M-5 ${f1(yb)}C-9 ${f1(yb + 14)} -7 ${f1(yb + 24)} -10 ${f1(yb + 34)}M5 ${f1(yb)}C10 ${f1(yb + 12)} 7 ${f1(yb + 20)} 11 ${f1(yb + 30)}`));
  } else {
    add(front, fill('trim', band(half, top, yb, 3), 'round'));
    if (s.waist === 'belt' && !isBack) add(front, fill('trim', bow(yb - 4), 'none', -0.05));
    else if (!isSkirt) { let d = ''; for (const k of [0.45, 0.86]) d += `M${f1(waistX * k)} ${f1(top - 1)}v${bandH + 5}M${f1(-waistX * k)} ${f1(top - 1)}v${bandH + 5}`; add(front, line('detail', d), !isBack && { t: 'button', x: 0, y: top + bandH / 2 + 3, r: 3 }); }
  }
  add(front, { t: 'art' });
  const all = [...back, ...front].flatMap((l) => (l.t === 'fill' ? [l.d] : [])).filter((d) => !/[a-z]/.test(d));
  return { back, front, bodyPath, box: box4(all), artBox: [-half(b.yHip), yb + 4, half(b.yHip), hemY], frame: { half, top, hem: hemY, leg } };
}

/** The same top cut off at the waistband, for wearing it tucked in. */
export function tuck(top: Spec, bottom: Spec): Spec {
  const b = BODIES[top.form];
  const waist = bottom.kind === 'skirt' ? b.yWaist : lerp(b.yWaist + 34, b.yWaist - 12, bottom.rise);
  const [l0, l1] = LENGTH_RANGE[top.kind];
  return { ...top, length: Math.min(top.length, (waist + 9 - l0) / (l1 - l0)), hem: 'plain', topstitch: false, waist: 'none', fit: Math.min(top.fit, 0.55) };
}

/** Moves every point of a path. Small parts drawn with relative steps, such as pockets, keep their shape. */
function remap(d: string, at: (x: number, y: number) => Pt, k: number): string {
  let x = 0, y = 0, sx = 0, sy = 0, [px, py] = at(0, 0), out = '';
  for (const [, c, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = rest!.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g)?.map(Number) ?? [], C = c!.toUpperCase();
    if (C === 'Z') { out += 'Z'; x = sx; y = sy; [px, py] = at(x, y); continue; }
    if (c !== C) {
      const step = C === 'H' ? n.map((v): Pt => [v, 0]) : C === 'V' ? n.map((v): Pt => [0, v]) : Array.from({ length: n.length / 2 }, (_, i): Pt => [n[i * 2]!, n[i * 2 + 1]!]);
      out += (C === 'H' || C === 'V' ? 'l' : c) + step.map(([a, b]) => `${f1(a * k)} ${f1(b * k)}`).join(' ');
      const jump = C === 'C' ? 3 : C === 'Q' ? 2 : 1;
      step.forEach(([a, b], i) => { if (i % jump === jump - 1) { x += a; y += b; px += a * k; py += b * k; } });
    } else {
      const pts = C === 'H' ? n.map((v): Pt => [v, y]) : C === 'V' ? n.map((v): Pt => [x, v]) : Array.from({ length: n.length / 2 }, (_, i): Pt => [n[i * 2]!, n[i * 2 + 1]!]);
      // Straight runs get a few stops, so that they follow the shape they lie on.
      if (C === 'L' || C === 'H' || C === 'V') { out += 'L'; for (const [a, b] of pts) { for (let i = 1; i <= 4; i++) out += pair(at(lerp(x, a, i / 4), lerp(y, b, i / 4))); x = a; y = b; } }
      else { out += C + pts.map(([a, b]) => pair(at(a, b))).join(''); const l = pts.at(-1); if (l) [x, y] = l; }
      [px, py] = at(x, y);
    }
    if (C === 'M') { sx = x; sy = y; }
  }
  return out;
}
const pair = (p: Pt) => `${f1(p[0])} ${f1(p[1])} `;
/** Units of the drawing to a centimetre. */
/** A smooth line through a few points that never swings past them. */
function glide(p: Pt[]): (y: number) => number {
  const n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i]![1]) / (q[0] - p[i]![0]));
  const m = p.map((_, i) => { const a = d[i - 1], z = d[i]; return a === undefined ? z! * 1.3 : z === undefined ? a : a * z <= 0 ? 0 : (2 * a * z) / (a + z); });
  return (y) => {
    if (y <= p[0]![0]) return p[0]![1];
    if (y >= p[n - 1]![0]) return p[n - 1]![1];
    let i = 0; while (y > p[i + 1]![0]) i++;
    const h = p[i + 1]![0] - p[i]![0], t = (y - p[i]![0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i]![1] + (t3 - 2 * t2 + t) * h * m[i]! + (3 * t2 - 2 * t3) * p[i + 1]![1] + (t3 - t2) * h * m[i + 1]!;
  };
}
export const PER_CM = 4.65;
/** The technical drawing, in the proportions of the garment lying flat: its widths and lengths are the ones in the size chart. */
export function draw(given: Spec, view: 'front' | 'back' = 'front'): Drawing {
  const s = nearSliders(given), f = family(s.kind), cut = cutOf(given), up = f === 'top' || f === 'dress', b = BODIES[s.form];
  const raw = (z: Spec) => (up ? drawUpper(z, view) : drawLower(z, view)), U = PER_CM;
  let first = raw(s);
  const fr = first.frame, ky = ((f === 'legs' ? cut.rise + cut.inseam : cut.length) * U) / (fr.hem - fr.top), flat = (round: number) => (round / 4) * U;
  const base = up ? flat(cut.chest) / fr.half(fr.ay!) : flat(cut.hip) / fr.half(b.yHip);
  // A sleeve hangs outwards on a flat garment, so its own length sets how far down the arm it is drawn.
  if (up && s.sleeve > 0.02) {
    const from = armAt(b, 0).p, long = (t: number) => { const { p } = armAt(b, t); return Math.hypot((p[0] - from[0]) * base, (p[1] - from[1]) * ky); };
    let a = 0.1, z = 1.8; for (let i = 0; i < 18; i++) { const c = (a + z) / 2; if (long(c) < cut.sleeve * U) a = c; else z = c; }
    first = raw({ ...s, sleeve: Math.max(0.03, (a - 0.27) / 0.75) });
  }
  // A very full hem would lie wider than any page, so past a point it is drawn falling in folds.
  const wide = flat(cut.hem), hem = f === 'legs' ? 0 : wide > 170 ? 170 + (wide - 170) * 0.45 : wide;
  const legEdge = f === 'legs' ? fr.half(fr.hem) * ((cut.legHem / 2) * U) / fr.leg! : 0;
  const marks: Pt[] = up
    ? [[fr.ay!, flat(cut.chest)], ...(b.yWaist < fr.hem - 25 ? [[b.yWaist, flat(cut.waist)] as Pt] : []), ...(f === 'dress' || s.kind === 'coat' ? [[b.yHip, flat(cut.hip)] as Pt] : []), [fr.hem, hem]]
    : f === 'skirt' ? [[fr.top, flat(cut.waist)], [b.yHip, flat(cut.hip)], [fr.hem, hem]]
      : [[fr.top, flat(cut.waist)], [b.yHip, flat(cut.hip)], ...(fr.hem > b.yKnee + 40 ? [[b.yKnee, legEdge + ((cut.knee - cut.legHem) / 4) * U] as Pt] : []), [fr.hem, legEdge]];
  const rates = marks.map(([y, w]): Pt => [y, w / fr.half(y)]);
  const side = up ? null : glide(marks);
  const rate = (y: number) => { if (side) return side(y) / fr.half(y); if (y <= rates[0]![0]) return rates[0]![1]; for (let i = 1; i < rates.length; i++) { const a = rates[i - 1]!, z = rates[i]!; if (y <= z[0]) return lerp(a[1], z[1], ease((y - a[0]) / (z[0] - a[0]))); } return rates.at(-1)![1]; };
  const nx = fr.nx ?? 1, neck = (cut.neckWidth / 2) * U, sh = Math.max(neck + 12, (cut.shoulder / 2) * U);
  const at = (x: number, y: number): Pt => {
    const m = Math.abs(x), h = fr.half(y), low = m <= h ? m * rate(y) : h * rate(y) + (m - h) * base;
    let w = low;
    if (up && y < fr.ay!) { const top = m <= nx ? (m / nx) * neck : m <= fr.tx! ? lerp(neck, sh, (m - nx) / (fr.tx! - nx)) : sh + (m - fr.tx!) * base; w = lerp(top, low, ease((y - fr.ty!) / (fr.ay! - fr.ty!))); }
    return [Math.sign(x) * w, fr.top + (y - fr.top) * ky];
  };
  const go = (d: string) => remap(d, at, 1.35), layers = (list: Layer[]): Layer[] => list.map((l) => { if (l.t === 'fill' || l.t === 'line') return { ...l, d: go(l.d) }; if (l.t !== 'button') return l; const [x, y] = at(l.x, l.y); return { ...l, x, y, r: l.r * 1.25 }; });
  const back = layers(first.back), front = layers(first.front), [ax, ay, ax1, ay1] = first.artBox;
  const paths = [...back, ...front].flatMap((l) => (l.t === 'fill' && !/[a-z]/.test(l.d) ? [l.d] : []));
  return { back, front, bodyPath: go(first.bodyPath), box: box4(paths), artBox: [ax * base, at(0, ay)[1], ax1 * base, at(0, ay1)[1]], frame: first.frame };
}
