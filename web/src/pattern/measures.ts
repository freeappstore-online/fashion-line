/** Body measurements for every size, in cm, taken from FreeSewing's standard size tables. */
import { cisFemaleAdult, cisMaleAdult } from '../../library/patterns.js';
import type { Form } from '../lib/model';
import { BODY_KEYS, type BodyKey } from './sizes';

export { SIZE_NAMES, CHEST, BODY_KEYS, type Size, type BodyKey } from './sizes';

export type Measures = Record<string, number>; // mm, as the pattern library wants them
export function bodyFor(form: Form, chest: number, own: Partial<Record<BodyKey, number>> = {}): Measures {
  const rows = Object.values(form === 'women' ? cisFemaleAdult : cisMaleAdult).sort((a, b) => a.chest! - b.chest!), c = chest * 10;
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1]!.chest! < c) i++;
  const a = rows[i]!, b = rows[i + 1]!, t = (c - a.chest!) / (b.chest! - a.chest!), out: Measures = {};
  for (const k of Object.keys(a)) out[k] = a[k]! + (b[k]! - a[k]!) * t;
  for (const k of BODY_KEYS) {
    const v = own[k];
    if (v === undefined) continue;
    const r = (v * 10) / out[k]!;
    // Neighbouring measurements move along with the one that was changed.
    const with_: Record<string, string[]> = { chest: ['highBust', 'underbust', 'bustFront', 'highBustFront', 'bustSpan'], waist: ['waistBack'], seat: ['seatBack', 'upperLeg'], hpsToWaistBack: ['hpsToWaistFront', 'hpsToBust', 'waistToArmpit'], shoulderToWrist: ['shoulderToElbow'], waistToFloor: ['waistToKnee'], inseam: [] };
    for (const q of with_[k] ?? []) if (out[q]) out[q]! *= r;
    out[k] = v * 10;
  }
  return out;
}
