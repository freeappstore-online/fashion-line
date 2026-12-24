/** What a design is made of, the starting cuts, and the checks on saved data. */

import type { Measure } from '../engine/cut';
import { BODY_KEYS, type Fitting, SIZE_NAMES } from '../pattern/sizes';

export const KINDS = ['tee', 'shirt', 'jumper', 'hoodie', 'jacket', 'coat', 'dress', 'skirt', 'trousers', 'shorts'] as const;
export type Kind = (typeof KINDS)[number];
export type Family = 'top' | 'dress' | 'skirt' | 'legs';
export type Slot = 'top' | 'bottom' | 'dress' | 'outer';
export type Form = 'women' | 'men';

export const NECKS = ['crew', 'v', 'scoop', 'square', 'boat', 'roll', 'band', 'collar', 'lapel', 'hood'] as const;
export const SLEEVES = ['set', 'puff', 'bell'] as const;
export const CUFFS = ['plain', 'rib', 'button'] as const;
export const HEMS = ['plain', 'rib', 'curved'] as const;
export const FRONTS = ['plain', 'half', 'buttons', 'zip', 'double', 'open'] as const;
export const POCKETS = ['none', 'chest', 'patch', 'flap', 'kangaroo'] as const;
export const WAISTS = ['none', 'seam', 'belt', 'elastic'] as const;
export const PLEATS = ['none', 'knife', 'gathered'] as const;
export const LEG_POCKETS = ['none', 'side', 'cargo'] as const;
export const FABRICS = ['cotton', 'linen', 'denim', 'knit', 'corduroy', 'leather', 'silk', 'fleece', 'tweed', 'velvet', 'herringbone', 'own'] as const;
export const PATTERNS = [
  'none', 'stripes', 'breton', 'pinstripe', 'gingham', 'tartan', 'windowpane', 'houndstooth', 'dots', 'zigzag',
  'diamonds', 'waves', 'flowers', 'leaves', 'leopard', 'camo', 'stars', 'terrazzo',
] as const;
export const ZONES = ['all', 'body', 'sleeves'] as const;
export const ARTS = ['none', 'text', 'motif', 'picture'] as const;
export const FONTS = ['sans', 'serif', 'mono', 'script', 'wide'] as const;
export const MOTIFS = ['sun', 'moon', 'flower', 'star', 'bolt', 'wave', 'mountain', 'heart', 'eye', 'bird', 'leaf', 'cherry'] as const;

export interface Spec {
  kind: Kind;
  form: Form;
  // Cut. Numbers run from 0 to 1.
  fit: number;
  length: number;
  sleeve: number;
  sleeveWidth: number;
  sleeveStyle: (typeof SLEEVES)[number];
  neck: (typeof NECKS)[number];
  cuff: (typeof CUFFS)[number];
  hem: (typeof HEMS)[number];
  front: (typeof FRONTS)[number];
  pocket: (typeof POCKETS)[number];
  waist: (typeof WAISTS)[number];
  flare: number;
  pleats: (typeof PLEATS)[number];
  slit: boolean;
  rise: number;
  legWidth: number;
  legFlare: number;
  legPocket: (typeof LEG_POCKETS)[number];
  crease: boolean;
  topstitch: boolean;
  // Colour and cloth
  fabric: (typeof FABRICS)[number];
  body: string;
  sleeves: string;
  trim: string;
  detail: string;
  pattern: (typeof PATTERNS)[number];
  patternColour: string;
  patternColour2: string;
  patternScale: number;
  patternAngle: number;
  patternOn: (typeof ZONES)[number];
  // Artwork
  art: (typeof ARTS)[number];
  artText: string;
  artFont: (typeof FONTS)[number];
  artMotif: (typeof MOTIFS)[number];
  artPicture: string;
  artColour: string;
  artX: number;
  artY: number;
  artSize: number;
  artAngle: number;
  artSide: 'front' | 'back';
  /** A photograph of a real cloth, and the width in cm that it shows. */
  clothPicture?: string;
  clothWide?: number;
  /** Measurements typed in by hand, in cm. Anything left out follows the sliders. */
  cm?: Partial<Record<Measure, number>>;
}

