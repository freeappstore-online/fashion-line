import { family, type Spec } from './model';
import type { Measure } from '../engine/cut';
import { colourName } from './colour';
import { FABRIC_NAMES } from './styles';

export const NECK_NAMES: Record<Spec['neck'], string> = { crew: 'Round', v: 'V-neck', scoop: 'Scoop', square: 'Square', boat: 'Boat', roll: 'Roll neck', band: 'Stand collar', collar: 'Shirt collar', lapel: 'Lapels', hood: 'Hood' };
export const FRONT_NAMES: Record<Spec['front'], string> = { plain: 'Closed', half: 'Half buttons', buttons: 'Buttons', zip: 'Zip', double: 'Double breasted', open: 'Open' };
export const POCKET_NAMES: Record<Spec['pocket'], string> = { none: 'None', chest: 'Chest', patch: 'Patch', flap: 'Flap', kangaroo: 'Front pouch' };
export const WAIST_NAMES: Record<Spec['waist'], string> = { none: 'Plain', seam: 'Seam', belt: 'Tie belt', elastic: 'Elastic' };
export const PATTERN_NAMES: Record<Spec['pattern'], string> = {
  none: 'Plain', stripes: 'Stripes', breton: 'Sailor stripe', pinstripe: 'Pinstripe', gingham: 'Gingham', tartan: 'Tartan', windowpane: 'Windowpane', houndstooth: 'Houndstooth', dots: 'Dots',
  zigzag: 'Zigzag', diamonds: 'Diamonds', waves: 'Waves', flowers: 'Flowers', leaves: 'Leaves', leopard: 'Leopard', camo: 'Camouflage', stars: 'Stars', terrazzo: 'Terrazzo',
};
export const MEASURE_NAMES: Record<Measure, string> = {
  chest: 'Chest', waist: 'Waist', hip: 'Hip', hem: 'Hem', length: 'Length', shoulder: 'Shoulder to shoulder', neckWidth: 'Neck width', neckDrop: 'Neck depth, front', neckBack: 'Neck depth, back',
  sleeve: 'Sleeve length', bicep: 'Upper sleeve', cuff: 'Cuff', rise: 'Front rise', inseam: 'Inside leg', thigh: 'Thigh', knee: 'Knee', legHem: 'Leg hem',
};

/** What a maker needs to know, in words. */
export function describe(s: Spec): [string, string][] {
  const fam = family(s.kind);
  const upper = fam === 'top' || fam === 'dress';
  const out: [string, string][] = [['Fabric', FABRIC_NAMES[s.fabric][0]]];
  if (upper) out.push(['Neck', NECK_NAMES[s.neck]], ['Sleeves', s.sleeve < 0.03 ? 'Sleeveless' : `${s.sleeve > 0.85 ? 'Long' : s.sleeve > 0.4 ? 'Three-quarter' : 'Short'}, ${{ set: 'set in', puff: 'puffed', bell: 'bell shaped' }[s.sleeveStyle]}`], ['Front', FRONT_NAMES[s.front]]);
  if (upper && s.pocket !== 'none') out.push(['Pockets', POCKET_NAMES[s.pocket]]);
  if (fam === 'legs') out.push(['Pockets', { none: 'None', side: 'Side and back', cargo: 'Side, back and cargo' }[s.legPocket]]);
  if (fam !== 'top') out.push(['Waist', WAIST_NAMES[s.waist]]);
  if ((fam === 'skirt' || fam === 'dress') && s.pleats !== 'none') out.push(['Fullness', s.pleats === 'knife' ? 'Knife pleats' : 'Gathered']);
  if ((fam === 'skirt' || fam === 'dress') && s.slit) out.push(['Slit', 'Side front']);
  if (s.pattern !== 'none') out.push(['Pattern', `${PATTERN_NAMES[s.pattern]}, ${{ all: 'all over', body: 'body only', sleeves: 'sleeves only' }[s.patternOn]}`]);
  if (s.art !== 'none') out.push(['Artwork', `${{ text: `Words "${s.artText}"`, motif: `Drawing, ${s.artMotif}`, picture: 'Picture' }[s.art]}, on the ${s.artSide}`]);
  return out;
}
export function colourList(s: Spec): [string, string][] {
  const fam = family(s.kind);
  const upper = fam === 'top' || fam === 'dress';
  const out: [string, string][] = [['Main', s.body]];
  if (upper && s.sleeve > 0.02) out.push(['Sleeves', s.sleeves]);
  out.push(['Trim', s.trim], ['Buttons, zip', s.detail]);
  if (s.pattern !== 'none') out.push(['Pattern', s.patternColour]);
  if (['tartan', 'diamonds', 'waves', 'flowers', 'leaves', 'leopard', 'camo', 'terrazzo'].includes(s.pattern)) out.push(['Pattern 2', s.patternColour2]);
  if (s.art === 'text' || s.art === 'motif') out.push(['Artwork', s.artColour]);
  return out;
}
export const label = (hex: string) => `${colourName(hex)} ${hex}`;
