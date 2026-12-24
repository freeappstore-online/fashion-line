import { memo, useId } from 'react';
import { armAt, armWidth, BODIES, closed, tuck, type Pt, type Run } from '../lib/shape';
import type { Form, Look, Spec } from '../lib/model';
import { blend, inkOn, light } from '../lib/colour';
import { cleanId, GarmentPart } from './Garment';

const flip = (run: Run): Run => run.map(([x, y]) => [-x, y] as Pt).reverse();
const mirror = (run: Run): Run => run.map(([x, y]) => [-x, y] as Pt);

function bodyPaths(form: Form) {
  const b = BODIES[form];
  const men = form === 'men';
  const side: Run = [[b.neck - 3, 122], [b.neck - 2, 146], [b.neck + 6, 160], [b.sh * 0.62, 168], [b.sh - 6, b.ySh], [b.sh - 5, b.ySh + 22], [b.chest, b.yArm - 6], [b.chest - 1, b.yArm + 22], [b.waist, b.yWaist], [b.hip - 3, b.yHip - 32], [b.hip, b.yHip + 6], [b.hip - 3, b.yCrotch + 50], [41, b.yKnee - 26], [39, b.yKnee + 4], [men ? 43 : 41, b.yKnee + 68], [33, 790], [30, b.yAnkle + 6]];
  const inside: Run = [[15, b.yAnkle + 6], [14, 780], [12, b.yKnee + 74], [15, b.yKnee + 6], [12, b.yKnee - 40], [3, b.yCrotch + 40], [0, b.yCrotch]];
  const torso = closed([[-b.neck + 3, 122], [b.neck - 3, 122]], side, [side.at(-1)!, inside[0]!], inside, flip(inside), [flip(inside).at(-1)!, flip(side)[0]!], flip(side));
  const out: Run = [], inn: Run = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; const { p, n } = armAt(b, t); const w = armWidth(b, t) * (t > 0.3 && t < 0.55 ? 1.04 : 1); out.push([p[0] + n[0] * w, p[1] + n[1] * w]); inn.push([p[0] - n[0] * w, p[1] - n[1] * w]); }
  out[0] = [b.sh - 8, b.ySh - 3]; inn[0] = [b.chest - 6, b.yArm - 24];
  const [ox, oy] = out.at(-1)!, [ix, iy] = inn.at(-1)!;
  const hand: Run = [[ox, oy], [ox + 5, oy + 14], [ox + 5, oy + 34], [ox + 1, oy + 52], [ox - 6, oy + 58], [ox - 11, oy + 50], [ix - 1, iy + 30], [ix - 6, iy + 34], [ix - 7, iy + 20], [ix - 1, iy + 8], [ix, iy]];
  const arm = closed(out, hand, [...inn].reverse());
  const armL = closed(mirror(out), mirror(hand), mirror([...inn].reverse()));
  return { torso, arms: arm + armL };
}

function Base({ form, straps }: { form: Form; straps: boolean }) {
  const b = BODIES[form];
  const top = `M${-b.chest + 4} ${b.yArm - 20}C-20 ${b.yArm - 4} 20 ${b.yArm - 4} ${b.chest - 4} ${b.yArm - 20}L${b.chest + 1} ${b.yArm + 18}Q${b.waist + 2} ${b.yWaist - 40} ${b.waist + 1} ${b.yWaist}Q${b.hip + 2} ${b.yHip - 34} ${b.hip + 1} ${b.yHip + 10}L${b.hip - 1} ${b.yCrotch + 24}L4 ${b.yCrotch + 24}L0 ${b.yCrotch + 6}L-4 ${b.yCrotch + 24}L${-b.hip + 1} ${b.yCrotch + 24}L${-b.hip - 1} ${b.yHip + 10}Q${-b.hip - 2} ${b.yHip - 34} ${-b.waist - 1} ${b.yWaist}Q${-b.waist - 2} ${b.yWaist - 40} ${-b.chest - 1} ${b.yArm + 18}Z`;
  return <path d={`${top}${straps ? `M${-b.chest + 12} ${b.yArm - 18}L${-b.neck - 14} ${b.yNeck + 10}h6L${-b.chest + 24} ${b.yArm - 12}ZM${b.chest - 12} ${b.yArm - 18}L${b.neck + 14} ${b.yNeck + 10}h-6L${b.chest - 24} ${b.yArm - 12}Z` : ''}`} fill="#c9c6cc" stroke="#8d8a92" strokeWidth="1" />;
}

