/** Turns a design into a full sewing pattern: picks a real FreeSewing design, sets its options until the draft has the measurements asked for, and lays the pieces out. */
import * as FS from '../../library/patterns.js';
import type { FSDesign, FSOp, FSPart, FSPoint } from '../../library/patterns.js';
import { bodyFor, CHEST, SIZE_NAMES, type Measures, type Size } from './measures';
import { cutOf, measuresOf, type Cut, type Measure } from '../engine/cut';
import { family, type Form, type Spec } from '../lib/model';

export type Role = 'cut' | 'sew' | 'mark' | 'fold' | 'grain';
export interface Line { role: Role; ops: FSOp[] }
export interface PatternPiece { name: string; cut: string; count: number; fold: boolean; lines: Line[]; marks: { at: FSPoint; kind: 'notch' | 'button' | 'buttonhole' }[]; w: number; h: number; x: number; y: number }
export interface Check { measure: Measure; wanted: number; got: number }
export interface SewingPattern { design: string; title: string; about: string; pieces: PatternPiece[]; checks: Check[]; notes: string[]; w: number; h: number; cloth: number; clothWide: number; seam: number }

type Parts = Record<string, FSPart>;
type Reader = (p: Parts) => number;
interface Knob { option: string; measure: Measure; lo: number; hi: number; first: number; read: Reader }
interface Recipe { title: string; about: string; draws: { design: keyof typeof FS; only?: RegExp; /** Trousers cut off this far down the inside leg, cm. */ short?: number; options: Record<string, unknown>; knobs: Knob[]; read: Partial<Record<Measure, Reader>> }[]; notes: string[] }

/* ---------- grading ---------- */

const FOLLOWS: Partial<Record<Measure, [string, number]>> = {
  chest: ['chest', 1], waist: ['waist', 1], hip: ['seat', 1], hem: ['seat', 1], length: ['hpsToWaistBack', 1], shoulder: ['shoulderToShoulder', 1], neckWidth: ['neck', 0.36], neckDrop: ['neck', 0.18],
  sleeve: ['shoulderToWrist', 1], bicep: ['biceps', 1], cuff: ['wrist', 1], rise: ['crossSeam', 0.35], inseam: ['inseam', 1], thigh: ['upperLeg', 1], knee: ['knee', 1], legHem: ['ankle', 1],
};
/** The finished measurements for another body, keeping the same looseness as the sample. */
export function gradeTo(s: Spec, body: Measures): Cut {
  const base = bodyFor(s.form, CHEST[s.form].M), cut = { ...cutOf(s) }, short = s.sleeve < 0.55, f = family(s.kind);
  for (const [m, [k, by]] of Object.entries(FOLLOWS) as [Measure, [string, number]][]) {
    const a = base[k], b = body[k];
    if (a === undefined || b === undefined) continue;
    let d = ((b - a) / 10) * by;
    if (m === 'sleeve' && short) d *= 0.3;
    if (m === 'cuff' && short) d = ((body.biceps! - base.biceps!) / 10) * 0.9;
    if (m === 'inseam' && s.kind === 'shorts') d *= 0.2;
    if (m === 'length' && f === 'skirt') d = 0;
    cut[m] += d;
  }
  return cut;
}
export function sizeChart(s: Spec): Record<Size, Cut> {
  return Object.fromEntries(SIZE_NAMES.map((n) => [n, gradeTo(s, bodyFor(s.form, CHEST[s.form][n]))])) as Record<Size, Cut>;
}

/* ---------- which pattern suits which design ---------- */

