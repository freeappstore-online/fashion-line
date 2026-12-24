/** One answer for the pattern screen: the drafted pieces, the size chart and the body they are for. */
import type { Cut } from '../engine/cut';
import type { Spec } from '../lib/model';
import { bodyOf, plan, type SewingPattern, sizeChart } from './plan';
import { BODY_KEYS, type BodyKey, type Fitting, type Size } from './sizes';

export interface SewWant { spec: Spec; size: Size | 'own'; own: Fitting['own']; /** cm */ seam: number; /** Leaves out the drafting, which is the slow part. */ chartOnly?: boolean }
export interface Sewing { pattern: SewingPattern | null; chart: Record<Size, Cut>; /** cm */ body: Record<BodyKey, number> }
export function sewing({ spec, size, own, seam, chartOnly }: SewWant): Sewing {
  const body = size === 'own' ? bodyOf(spec.form, 'M', own) : bodyOf(spec.form, size);
  return { pattern: chartOnly ? null : plan(spec, body, seam * 10), chart: sizeChart(spec), body: Object.fromEntries(BODY_KEYS.map((k) => [k, body[k]! / 10])) as Record<BodyKey, number> };
}