export interface Piece {
  id: string;
  name: string;
  number: string;
  collection: string;
  price: string;
  sizes: string[];
  notes: string;
  spec: Spec;
  made: number;
  changed: number;
}

export const SKINS = ['#f6d7c3', '#e8b894', '#c98f65', '#9b6440', '#6b412a', '#45291c'];
export const HAIRS = ['short', 'bob', 'long', 'bun', 'curls', 'scarf'] as const;
export const SHOES = ['trainers', 'boots', 'heels', 'flats'] as const;

export interface Look {
  id: string;
  name: string;
  form: Form;
  skin: string;
  hair: (typeof HAIRS)[number];
  hairColour: string;
  shoes: (typeof SHOES)[number];
  shoeColour: string;
  top: string | null;
  bottom: string | null;
  dress: string | null;
  outer: string | null;
  tucked: boolean;
  made: number;
}

export interface Draft { spec: Spec; pieceId: string | null }

export interface Studio {
  brand: string;
  tagline: string;
  collections: string[];
  pieces: Piece[];
  looks: Look[];
  draft: Draft;
  /** Added in version 2, so older saves do not have it. */
  fitting?: Fitting;
}

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size'];

export const family = (kind: Kind): Family =>
  kind === 'dress' ? 'dress' : kind === 'skirt' ? 'skirt' : kind === 'trousers' || kind === 'shorts' ? 'legs' : 'top';
export const slotOf = (kind: Kind): Slot =>
  kind === 'dress' ? 'dress' : kind === 'jacket' || kind === 'coat' ? 'outer' : family(kind) === 'top' ? 'top' : 'bottom';

export const KIND_NAMES: Record<Kind, string> = {
  tee: 'T-shirt', shirt: 'Shirt', jumper: 'Jumper', hoodie: 'Hoodie', jacket: 'Jacket', coat: 'Coat',
  dress: 'Dress', skirt: 'Skirt', trousers: 'Trousers', shorts: 'Shorts',
};

const BASE: Spec = {
  kind: 'tee', form: 'women', fit: 0.35, length: 0.34, sleeve: 0.1, sleeveWidth: 0.4, sleeveStyle: 'set', neck: 'crew',
  cuff: 'plain', hem: 'plain', front: 'plain', pocket: 'none', waist: 'none', flare: 0, pleats: 'none', slit: false,
  rise: 0.5, legWidth: 0.4, legFlare: 0.3, legPocket: 'side', crease: false, topstitch: true,
  fabric: 'cotton', body: '#f4f3f0', sleeves: '#f4f3f0', trim: '#f4f3f0', detail: '#8a8790',
  pattern: 'none', patternColour: '#1f2a44', patternColour2: '#d9455f', patternScale: 0.4, patternAngle: 0, patternOn: 'all',
  art: 'none', artText: 'my label', artFont: 'sans', artMotif: 'sun', artPicture: '', artColour: '#1b1a20',
  artX: 0.5, artY: 0.35, artSize: 0.45, artAngle: 0, artSide: 'front',
};

const one = (colour: string, trim = colour, detail = '#1b1a20') => ({ body: colour, sleeves: colour, trim, detail });