/** Drafts also hold the hidden blocks they grew from, so only pieces that get printed count. */
const find = (p: Parts, end: string) => Object.entries(p).find(([n, q]) => !q.hidden && n.endsWith('.' + end))?.[1];
const pt = (p: Parts, end: string, k: string): FSPoint => {
  const q = find(p, end)?.points[k];
  if (!q) throw new Error(`No point ${k} on ${end}`);
  return q;
};
const X = Math.abs;
const around = (f: string, b: string, k: string): Reader => (p) => (2 * (X(pt(p, f, k).x) + X(pt(p, b, k).x))) / 10;
const tops = (f = 'front', b = 'back', rib: Reader = () => 0) => ({
  chest: around(f, b, 'armhole'), waist: around(f, b, 'waist'), hem: around(f, b, 'hem'),
  length: ((p) => (pt(p, f, 'hem').y - pt(p, f, 'hps').y) / 10 + rib(p)) as Reader,
  shoulder: ((p) => (2 * X(pt(p, f, 'shoulder').x)) / 10) as Reader,
  neckWidth: ((p) => (2 * X(pt(p, f, 'neck').x)) / 10) as Reader, neckDrop: ((p) => (pt(p, f, 'cfNeck').y - pt(p, f, 'hps').y) / 10) as Reader,
});
const arm = (rib: Reader = () => 0) => ({
  sleeve: ((p) => high('sleeve')(p) + rib(p)) as Reader,
  bicep: ((p) => (pt(p, 'sleeve', 'bicepsRight').x - pt(p, 'sleeve', 'bicepsLeft').x) / 10) as Reader,
  cuff: ((p) => {
    const ops = find(p, 'sleeve')!.paths.seam!.ops.flatMap((o) => (o.to ? [o.to] : [])), low = Math.max(...ops.map((q) => q.y)), at = ops.filter((q) => q.y > low - 12).map((q) => q.x);
    return (Math.max(...at) - Math.min(...at)) / 10;
  }) as Reader,
});
/** The depth of a ribbed band, which is cut double and folded. */
const band = (end: string): Reader => (p) => { const b = boxOf(p, end); return b ? Math.min(b[2] - b[0], b[3] - b[1]) / 20 : 0; };
const boxOf = (p: Parts, end: string) => { const part = find(p, end); return part?.paths.seam ? bounds([part.paths.seam.ops]) : null; };
const high = (end: string): Reader => (p) => { const b = boxOf(p, end); return b ? (b[3] - b[1]) / 10 : 0; };
const sector: Reader = (p) => { const a = pt(p, 'skirt', 'in1'), b = pt(p, 'skirt', 'ex1'); return Math.hypot(a.x - b.x, a.y - b.y) / 10 + band('waistband')(p); };
const legRead = {
  inseam: ((p) => (pt(p, 'front', 'floorIn').y - pt(p, 'front', 'fork').y) / 10) as Reader,
  knee: ((p) => (X(pt(p, 'front', 'kneeIn').x - pt(p, 'front', 'kneeOut').x) + X(pt(p, 'back', 'kneeIn').x - pt(p, 'back', 'kneeOut').x)) / 10) as Reader,
  legHem: ((p) => (X(pt(p, 'front', 'floorIn').x - pt(p, 'front', 'floorOut').x) + X(pt(p, 'back', 'floorIn').x - pt(p, 'back', 'floorOut').x)) / 10) as Reader,
  rise: ((p) => (pt(p, 'front', 'fork').y - pt(p, 'front', 'styleWaistIn').y) / 10 + band('waistband')(p)) as Reader,
};
const widthAt = (part: FSPart, y: number) => { const at = trim(part.paths.seam!.ops, y).flatMap((o) => (o.to && o.to.y > y - 0.5 ? [o.to.x] : [])); return at.length ? Math.max(...at) - Math.min(...at) : 0; };
const shortHem = (inside: number): Reader => (p) => (['front', 'back'].reduce((sum, e) => sum + widthAt(find(p, e)!, pt(p, e, 'fork').y + inside * 10), 0)) / 10;
const knob = (option: string, measure: Measure, first: number, lo: number, hi: number, read: Reader): Knob => ({ option, measure, first, lo, hi, read });

const NECK_WORDS: Record<Spec['neck'], string> = { crew: 'round neck', v: 'V-neck', scoop: 'scoop neck', square: 'square neck', boat: 'boat neck', roll: 'roll neck', band: 'stand collar', collar: 'shirt collar', lapel: 'lapels', hood: 'hood' };

