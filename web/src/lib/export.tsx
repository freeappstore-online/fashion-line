/** Turns drawn sheets into files. Loaded only when something is exported. */
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Cover, LANDSCAPE, LineSheet, LookPage, MeasureSheet, Picture, PORTRAIT, type Shots, shotName, SpecSheet } from '../art/Sheets';
import type { Look, Piece, Studio } from './model';
import { canRender, FRONT, type Ordered, sew, shot, toCanvas } from './engine';
import { orderOf } from './outfit';
import { makePdf, type PdfPage } from './pdf';
import { slug } from './text';

export function toSvg(sheet: ReactElement): string {
  const box = document.createElement('div');
  const root = createRoot(box);
  flushSync(() => root.render(sheet));
  const out = new XMLSerializer().serializeToString(box.querySelector('svg')!);
  root.unmount();
  return out;
}

async function paint(svg: string, w: number, h: number, scale: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((done, fail) => { img.onload = () => done(); img.onerror = () => fail(new Error('drawing')); img.src = url; });
    // Safari can report a drawing as loaded before a picture inside it is.
    if (svg.includes('<image')) await new Promise((r) => setTimeout(r, 250));
    const canvas = document.createElement('canvas');
    canvas.width = w * scale; canvas.height = h * scale;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('canvas');
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}
const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('picture'))), type, quality));

async function page(sheet: ReactElement, [w, h]: [number, number]): Promise<PdfPage> {
  const canvas = await paint(toSvg(sheet), w, h, 2);
  const jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.9)).arrayBuffer());
  const out: PdfPage = { jpeg, pixels: [canvas.width, canvas.height], points: [w * 0.75, h * 0.75] };
  canvas.width = canvas.height = 0; // Gives the memory back on phones.
  return out;
}

const pdf = (pages: PdfPage[], title: string) => new Blob([makePdf(pages, title) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
const png = async (sheet: ReactElement, w: number, h: number, scale = 1) => toBlob(await paint(toSvg(sheet), w, h, scale), 'image/png');


/** Finished pictures of the pieces, for putting on a sheet. A picture that cannot be made is left out, and the drawing is used. */
async function photo(order: Ordered, view: 'front' | 'back', w: number, h: number): Promise<string | null> {
  if (!canRender || !order.layers.length) return null;
  try { const c = toCanvas(await shot({ order, view: view === 'back' ? { ...FRONT, yaw: Math.PI } : FRONT, w, h, stages: [2], sharp: 2 })); const url = c.toDataURL('image/png'); c.width = c.height = 0; return url; } catch { return null; }
}
const one = (p: Piece, hideBody = false): Ordered => ({ layers: [p.spec], form: p.spec.form, hideBody });
async function photos(pieces: Piece[], w: number, h: number, looks: Look[] = [], studio?: Studio): Promise<Shots> {
  const out: Shots = {}, put = (k: string, v: string | null) => { if (v) out[k] = v; };
  for (const p of pieces) put(shotName(p.id), await photo(one(p), 'front', w, h));
  if (studio) for (const l of looks) put(shotName(l.id), await photo(orderOf(l, studio.pieces), 'front', 706, 872));
  return out;
}

export const picture = async (piece: Piece, view: 'front' | 'back', plain: boolean) => { const p = await photo(one(piece, plain), view, 1080, 1350); return { blob: await png(<Picture shots={p ? { [shotName(piece.id, view)]: p } : {}} piece={piece} view={view} plain={plain} />, 1080, 1350), name: `${slug(piece.name)}-${view}.png` }; };
export const lookPicture = async (look: Look, studio: Studio) => ({ blob: await png(<LookPage shots={await photos([], 0, 0, [look], studio)} look={look} studio={studio} />, ...PORTRAIT, 2), name: `${slug(look.name || 'look')}.png` });
async function specPages(piece: Piece, studio: Studio): Promise<PdfPage[]> {
  const shots = await photos([piece], 588, 753), sewn = await sew({ spec: piece.spec, size: 'M', own: {}, seam: 1 }).catch(() => null);
  const map = sewn?.pattern ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent((await import('../pattern/draw')).patternSvg(sewn.pattern, piece.name))}` : undefined;
  return [await page(<SpecSheet shots={shots} piece={piece} studio={studio} />, LANDSCAPE), await page(<MeasureSheet piece={piece} studio={studio} sewn={sewn} pattern={map} />, LANDSCAPE)];
}
export const specSheet = async (piece: Piece, studio: Studio) => ({ blob: pdf(await specPages(piece, studio), piece.name), name: `${slug(piece.name)}-spec-sheet.pdf` });
export async function specPack(pieces: Piece[], studio: Studio, title: string) {
  const pages: PdfPage[] = [];
  for (const piece of pieces) pages.push(...await specPages(piece, studio));
  return { blob: pdf(pages, `${title} spec sheets`), name: `${slug(`${studio.brand} ${title}`)}-spec-sheets.pdf` };
}
async function rows(pieces: Piece[], studio: Studio, title: string): Promise<PdfPage[]> {
  const pages: PdfPage[] = [], count = Math.ceil(pieces.length / 9);
  for (let i = 0; i < count; i++) { const nine = pieces.slice(i * 9, i * 9 + 9); pages.push(await page(<LineSheet shots={await photos(nine, 412, 440)} pieces={nine} studio={studio} title={title} page={i + 1} pages={count} />, PORTRAIT)); }
  return pages;
}
export const lineSheet = async (pieces: Piece[], studio: Studio, title: string) => ({ blob: pdf(await rows(pieces, studio, title), `${title} line sheet`), name: `${slug(`${studio.brand} ${title}`)}-line-sheet.pdf` });
/** A cover, the looks, then every piece. */
export async function lookbook(pieces: Piece[], studio: Studio, title: string) {
  const pages = [await page(<Cover shots={await photos(pieces.slice(0, 4), 624, 640)} studio={studio} pieces={pieces} title={title} />, PORTRAIT)];
  const looks = studio.looks.filter((l) => [l.top, l.bottom, l.dress, l.outer].some((id) => pieces.some((p) => p.id === id)));
  for (const [i, look] of looks.entries()) pages.push(await page(<LookPage shots={await photos([], 0, 0, [look], studio)} look={look} studio={studio} number={i + 1} />, PORTRAIT));
  pages.push(...await rows(pieces, studio, title));
  return { blob: pdf(pages, `${title} lookbook`), name: `${slug(`${studio.brand} ${title}`)}-lookbook.pdf` };
}
