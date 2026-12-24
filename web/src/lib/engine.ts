/** The page's side of the picture maker: turns prints and photos into dots, asks the worker, and hands pictures back. */
import type { ReactElement } from 'react';
import { artSwatch, printSwatch, type Swatch } from '../art/swatch';
import { cutOf } from '../engine/cut';
import type { Garment } from '../engine/garment';
import { artWidth, type Raster, type Scan } from '../engine/surface';
import { FRONT, type Stage, type View } from '../engine/view';
import type { Answer, Ask, LayerNote, OrderNote } from '../engine/worker';
import { SCANS, weave } from '../scans';
import type { Sewing, SewWant } from '../pattern/sewing';
import type { Form, Spec } from './model';

export { FRONT, type View, type Stage };
export interface Ordered { layers: Spec[]; form: Form; skin?: string; tucked?: boolean; hideBody?: boolean; whole?: boolean }
export interface Picture { w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer>; stage: Stage; last: boolean }
export const canRender = typeof Worker !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && typeof ImageData !== 'undefined' && !('happyDOM' in globalThis);

let worker: Worker | null = null, broken = 0, nextId = 1;
const patterns = new Map<number, { ok: (s: Sewing) => void; no: (e: Error) => void }>();
const waiting = new Map<number, { show: (p: Picture) => void; fail: () => void }>();
const sent = new Map<string, true>();

function open(): Worker | null {
  if (worker || broken > 2 || !canRender) return worker;
  try { worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' }); } catch { broken = 3; return null; }
  worker.onmessage = (e: MessageEvent<Answer>) => {
    const a = e.data, q = patterns.get(a.id), w = waiting.get(a.id);
    if (q) { patterns.delete(a.id); if ('sewn' in a) q.ok(a.sewn); else q.no(new Error('failed' in a ? a.failed : 'pattern')); return; }
    if (!w) return;
    if ('sewn' in a) return;
    if ('failed' in a) { waiting.delete(a.id); w.fail(); return; }
    if (a.last) waiting.delete(a.id);
    w.show({ w: a.w, h: a.h, rgba: new Uint8ClampedArray(a.rgba), stage: a.stage, last: a.last });
  };
  worker.onerror = (e) => { e.preventDefault(); broken++; worker?.terminate(); worker = null; sent.clear(); const all = [...waiting.values()]; waiting.clear(); for (const w of all) w.fail(); const plans = [...patterns.values()]; patterns.clear(); for (const p of plans) p.no(new Error('worker')); };
  return worker;
}
const tell = (a: Ask, move: Transferable[] = []) => open()?.postMessage(a, move);

/* ---------- pictures as dots ---------- */
async function dots(url: string, w?: number, h?: number, settle = false): Promise<{ w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> }> {
  const img = new Image();
  await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('picture')); img.src = url; });
  // Safari can report a drawing as loaded before a photo inside it is.
  if (settle) await new Promise((r) => setTimeout(r, 120));
  const W = w ?? img.naturalWidth, H = h ?? img.naturalHeight, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const pen = c.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(img, 0, 0, W, H);
  return { w: W, h: H, rgba: pen.getImageData(0, 0, W, H).data as Uint8ClampedArray<ArrayBuffer> };
}
async function markup(node: ReactElement): Promise<string> {
  const [{ createRoot }, { flushSync }] = await Promise.all([import('react-dom/client'), import('react-dom')]);
  const box = document.createElement('div'), root = createRoot(box);
  await new Promise((r) => setTimeout(r)); // never while React is drawing
  flushSync(() => root.render(node));
  const out = new XMLSerializer().serializeToString(box.querySelector('svg')!);
  root.unmount();
  return out;
}
async function drawn(s: Swatch): Promise<Raster> {
  const text = await markup(s.node), url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
  try { return { ...(await dots(url, s.w, s.h, text.includes('<image'))), wide: s.wide, tall: s.tall }; } finally { URL.revokeObjectURL(url); }
}
async function scanOf(s: Spec): Promise<Scan | null> {
  if (s.fabric === 'own') {
    if (!s.clothPicture) return null;
    const p = await dots(s.clothPicture), wide = s.clothWide ?? 20;
    return { ...p, wide, tall: (wide * p.h) / p.w, dye: 0 };
  }
  const lib = SCANS[s.fabric];
  if (!lib) return null;
  const d = await lib.load(), read = (b: Blob) => { const url = URL.createObjectURL(b); return dots(url).finally(() => URL.revokeObjectURL(url)); }, [c, n] = await Promise.all([read(d.colour), read(d.normal)]);
  return weave({ ...c, wide: lib.wide, tall: lib.tall }, { ...n, wide: lib.wide, tall: lib.tall }, lib.dye);
}
const hash = (t: string) => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };
const making = new Map<string, Promise<Raster | null>>();
/** Sends a picture to the worker once, and gives back its name. */
async function keep(name: string, make: () => Promise<Raster | null>): Promise<string | undefined> {
  if (sent.has(name)) return name;
  let p = making.get(name);
  if (!p) { p = make().catch(() => null).finally(() => { setTimeout(() => making.delete(name), 0); }); making.set(name, p); }
  const r = await p;
  if (!r) return undefined;
  if (!sent.has(name)) { sent.set(name, true); if (sent.size > 40) sent.delete(sent.keys().next().value!); tell({ do: 'keep', name, raster: r }); }
  return name;
}
async function note(s: Spec): Promise<LayerNote> {
  const room = artWidth({ spec: s, cut: cutOf(s) } as Garment), p = printSwatch(s), a = artSwatch(s, room);
  const [print, art, scan] = await Promise.all([
    p ? keep(`p${hash(JSON.stringify([s.pattern, s.patternColour, s.patternColour2, s.patternScale]))}`, () => drawn(p)) : undefined,
    a ? keep(`a${hash(JSON.stringify([s.art, s.art === 'text' ? [s.artText, s.artFont] : s.art === 'motif' ? [s.artMotif, s.body] : s.artPicture, s.artColour, s.artSize, Math.round(room)]))}`, () => drawn(a)) : undefined,
    s.fabric === 'own' ? (s.clothPicture ? keep(`o${hash(s.clothPicture)}${s.clothWide}`, () => scanOf(s)) : undefined) : SCANS[s.fabric] ? keep(`s${s.fabric}`, () => scanOf(s)) : undefined,
  ]);
  // The worker needs only the names of photos, not the photos again.
  return { spec: { ...s, artPicture: s.artPicture ? 'x' : '', clothPicture: undefined }, print, art, scan };
}

