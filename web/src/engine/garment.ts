/** Cuts a design out of the real pattern blocks and says where each piece sits on the mannequin before it falls. */
import { family, type Spec } from '../lib/model';
import { bodyFor, type Measures } from '../pattern/measures';
import { ringAt, SHAPES, type BodyShape, type Vec } from './body';
import { cutOf, type Cut } from './cut';
import { block, legs, type Half } from './draft';
import type { Edge, P2, Panel, Pattern, Seam } from './mesh';
import type { Cloth } from './drape';

export interface Part extends Panel {
  zone: 'body' | 'sleeve' | 'leg' | 'hood';
  side: 'front' | 'back' | 'sleeve' | 'hood';
  /** -1 the left half of the picture, 1 the right half, 0 both */
  half: -1 | 0 | 1;
  /** Pressed pleats, from the waist to the hem. */ creases?: P2[][];
  /** A skirt sewn to a bodice has no waistband. */ joined?: boolean;
}
export interface Garment { pattern: Pattern & { panels: Part[] }; cut: Cut; cloth: Cloth; spec: Spec }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
const mirror = (pts: P2[]): P2[] => pts.map(([x, y]) => [-x, y]);
/** A smooth line through marks, read at any height, that never overshoots them. */
export function through(marks: P2[]): (y: number) => number {
  const n = marks.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((marks[i + 1]![1] - marks[i]![1]) / (marks[i + 1]![0] - marks[i]![0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!));
  return (y) => {
    if (y <= marks[0]![0]) return marks[0]![1];
    if (y >= marks[n - 1]![0]) return marks[n - 1]![1];
    let i = 0; while (y > marks[i + 1]![0]) i++;
    const h = marks[i + 1]![0] - marks[i]![0], t = (y - marks[i]![0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * marks[i]![1] + (t3 - 2 * t2 + t) * h * m[i]! + (3 * t2 - 2 * t3) * marks[i + 1]![1] + (t3 - t2) * h * m[i + 1]!;
  };
}

/** The mannequin's own measurements, for the pattern library. */
const own = new Map<string, Measures>();
export function mannequin(form: Spec['form']): Measures {
  let m = own.get(form);
  if (!m) { const b = SHAPES[form]; own.set(form, m = bodyFor(form, b.bust, { waist: b.waist, seat: b.hips, shoulderToShoulder: b.shoulderSpan, hpsToWaistBack: b.hps - b.waistY, waistToFloor: b.waistY })); }
  return m;
}

/* ---------- where pieces start ---------- */

/** An oval of a given quarter length, in the proportions of the body there. */
function oval(b: BodyShape, y: number, quarter: number) {
  const r = ringAt(b, Math.max(b.rings[0]![0], Math.min(b.bustY + 5, y))), k = Math.max(1.03, (quarter * 4) / (Math.PI * 2 * Math.sqrt((r.a * r.a + r.b * r.b) / 2)));
  return { a: r.a * k, b: r.b * k, z: r.z };
}
function round(b: BodyShape, y: number, quarter: number, share: number, front: boolean): Vec {
  const o = oval(b, y, quarter), t = (share * Math.PI) / 2;
  return [o.a * Math.sin(t), y, o.z + o.b * Math.cos(t) * (front ? 1 : -1)];
}

/* ---------- tops and bodices ---------- */

export interface Drawn { spec: Spec; cut: Cut; b: BodyShape }
/** The front or back neckline from the middle to the shoulder, cm. */
export function neckline(d: Drawn, h: Half, back: boolean): P2[] {
  const { cut, spec } = d, dx = h.tip[0] - h.hps[0], dy = h.tip[1] - h.hps[1], w = Math.min(cut.neckWidth / 2, h.tip[0] - 3), t = (w - h.hps[0]) / dx, H: P2 = [w, h.hps[1] + dy * t], drop = back ? cut.neckBack : cut.neckDrop, y0 = Math.max(drop, H[1] + 0.8);
  const out: P2[] = [];
  if (!back && (spec.neck === 'v' || spec.neck === 'lapel')) for (let i = 0; i <= 14; i++) { const q = i / 14; out.push([w * (q + 0.09 * Math.sin(q * Math.PI)), lerp(y0, H[1], q)]); }
  else if (!back && spec.neck === 'square') { out.push([0, y0]); for (let i = 1; i <= 6; i++) out.push([(w - 0.9) * (i / 6), y0 - 0.25 * (i / 6) ** 2]); for (let i = 1; i <= 8; i++) out.push([w - 0.9 + 0.9 * (i / 8), lerp(y0 - 0.25, H[1], i / 8)]); }
  else { const p = back ? 0.62 : spec.neck === 'boat' ? 0.55 : 0.92; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; out.push([w * Math.sin(a) ** (back ? 0.9 : 1), lerp(H[1], y0, Math.cos(a) ** p)]); } }
  out[out.length - 1] = H;
  return out;
}

const RIB = 1.9;
/** Distance to the nearest point of a line. */
export function away(line: P2[], x: number, y: number): number {
  let best = 1e9;
  for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!, ux = b[0] - a[0], uy = b[1] - a[1], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1)); best = Math.min(best, Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t)); }
  return best;
}