/** The cut each garment starts from. */
export const START: Record<Kind, Spec> = {
  tee: { ...BASE, ...one('#f4f3f0', '#f4f3f0', '#8a8790') },
  shirt: { ...BASE, kind: 'shirt', fit: 0.4, length: 0.5, sleeve: 1, sleeveWidth: 0.35, neck: 'collar', front: 'buttons', cuff: 'button', hem: 'curved', pocket: 'chest', ...one('#bcd3e8', '#bcd3e8', '#ffffff') },
  jumper: { ...BASE, kind: 'jumper', fit: 0.55, length: 0.45, sleeve: 1, sleeveWidth: 0.55, cuff: 'rib', hem: 'rib', fabric: 'knit', topstitch: false, ...one('#d8573c', '#d8573c') },
  hoodie: { ...BASE, kind: 'hoodie', fit: 0.6, length: 0.5, sleeve: 1, sleeveWidth: 0.55, neck: 'hood', cuff: 'rib', hem: 'rib', pocket: 'kangaroo', fabric: 'fleece', ...one('#6f7f63', '#6f7f63', '#f4f3f0') },
  jacket: { ...BASE, kind: 'jacket', fit: 0.5, length: 0.35, sleeve: 1, sleeveWidth: 0.45, neck: 'collar', front: 'buttons', cuff: 'button', pocket: 'flap', fabric: 'denim', ...one('#47658c', '#47658c', '#e0a458') },
  coat: { ...BASE, kind: 'coat', fit: 0.55, length: 0.55, sleeve: 1, sleeveWidth: 0.5, neck: 'lapel', front: 'double', pocket: 'flap', waist: 'none', flare: 0.15, topstitch: false, ...one('#c39a6b', '#c39a6b', '#4a3422') },
  dress: { ...BASE, kind: 'dress', fit: 0.12, length: 0.42, sleeve: 0.2, sleeveWidth: 0.35, sleeveStyle: 'puff', neck: 'square', waist: 'seam', flare: 0.5, topstitch: false, ...one('#2f6b5e', '#2f6b5e', '#f2d9a0') },
  skirt: { ...BASE, kind: 'skirt', fit: 0.2, length: 0.4, flare: 0.45, pleats: 'knife', sleeve: 0, topstitch: false, ...one('#7b3247', '#7b3247') },
  trousers: { ...BASE, kind: 'trousers', fit: 0.3, length: 1, legWidth: 0.4, legFlare: 0.3, crease: true, sleeve: 0, topstitch: false, ...one('#2b2f3a', '#2b2f3a') },
  shorts: { ...BASE, kind: 'shorts', fit: 0.4, length: 0.12, legWidth: 0.6, legFlare: 0.5, sleeve: 0, ...one('#d9c7a3', '#d9c7a3', '#8a6f45') },
};

/** Ready-made designs to start from. Names and drawings are the app's own. */
export const IDEAS: { name: string; spec: Spec }[] = [
  { name: 'Harbour stripe tee', spec: { ...START.tee, fit: 0.45, sleeve: 0.7, neck: 'boat', pattern: 'breton', patternColour: '#24365e', patternScale: 0.35 } },
  { name: 'Meadow tea dress', spec: { ...START.dress, ...one('#f3c6cf', '#f3c6cf', '#ffffff'), neck: 'v', length: 0.55, flare: 0.55, waist: 'belt', trim: '#c4485f', pattern: 'flowers', patternColour: '#c4485f', patternColour2: '#3f7d5a', patternScale: 0.35 } },
  { name: 'Night market bomber', spec: { ...START.jacket, ...one('#23263a', '#e2553d', '#f0c04a'), neck: 'band', front: 'zip', cuff: 'rib', hem: 'rib', fabric: 'silk', pocket: 'patch', fit: 0.65, artSide: 'back', art: 'motif', artMotif: 'moon', artColour: '#f0c04a', artSize: 0.7 } },
  { name: 'Studio wrap coat', spec: { ...START.coat, ...one('#7a8c9e', '#7a8c9e', '#2c343c'), front: 'open', waist: 'none', length: 0.75, pattern: 'windowpane', patternColour: '#e8ecef', patternScale: 0.55 } },
  { name: 'Weekend wide-legs', spec: { ...START.trousers, ...one('#e9e2d2', '#e9e2d2', '#a08d68'), fabric: 'linen', legWidth: 0.85, legFlare: 0.6, rise: 0.9, waist: 'elastic', crease: false } },
  { name: 'Sunday big hoodie', spec: { ...START.hoodie, ...one('#c9b8e6', '#c9b8e6', '#ffffff'), fit: 0.95, sleeveWidth: 0.8, art: 'text', artText: 'slow day', artFont: 'wide', artColour: '#4a2f7a', artSize: 0.5, artY: 0.3 } },
  { name: 'Orchard gingham shirt', spec: { ...START.shirt, ...one('#ffffff', '#ffffff', '#ffffff'), sleeve: 0.14, fit: 0.6, hem: 'plain', length: 0.4, pattern: 'gingham', patternColour: '#4c8a4f', patternScale: 0.35 } },
  { name: 'Pleated school-run skirt', spec: { ...START.skirt, ...one('#33415c', '#33415c'), length: 0.3, pattern: 'tartan', patternColour: '#c8453b', patternColour2: '#e8d9a8', patternScale: 0.6 } },
  { name: 'Workshop cargos', spec: { ...START.trousers, ...one('#6b6a4d', '#6b6a4d', '#2f2f24'), legPocket: 'cargo', legWidth: 0.6, legFlare: 0.25, crease: false, topstitch: true, waist: 'elastic' } },
  { name: 'Column evening dress', spec: { ...START.dress, ...one('#171821', '#171821', '#c9ccd6'), sleeve: 0, neck: 'scoop', length: 1, flare: 0.12, waist: 'none', fabric: 'silk', slit: true } },
  { name: 'Shaggy cat cardigan', spec: { ...START.jumper, ...one('#edc9a4', '#7a4a2b', '#7a4a2b'), neck: 'v', front: 'buttons', pattern: 'leopard', patternColour: '#7a4a2b', patternColour2: '#c98d55', patternScale: 0.4, pocket: 'patch', fit: 0.65 } },
  { name: 'Riviera shorts', spec: { ...START.shorts, ...one('#f7f4ea', '#f7f4ea', '#2c6fa3'), pattern: 'stripes', patternColour: '#2c6fa3', patternScale: 0.25, waist: 'elastic' } },
];

