/** Makes a finished picture out of a design: cut, sew, drape, press, paint, light. Keeps what can be used again. */
import type { Form, Spec } from '../lib/model';
import { bodyField, bodyMesh, SHAPES, type Field } from './body';
import { clear, fall, press, rig, under, type Under } from './drape';
import { figureMesh } from './figure';
import { garment, type Garment } from './garment';
import { carry, sew, type Sewn } from './mesh';
import { directions, expose, LIN, normals, render, type Camera, type Mesh, type Shot } from './render';
import { finishOf, paint, rgb, type Paints } from './surface';
import { trims } from './trims';
import { shapeKey, type Stage, type View } from './view';
import { even, refine, soften } from './refine';
import { squeeze } from './wrinkle';


export interface Layer { spec: Spec; paints: Paints; /** Changes whenever the pictures in `paints` do. */ stamp: string }
export interface Order { layers: Layer[]; form: Form; skin?: string; /** The top goes inside the skirt or trousers. */ tucked?: boolean; hideBody?: boolean; /** Frame the whole figure. */ whole?: boolean }
const COARSE = { h: 3.2, steps: 260, dt: 1 / 240, damp: 0.985 };
const STAGES = [{ h: 1.7, steps: 24, dt: 1 / 300, damp: 0.97 }, { h: 1.7, steps: 260, dt: 1 / 300, damp: 0.99 }, { h: 1, steps: 200, dt: 1 / 360, damp: 0.99 }] as const;

/** Rough cloth cuts corners, so what is under it steps back a little (cm). */
const BACK = [2, 1, 0] as const;
class Shelf<T> {
  private m = new Map<string, T>();
  constructor(private most: number) {}
  get(k: string): T | undefined { const v = this.m.get(k); if (v !== undefined) { this.m.delete(k); this.m.set(k, v); } return v; }
  set(k: string, v: T): T { this.m.set(k, v); if (this.m.size > this.most) this.m.delete(this.m.keys().next().value!); return v; }
}
interface Hung { net: Sewn; nor: Float32Array }
interface Scene { meshes: Mesh[]; box: [number, number, number, number]; dirs: Float32Array; big: boolean }

interface Shape { all: Field; trunk: Field; /** Quick and fine mannequin */ mesh: ReturnType<typeof bodyMesh>; fine?: ReturnType<typeof bodyMesh> }

export class Kitchen {
  private rough = new Shelf<Sewn>(16);
  private hung = new Shelf<Hung>(12);
  private made = new Shelf<Scene>(4);
  private figures: Partial<Record<Form, Shape>> = {};
  /** `pause` lets newer orders in, and throws when this one is no longer wanted. */
  constructor(private pause: () => Promise<void> = async () => {}) {}

  figure(form: Form): Shape { const all = this.figures[form]?.all; if (!all) { const f = bodyField(form); this.figures[form] = { all: f, trunk: bodyField(form, 1.25, false), mesh: bodyMesh(f) }; } return this.figures[form]!; }

  /** The cloth as it leaves the drape, before pressing. The first look is the coarse drape carried over to a finer net and settled for a moment. */
  private async loose(g: Garment, key: string, stage: Stage | -1): Promise<Sewn> {
    const at = `${key}|${stage}`, have = this.rough.get(at);
    if (have) return have;
    const prev = stage >= 0 ? await this.loose(g, key, (stage - 1) as Stage) : null, s = stage < 0 ? COARSE : STAGES[stage as Stage], f = this.figure(g.spec.form);
    await this.pause();
    const net = stage === 1 ? { ...prev!, pos: Float32Array.from(prev!.pos) } : sew(g.pattern, s.h);
    if (prev && stage !== 1) carry(prev, net);
    const r = rig(net, g.pattern, g.cloth, s.h);
    await this.pause();
    fall(net, r, g.cloth, f.trunk, { steps: s.steps, dt: s.dt, damp: s.damp, apart: s.h < 3 && stage > 0 }, s.h, f.all);
    return this.rough.set(at, net);
  }
  /** `over` is cloth that is already worn: the piece settles on top of it. */
  private async hang(g: Garment, key: string, stage: Stage, over?: { key: string; under: Under }): Promise<Hung> {
    const at = `${key}|${stage}|${over?.key ?? ''}`, have = this.hung.get(at);
    if (have) return have;
    const l = await this.loose(g, key, stage), f = this.figure(g.spec.form), net = { ...l, pos: Float32Array.from(l.pos) }, s = STAGES[stage];
    if (over) { await this.pause(); fall(net, rig(net, g.pattern, g.cloth, s.h), g.cloth, f.trunk, { steps: 90, dt: s.dt, damp: 0.97, apart: s.h < 3, under: over.under }, s.h, f.all); }
    press(net, g.cloth, f.trunk, f.all);
    return this.hung.set(at, { net, nor: normals(net.pos, net.tri) });
  }