export const CLOTHS: Record<Spec['fabric'], Cloth> = {
  cotton: { stiff: 0.2, give: 0.12, thick: 0.25, grip: 0.35 }, linen: { stiff: 0.32, give: 0.04, thick: 0.25, grip: 0.35 }, denim: { stiff: 0.62, give: 0.02, thick: 0.4, grip: 0.45 },
  knit: { stiff: 0.42, give: 0.4, thick: 0.6, grip: 0.5 }, corduroy: { stiff: 0.5, give: 0.04, thick: 0.45, grip: 0.5 }, leather: { stiff: 0.75, give: 0.02, thick: 0.5, grip: 0.5 },
  silk: { stiff: 0.05, give: 0.08, thick: 0.2, grip: 0.15 }, fleece: { stiff: 0.45, give: 0.25, thick: 0.6, grip: 0.5 },
  tweed: { stiff: 0.55, give: 0.06, thick: 0.6, grip: 0.5 }, velvet: { stiff: 0.3, give: 0.06, thick: 0.45, grip: 0.45 }, herringbone: { stiff: 0.5, give: 0.05, thick: 0.5, grip: 0.5 }, own: { stiff: 0.3, give: 0.06, thick: 0.3, grip: 0.4 },
};

export function garment(spec: Spec): Garment {
  const cut = cutOf(spec), b = SHAPES[spec.form], d: Drawn = { spec, cut, b }, f = family(spec.kind);
  const panels: Part[] = [], seams: Seam[] = [];
  if (f === 'top' || f === 'dress') tops(d, panels, seams);
  else if (f === 'skirt') skirt(d, panels, seams, cut.length, b.waistY, false);
  else trousers(d, panels, seams);
  return { pattern: { panels, seams }, cut, cloth: CLOTHS[spec.fabric], spec };
}