export const LENGTH_RANGE: Record<Kind, [number, number]> = {
  tee: [318, 540], shirt: [330, 560], jumper: [322, 520], hoodie: [325, 530], jacket: [345, 560], coat: [470, 810],
  dress: [500, 838], skirt: [450, 838], trousers: [600, 836], shorts: [470, 640],
};

export const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export function swap(kind: Kind, from: Spec): Spec {
  // Changing the garment keeps the colours, cloth and artwork, and takes the new garment's cut.
  const keep = (({ form, body, sleeves, trim, detail, fabric, pattern, patternColour, patternColour2, patternScale, patternAngle, patternOn, art, artText, artFont, artMotif, artPicture, artColour, artX, artY, artSize, artAngle, artSide, clothPicture, clothWide }: Spec) =>
    ({ form, body, sleeves, trim, detail, fabric, pattern, patternColour, patternColour2, patternScale, patternAngle, patternOn, art, artText, artFont, artMotif, artPicture, artColour, artX, artY, artSize, artAngle, artSide, ...(clothPicture ? { clothPicture, clothWide } : {}) }))(from);
  return { ...START[kind], ...keep };
}

export const PALETTES: { name: string; colours: string[] }[] = [
  { name: 'Basics', colours: ['#ffffff', '#f4f3f0', '#c9c7c4', '#7f7d82', '#3a3942', '#17161c'] },
  { name: 'Harbour', colours: ['#e9eff5', '#bcd3e8', '#6f9bc4', '#2c6fa3', '#24365e', '#e2553d'] },
  { name: 'Orchard', colours: ['#f7efd2', '#f0c04a', '#e58a3c', '#d9455f', '#7b3247', '#4c8a4f'] },
  { name: 'Forest', colours: ['#dfe5d3', '#a7b894', '#6f7f63', '#2f6b5e', '#1f3d36', '#c39a6b'] },
  { name: 'Sorbet', colours: ['#fbe3e8', '#f3c6cf', '#f29cb1', '#c9b8e6', '#a5d8d0', '#fbe29a'] },
  { name: 'Clay', colours: ['#f1e2d3', '#dcb796', '#c07f5a', '#9c4f36', '#6d3527', '#3b221b'] },
  { name: 'Neon night', colours: ['#23263a', '#4b2fd6', '#e0348c', '#ff6a3d', '#c8f04a', '#28d3c4'] },
];