  private async scene(o: Order, stage: Stage): Promise<Scene> {
    const id = JSON.stringify([stage, o.form, o.skin, o.tucked, o.hideBody, o.layers.map((l) => [l.stamp, { ...l.spec, artPicture: '', clothPicture: '' }])]), have = this.made.get(id);
    if (have) return have;
    const f = this.figure(o.form), cloth: Mesh[] = [], extra: Mesh[] = [], dots = stage === 2 ? 12 : 6, box: Scene['box'] = [1e9, 1e9, -1e9, -1e9];
    // Bottoms first, then tops, then what goes over them.
    const worn: { key: string; g: Garment; hung: Hung; layer: Layer }[] = [];
    const order = [...o.layers].sort((a, b) => rank(a.spec) - rank(b.spec));
    for (const layer of order) {
      const g = garment({ ...layer.spec, form: o.form }), below = o.tucked && rank(g.spec) === 1 ? [] : worn, key = shapeKey(g.spec);
      let over: { key: string; under: Under } | undefined;
      if (below.length) {
        const P: number[] = [], N: number[] = [], waist = SHAPES[o.form].waistY - 8;
        // Full skirts are pressed in by what goes over them, so only their top counts here.
        for (const w of below) { const Q = w.hung.net.pos, full = w.g.spec.kind === 'skirt' || w.g.spec.kind === 'dress'; for (let i = 0; i < Q.length; i += 3) if (!full || Q[i + 1]! > waist) { P.push(Q[i]!, Q[i + 1]!, Q[i + 2]!); N.push(w.hung.nor[i]!, w.hung.nor[i + 1]!, w.hung.nor[i + 2]!); } }
        over = { key: below.map((w) => w.key).join('+'), under: under(Float32Array.from(P), Float32Array.from(N), 0.5 + Math.max(...below.map((w) => w.g.cloth.thick)) * 0.5) };
      }
      const hung = await this.hang(g, key, stage, over);
      for (const w of below) {
        w.hung = within(w.hung, hung, STAGES[stage].h, f);
        const L = w.hung.net.limb; if (g.cut.sleeve > w.g.cut.sleeve + 1 && rank(w.g.spec) > 0) w.hung = trimmed(w.hung, w.hung.net.pos, (i) => !!L[i]);
      }
      worn.push({ key, g, layer, hung });
      await this.pause();
    }
    if (o.tucked) { const top = worn.find((w) => rank(w.g.spec) === 1), low = worn.find((w) => rank(w.g.spec) === 0); if (top && low) top.hung = tuck(top.hung, low.hung, STAGES[stage].h, f); }
    for (const [n, w] of worn.entries()) {
      const s = w.g.spec, P = w.hung.net.pos, painted = paint(w.g, w.layer.paints, dots);
      await this.pause();
      cloth.push({ maps: painted.maps, pos: P, nor: w.hung.nor, tri: w.hung.net.tri, uv: w.hung.net.uv, piece: w.hung.net.piece, tight: stage ? squeeze(P, w.hung.net.tri, w.hung.net.uv, w.hung.net.piece) : undefined, creases: CREASES[s.fabric], finishes: w.g.pattern.panels.map(() => finishOf(s)), colour: rgb(s.body).map((v) => LIN[Math.round(v)]!) as [number, number, number], back: (o.tucked && rank(s) === 1 ? worn.length : worn.length - 1 - n) * BACK[stage] * 0.4 });
      const bits = trims(w.g, w.hung.net, w.hung.nor, f.all, painted, w.layer.paints, dots), low = o.tucked && rank(s) === 1 ? worn.find((q) => rank(q.g.spec) === 0) : undefined;
      let line = -1e9; if (low) { const Q = low.hung.net.pos; for (let i = 1; i < Q.length; i += 3) line = Math.max(line, Q[i]!); }
      // Buttons that went inside with the shirt
      extra.push(...bits.filter((m) => { if (line < 0) return true; let most = -1e9; for (let i = 1; i < m.pos.length; i += 3) most = Math.max(most, m.pos[i]!); return most > line; }));
      for (let i = 0; i < P.length; i += 3) { box[0] = Math.min(box[0], P[i]!); box[2] = Math.max(box[2], P[i]!); box[1] = Math.min(box[1], P[i + 1]!); box[3] = Math.max(box[3], P[i + 1]!); }
      await this.pause();
    }
    if (o.whole || !worn.length) { const b = SHAPES[o.form]; box[0] = Math.min(box[0], -28); box[2] = Math.max(box[2], 28); box[1] = Math.min(box[1], 2); box[3] = Math.max(box[3], b.height + 3); }
    // The finer mannequin takes a moment to shape, so the first quick look goes without.
    if (!o.hideBody && stage > 0 && !f.fine) { f.fine = figureMesh(o.form); await this.pause(); }
    const skin = o.skin ? (rgb(o.skin).map((v) => LIN[Math.round(v)]!) as [number, number, number]) : ([0.68, 0.66, 0.63] as [number, number, number]);
    const meshes = [...(o.hideBody ? [] : [{ ...(stage ? covered(f.fine!, o.form, cloth) : f.mesh), finishes: [{ gloss: 0.25, fuzz: 0, thin: 0, weave: 'none' as const }], colour: skin, back: BACK[stage] }]), ...cloth, ...extra], big = stage === 2, dirs = directions(big ? 96 : 40);
    expose(meshes, dirs, big ? 288 : 144);
    await this.pause();
    if (big) { if (!o.hideBody) { soften(meshes[0]!, 2); even(meshes[0]!, 2.2); } for (let i = o.hideBody ? 0 : 1, n = i + cloth.length; i < n; i++) { soften(meshes[i]!, 1); meshes[i] = refine(meshes[i]!); await this.pause(); } }
    return this.made.set(id, { meshes, box, dirs, big });
  }