function recipe(s: Spec): Recipe {
  const bare = s.sleeve <= 0.02, long = s.sleeve > 0.55, notes: string[] = [], upper = family(s.kind) === 'top' || family(s.kind) === 'dress';
  const neck = (...has: Spec['neck'][]) => { if (!has.includes(s.neck)) notes.push(`The ${NECK_WORDS[s.neck]}: the pattern has a ${NECK_WORDS[has[0]!]}.`); };
  const front = (...has: Spec['front'][]) => { if (!has.includes(s.front)) notes.push({ plain: 'The closed front: the pattern opens at the front.', half: 'The short button opening at the neck.', buttons: 'The button opening at the front.', zip: 'The zip at the front.', double: 'The second row of buttons and its overlap.', open: 'The open front.' }[s.front]); };
  const pocket = (...has: Spec['pocket'][]) => { if (s.pocket !== 'none' && !has.includes(s.pocket)) notes.push(`The ${{ none: '', chest: 'chest pocket', patch: 'patch pockets', flap: 'flap pockets', kangaroo: 'front pouch pocket' }[s.pocket]}.`); };
  if (upper && !bare && s.sleeveStyle !== 'set') notes.push(s.sleeveStyle === 'puff' ? 'The puff: slash and spread the sleeve head to add it.' : 'The bell: spread the sleeve from the elbow to add it.');

  if (s.kind === 'dress' && s.waist !== 'none') {
    neck('crew'); front('plain'); pocket();
    notes.push('A way in: add a zip at the back or the side.', 'The bodice is a fitted base with darts, so sew it in plain cotton first.');
    if (s.slit) notes.push('The slit.');
    const up = tops();
    return { title: 'Darted bodice with a circle skirt', about: 'A fitted bodice and sleeve base joined to a skirt cut from a circle.', notes, draws: [
      { design: 'Breanna', options: {}, only: bare ? /\.(front|back)$/ : /\.(front|back|sleeve)$/, knobs: [knob('chestEase', 'chest', 0.1, 0, 0.35, up.chest)], read: {} },
      { design: 'Sandy', only: /skirt/, options: { gathering: s.pleats === 'gathered' ? 0.6 : 0, waistbandPosition: 0 }, knobs: [], read: {} },
    ] };
  }
  switch (s.kind) {
    case 'tee': case 'dress': {
      if (bare) {
        neck('scoop', 'crew'); front('plain'); pocket();
        const r = tops();
        return { title: 'Sleeveless top', about: 'A front and a back with bound neck and armholes, for stretchy knits.', notes, draws: [{ design: 'Aaron', options: {}, knobs: [knob('chestEase', 'chest', 0.08, -0.05, 0.45, r.chest), knob('lengthBonus', 'length', 0.1, -0.3, 1.9, r.length), knob('hipsEase', 'hem', 0.08, -0.05, 1.2, r.hem)], read: { chest: r.chest, hem: r.hem, length: r.length } }] };
      }
      neck('crew', 'scoop'); front('plain'); pocket();
      if (cutOf(s).sleeve > 31) {
        const r = tops(), a = arm();
        if (s.slit) notes.push('The slit.');
        return { title: s.kind === 'dress' ? 'Long-sleeved knit dress' : 'Long-sleeved T-shirt', about: 'Front, back and a long sleeve with plain hems, for stretchy knits.', notes, draws: [{ design: 'Sven', options: { ribbing: false }, knobs: [
          knob('chestEase', 'chest', 0.15, -0.04, 0.6, r.chest), knob('bicepsEase', 'bicep', 0.15, 0, 0.9, a.bicep), knob('cuffEase', 'cuff', 0.2, 0, 1.5, a.cuff), knob('lengthBonus', 'length', 0.15, -0.3, 2, r.length), knob('hipsEase', 'hem', 0.08, -0.1, 1, r.hem), knob('sleeveLengthBonus', 'sleeve', 0.03, -0.6, 0.25, a.sleeve),
        ], read: { ...r, ...a } }] };
      }
      if (s.kind === 'dress') notes.push('The shaping below the hips: widen the side seams to match the hem.');
      if (s.slit) notes.push('The slit.');
      const r = tops(), a = arm();
      return { title: s.kind === 'dress' ? 'T-shirt dress' : 'T-shirt', about: 'Front, back and a set-in sleeve, for stretchy knits.', notes, draws: [{ design: 'Teagan', options: s.kind === 'dress' ? { fitWaist: true } : {}, knobs: [
        knob('chestEase', 'chest', 0.12, 0, 0.5, r.chest), knob('sleeveEase', 'bicep', 0.15, 0, 0.9, a.bicep), knob('lengthBonus', 'length', 0.15, -0.3, 1.9, r.length), knob('hipsEase', 'hem', 0.18, -0.05, 1.2, r.hem), knob('sleeveLength', 'sleeve', 0.3, 0.1, 1.05, a.sleeve), knob('necklineWidth', 'neckWidth', 0.3, 0.05, 0.6, r.neckWidth), knob('necklineDepth', 'neckDrop', 0.25, 0.1, 0.6, r.neckDrop),
      ], read: { ...r, ...a } }] };
    }
    case 'shirt': case 'jacket': {
      if (s.kind === 'jacket' && bare) {
        const r = tops(); neck('v', 'lapel'); front('buttons'); pocket('flap', 'patch');
        return { title: 'Waistcoat', about: 'Lined, with darts, front facings and welt pockets.', notes, draws: [{ design: 'Wahid', options: {}, knobs: [knob('lengthBonus', 'length', 0.01, -0.1, 0.3, r.length)], read: { chest: r.chest, length: r.length } }] };
      }
      if (s.neck === 'lapel' && s.kind === 'jacket') {
        const r = tops(); front('buttons'); pocket('flap', 'chest', 'patch');
        return { title: 'Tailored jacket', about: 'Two-piece sleeves, lapels, facings, lining and pockets.', notes, draws: [{ design: 'Jaeger', options: {}, knobs: [knob('chestEase', 'chest', 0.08, -0.04, 0.35, r.chest), knob('lengthBonus', 'length', 0.19, -0.1, 0.8, r.length), knob('sleeveLengthBonus', 'sleeve', 0, -0.4, 0.2, high('topsleeve'))], read: { chest: r.chest, length: r.length, sleeve: high('topsleeve'), shoulder: r.shoulder } }] };
      }
      if (s.neck === 'hood' || (s.kind === 'jacket' && (s.front === 'zip' || s.front === 'plain' || s.neck !== 'collar'))) return zipped(s, notes, neck, front, pocket);
      const r = tops('frontLeft', 'back'), a = arm(() => (long ? 6.5 : 0));
      neck('collar', 'band'); front('buttons'); pocket();
      if (s.kind === 'jacket') notes.push('Lining, and the panel seams of a denim jacket: this is an overshirt cut.');
      return { title: s.kind === 'jacket' ? 'Overshirt' : 'Shirt', about: 'Yoke, collar with stand, button placket and cuffs.', notes, draws: [{ design: 'Simon', options: { hemStyle: s.hem === 'curved' ? 'baseball' : 'straight', sleeveStyle: long ? 'long' : 'short' }, knobs: [
        knob('chestEase', 'chest', 0.15, -0.02, 0.55, r.chest), knob('bicepsEase', 'bicep', 0.15, 0, 0.9, a.bicep), knob('lengthBonus', 'length', 0.25, -0.25, 1, r.length), knob('waistEase', 'waist', 0.15, 0, 0.9, r.waist), knob('hipsEase', 'hem', 0.15, 0, 0.7, r.hem), ...(long ? [knob('sleeveLengthBonus', 'sleeve', 0, -0.4, 0.2, a.sleeve)] : [knob('sleeveLengthShort', 'sleeve', 0.4, 0.05, 1, a.sleeve)]),
      ], read: { ...r, sleeve: a.sleeve, bicep: a.bicep } }] };
    }
    case 'jumper': {
      const rib: Reader = (p) => band('waistband')(p), cuff: Reader = (p) => band('cuff')(p), r = tops('front', 'back', rib), a = arm(cuff);
      neck('crew'); front('plain'); pocket();
      return { title: 'Sweatshirt or jumper', about: 'Front, back, sleeve and ribbed bands, for knits.', notes, draws: [{ design: 'Sven', options: { ribbing: true }, knobs: [
        knob('chestEase', 'chest', 0.15, -0.04, 0.6, r.chest), knob('bicepsEase', 'bicep', 0.15, 0, 0.9, a.bicep), knob('lengthBonus', 'length', 0.15, -0.3, 1, r.length), knob('sleeveLengthBonus', 'sleeve', 0.03, -0.6, 0.25, a.sleeve),
      ], read: { chest: r.chest, hem: r.hem, length: r.length, shoulder: r.shoulder, ...a } }] };
    }
    case 'hoodie': {
      if (s.front === 'zip' || s.front === 'open' || s.front === 'buttons' || s.front === 'double') return zipped(s, notes, neck, front, pocket);
      const r = tops('front', 'back', (p) => band('waistband')(p)), a = arm((p) => band('cuff')(p));
      neck('hood'); front('plain'); pocket('kangaroo');
      return { title: 'Hoodie', about: 'A raglan pullover with a three-piece hood, pouch pocket and ribbed bands.', notes: [...notes, 'The sleeve seam: this pattern runs it from the neck to the underarm.'], draws: [{ design: 'Hugo', options: {}, knobs: [
        knob('chestEase', 'chest', 0.08, 0, 0.6, r.chest), knob('bicepsEase', 'bicep', 0.15, 0, 0.9, a.bicep), knob('lengthBonus', 'length', 0, -0.4, 1, r.length), knob('sleeveLengthBonus', 'sleeve', 0.02, -0.6, 0.25, a.sleeve),
      ], read: { chest: r.chest, length: r.length, ...a } }] };
    }
    case 'coat': {
      const r = tops('front', 'back'), men = s.form === 'men';
      neck('lapel'); front('double'); pocket('flap', 'patch');
      const len: Reader = (p) => (pt(p, 'front', 'hem').y - pt(p, 'front', 'hps').y) / 10;
      return { title: 'Double-breasted overcoat', about: 'Lapels, two-piece sleeves, facings, lining and pockets.', notes, draws: [{ design: men ? 'Carlton' : 'Carlita', options: {}, knobs: [
        knob('chestEase', 'chest', 0.1, 0, 0.4, r.chest), knob('length', 'length', 0.69, 0.1, 1.1, len), knob('sleeveLengthBonus', 'sleeve', 0.07, -0.3, 0.3, high('topsleeve')),
      ], read: { chest: r.chest, length: len, sleeve: high('topsleeve'), shoulder: r.shoulder } }] };
    }
    case 'skirt': {
      const c = cutOf(s);
      if (s.slit) notes.push(c.hem / c.hip < 1.12 ? 'The slit at the side front: the pattern has a vent at the back.' : 'The slit.');
      if (s.pleats === 'knife') notes.push('The knife pleats: add three times the pleat depth to the width.');
      notes.push(...(s.waist === 'elastic' ? ['The elastic waist: the pattern has a fitted waistband.'] : []));
      if (c.hem / c.hip < 1.12 && s.pleats !== 'gathered') {
        const len: Reader = (p) => (pt(p, 'front', 'lHem').y - pt(p, 'front', 'lWaist').y) / 10, seat = around('front', 'back', 'rSeat');
        return { title: 'Straight skirt', about: 'A darted front and back with a waistband and a back vent.', notes, draws: [{ design: 'Penelope', options: { backVent: true }, knobs: [knob('lengthBonus', 'length', 0, -0.7, 0.9, len)], read: { hip: seat, length: len, hem: around('front', 'back', 'rHem') } }] };
      }
      return { title: 'Circle skirt', about: 'A skirt cut from part of a circle, with a waistband.', notes, draws: [{ design: 'Sandy', options: { gathering: s.pleats === 'gathered' ? 0.6 : 0, waistbandPosition: 0 }, knobs: [], read: { length: sector } }] };
    }
    case 'trousers': case 'shorts': {
      if (s.kind === 'shorts') {
        if (s.waist === 'elastic') notes.push('The elastic waist: the pattern closes with a fly and a waistband.');
        const inside = cutOf(s).inseam;
        return { title: 'Chino shorts', about: 'A chino pattern cut short, with a zip fly, slanted front pockets and welt back pockets.', notes, draws: [{ design: 'Charlie', options: {}, short: inside, knobs: [knob('kneeEase', 'legHem', 0.15, 0, 2.4, shortHem(inside)), knob('waistHeight', 'rise', -0.04, -0.15, 1.1, legRead.rise)], read: { inseam: () => inside, legHem: shortHem(inside), rise: legRead.rise } }] };
      }
      const soft = (s.waist === 'elastic' || s.legPocket === 'cargo') && cutOf(s).knee < 50, rise = knob('waistHeight', 'rise', soft ? 0.05 : -0.04, -0.15, 1.1, legRead.rise), long = knob('lengthBonus', 'inseam', 0, -0.5, 0.25, legRead.inseam);
      if (!soft && s.waist === 'elastic') notes.push('The elastic waist: the pattern closes with a fly and a waistband.');
      return soft
        ? { title: 'Pull-on trousers', about: 'An elastic waist, side pockets and optional cuffs.', notes, draws: [{ design: 'Paco', options: { elasticatedCuff: false }, knobs: [long, rise], read: legRead }] }
        : { title: 'Chino trousers', about: 'A zip fly, slanted front pockets, welt back pockets and a waistband.', notes, draws: [{ design: 'Charlie', options: {}, knobs: [long, knob('kneeEase', 'knee', 0.15, 0, 1.1, legRead.knee), rise], read: legRead }] };
    }
  }
}
function zipped(s: Spec, notes: string[], neck: (...n: Spec['neck'][]) => void, front: (...f: Spec['front'][]) => void, pocket: (...p: Spec['pocket'][]) => void): Recipe {
  const r = tops('front', 'back', (p) => band('waistband')(p)), a = arm((p) => band('cuff')(p)), hood = s.neck === 'hood';
  if (!hood) neck('crew', 'band');
  front('zip'); pocket('kangaroo', 'patch');
  return { title: hood ? 'Zip hoodie' : 'Zip jacket', about: `Front, back, sleeve${hood ? ', hood' : ''} and ribbed bands, closed with a zip.`, notes, draws: [{ design: 'Huey', options: { hood, ribbing: true }, knobs: [
    knob('chestEase', 'chest', 0.15, -0.04, 0.6, r.chest), knob('bicepsEase', 'bicep', 0.15, 0, 0.9, a.bicep), knob('lengthBonus', 'length', 0.15, -0.3, 1, r.length), knob('sleeveLengthBonus', 'sleeve', 0, -0.6, 0.25, a.sleeve),
  ], read: { chest: r.chest, length: r.length, shoulder: r.shoulder, ...a } }] };
}