function tops(d: Drawn, panels: Part[], seams: Seam[]) {
  const { spec, cut, b } = d, m = mannequin(spec.form), arm = cut.sleeve > 0;
  const B = block(m, { chest: cut.chest / b.bust - 1, biceps: cut.bicep / (m.biceps! / 10) - 1, cuff: 0.2, shoulder: cut.shoulder / b.shoulderSpan - 1, depth: arm ? 0.02 + spec.fit * 0.1 : -0.04 + spec.fit * 0.06 });
  const waistAt = b.hps - b.waistY, split = spec.kind === 'dress' && spec.waist !== 'none', L = split ? waistAt + 1 : cut.length;
  const under = B.front.under, Q = cut.chest / 4;
  // Side seam: chest, waist, hip and hem, a quarter each
  const marks: P2[] = [[under[1], Q]];
  if (split) marks.push([L, cut.waist / 4]);
  else {
    if (L > waistAt + 4) marks.push([waistAt, cut.waist / 4]);
    if (spec.kind === 'dress' && L > waistAt + 26) marks.push([waistAt + 20, cut.hip / 4]);
    marks.push([Math.max(L, under[1] + 4), cut.hem / 4]);
  }
  const half = through(marks), open = spec.front === 'open';
  for (const side of ['front', 'back'] as const) {
    const h = B[side], front = side === 'front', neck = neckline(d, h, !front), H = neck.at(-1)!;
    // Sleeveless pieces are cut in from the shoulder.
    const inset = arm ? 0 : 2.6 - spec.fit, slope = (h.tip[1] - h.hps[1]) / (h.tip[0] - h.hps[0]), tip: P2 = [Math.max(H[0] + 2.4, h.tip[0] - inset), 0];
    tip[1] = h.hps[1] + slope * (tip[0] - h.hps[0]);
    const cutIn = h.tip[0] - tip[0], armhole: P2[] = h.arm.map(([x, y]) => [x - cutIn * (1 - ease((y - h.tip[1]) / (h.under[1] - h.tip[1]))) + (Q - h.under[0]) * ease((y - h.under[1] + 6) / 6), y]);
    armhole[0] = tip; armhole[armhole.length - 1] = [Q, h.under[1]];
    const y0 = h.under[1], sidePts: P2[] = [];
    const n = Math.max(3, Math.round((L - y0) / 2));
    const tail = spec.hem === 'curved' && !split ? Math.min(7, (L - y0) * 0.25) : 0, end = L - tail;
    for (let i = 0; i <= n; i++) { const y = lerp(y0, end, i / n); sidePts.push([half(y), y]); }
    const W = sidePts.at(-1)![0], hem: P2[] = [];
    // The hem dips a little in the middle so that it hangs level, as real pieces do.
    for (let i = 0; i <= 24; i++) { const u = 1 - i / 24; hem.push([W * u, L - tail * ease((u - 0.25) / 0.75) + (split ? 0 : (cut.hem / 4 - Q > 4 ? (Math.min(6, (cut.hem / 4 - Q) * 0.18)) * (1 - u * u) - Math.min(6, (cut.hem / 4 - Q) * 0.18) : 0))]); }
    hem[0] = sidePts.at(-1)!;
    const shoulder: P2[] = [H, tip];
    const ribbed = spec.hem === 'rib' && !split ? 6 : 0, neckRib = spec.neck === 'crew' && ['tee', 'jumper', 'hoodie', 'dress'].includes(spec.kind) ? RIB : 0;
    const fullNeck = [...mirror(neck).reverse(), ...neck.slice(1)];
    const place = (x: number, y: number): Vec => {
      const Y = b.hps - y, s = Math.sign(x), ax = Math.abs(x);
      if (y >= y0) { const w = Math.max(1, half(y)), p = round(b, Y, w, Math.min(1, ax / w), front); return [p[0] * s, Y + (0), p[2]]; }
      const p = round(b, b.hps - y0, Q, Math.min(1, ax / Q), front), up = clamp((y0 - y) / (y0 - 2)), topY = h.hps[1] + slope * Math.max(0, ax - h.hps[0]), room = clamp((y - topY) / 9) ** 0.5;
      const X = lerp(p[0], ax, ease(up * 1.3)), zs = ringAt(b, b.hps - 5).z;
      return [X * s, Y + 0.9 * up, lerp(zs, p[2], room)];
    };
    const drawn = !split && L > waistAt + 5 && (spec.waist === 'belt' || spec.waist === 'elastic') ? Math.min(1, (b.waist * (spec.waist === 'belt' ? 1.16 : 1.2) + (spec.kind === 'coat' || spec.kind === 'jacket' ? 7 : 0)) / 4 / half(waistAt)) : 1;
    const tight = ribbed || neckRib || drawn < 1 ? (x: number, y: number): [number, number] => {
      let kx = 1, ky = 1;
      if (ribbed && y > L - ribbed) kx = 0.86;
      if (drawn < 1 && Math.abs(y - waistAt) < 2.6) kx = drawn;
      if (neckRib) { const q = away(fullNeck, x, y); if (q < neckRib) { kx = 0.95; ky = 0.95; } }
      return [kx, ky];
    } : undefined;
    const R: Edge[] = [{ id: 'shR', pts: shoulder }, { id: 'armR', pts: armhole }, { id: 'sideR', pts: sidePts }];
    const Lf: Edge[] = [{ id: 'sideL', pts: mirror(sidePts), rev: true }, { id: 'armL', pts: mirror(armhole), rev: true }, { id: 'shL', pts: mirror(shoulder), rev: true }];
    // The shoulders carry the weight. A cut waist seam sits at the waist.
    const hold = (x: number, y: number) => { const over = y - (h.hps[1] + slope * Math.max(0, Math.abs(x) - h.hps[0])); return over < 2.2 && Math.abs(x) < tip[0] - 0.5 ? 0.8 : 0; };
    const base = { place, tight, hold, zone: 'body' as const, side };
    if (front && open) {
      const mid = neck[0]!, bottom = hem.at(-1)!, line: P2[] = [bottom, mid];
      // Open fronts hang a little apart.
      const shift = (s: number) => (x: number, y: number): Vec => { const p = place(x, y); return [p[0] + s * 0.6, p[1], p[2]]; };
      panels.push({ ...base, name: 'frontR', half: 1, place: shift(1), edges: [{ id: 'neckR', pts: neck }, ...R, { id: 'hemR', pts: hem }, { id: 'cf', pts: line }] });
      panels.push({ ...base, name: 'frontL', half: -1, place: shift(-1), edges: [{ id: 'cf', pts: mirror(line), rev: true }, { id: 'hemL', pts: mirror(hem), rev: true }, ...Lf, { id: 'neckL', pts: mirror(neck), rev: true }] });
    } else {
      panels.push({ ...base, name: side, half: 0, edges: [{ id: 'neck', pts: fullNeck }, ...R, { id: 'hem', pts: [...hem, ...mirror(hem).reverse().slice(1)] }, ...Lf] });
    }
  }
  const fr = open ? 'frontR' : 'front', fl = open ? 'frontL' : 'front';
  seams.push({ a: fr, ea: 'shR', b: 'back', eb: 'shR' }, { a: fl, ea: 'shL', b: 'back', eb: 'shL' }, { a: fr, ea: 'sideR', b: 'back', eb: 'sideR' }, { a: fl, ea: 'sideL', b: 'back', eb: 'sideL' });
  if (split) { skirt(d, panels, seams, cut.length - L, b.hps - L, true); for (const s of ['front', 'back']) seams.push({ a: s, ea: 'hem', b: `skirt-${s}`, eb: 'top' }); }
  if (arm) for (const s of [1, -1] as const) sleeve(d, B, s, panels, seams, s > 0 ? fr : fl);
}

