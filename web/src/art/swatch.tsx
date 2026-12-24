import type { ReactElement } from 'react';
import type { Spec } from '../lib/model';
import { repeatOf } from '../engine/surface';
import { tile } from './Cloth';
import { FACE } from './Garment';
import { Motif } from './Motifs';

/** A drawing with the size in cm it has on the garment, ready to be turned into dots. */
export interface Swatch { node: ReactElement; w: number; h: number; wide: number; tall: number }
const svg = (w: number, h: number, box: string, body: ReactElement) => <svg xmlns="http://www.w3.org/2000/svg" width={w} height={h} viewBox={box} preserveAspectRatio="none">{body}</svg>;

/** One repeat of the print. */
export function printSwatch(s: Spec, dots = 14): Swatch | null {
  const t = tile(s.pattern, s.patternColour, s.patternColour2);
  if (!t) return null;
  const k = repeatOf(s), W = t.w === 400 ? 8 : t.w, H = t.h === 400 ? 8 : t.h, wide = W * k, tall = H * k;
  const w = Math.max(4, Math.min(1024, Math.round(wide * dots * (W === 8 ? 0.5 : 1)))), h = Math.max(4, Math.min(1024, Math.round(tall * dots * (H === 8 ? 0.5 : 1))));
  return { node: svg(w, h, `0 0 ${W} ${H}`, t.art), w, h, wide, tall };
}
/** The words, drawing or picture on the garment. `room` is the width in cm that it may fill. */
export function artSwatch(s: Spec, room: number, dots = 20): Swatch | null {
  if (s.art === 'none' || (s.art === 'text' && !s.artText.trim()) || (s.art === 'picture' && !s.artPicture)) return null;
  const size = s.art === 'text' ? 0 : s.art === 'motif' ? Math.max(3, (0.12 + s.artSize * 0.9) * room * 0.85) : 4 + s.artSize * room * 1.1;
  if (s.art === 'text') {
    const n = Math.max(3, [...s.artText].length), em = Math.min(26, (room * (0.2 + s.artSize * 1.05)) / (n * (s.artFont === 'wide' ? 0.72 : 0.58))), wide = Math.min(70, em * (n * 1.05 + 1.2)), tall = em * 1.7, k = Math.min(dots, 1400 / wide), w = Math.round(wide * k), h = Math.round(tall * k);
    return { node: svg(w, h, `${-wide * 5} ${-tall * 5} ${wide * 10} ${tall * 10}`, <text textAnchor="middle" y={em * 3.5} {...FACE[s.artFont]} fontSize={em * 10} fill={s.artColour}>{s.artText}</text>), w, h, wide, tall };
  }
  const w = Math.min(1000, Math.round(size * dots));
  if (s.art === 'motif') return { node: svg(w, w, '-55 -55 110 110', <Motif name={s.artMotif} colour={s.artColour} gap={s.body} />), w, h: w, wide: size, tall: size };
  return { node: svg(w, w, '0 0 100 100', <image href={s.artPicture} width="100" height="100" preserveAspectRatio="xMidYMid meet" />), w, h: w, wide: size, tall: size };
}