/* ---------- drafting ---------- */

/** A line cut off below y, as straight steps. */
function trim(ops: FSOp[], y: number): FSOp[] {
  const pts: FSPoint[] = []; let at: FSPoint = { x: 0, y: 0 }, start = at, closed = false;
  for (const o of ops) {
    if (o.type === 'curve') for (let i = 1; i <= 24; i++) { const t = i / 24, u = 1 - t, f = (k: 'x' | 'y') => u * u * u * at[k] + 3 * u * u * t * o.cp1![k] + 3 * u * t * t * o.cp2![k] + t * t * t * o.to![k]; pts.push({ x: f('x'), y: f('y') }); }
    else if (o.to) pts.push(o.to);
    if (o.type === 'move') start = o.to!;
    if (o.type === 'close') closed = true;
    if (o.to) at = o.to;
  }
  if (pts.length > 3 && Math.hypot(at.x - start.x, at.y - start.y) < 0.5) closed = true;
  const out: FSPoint[] = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!, b = pts[(i + 1) % n]!;
    if (a.y <= y) out.push(a);
    if ((i < n - 1 || closed) && (a.y <= y) !== (b.y <= y)) { const t = (y - a.y) / (b.y - a.y); out.push({ x: a.x + (b.x - a.x) * t, y }); }
  }
  if (out.length < 2) return [];
  return [...out.map((to, i): FSOp => ({ type: i ? 'line' : 'move', to })), ...(closed ? [{ type: 'close' } as FSOp] : [])];
}