function sleeve(d: Drawn, B: ReturnType<typeof block>, s: 1 | -1, panels: Part[], seams: Seam[], front: string) {
  const { spec, cut, b } = d, name = s > 0 ? 'sleeveR' : 'sleeveL';
  const bw = cut.bicep / 2, k = bw / B.capF.at(-1)![0], capH = B.capH, len = Math.max(capH + 1.6, cut.sleeve) - capH, hw = cut.cuff / 2;
  const puff = spec.sleeveStyle === 'puff' ? 1 : 0, ribbed = spec.cuff === 'rib' && len > 14 ? 6 : 0;
  // A puffed sleeve is the same cap, spread and raised, and gathered back into the armhole.
  const lift = (p: P2): P2 => { const q = clamp(-p[1] / capH); return [p[0] * (1 + puff * 0.42 * (0.4 + 0.6 * q)), p[1] - puff * 4.5 * q ** 1.5]; };
  const F = B.capF.map(([x, y]) => lift([x * k, y])), K = B.capB.map(([x, y]) => lift([x * k, y])), top = F[0]![1], wide = F.at(-1)![0];
  const half = through([[0, wide], [len * 0.5, lerp(wide, hw * (1 + puff * 0.35), spec.sleeveStyle === 'bell' ? 0.3 : 0.52)], [len, hw * (1 + puff * 0.42)]]);
  const inn: P2[] = []; const n = Math.max(2, Math.round(len / 2)); for (let i = 0; i <= n; i++) inn.push([half((len * i) / n), (len * i) / n]);
  const hem: P2[] = [[inn.at(-1)![0], len], [-inn.at(-1)![0], len]], M = s > 0 ? (p: P2[]) => p : mirror;
  const a = b.shoulder, e = b.elbow, w = b.wrist, up = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]), lo = Math.hypot(w[0] - e[0], w[1] - e[1], w[2] - e[2]);
  const place = (x0: number, y: number): Vec => {
    const x = x0 * s, q = y - top, W = y >= 0 ? half(y) : wide, phi = clamp(x / W, -1, 1) * Math.PI, r = Math.max(W / Math.PI, 1);
    // Along the arm, a little past the joint so the sleeve head sits on the shoulder tip.
    const t = q + 0.5, far = t > up, u = far ? (t - up) / lo : t / up, p = far ? e : a, z = far ? w : e, dx = z[0] - p[0], dy = z[1] - p[1], dz = z[2] - p[2], l = Math.hypot(dx, dy);
    const ux = -dy / l, uy = dx / l, R = Math.max(r, b.armR[far ? 1 : 0] + 0.6);
    return [(p[0] + dx * u + ux * R * Math.cos(phi) + 0.6) * s, p[1] + dy * u + uy * R * Math.cos(phi), p[2] + dz * u + R * Math.sin(phi)];
  };
  const tight = ribbed || puff ? (_x: number, y: number): [number, number] => [ribbed && y > len - ribbed ? 0.72 : puff && y > len - 1.6 ? 0.72 : puff && y < 0 && false ? 0.7 : 1, 1] : undefined;
  const edges: Edge[] = [{ id: 'capF', pts: M(F) }, { id: 'inF', pts: M(inn) }, { id: 'hem', pts: M(hem) }, { id: 'inB', pts: M(inn.map(([x, y]): P2 => [-x, y])), rev: true }, { id: 'capB', pts: M(K), rev: true }];
  panels.push({ name, edges, place, tight, zone: 'sleeve', side: 'sleeve', half: s, limb: true });
  const q = s > 0 ? 'R' : 'L';
  seams.push({ a: front, ea: `arm${q}`, b: name, eb: 'capF' }, { a: 'back', ea: `arm${q}`, b: name, eb: 'capB' }, { a: name, ea: 'inF', b: name, eb: 'inB' });
}