/** Changing a slider or a shape lets go of the measurements it decides, so the two never disagree. */
const RULES: Partial<Record<keyof Spec, Measure[]>> = {
  fit: ['chest', 'waist', 'hip', 'shoulder', 'thigh', 'bicep'], length: ['length', 'inseam', 'legHem'], sleeve: ['sleeve', 'cuff'], sleeveWidth: ['bicep', 'cuff'], sleeveStyle: ['cuff'], cuff: ['cuff'],
  flare: ['hem'], rise: ['rise'], legWidth: ['thigh', 'knee', 'legHem'], legFlare: ['legHem'], neck: ['neckWidth', 'neckDrop', 'neckBack'], form: [],
};
export function letGo(s: Spec, patch: Partial<Spec>): Partial<Spec> {
  if (!s.cm || 'cm' in patch) return patch;
  if (patch.form && patch.form !== s.form) return { ...patch, cm: undefined };
  const cm = { ...s.cm };
  for (const k of Object.keys(patch) as (keyof Spec)[]) for (const m of RULES[k] ?? []) delete cm[m];
  return { ...patch, cm: Object.keys(cm).length ? cm : undefined };
}

const pick = <T,>(list: readonly T[], r: () => number): T => list[Math.floor(r() * list.length)]!;

/** "Surprise me": a new cut and colours for the same kind of garment, always wearable. */
export function surprise(from: Spec, r: () => number = Math.random): Spec {
  const colours = pick(PALETTES, r).colours;
  const body = pick(colours, r);
  const others = colours.filter((c) => c !== body);
  const trim = r() < 0.55 ? body : pick(others, r);
  const patternColour = pick(others, r);
  const kind = from.kind;
  const fam = family(kind);
  const base = START[kind];
  const next: Spec = {
    ...from, cm: undefined, body, sleeves: r() < 0.7 ? body : pick(others, r), trim, detail: pick(others, r),
    fit: r() * 0.9, length: fam === 'legs' && kind === 'trousers' ? 0.7 + r() * 0.3 : r(), flare: fam === 'top' ? r() * 0.4 : r(),
    pattern: r() < 0.45 ? 'none' : pick(PATTERNS.slice(1), r), patternColour, patternColour2: pick(others, r),
    patternScale: 0.2 + r() * 0.6, patternAngle: r() < 0.8 ? 0 : 0.125, patternOn: r() < 0.75 ? 'all' : pick(['body', 'sleeves'] as const, r),
    waist: fam === 'top' ? 'none' : pick(WAISTS, r), pleats: pick(PLEATS, r), slit: r() < 0.25,
    legWidth: r(), legFlare: r(), legPocket: pick(LEG_POCKETS, r), crease: r() < 0.4, rise: r(),
  };
  if (fam === 'top' || fam === 'dress') {
    next.sleeve = kind === 'coat' || kind === 'jacket' ? 1 : r() < 0.15 && kind !== 'hoodie' ? 0 : 0.2 + r() * 0.8;
    next.sleeveWidth = r();
    next.sleeveStyle = r() < 0.6 ? 'set' : pick(SLEEVES, r);
    next.neck = kind === 'hoodie' ? 'hood' : kind === 'coat' ? pick(['lapel', 'collar', 'band', 'hood'] as const, r) : pick(NECKS, r);
    next.front = kind === 'coat' || kind === 'jacket' ? pick(['buttons', 'zip', 'double', 'open'] as const, r) : r() < 0.6 ? base.front : pick(['plain', 'half', 'buttons'] as const, r);
    next.pocket = pick(POCKETS, r);
  }
  return next;
}

/* ---------- checks on saved or imported data ---------- */

const COLOUR = /^#[0-9a-f]{6}$/i;
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.length <= max;
const inList = (list: readonly string[], v: unknown) => typeof v === 'string' && list.includes(v);

const CHOICES: Partial<Record<keyof Spec, readonly string[]>> = {
  kind: KINDS, form: ['women', 'men'], sleeveStyle: SLEEVES, neck: NECKS, cuff: CUFFS, hem: HEMS, front: FRONTS, pocket: POCKETS,
  waist: WAISTS, pleats: PLEATS, legPocket: LEG_POCKETS, fabric: FABRICS, pattern: PATTERNS, patternOn: ZONES, art: ARTS,
  artFont: FONTS, artMotif: MOTIFS, artSide: ['front', 'back'],
};
const COLOURS: (keyof Spec)[] = ['body', 'sleeves', 'trim', 'detail', 'patternColour', 'patternColour2', 'artColour'];