function bounds(all: FSOp[][]): [number, number, number, number] {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const see = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const ops of all) {
    let at: FSPoint = { x: 0, y: 0 };
    for (const o of ops) {
      if (o.type === 'curve') for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t, f = (k: 'x' | 'y') => u * u * u * at[k] + 3 * u * u * t * o.cp1![k] + 3 * u * t * t * o.cp2![k] + t * t * t * o.to![k]; see(f('x'), f('y')); }
      if (o.to) { see(o.to.x, o.to.y); at = o.to; }
    }
  }
  return [x0, y0, x1, y1];
}
const draft = (d: keyof typeof FS, m: Measures, options: Record<string, unknown>, sa: number, complete: boolean) => new (FS[d] as FSDesign)({ measurements: m, options, sa, complete }).draft();

const WORDS: Record<string, string> = {
  fly: 'Fly', topsleeve: 'Top sleeve', undersleeve: 'Under sleeve', frontLeft: 'Left front', frontRight: 'Right front', hoodSide: 'Hood side', hoodCenter: 'Hood centre', waistband: 'Waistband', armBinding: 'Armhole binding', neckBinding: 'Neck binding',
};
const say = (id: string) => { const n = id.split('.').pop()!; return WORDS[n] ?? n.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, (c) => c.toUpperCase()); };
const MATERIALS: Record<string, string> = { fabric: '', lining: ' in lining', canvas: ' in canvas', interfacing: ' in interfacing', ribbing: ' in rib', heavyCanvas: ' in heavy canvas' };