/* ---------- skirts ---------- */

/** Where round the skirt each fold stands proud: a multiple of a full turn. */
const ripple = (way: number, folds: number) => way * folds + 0.9 * Math.sin(way * 2 + 1.3) + 0.5 * Math.sin(way * 3 + 0.4);

function skirt(d: Drawn, panels: Part[], seams: Seam[], len: number, topY: number, sewn: boolean) {
  const { spec, cut, b } = d, gather = spec.pleats === 'gathered' ? 1.7 : spec.pleats === 'knife' ? 1 : 1;
  const waist = cut.waist / 2, hip = cut.hip / 2, hem = Math.max(cut.hem / 2, waist * 1.02), drop = 19;
  // Width at the waist before darts: enough for the hip to pass.
  const wide = Math.max(waist * gather, len > drop ? (hip - (hem * drop) / len) / (1 - drop / len) : waist * gather, waist), dart = waist / wide;
  const span = Math.max(hem, wide * 1.002), r0 = (len * wide) / (span - wide), angle = wide / r0;
  const at = (u: number, y: number): P2 => { const a = u * angle * 0.5, r = r0 + y; return [r * Math.sin(a), r * Math.cos(a) - r0]; };
  const flat = (x: number, y: number): [number, number] => { const r = Math.hypot(x, y + r0); return [Math.atan2(x, y + r0) / (angle * 0.5), r - r0]; };
  const arc = (y: number): P2[] => Array.from({ length: 49 }, (_, i) => at(i / 24 - 1, y)), sideR = Array.from({ length: 9 }, (_, i) => at(1, (len * i) / 8));
  const run = (from: number, to: number) => Array.from({ length: 9 }, (_, i) => at(1, lerp(from, to, i / 8))), cutAt = spec.slit && len > 26 ? len - Math.max(14, Math.min(48, len * 0.5)) : len;
  const folds = Math.max(5, Math.round((hem * 2) / (spec.pleats === 'knife' ? 9 : 21)));
  const fade = spec.pleats === 'gathered' ? 1.2 : drop * 0.85;
  const tight = dart < 0.995 || spec.waist === 'elastic' ? (x: number, y: number): [number, number] => { const v = flat(x, y)[1]; return [lerp(dart, 1, ease(v / fade)), 1]; } : undefined;
  for (const side of ['front', 'back'] as const) {
    const place = (x: number, y: number): Vec => {
      const [u, v] = flat(x, y), Y = topY - v, q = Math.max((r0 + v) * angle * 0.5, waist / 2);
      const full = lerp(waist / 2, q, ease(v / 12)), body = ringAt(b, Math.max(b.rings[0]![0], Y)), near = Math.max(hip / 2, (Math.PI / 2) * Math.sqrt((body.a ** 2 + body.b ** 2) / 2) * 1.04), rest = full > near ? near + (full - near) * 0.42 : full;
      const o = oval(b, Y, rest);
      // Cloth to spare hangs in even folds, deeper towards the hem.
      const t = (Math.min(1, Math.abs(u)) * Math.PI) / 2, way = side === 'front' ? Math.sign(u || 1) * t : Math.PI - Math.sign(u || 1) * t, R = (o.a + o.b) / 2, spare = Math.max(0, (full / rest) ** 2 - 1);
      const w = ripple(way, folds), A = Math.min(6, (R * Math.sqrt(spare * 2)) / folds), k = 1 + (A * Math.cos(w)) / R;
      return [o.a * k * Math.sin(way), Y, o.z + o.b * k * Math.cos(way)];
    };
    const creases: P2[][] = [];
    if (spec.pleats === 'knife') for (let i = 1, last = NaN; i < 400; i++) {
      const u = i / 200 - 1, way = side === 'front' ? (u * Math.PI) / 2 : Math.PI - (u * Math.PI) / 2, turn = Math.floor(ripple(way, folds) / (2 * Math.PI) + 0.25);
      if (turn !== last && !Number.isNaN(last)) creases.push([at(u, 0), at(u, len)]);
      last = turn;
    }
    panels.push({
      name: `skirt-${side}`, zone: 'body', side, half: 0, creases, joined: sewn, place, tight, hold: (x, y) => (flat(x, y)[1] < 1.5 ? (sewn ? 0 : 0.85) : 0),
      edges: [{ id: 'top', pts: arc(0).reverse(), rev: true }, { id: 'sideR', pts: cutAt < len ? run(0, cutAt) : sideR }, ...(cutAt < len ? [{ id: 'slitR', pts: run(cutAt, len) }] : []), { id: 'hem', pts: arc(len).reverse() }, { id: 'sideL', pts: mirror(sideR), rev: true }],
    });
  }
  seams.push({ a: 'skirt-front', ea: 'sideR', b: 'skirt-back', eb: 'sideR' }, { a: 'skirt-front', ea: 'sideL', b: 'skirt-back', eb: 'sideL' });
}