  async shoot(o: Order, stage: Stage, v: View, w: number, h: number, sharp: number): Promise<Shot> {
    const s = await this.scene(o, stage), [x0, y0, x1, y1] = s.box, aspect = w / h;
    const tall = Math.max((y1 - y0) * 1.1 + 7, ((x1 - x0) * 1.12 + 6) / aspect) / v.zoom;
    const cam: Camera = { yaw: v.yaw, pitch: v.pitch, cx: Math.cos(v.yaw) * v.panX * tall, cz: -Math.sin(v.yaw) * v.panX * tall, cy: (y0 + y1) / 2 + v.panY * tall, tall };
    return render(s.meshes, s.dirs, cam, w, h, { fine: sharp > 1 });
  }
}
/** The mannequin without the part of each arm that is inside a sleeve, so no thumb comes through a cuff. */
function covered(b: ReturnType<typeof bodyMesh>, form: Form, cloth: Mesh[]): ReturnType<typeof bodyMesh> {
  const s = SHAPES[form], e = s.elbow, w = s.wrist, l = Math.hypot(w[0] - e[0], w[1] - e[1], w[2] - e[2]), D = [(w[0] - e[0]) / l, (w[1] - e[1]) / l, (w[2] - e[2]) / l] as const;
  // How far down the arm a point is, counted from the elbow; nothing for points that are not near the arm
  const down = (x: number, y: number, z: number, wide: number) => { const X = Math.abs(x) - e[0], Y = y - e[1], Z = z - e[2], t = X * D[0] + Y * D[1] + Z * D[2]; return t < 0 || Math.hypot(X - D[0] * t, Y - D[1] * t, Z - D[2] * t) > wide ? -1 : t; };
  const ring = new Float32Array(8).fill(-1);
  for (const m of cloth) for (let i = 0; i < m.pos.length; i += 3) { const x = m.pos[i]!, y = m.pos[i + 1]!, z = m.pos[i + 2]!, t = down(x, y, z, 14); if (t < 0) continue; const a = Math.floor((Math.atan2(z - e[2] - D[2] * t, Math.abs(x) - e[0] - D[0] * t) / Math.PI + 1) * 4) & 7; if (t > ring[a]!) ring[a] = t; }
  const cuff = Math.min(...ring) - 0.8, last = Math.max(...ring);
  if (cuff < 3) return b;
  // The opening of the sleeve: its middle, and how wide it is each way
  const open: [number, number][] = []; let cx = 0, cz = 0;
  for (const m of cloth) for (let i = 0; i < m.pos.length; i += 3) { const x = Math.abs(m.pos[i]!), y = m.pos[i + 1]!, z = m.pos[i + 2]!, t = down(x, y, z, 14); if (t < cuff - 1.5) continue; open.push([x - e[0] - D[0] * t, z - e[2] - D[2] * t]); }
  for (const q of open) { cx += q[0] / open.length; cz += q[1] / open.length; }
  const wide = new Float32Array(16).fill(1e9); for (const q of open) { const a = Math.floor((Math.atan2(q[1] - cz, q[0] - cx) / Math.PI + 1) * 8) & 15; wide[a] = Math.min(wide[a]!, Math.hypot(q[0] - cx, q[1] - cz)); }
  const T: number[] = [], P = Float32Array.from(b.pos), inside = (i: number) => { const t = down(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!, 9); return t >= 0 && t < cuff; };
  // What comes out of the sleeve first fits through it
  for (let i = 0; i < P.length; i += 3) {
    const sg = P[i]! < 0 ? -1 : 1, x = P[i]! * sg, t = down(x, P[i + 1]!, P[i + 2]!, 9); if (t < cuff - 2 || t > last + 4) continue;
    const ax = x - e[0] - D[0] * t - cx, az = P[i + 2]! - e[2] - D[2] * t - cz, r = Math.hypot(ax, az), a = (Math.atan2(az, ax) / Math.PI + 1) * 8 - 0.5, k = Math.floor(a), room = Math.min(wide[(k + 16) & 15]!, wide[(k + 1) & 15]!, wide[(k + 15) & 15]!) - 0.7;
    if (room > 50 || r <= room || room < 0.5) continue;
    const w = Math.min(1, Math.max(0, (last + 4 - t) / 3.4)), f = (room / r - 1) * w * w * (3 - 2 * w); P[i] = P[i]! + sg * ax * f; P[i + 2] = P[i + 2]! + az * f;
  }
  for (let t = 0; t < b.tri.length; t += 3) if (!inside(b.tri[t]!) && !inside(b.tri[t + 1]!) && !inside(b.tri[t + 2]!)) T.push(b.tri[t]!, b.tri[t + 1]!, b.tri[t + 2]!);
  return { ...b, pos: P, tri: Uint32Array.from(T) };
}
/** How far apart small creases are in each cloth (cm), and how deep. Thick cloth makes few and round ones, thin cloth many. */
const CREASES: Record<Spec['fabric'], [number, number]> = { cotton: [2.1, 1], linen: [1.7, 1.35], denim: [2.8, 1], knit: [3.6, 0.6], corduroy: [3, 0.8], leather: [2.4, 1.1], silk: [3.4, 0.32], fleece: [4, 0.7], tweed: [3.8, 0.55], velvet: [2.8, 0.8], herringbone: [3.6, 0.55], own: [2.4, 0.9] };
/** What lies closest to the body. */
const rank = (s: Spec) => (s.kind === 'skirt' || s.kind === 'trousers' || s.kind === 'shorts' ? 0 : s.kind === 'dress' ? 1.5 : s.kind === 'jacket' || s.kind === 'coat' ? 2 : 1);