function Hair({ style, colour, part, back }: { style: Look['hair']; colour: string; part: 'behind' | 'front'; back: boolean }) {
  const line = inkOn(colour);
  const p = { fill: colour, stroke: line, strokeWidth: 1.2, strokeLinejoin: 'round' as const };
  if (part === 'behind') {
    if (back) return null;
    if (style === 'bob') return <path {...p} d="M-33 84C-38 40 38 40 33 84C36 104 36 122 32 136C14 130 -14 130 -32 136C-36 122 -36 104 -33 84Z" />;
    if (style === 'long') return <path {...p} d="M-32 80C-37 38 37 38 32 80C38 120 44 160 38 214C20 206 -20 206 -38 214C-44 160 -38 120 -32 80Z" />;
    if (style === 'curls') return <path {...p} d="M-30 60C-40 34 -14 22 0 28C14 22 40 34 32 58C48 66 48 88 40 96C48 110 38 132 24 130C10 136 -10 136 -24 130C-38 132 -48 110 -40 96C-48 88 -48 68 -30 60Z" />;
    if (style === 'scarf') return <path {...p} d="M-34 88C-38 40 38 40 34 88C36 120 46 144 52 168C24 186 -24 186 -52 168C-46 144 -36 120 -34 88Z" />;
    const cap = <path {...p} d="M-29 92C-36 38 36 38 29 92Z" />;
    return style === 'bun' ? <g><circle {...p} cx="0" cy="45" r="15" />{cap}</g> : cap;
  }
  if (back) {
    if (style === 'long') return <path {...p} d="M-32 80C-37 36 37 36 32 80C38 120 44 160 38 218C20 226 -20 226 -38 218C-44 160 -38 120 -32 80Z" />;
    if (style === 'bob') return <path {...p} d="M-33 84C-38 38 38 38 33 84C36 104 36 122 32 138C14 144 -14 144 -32 138C-36 122 -36 104 -33 84Z" />;
    if (style === 'curls') return <path {...p} d="M-30 60C-40 34 -14 22 0 28C14 22 40 34 32 58C48 66 48 88 40 96C48 110 38 132 24 130C10 140 -10 140 -24 130C-38 132 -48 110 -40 96C-48 88 -48 68 -30 60Z" />;
    if (style === 'scarf') return <path {...p} d="M-34 88C-38 40 38 40 34 88C36 120 46 144 52 168C24 192 -24 192 -52 168C-46 144 -36 120 -34 88Z" />;
    return <g>{style === 'bun' && <circle {...p} cx="0" cy="58" r="16" />}<path {...p} d="M-30 88C-36 40 36 40 30 88C28 106 18 122 0 124C-18 122 -28 106 -30 88Z" />{style === 'bun' && <circle {...p} cx="0" cy="54" r="15" />}</g>;
  }
  if (style === 'scarf') return <path {...p} fillRule="evenodd" d="M-34 88C-38 40 38 40 34 88C36 112 42 130 46 156C26 176 -26 176 -46 156C-42 130 -36 112 -34 88ZM-25 88C-25 112 -12 129 0 129C12 129 25 112 25 88C25 64 14 56 0 56C-14 56 -25 64 -25 88Z" />;
  if (style === 'short') return <path {...p} d="M-30 88C-38 36 38 36 30 88C29 76 26 68 18 63C4 70 -14 68 -22 62C-28 70 -29 78 -30 88Z" />;
  if (style === 'bun') return <path {...p} d="M-30 90C-36 38 36 38 30 90C29 74 20 60 0 58C-20 60 -29 74 -30 90Z" />;
  if (style === 'curls') return <path {...p} d="M-31 92C-42 78 -34 40 0 38C34 40 42 78 31 92C30 84 30 76 25 70C20 74 14 68 9 70C3 74 -4 68 -9 71C-15 75 -20 69 -25 72C-29 78 -30 84 -31 92Z" />;
  return <path {...p} d="M-31 100C-38 38 38 38 31 100C31 84 24 72 8 58C-4 72 -26 74 -31 100Z" />;
}