/* ---------- trousers ---------- */

/** The height on the body where trousers start, cm above the floor. */
export const trouserTop = (spec: Spec, cut: Cut) => SHAPES[spec.form].crotchY - 1 + cut.rise;
/** Points along a line read by height. */
const byY = (line: P2[]) => { const l = [...line].sort((a, b) => a[1] - b[1]); return (y: number) => { if (y <= l[0]![1]) return l[0]![0]; if (y >= l.at(-1)![1]) return l.at(-1)![0]; let i = 0; while (y > l[i + 1]![1]) i++; const a = l[i]!, b = l[i + 1]!; return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1)); }; };

function trousers(d: Drawn, panels: Part[], seams: Seam[]) {
  const { spec, cut, b } = d, m = mannequin(spec.form);
  const T = legs(m, { waist: 0.02, seat: Math.max(0.01, cut.hip / b.hips - 1), knee: 0.3, height: 1, drop: 0.02 });
  const floorY = b.crotchY - 1, topAt = trouserTop(spec, cut), len = cut.inseam;
  const widthAt = (l: typeof T.front, y: number) => byY(l.inn)(y) - byY(l.out)(y);
  const F = T.front.fork[1], both = widthAt(T.front, F) + widthAt(T.back, T.back.fork[1]);
  // All round the leg, from the crotch down
  const knee = Math.min(len, 32), round_ = through(len > 34 ? [[0, cut.thigh], [knee, cut.knee], [len, cut.legHem]] : [[0, cut.thigh], [Math.max(len, 1), cut.legHem]]);
  const topBody = ringAt(b, topAt), girth = Math.PI * 2 * Math.sqrt((topBody.a ** 2 + topBody.b ** 2) / 2) * 1.0 + 1.5, want = Math.max(cut.waist, girth * 0.985);
  const made = (['front', 'back'] as const).map((side) => {
    const l = T[side], fy = l.fork[1], share = widthAt(l, fy) / both, outX = byY(l.out), riseLow = l.rise.filter((p) => p[1] < fy - 0.01), riseX = byY(riseLow), full = fy - l.rise[0]![1], cutBy = full - cut.rise, wi = l.rise[0]![1] + cutBy, wo = l.out[0]![1] + cutBy;
    const grain = (byY(l.inn)(fy + 36) + outX(fy + 36)) / 2;
    const wide = (y: number) => round_(y) * share, ox = (y: number) => { const base = outX(fy + Math.min(y, 0)), at = grain - wide(Math.max(y, 0)) / 2, w0 = outX(fy), a0 = Math.min(w0, lerp(w0, grain - wide(0) * 0.5 + 1, 0.12)); return y < 0 ? base + (a0 - w0) * ease((y + 24) / 24) : lerp(a0, at, ease(y / 12)); };
    const forkX = ox(0) + wide(0), shift = forkX - l.fork[0], inner = (y: number) => lerp(forkX, ox(y) + wide(y), ease(y / 9) * 0.999 + 0.001);
    const n = Math.max(3, Math.round(len / 2)), out: P2[] = [[outX(wo), wo - fy]], inn: P2[] = [];
    for (let i = 1; i <= 14; i++) { const y = lerp(wo - fy, 0, i / 14); out.push([ox(y), y]); }
    for (let i = 1; i <= n; i++) out.push([ox((len * i) / n), (len * i) / n]);
    for (let i = 0; i <= n; i++) inn.push([inner((len * i) / n), (len * i) / n]);
    // The seat curve is the pattern's own; only the last stretch to the fork moves with the thigh.
    const low = riseLow.length ? riseLow[0]![1] : 0, rise: P2[] = [[riseX(wi), wi - fy]];
    for (const [x, y] of l.rise) if (y > wi + 0.4) rise.push([x + shift * ease((y - (fy - 9)) / 9), y - fy]); void low;
    rise[rise.length - 1] = [forkX, 0];
    const waist: P2[] = Array.from({ length: 13 }, (_, i) => [lerp(rise[0]![0], out[0]![0], i / 12), lerp(rise[0]![1], out[0]![1], i / 12)]);
    const top = (x: number) => { const a = waist[0]!, z = waist.at(-1)!; return lerp(z[1], a[1], (x - z[0]) / (a[0] - z[0])); };
    return { side, out, inn, rise, waist, wide, ox, share, top, across: byY(rise.filter((p) => p[1] < -3)), w: rise[0]![0] - out[0]![0] };
  });
  const pull = Math.min(1.02, want / 2 / (made[0]!.w + made[1]!.w)), ribbed = spec.cuff === 'rib' && len > 20 ? 6 : 0;
  for (const s of [1, -1] as const) for (const g of made) {
    const front = g.side === 'front', M = s > 0 ? (p: P2[]) => p : mirror;
    const place = (x0: number, y: number): Vec => {
      const x = x0 * s, Y = floorY - y, w = Math.max(4, g.across(Math.min(y, -3)) - g.ox(Math.min(y, 0))), u = clamp((x - g.ox(Math.min(y, 0))) / w, 0, 1.6);
      // Round the hips
      const quarter = Math.max(w, (Math.PI / 2) * 1.02 * Math.sqrt((ringAt(b, Math.max(b.rings[0]![0], Y)).a ** 2 + ringAt(b, Math.max(b.rings[0]![0], Y)).b ** 2) / 2)), hipP = round(b, Math.max(Y, b.rings[0]![0]), quarter, 1 - Math.min(1, u), front);
      if (u > 1) { hipP[0] = 0.2; hipP[2] *= Math.max(0, 1 - (u - 1) * 2.2); }
      // Round the leg
      const q = Math.max(y, 0), t = clamp((x - g.ox(q)) / g.wide(q)), a = Y > b.knee[1] ? b.hip : b.knee, z = Y > b.knee[1] ? b.knee : b.ankle, k = clamp((a[1] - Y) / (a[1] - z[1]), -0.1, 1.2), R = Math.max(round_(q) / (2 * Math.PI), lerp(b.legR[Y > b.knee[1] ? 0 : 1], b.legR[Y > b.knee[1] ? 1 : 2], clamp(k)) + 0.4);
      const cx = lerp(a[0], z[0], k), cz = lerp(a[2], z[2], k), span = g.share * 2 * Math.PI, phi = front ? lerp(Math.PI / 2 - span / 2, Math.PI / 2 + span / 2, t) : lerp(-(Math.PI / 2 - span / 2), -(Math.PI / 2 + span / 2), t);
      const legP: Vec = [Math.max(0.3, cx + R * Math.cos(phi)), Y, cz + R * Math.sin(phi)], v = ease((y + 6) / 8);
      return [lerp(hipP[0], legP[0], v) * s, Y, lerp(hipP[2], legP[2], v)];
    };
    const tight = (x0: number, y: number): [number, number] => { const v = y - g.top(x0 * s); return [v < 9 ? lerp(pull, 1, ease((v - 2.5) / 6.5)) : ribbed && y > len - ribbed ? 0.72 : 1, 1]; };
    panels.push({
      name: `${g.side}${s > 0 ? 'R' : 'L'}`, zone: 'leg', side: g.side, half: s, place, tight, hold: (x, y) => (y - g.top(x * s) < 1.6 ? 0.85 : y > 6 && !ribbed ? 0.008 : 0),
      edges: [{ id: 'waist', pts: M(g.waist) }, { id: 'out', pts: M(g.out) }, { id: 'hem', pts: M([g.out.at(-1)!, g.inn.at(-1)!]) }, { id: 'inn', pts: M(g.inn), rev: true }, { id: 'rise', pts: M(g.rise), rev: true }],
    });
  }
  for (const q of ['R', 'L']) seams.push({ a: `front${q}`, ea: 'out', b: `back${q}`, eb: 'out' }, { a: `front${q}`, ea: 'inn', b: `back${q}`, eb: 'inn' });
  for (const q of ['front', 'back']) seams.push({ a: `${q}R`, ea: 'rise', b: `${q}L`, eb: 'rise' });
}