/** Brings the part of a top that hangs over the waistband inside it. */
function tuck(loose: Hung, low: Hung, h: number, f: Figure): Hung {
  const top = within(loose, low, h, f), P = Float32Array.from(top.net.pos), u = under(low.net.pos, low.nor, 0, 2), Q = low.net.pos, N = low.nor;
  // The top edge of the waistband all the way round
  const A = 48, edge = new Float32Array(A).fill(-1e9), bin = (x: number, z: number) => Math.floor(((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * A) % A;
  for (let i = 0; i < Q.length; i += 3) { const a = bin(Q[i]!, Q[i + 2]!); if (Q[i + 1]! > edge[a]!) edge[a] = Q[i + 1]!; }
  const highAt = (x: number, z: number) => { const a = bin(x, z); return Math.min(edge[a]!, Math.max(edge[(a + 1) % A]!, edge[(a + A - 1) % A]!)); };
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!, high = highAt(x, z);
    if (y < high || y > high + 5 || top.net.limb[i / 3]) continue;
    // Towards the middle of the body until it is behind the waistband
    let best = 1e9, at = -1;
    const X = Math.floor(x / 2), Y = Math.floor(Math.min(y, high - 0.4) / 2), Z = Math.floor(z / 2);
    for (let r = 1; r <= 4 && at < 0; r++) for (let a = -r; a <= r; a++) for (let b = -1; b <= 1; b++) for (let c = -r; c <= r; c++) {
      const cell = u.map.get((X + a + 512) * 1048576 + (Y + b + 512) * 1024 + Z + c + 512); if (!cell) continue;
      for (const j of cell) { const dx = x - Q[j]!, dy = Math.min(y, high - 0.4) - Q[j + 1]!, dz = z - Q[j + 2]!, d = dx * dx + dy * dy * 2 + dz * dz; if (d < best) { best = d; at = j; } }
    }
    if (at < 0) continue;
    const out = (x - Q[at]!) * N[at]! + (z - Q[at + 2]!) * N[at + 2]!, over = Math.max(0, (y - high) / 5), goal = -0.7 + over * over * 4;
    if (out > goal) { P[i] = x - N[at]! * (out - goal); P[i + 2] = z - N[at + 2]! * (out - goal); }
  }
  return trimmed(top, P, (i) => !top.net.limb[i] && P[i * 3 + 1]! < highAt(P[i * 3]!, P[i * 3 + 2]!) - 1.5);
}
/** The same piece with moved points, without the triangles that nobody can see. */
function trimmed(h: Hung, P: Float32Array, gone: (i: number) => boolean): Hung {
  const { tri, uv, piece } = h.net, T: number[] = [], U: number[] = [], C: number[] = [];
  for (let t = 0; t < tri.length; t += 3) if (!(gone(tri[t]!) && gone(tri[t + 1]!) && gone(tri[t + 2]!))) { T.push(tri[t]!, tri[t + 1]!, tri[t + 2]!); for (let q = 0; q < 6; q++) U.push(uv[t * 2 + q]!); C.push(piece[t / 3]!); }
  const net = { ...h.net, pos: P, tri: Uint32Array.from(T), uv: Float32Array.from(U), piece: Uint8Array.from(C) };
  return { net, nor: normals(P, h.net.tri) };
}
/** Presses cloth in where another piece is worn over it. */
type Figure = { all: Field; trunk: Field };
function within(inner: Hung, outer: Hung, h: number, f: Figure): Hung {
  const Q = outer.net.pos, A = h > 2.5 ? 28 : 56, dy = h > 2.5 ? 4 : 2, rows = Math.ceil(200 / dy), R = new Float32Array(A * rows).fill(1e9), low = new Float32Array(A).fill(1e9), zc = -0.5;
  const bin = (x: number, z: number) => Math.floor(((Math.atan2(x, z - zc) / (2 * Math.PI) + 1) % 1) * A) % A;
  for (let i = 0; i < Q.length; i += 3) {
    if (outer.net.limb[i / 3]) continue;
    const a = bin(Q[i]!, Q[i + 2]!), j = Math.floor(Q[i + 1]! / dy), r = Math.hypot(Q[i]!, Q[i + 2]! - zc);
    if (j < 0 || j >= rows) continue;
    if (r < R[j * A + a]!) R[j * A + a] = r;
    if (Q[i + 1]! < low[a]!) low[a] = Q[i + 1]!;
  }
  const P = Float32Array.from(inner.net.pos), top = 118; let moved = false;
  for (let i = 0; i < P.length; i += 3) {
    const y = P[i + 1]!; if (inner.net.limb[i / 3] || y > top) continue;
    const a = bin(P[i]!, P[i + 2]!), l = low[a]!; if (l > 1e8) continue;
    const j = Math.floor(Math.max(y, l + 0.1) / dy), r = Math.hypot(P[i]!, P[i + 2]! - zc);
    let most = 1e9; for (const da of [0, 1, A - 1]) most = Math.min(most, R[Math.min(rows - 1, j) * A + ((a + da) % A)]!, R[Math.min(rows - 1, j + 1) * A + ((a + da) % A)]!);
    if (most > 1e8) continue;
    most += Math.max(0, l - y) * 0.45 - 0.7;
    if (r > most) { const k = Math.max(0.3, most / r); P[i] = P[i]! * k; P[i + 2] = zc + (P[i + 2]! - zc) * k; moved = true; }
  }
  if (!moved) return inner;
  const net = { ...inner.net, pos: P }; clear(net, f.trunk, f.all, 0.22);
  return { net, nor: normals(P, net.tri) };
}
