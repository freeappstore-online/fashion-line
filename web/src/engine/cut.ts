/** The exact measurements of a design, in cm, for the sample size. Sliders set them all at once; each can also be typed in. */
import { family, type Form, type Spec } from '../lib/model';
import { SHAPES } from './body';

export const MEASURES = ['chest', 'waist', 'hip', 'hem', 'length', 'shoulder', 'neckWidth', 'neckDrop', 'neckBack', 'sleeve', 'bicep', 'cuff', 'rise', 'inseam', 'thigh', 'knee', 'legHem'] as const;
export type Measure = (typeof MEASURES)[number];
export type Cut = Record<Measure, number>;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Length in cm at the short and long end of the slider: from the shoulder, from the waist for skirts, and the inside leg for trousers. */
export const LENGTHS: Record<Spec['kind'], [number, number]> = {
  tee: [42, 96], shirt: [46, 100], jumper: [44, 92], hoodie: [46, 94], jacket: [48, 96], coat: [70, 142], dress: [78, 139], skirt: [30, 101], trousers: [26, 73.5], shorts: [6, 50],
};
export const ARM: Record<Form, number> = { women: 58, men: 65 };
const tall = (f: Form) => (f === 'men' ? 1.075 : 1);

/** Which measurements matter for this garment, in the order a maker would list them. */
export function measuresOf(s: Spec): Measure[] {
  const f = family(s.kind);
  if (f === 'legs') return ['waist', 'hip', 'rise', 'inseam', 'thigh', 'knee', 'legHem'];
  if (f === 'skirt') return ['waist', 'hip', 'length', 'hem'];
  const out: Measure[] = ['chest', 'waist', 'hem', 'length', 'shoulder', 'neckWidth', 'neckDrop', 'neckBack'];
  if (f === 'dress') out.splice(2, 0, 'hip');
  if (s.sleeve > 0.02) out.push('sleeve', 'bicep', 'cuff');
  return out;
}

