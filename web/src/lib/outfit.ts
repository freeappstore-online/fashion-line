import type { Look, Piece } from './model';
import type { Ordered } from './engine';

export const outfitOf = (look: Look, pieces: Piece[]) => {
  const find = (id: string | null) => pieces.find((p) => p.id === id) ?? null;
  return { top: find(look.top), bottom: find(look.bottom), dress: find(look.dress), outer: find(look.outer) };
};
/** What a look wears, from the skin outwards, all cut for its own mannequin. */
export function orderOf(look: Look, pieces: Piece[]): Ordered {
  const o = outfitOf(look, pieces);
  return { layers: [o.bottom, o.top, o.dress, o.outer].flatMap((p) => (p ? [{ ...p.spec, form: look.form }] : [])), form: look.form, skin: look.skin, tucked: look.tucked && !!o.top && !!o.bottom, whole: true };
}