const numbers = (v: unknown, low: number, high: number) => v === undefined || (isObject(v) && Object.values(v).every((n) => n === undefined || (typeof n === 'number' && n >= low && n <= high)));
const photo = (v: unknown) => v === '' || (typeof v === 'string' && v.length < 1_500_000 && PICTURE.test(v));

export function isSpec(v: unknown): v is Spec {
  if (!isObject(v)) return false;
  // Measurements and cloth photos came with version 2; designs saved before it open without them.
  if (!numbers(v.cm, 0, 600) || (v.clothPicture !== undefined && !photo(v.clothPicture))) return false;
  if (v.clothWide !== undefined && !(typeof v.clothWide === 'number' && v.clothWide >= 1 && v.clothWide <= 300)) return false;
  return (Object.keys(BASE) as (keyof Spec)[]).every((key) => {
    const value = v[key];
    const list = CHOICES[key];
    if (list) return inList(list, value);
    if (COLOURS.includes(key)) return typeof value === 'string' && COLOUR.test(value);
    if (key === 'artPicture') return photo(value);
    if (key === 'artText') return text(value, 60);
    if (typeof BASE[key] === 'boolean') return typeof value === 'boolean';
    return typeof value === 'number' && value >= 0 && value <= 1;
  });
}

export function isPiece(v: unknown): v is Piece {
  return isObject(v) && text(v.id, 40) && text(v.name, 120) && text(v.number, 40) && text(v.collection, 80) && text(v.price, 40) &&
    Array.isArray(v.sizes) && v.sizes.every((s) => text(s, 20)) && text(v.notes) && isSpec(v.spec) &&
    typeof v.made === 'number' && typeof v.changed === 'number';
}

const link = (v: unknown) => v === null || text(v, 40);
export function isLook(v: unknown): v is Look {
  return isObject(v) && text(v.id, 40) && text(v.name, 120) && inList(['women', 'men'], v.form) && inList(HAIRS, v.hair) && inList(SHOES, v.shoes) &&
    [v.skin, v.hairColour, v.shoeColour].every((c) => typeof c === 'string' && COLOUR.test(c)) &&
    link(v.top) && link(v.bottom) && link(v.dress) && link(v.outer) && typeof v.tucked === 'boolean' && typeof v.made === 'number';
}

const isFitting = (v: unknown) => v === undefined || (isObject(v) && inList([...SIZE_NAMES, 'own'], v.size) && inList(['cm', 'in'], v.unit) && inList(['A4', 'Letter', 'A0'], v.paper) &&
  typeof v.seam === 'number' && v.seam >= 0 && v.seam <= 5 && isObject(v.own) && Object.keys(v.own).every((k) => inList(BODY_KEYS, k)) && numbers(v.own, 0, 300));

export function isStudio(v: unknown): v is Studio {
  return isObject(v) && text(v.brand, 60) && text(v.tagline, 120) && Array.isArray(v.collections) && v.collections.every((c) => text(c, 80)) &&
    Array.isArray(v.pieces) && v.pieces.every(isPiece) && Array.isArray(v.looks) && v.looks.every(isLook) &&
    isObject(v.draft) && isSpec(v.draft.spec) && link(v.draft.pieceId) && isFitting(v.fitting);
}

export const FIRST_LOOK = (): Look => ({
  id: newId(), name: '', form: 'women', skin: SKINS[2]!, hair: 'bob', hairColour: '#2a1c18', shoes: 'boots', shoeColour: '#17161c',
  top: null, bottom: null, dress: null, outer: null, tucked: true, made: Date.now(),
});

export const EMPTY: Studio = {
  brand: '', tagline: '', collections: ['First collection'], pieces: [], looks: [],
  draft: { spec: IDEAS[1]!.spec, pieceId: null },
};

/** The next free style number, such as 007. */
export function nextNumber(pieces: Piece[]): string {
  const top = pieces.reduce((max, p) => Math.max(max, Number(/(\d+)$/.exec(p.number)?.[1] ?? 0) || 0), 0);
  return String(top + 1).padStart(3, '0');
}
