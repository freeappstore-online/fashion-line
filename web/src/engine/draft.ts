/** Reads the outlines of real sewing patterns, drafted by FreeSewing, so that cloth can be cut from them. */
import { Brian, Titan, Huey, type FSDesign, type FSPart, type FSPath, type FSPoint } from '../../library/patterns.js';
import type { Measures } from '../pattern/measures';
import type { P2 } from './mesh';

export const cm = (p: FSPoint): P2 => [p.x / 10, p.y / 10];
/** A drawn line as points, cm. */
export function flatten(path: FSPath, step = 0.6): P2[] {
  const out: P2[] = [];
  let at: FSPoint = { x: 0, y: 0 }, start = at;
  for (const o of path.ops) {
    if (o.type === 'move') { at = start = o.to!; out.push(cm(at)); }
    else if (o.type === 'line') { at = o.to!; out.push(cm(at)); }
    else if (o.type === 'curve') {
      const a = at, b = o.cp1!, c = o.cp2!, d = o.to!, len = (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(d.x - c.x, d.y - c.y)) / 10, n = Math.max(3, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; out.push([(u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x) / 10, (u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y) / 10]); }
      at = d;
    } else if (o.type === 'close' && Math.hypot(at.x - start.x, at.y - start.y) > 0.01) { out.push(cm(start)); at = start; }
  }
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1]![0], p[1] - out[i - 1]![1]) > 1e-4);
}
/** Cuts a closed outline at named corners. Returns the stretch from corner a to corner b, whichever way is asked. */
export function between(ring: P2[], a: P2, b: P2, via?: P2): P2[] {
  const r = ring.slice(0, Math.hypot(ring[0]![0] - ring.at(-1)![0], ring[0]![1] - ring.at(-1)![1]) < 1e-3 ? -1 : undefined), n = r.length;
  const near = (p: P2) => { let k = 0, best = 1e9; r.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < best) { best = d; k = i; } }); return k; };
  const i = near(a), j = near(b), go = (step: number) => { const out: P2[] = []; for (let k = i; ; k = (k + step + n) % n) { out.push(r[k]!); if (k === j) break; } return out; };
  const x = go(1), y = go(n - 1);
  if (via) { const d = (l: P2[]) => Math.min(...l.map((q) => Math.hypot(q[0] - via[0], q[1] - via[1]))); return d(x) < d(y) ? x : y; }
  return x.length < y.length ? x : y;
}
export const part = (D: FSDesign, m: Measures, options: Record<string, unknown>, end: string[]): FSPart[] => {
  const p = new D({ measurements: m, options, sa: 0, complete: false }).draft(), set = p.parts[0]!;
  return end.map((e) => set[e] ?? Object.entries(set).find(([k]) => k.endsWith('.' + e))![1]);
};

export interface Half { neck: P2[]; hps: P2; tip: P2; arm: P2[]; under: P2 }
export interface Block { front: Half; back: Half; capF: P2[]; capB: P2[]; capH: number; arm: number; wrist: number }

/** The upper body block: front, back and sleeve. Eases are fractions, as the pattern library counts them. */
export function block(m: Measures, o: { chest: number; biceps: number; cuff: number; shoulder: number; depth: number }): Block {
  const [f, b, s] = part(Brian, m, { chestEase: o.chest, bicepsEase: o.biceps, cuffEase: o.cuff, shoulderEase: o.shoulder, armholeDepth: o.depth }, ['front', 'back', 'sleeve']);
  const half = (p: FSPart, c: string): Half => {
    const ring = flatten(p.paths.seam!), q = p.points, hps = cm(q.hps ?? q.neck!), tip = cm(q.shoulder!), under = cm(q.armhole!), cn = cm(q[c]!);
    return { hps, tip, under, neck: between(ring, cn, hps), arm: between(ring, tip, under, cm(q.armholeHollow!)) };
  };
  const ring = flatten(s!.paths.seam!), L = cm(s!.points.bicepsLeft!), R = cm(s!.points.bicepsRight!), cap = between(ring, R, L, cm(s!.points.capQ2!));
  const top = Math.min(...cap.map((p) => p[1])), k = cap.findIndex((p) => p[1] === top);
  return {
    front: half(f!, 'cfNeck'), back: half(b!, 'cbNeck'),
    // From the shoulder seam down to the underarm, front and back
    capF: cap.slice(0, k + 1).reverse(), capB: cap.slice(k), capH: -top, arm: m.shoulderToWrist! / 10, wrist: s!.points.wristRight!.x / 10,
  };
}

export interface Leg { waist: P2[]; out: P2[]; inn: P2[]; rise: P2[]; fork: P2; floor: number }
/** The trouser block. x runs from the outside seam (0) to the inside, the same way round for front and back. */
export function legs(m: Measures, o: { waist: number; seat: number; knee: number; height: number; drop: number }): { front: Leg; back: Leg } {
  const [f, b] = part(Titan, m, { waistEase: o.waist, seatEase: o.seat, kneeEase: o.knee, waistHeight: o.height, crotchDrop: o.drop, fitKnee: false }, ['front', 'back']);
  const one = (p: FSPart, s: 1 | -1): Leg => {
    const ring = flatten(p.paths.seam!).map(([x, y]): P2 => [x * s, y]), g = (k: string): P2 => { const q = cm(p.points[k]!); return [q[0] * s, q[1]]; };
    const wi = g('styleWaistIn'), wo = g('styleWaistOut'), fork = g('fork'), fi = g('floorIn'), fo = g('floorOut');
    return { waist: between(ring, wi, wo), out: between(ring, wo, fo, g('seatOut')), inn: between(ring, fork, fi), rise: between(ring, wi, fork, g(s > 0 ? 'crotchSeamCurveStart' : 'crossSeamCurveStart')), fork, floor: fi[1] };
  };
  return { front: one(f!, 1), back: one(b!, -1) };
}
export { Huey };
