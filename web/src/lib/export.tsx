/** Turns drawn sheets into files. Loaded only when something is exported. */
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Cover, LANDSCAPE, LineSheet, LookPage, Picture, PORTRAIT, SpecSheet } from '../art/Sheets';
import type { Look, Piece, Studio } from './model';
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

export type Sent = 'shared' | 'saved' | 'cancelled';
/** Offers the phone's share sheet, or saves the file on a computer. */
export async function deliver(blob: Blob, name: string): Promise<Sent> {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
const pdf = (pages: PdfPage[], title: string) => new Blob([makePdf(pages, title) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
const png = async (sheet: ReactElement, w: number, h: number, scale = 1) => toBlob(await paint(toSvg(sheet), w, h, scale), 'image/png');

export const picture = async (piece: Piece, view: 'front' | 'back', plain: boolean) => ({ blob: await png(<Picture piece={piece} view={view} plain={plain} />, 1080, 1350), name: `${slug(piece.name)}-${view}.png` });
export const lookPicture = async (look: Look, studio: Studio) => ({ blob: await png(<LookPage look={look} studio={studio} />, ...PORTRAIT, 2), name: `${slug(look.name || 'look')}.png` });
export const specSheet = async (piece: Piece, studio: Studio) => ({ blob: pdf([await page(<SpecSheet piece={piece} studio={studio} />, LANDSCAPE)], piece.name), name: `${slug(piece.name)}-spec-sheet.pdf` });
export async function specPack(pieces: Piece[], studio: Studio, title: string) {
  const pages: PdfPage[] = [];
  for (const piece of pieces) pages.push(await page(<SpecSheet piece={piece} studio={studio} />, LANDSCAPE));
  return { blob: pdf(pages, `${title} spec sheets`), name: `${slug(`${studio.brand} ${title}`)}-spec-sheets.pdf` };
}
export async function lineSheet(pieces: Piece[], studio: Studio, title: string) {
  const pages: PdfPage[] = [], count = Math.ceil(pieces.length / 9);
  for (let i = 0; i < count; i++) pages.push(await page(<LineSheet pieces={pieces.slice(i * 9, i * 9 + 9)} studio={studio} title={title} page={i + 1} pages={count} />, PORTRAIT));
  return { blob: pdf(pages, `${title} line sheet`), name: `${slug(`${studio.brand} ${title}`)}-line-sheet.pdf` };
}
/** A cover, the looks, then every piece. */
export async function lookbook(pieces: Piece[], studio: Studio, title: string) {
  const pages = [await page(<Cover studio={studio} pieces={pieces} title={title} />, PORTRAIT)];
  const looks = studio.looks.filter((l) => [l.top, l.bottom, l.dress, l.outer].some((id) => pieces.some((p) => p.id === id)));
  for (const [i, look] of looks.entries()) pages.push(await page(<LookPage look={look} studio={studio} number={i + 1} />, PORTRAIT));
  const count = Math.ceil(pieces.length / 9);
  for (let i = 0; i < count; i++) pages.push(await page(<LineSheet pieces={pieces.slice(i * 9, i * 9 + 9)} studio={studio} title={title} page={i + 1} pages={count} />, PORTRAIT));
  return { blob: pdf(pages, `${title} lookbook`), name: `${slug(`${studio.brand} ${title}`)}-lookbook.pdf` };
}