/** What the sliders alone give. */
export function sliderCut(s: Spec): Cut {
  const b = SHAPES[s.form], f = family(s.kind), outer = s.kind === 'coat' ? 9 : s.kind === 'jacket' ? 6 : 0, k = tall(s.form);
  const [lo, hi] = LENGTHS[s.kind];
  const chest = b.bust * (1.03 + 0.4 * s.fit) + outer, boxy = Math.min(1, s.fit * 1.7 + (f === 'top' ? 0.25 : 0) + outer * 0.02);
  const length = lerp(lo, hi, s.length) * (f === 'legs' ? 1 : k);
  let waist = lerp(b.waist * 1.07 + outer, chest * 0.985, boxy), hip = Math.max(b.hips * (1.04 + s.fit * 0.22) + outer, 0), hem: number;
  if (f === 'top') {
    const low = length - (b.hps - b.hipY);
    hem = Math.max(chest * 0.99, low > -14 ? hip * Math.min(1, 1 + low / 60) : 0) + s.flare * 70 * Math.min(1.6, length / 60);
    hip = Math.max(hip, chest * 0.98);
  } else {
    if (f === 'skirt' || f === 'legs') waist = b.waist * (1.02 + s.fit * 0.06);
    const skirt = f === 'skirt' ? length : length - (b.hps - b.waistY);
    hem = Math.max(hip + 1, hip * 0.97 + s.flare * 300 * Math.min(1.5, (skirt + 12) / 72));
  }
  const wide: Record<Spec['neck'], [number, number, number]> = {
    crew: [15.8, 8.6, 1.9], v: [16.4, 18.5, 2], scoop: [21, 16, 4], square: [21.5, 14.5, 4], boat: [27, 6.4, 3], roll: [15, 6.8, 1.6], band: [15, 7.2, 1.7], collar: [15.2, 7.6, 1.7], lapel: [16.4, s.kind === 'coat' ? 25 : 30, 1.8], hood: [16.6, 9, 2.1],
  };
  const men = s.form === 'men' ? 1.13 : 1, n = wide[s.neck];
  const arm = ARM[s.form], bicep = (s.form === 'men' ? 33 : 28) * (1.1 + s.sleeveWidth * 0.75) + outer * 0.55, sleeve = s.sleeve <= 0.02 ? 0 : arm * lerp(0.27, 1.04, s.sleeve);
  const wrist = (s.form === 'men' ? 19.5 : 17) * (1.22 + s.sleeveWidth * 0.7) + outer * 0.5, way = Math.min(1, sleeve / arm);
  let cuff = lerp(bicep * 0.99, wrist, Math.max(0, (way - 0.25) / 0.75) ** 1.1);
  if (s.sleeveStyle === 'bell') cuff = bicep * 1.05 + way * 26;
  if (s.sleeveStyle === 'puff' && way < 0.8) cuff = bicep * 0.98;
  const leg = s.form === 'men' ? 1.05 : 1, thigh = b.hips * (0.6 + s.legWidth * 0.26 + s.fit * 0.05) * leg, inseam = f === 'legs' ? length * (s.form === 'men' ? 1.04 : 1) : 78;
  const kneeFull = 38 * leg + s.legWidth * 34, hemFull = 26 * leg + s.legFlare * 44 + s.legWidth * 12, down = Math.min(1, inseam / 80);
  const legHem = down < 0.5 ? lerp(thigh * 0.97, kneeFull, down / 0.5) + (s.legFlare - 0.4) * 8 : lerp(kneeFull, hemFull, (down - 0.5) / 0.5);
  return {
    chest, waist, hip, hem, length, shoulder: b.shoulderSpan + s.fit * 9 + outer * 0.22,
    neckWidth: n[0] * men, neckDrop: n[1] * (men * 0.5 + 0.5), neckBack: n[2], sleeve, bicep, cuff,
    rise: lerp(21, 31, s.rise) * k, inseam, thigh, knee: kneeFull, legHem,
  };
}
/** Limits that keep a garment wearable by the mannequin, and the drawing sound. */
export function limits(s: Spec, m: Measure): [number, number] {
  const b = SHAPES[s.form], f = family(s.kind);
  const L: Record<Measure, [number, number]> = {
    chest: [b.bust * 0.98, b.bust + 70], waist: [f === 'top' || f === 'dress' ? b.waist * 1.02 : b.waist * 0.97, b.waist + (f === 'top' || f === 'dress' ? 90 : 14)], hip: [b.hips * 1.0, b.hips + 70], hem: [f === 'top' ? b.waist * 1.05 : b.hips * 0.95, 480],
    length: f === 'skirt' ? [24, 108] : [34, 150], shoulder: [b.shoulderSpan - 6, b.shoulderSpan + 26], neckWidth: [13, 32], neckDrop: [4, 40], neckBack: [1, 24], sleeve: [16, ARM[s.form] + 14], bicep: [28, 80], cuff: [16, 90],
    rise: [17, 38], inseam: [4, 90], thigh: [b.hips * 0.57, 110], knee: [30, 110], legHem: [22, 120],
  };
  return L[m];
}
export function cutOf(s: Spec): Cut {
  const c = sliderCut(s), own = s.cm;
  if (own) for (const m of measuresOf(s)) { const v = own[m]; if (v !== undefined) { const [a, z] = limits(s, m); c[m] = Math.max(a, Math.min(z, v)); } }
  return c;
}
/** The slider positions that come closest to the typed measurements, for the technical drawing. */
export function nearSliders(s: Spec): Spec {
  if (!s.cm) return s;
  const want = cutOf(s), out: Spec = { ...s, cm: undefined }, f = family(s.kind);
  const seek = (key: 'fit' | 'length' | 'sleeve' | 'sleeveWidth' | 'flare' | 'rise' | 'legWidth' | 'legFlare', m: Measure, from = 0) => {
    let a = from, b = 1;
    for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (sliderCut({ ...out, [key]: c })[m] < want[m]) a = c; else b = c; }
    out[key] = (a + b) / 2;
  };
  if (f === 'legs') { seek('fit', 'hip'); seek('length', 'inseam'); seek('rise', 'rise'); seek('legWidth', 'thigh'); seek('legFlare', 'legHem'); return out; }
  seek('fit', f === 'skirt' ? 'hip' : 'chest'); seek('length', 'length');
  if (f !== 'skirt' && s.sleeve > 0.02) { seek('sleeve', 'sleeve', 0.03); seek('sleeveWidth', 'bicep'); }
  seek('flare', 'hem');
  return out;
}