export interface Want { order: Ordered; view: View; w: number; h: number; stages: Stage[]; sharp: number; low?: boolean }
/** Asks for a picture. Every step calls `show`; the returned function calls it off. */
export function shoot(want: Want, show: (p: Picture) => void, fail: () => void = () => {}): () => void {
  let off = false, id = 0;
  void (async () => {
    try {
      const layers = await Promise.all(want.order.layers.map(note));
      if (off) return;
      if (!open()) { fail(); return; }
      id = nextId++;
      waiting.set(id, { show, fail });
      const order: OrderNote = { ...want.order, layers };
      tell({ do: 'shoot', id, order, view: want.view, w: want.w, h: want.h, stages: want.stages, sharp: want.sharp, low: want.low });
    } catch { if (!off) fail(); }
  })();
  return () => { off = true; if (id && waiting.delete(id)) tell({ do: 'stop', id }); };
}
export const shot = (want: Want) => new Promise<Picture>((ok, no) => { shoot(want, (p) => { if (p.last) ok(p); }, () => no(new Error('render'))); });

/** Drafts the sewing pattern away from the page. Browsers without workers do it here. */
export function sew(want: SewWant): Promise<Sewing> {
  const w = { ...want, spec: { ...want.spec, artPicture: '', clothPicture: undefined } };
  if (!open()) return import('../pattern/sewing').then((m) => m.sewing(w));
  return new Promise((ok, no) => { const id = nextId++; patterns.set(id, { ok, no }); tell({ do: 'sew', id, want: w }); });
}

export function toCanvas(p: Picture, backdrop?: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
  const pen = c.getContext('2d')!; pen.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0);
  if (backdrop) { pen.globalCompositeOperation = 'destination-over'; pen.fillStyle = backdrop; pen.fillRect(0, 0, p.w, p.h); }
  return c;
}

/* ---------- small pictures, kept on the device ---------- */
const ENGINE = 'v1';
export interface SmallWant { order: Ordered; view?: 'front' | 'back'; close?: boolean; w: number; h: number }
const nameOf = (s: SmallWant) => hash(`${ENGINE}${s.view ?? 'front'}${s.close ? 'c' : ''}${s.w}x${s.h}${JSON.stringify(s.order)}`);
const memory = new Map<string, string>();
let db: Promise<IDBDatabase | null> | null = null;
const store = () => (db ??= new Promise((ok) => {
  try { const r = indexedDB.open('fashion-line-pictures', 1); r.onupgradeneeded = () => { r.result.createObjectStore('p'); }; r.onsuccess = () => ok(r.result); r.onerror = (e) => { e.preventDefault(); ok(null); }; } catch { ok(null); }
}));
const read = async (k: string) => { const d = await store(); return d ? new Promise<string | null>((ok) => { try { const r = d.transaction('p').objectStore('p').get(k); r.onsuccess = () => ok(typeof r.result === 'string' ? r.result : null); r.onerror = () => ok(null); } catch { ok(null); } }) : null; };
const write = async (k: string, v: string) => {
  const d = await store(); if (!d) return;
  try {
    const t = d.transaction('p', 'readwrite'), o = t.objectStore('p'); t.onerror = (e) => e.preventDefault(); o.put(v, k);
    // These can always be made again, so the shelf is simply emptied when it is full.
    const n = o.count(); n.onsuccess = () => { if (n.result > 400) o.clear(); };
  } catch { /* no room: the picture is made again next time */ }
};
export const smallNow = (s: SmallWant) => memory.get(nameOf(s));
export function small(s: SmallWant, show: (url: string) => void): () => void {
  const k = nameOf(s); let off = false, stop = () => {};
  const have = memory.get(k);
  if (have) { show(have); return () => {}; }
  void read(k).then((v) => {
    if (off) return;
    if (v) { memory.set(k, v); show(v); return; }
    stop = shoot({ order: s.order, view: { ...FRONT, yaw: s.view === 'back' ? Math.PI : 0, ...(s.close ? { zoom: 4.2 } : {}) }, w: s.w, h: s.h, stages: [1], sharp: 2, low: true }, (p) => {
      const url = toCanvas(p).toDataURL('image/webp', 0.86);
      memory.set(k, url); if (memory.size > 300) memory.delete(memory.keys().next().value!);
      void write(k, url); if (!off) show(url);
    });
  });
  return () => { off = true; stop(); };
}