export function plan(s: Spec, body: Measures, seam = 10): SewingPattern {
  const r = recipe(s), want = gradeTo(s, body), pieces: PatternPiece[] = [], checks: Check[] = [];
  for (const d of r.draws) {
    const options = { ...d.options };
    if (d.design === 'Sandy') {
      const long = s.kind === 'dress' ? want.length - body.hpsToWaistBack! / 10 : want.length, full = 1 + Number(options.gathering ?? 0);
      options.circleRatio = Math.max(0.15, Math.min(1, (want.hem - want.waist * full) / (2 * Math.PI * Math.max(20, long))));
      options.lengthBonus = (long * 10) / body.waistToFloor!;
    }
    for (const k of d.knobs) {
      if (k.measure === 'sleeve' && s.sleeve <= 0.02) continue;
      const goal = want[k.measure], at = (v: number) => { try { return k.read(draft(d.design, body, { ...options, [k.option]: v }, 0, false).parts[0]!) - goal; } catch { return NaN; } };
      let a = k.first, fa = at(a), b = Math.min(k.hi, a + 0.1), fb = at(b), best = Math.abs(fb) < Math.abs(fa) ? b : a, err = Math.min(Math.abs(fa), Math.abs(fb));
      for (let i = 0; i < 4 && err > 0.1 && Number.isFinite(fa) && Number.isFinite(fb) && Math.abs(fb - fa) > 1e-6; i++) {
        const c = Math.max(k.lo, Math.min(k.hi, b - (fb * (b - a)) / (fb - fa)));
        if (c === b) break;
        a = b; fa = fb; b = c; fb = at(b);
        if (Math.abs(fb) < err) { err = Math.abs(fb); best = b; }
      }
      options[k.option] = best;
    }
    const p = draft(d.design, body, options, seam, true), set = p.parts[0]!, list = (p.setStores[0]!.cutlist ?? {}) as Record<string, { materials?: Record<string, { cut: number; onFold?: boolean }[]> }>;
    for (const [m, read] of Object.entries(d.read) as [Measure, Reader][]) if (measuresOf(s).includes(m)) { try { const got = read(set); if (Number.isFinite(got) && got > 0) checks.push({ measure: m, wanted: want[m], got }); } catch { /* this pattern has no such line */ } }
    for (const [id, part] of Object.entries(set)) {
      if (part.hidden || (d.only && !d.only.test(id))) continue;
      const lines: Line[] = [];
      for (const [name, path] of Object.entries(part.paths)) {
        const cls = (path.attributes.list.class ?? []).join(' ');
        if (path.hidden || !path.ops.length || /\bhidden\b/.test(cls)) continue;
        let role: Role | null = null;
        if (name.startsWith('__')) role = /grainline/.test(name) ? 'grain' : /cutonfold/.test(name) ? 'fold' : null;
        else if (/\bsa\b/.test(cls)) role = 'cut';
        else if (/help|dotted|dashed|lashed|note|stroke-sm/.test(cls)) role = 'mark';
        else if (/fabric|lining|canvas|interfacing|various/.test(cls)) role = 'sew';
        const ops = d.short !== undefined && /\.(front|back)$/.test(id) ? trim(path.ops, part.points.fork!.y + d.short * 10 + (role === 'cut' ? 30 : 0)) : path.ops;
        if (role && ops.length) lines.push({ role, ops });
      }
      const solid = lines.filter((l) => l.role === 'cut' || l.role === 'sew');
      if (!solid.length) continue;
      const [x0, y0, x1, y1] = bounds(lines.map((l) => l.ops)), move = (q: FSPoint): FSPoint => ({ x: q.x - x0, y: q.y - y0 });
      const mats = Object.entries(list[id]?.materials ?? {}), fold = lines.some((l) => l.role === 'fold');
      const cut = mats.map(([m, c]) => `Cut ${c.reduce((n, q) => n + q.cut, 0)}${fold ? ' on the fold' : ''}${MATERIALS[m] ?? ` in ${m}`}`).join(', ') || (fold ? 'Cut 1 on the fold' : 'Cut 2');
      pieces.push({
        name: say(id), cut, fold, count: mats.filter(([m]) => m === 'fabric').flatMap(([, c]) => c).reduce((n, q) => n + q.cut, 0) || (mats.length ? 0 : fold ? 1 : 2),
        lines: lines.map((l) => ({ role: l.role, ops: l.ops.map((o) => ({ type: o.type, ...(o.to ? { to: move(o.to) } : {}), ...(o.cp1 ? { cp1: move(o.cp1) } : {}), ...(o.cp2 ? { cp2: move(o.cp2) } : {}) })) })),
        marks: Object.values(part.snippets).filter((q) => d.short === undefined || !/\.(front|back)$/.test(id) || q.anchor.y < part.points.fork!.y + d.short * 10).flatMap((q): PatternPiece['marks'] => (/notch/.test(q.def) ? [{ at: move(q.anchor), kind: 'notch' }] : q.def === 'button' ? [{ at: move(q.anchor), kind: 'button' }] : q.def === 'buttonhole' ? [{ at: move(q.anchor), kind: 'buttonhole' }] : [])),
        w: x1 - x0, h: y1 - y0, x: 0, y: 0,
      });
    }
  }
  const [w, h] = shelve(pieces, Math.max(1500, ...pieces.map((p) => p.w + 1)), 30);
  return { design: r.draws.map((d) => d.design).join(' + '), title: r.title, about: r.about, pieces, checks, notes: r.notes, w, h, ...clothFor(pieces), seam };
}
/** Puts the pieces on rows, tallest first. */
function shelve(list: { w: number; h: number; x: number; y: number }[], wide: number, gap: number): [number, number] {
  let x = 0, y = 0, row = 0, w = 0;
  for (const p of [...list].sort((a, b) => b.h - a.h)) {
    if (x > 0 && x + p.w > wide) { x = 0; y += row + gap; row = 0; }
    p.x = x; p.y = y; x += p.w + gap; row = Math.max(row, p.h); w = Math.max(w, p.x + p.w);
  }
  return [w, y + row];
}
/** A rough length of cloth, 140 cm wide: folded in half when every piece fits on half the width. */
function clothFor(pieces: PatternPiece[]): { cloth: number; clothWide: number } {
  const used = pieces.filter((p) => p.count > 0), folded = used.every((p) => p.w <= 690), copies: { w: number; h: number; x: number; y: number }[] = [];
  for (const p of used) for (let i = 0; i < (folded ? Math.ceil(p.fold ? p.count : p.count / 2) : p.count); i++) copies.push({ w: folded || !p.fold ? p.w : Math.min(p.w * 2, 1390), h: p.h, x: 0, y: 0 });
  const [, h] = shelve(copies, folded ? 700 : 1400, 10);
  return { cloth: Math.ceil((h * 1.05) / 100) / 10, clothWide: 140 };
}
export const bodyOf = (form: Form, size: Size, own?: Parameters<typeof bodyFor>[2]) => bodyFor(form, own?.chest ?? CHEST[form][size], own ?? {});