function Shoes({ style, colour }: { style: Look['shoes']; colour: string }) {
  const p = { fill: colour, stroke: inkOn(colour), strokeWidth: 1.4, strokeLinejoin: 'round' as const };
  const sole = light(colour) > 0.75 ? '#8f8c94' : '#f2f0ee';
  const one = (() => {
    switch (style) {
      case 'boots': return <g><path {...p} d="M11 770C18 773 28 773 35 770L34 826C40 838 46 846 46 858C46 864 14 864 13 858C12 844 12 836 13 826Z" /><path d="M13 858C14 868 46 868 46 858Z" fill={inkOn(colour)} /></g>;
      case 'heels': return <g><path {...p} d="M14 822C18 832 28 832 31 822C36 838 40 850 38 862C34 870 18 870 16 860C15 850 15 836 14 822Z" /></g>;
      case 'flats': return <g><path {...p} d="M14 836C12 852 14 866 26 867C40 867 42 852 33 834C30 846 18 848 14 836Z" /></g>;
      default: return <g><path {...p} d="M12 818C18 822 27 822 33 818C35 832 48 842 47 856L12 857C11 842 11 830 12 818Z" /><path d="M11 855H48C49 864 47 868 42 868H14C10 868 10 862 11 855Z" fill={sole} stroke={inkOn(sole)} strokeWidth="1.200" /><path d="M20 832l12 -3M21 839l14 -4" stroke={sole} strokeWidth="2" strokeLinecap="round" /></g>;
    }
  })();
  return <g>{one}<g transform="scale(-1 1)">{one}</g></g>;
}

export interface Outfit { top?: Spec | null; bottom?: Spec | null; dress?: Spec | null; outer?: Spec | null }
type Person = Pick<Look, 'form' | 'skin' | 'hair' | 'hairColour' | 'shoes' | 'shoeColour'>;

/** A standing figure wearing the pieces, drawn from the inside out. */
export function Dressed({ person, outfit, tucked, view = 'front', uid }: { person: Person; outfit: Outfit; tucked: boolean; view?: 'front' | 'back'; uid: string }) {
  const { torso, arms } = bodyPaths(person.form);
  const line = blend(person.skin, '#14121a', 0.45);
  const wear = (s?: Spec | null) => (s ? { ...s, form: person.form } : null);
  const bottom = wear(outfit.bottom), rawTop = wear(outfit.top);
  const top = rawTop && bottom && tucked ? tuck(rawTop, bottom) : rawTop, dress = wear(outfit.dress), outer = wear(outfit.outer);
  const inner = (tucked ? [top, bottom, dress] : [bottom, top, dress]).filter((s): s is Spec => s !== null);
  const id = (s: Spec) => `${uid}${s === top ? 't' : s === bottom ? 'b' : s === dress ? 'd' : 'o'}`;
  const back = view === 'back';
  const feet = <Shoes style={person.shoes} colour={person.shoeColour} />;
  return (
    <g>
      {outer && <GarmentPart spec={outer} view={view} part="back" uid={id(outer)} />}
      {[...inner].reverse().map((s) => <GarmentPart key={id(s)} spec={s} view={view} part="back" uid={id(s)} />)}
      <Hair style={person.hair} colour={person.hairColour} part="behind" back={back} />
      <g fill={person.skin} stroke={line} strokeWidth="1.400" strokeLinejoin="round">
        <path d={arms} /><path d={torso} />
        <path d="M13 822L32 822C36 838 42 850 38 858C32 864 18 864 15 858C12 848 12 836 13 822ZM-13 822L-32 822C-36 838 -42 850 -38 858C-32 864 -18 864 -15 858C-12 848 -12 836 -13 822Z" />
        <path d="M-27 84C-28 54 28 54 27 84C28 108 14 131 0 131C-14 131 -28 108 -27 84Z" />
      </g>
      <Base form={person.form} straps={!top && !dress} />
      {feet}
      {inner.map((s) => <GarmentPart key={id(s)} spec={s} view={view} part="front" uid={id(s)} />)}
      {outer && <GarmentPart spec={outer} view={view} part="front" uid={id(outer)} />}
      <Hair style={person.hair} colour={person.hairColour} part="front" back={back} />
    </g>
  );
}

export const FIGURE_BOX = '-150 14 300 868';
export const Figure = memo(function Figure(props: { person: Person; outfit: Outfit; tucked: boolean; view?: 'front' | 'back'; label: string; className?: string; box?: string }) {
  const uid = cleanId(useId());
  return <svg viewBox={props.box ?? FIGURE_BOX} className={props.className} role="img" aria-label={props.label} preserveAspectRatio="xMidYMid meet"><Dressed {...props} uid={uid} /></svg>;
});
