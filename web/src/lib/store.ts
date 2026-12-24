/** The whole studio, kept in one record on this device. */
import { useSyncExternalStore } from 'react';
import { getRecord, openStore, putRecord } from '@freeappstore/sdk/persist';
import { EMPTY, isStudio, newId, nextNumber, KIND_NAMES, letGo, type Look, type Piece, type Spec, type Studio } from './model';
import { FITTING, type Fitting } from '../pattern/sizes';

interface State { studio: Studio; status: 'loading' | 'ready' | 'unreadable'; saving: boolean; past: Spec[]; future: Spec[] }
let state: State = { studio: EMPTY, status: 'loading', saving: true, past: [], future: [] };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => { state = { ...state, ...next }; for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useStudio = () => useSyncExternalStore(subscribe, () => state);
export const getState = () => state;

const KEY = 'studio';
const open = () => openStore({ namespace: 'fashion-line', version: 1 });
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('fashion-line');

async function read(): Promise<{ ok: true; value: Studio | undefined } | { ok: false; reason: string }> {
  const db = await open();
  if (!db.ok) return { ok: false, reason: String(db.reason) };
  try {
    const got = await getRecord(db.value, KEY, isStudio);
    return got.ok ? { ok: true, value: got.value } : { ok: false, reason: String(got.reason) };
  } finally { db.value.close(); }
}
async function write(studio: Studio): Promise<boolean> {
  const db = await open();
  if (!db.ok) return false;
  try { return (await putRecord(db.value, KEY, studio, isStudio)).ok; } finally { db.value.close(); }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<unknown> = Promise.resolve();
/** Writes what is waiting. Resolves to whether it reached the device. */
export function flush(): Promise<boolean> {
  clearTimeout(timer);
  timer = undefined;
  const job = chain.then(async () => {
    if (state.status !== 'ready') return false;
    let ok = false;
    try { ok = await write(state.studio); } catch { ok = false; }
    if (ok !== state.saving) set({ saving: ok });
    if (ok) channel?.postMessage('saved');
    return ok;
  });
  chain = job.catch(() => undefined);
  return job;
}
function changed(studio: Studio, more: Partial<State> = {}, soon = false) {
  set({ studio, ...more });
  if (state.status !== 'ready') return;
  clearTimeout(timer);
  if (soon) void flush(); else timer = setTimeout(() => void flush(), 500);
}

export async function start() {
  let got: Awaited<ReturnType<typeof read>>;
  try { got = await read(); } catch { got = { ok: false, reason: 'unavailable' }; }
  if (got.ok) set({ studio: got.value ?? state.studio, status: 'ready' });
  // Something is there but cannot be read, or storage is off. Nothing is written over it.
  else set({ status: 'unreadable', saving: false });
}
channel?.addEventListener('message', () => {
  // Another tab saved. Take its line, but keep the design on the bench in this one.
  if (timer || state.status !== 'ready') return;
  void read().then((got) => { if (got.ok && got.value && !timer) set({ studio: { ...got.value, draft: state.studio.draft } }); });
});
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && timer) void flush(); });

/* ---------- the design on the bench ---------- */

let lastGroup = '', lastAt = 0;
/** Changes the design. Changes in the same group in quick succession undo together. */
export function edit(patch: Partial<Spec>, group = '') {
  const { draft } = state.studio;
  const spec = { ...draft.spec, ...letGo(draft.spec, patch) };
  if (spec.cm === undefined) delete spec.cm;
  if (JSON.stringify(spec) === JSON.stringify(draft.spec)) return;
  const now = Date.now();
  const join = group !== '' && group === lastGroup && now - lastAt < 900 && state.past.length > 0;
  lastGroup = group; lastAt = now;
  changed({ ...state.studio, draft: { ...draft, spec } }, { past: join ? state.past : [...state.past.slice(-59), draft.spec], future: [] });
}
export function undo() {
  const spec = state.past.at(-1);
  if (!spec) return;
  lastGroup = '';
  changed({ ...state.studio, draft: { ...state.studio.draft, spec } }, { past: state.past.slice(0, -1), future: [state.studio.draft.spec, ...state.future] });
}
export function redo() {
  const [spec, ...rest] = state.future;
  if (!spec) return;
  lastGroup = '';
  changed({ ...state.studio, draft: { ...state.studio.draft, spec } }, { past: [...state.past, state.studio.draft.spec], future: rest });
}
export function bench(spec: Spec, pieceId: string | null) {
  lastGroup = '';
  changed({ ...state.studio, draft: { spec, pieceId } }, { past: [], future: [] }, true);
}
export const openPiece = (s: Studio) => s.pieces.find((p) => p.id === s.draft.pieceId);
/** Whether the bench holds changes that are not in the line yet. */
export function unsaved(s: State = state): boolean {
  const piece = openPiece(s.studio);
  return piece ? JSON.stringify(piece.spec) !== JSON.stringify(s.studio.draft.spec) : s.past.length > 0;
}

/* ---------- sizes and patterns ---------- */
export const fittingOf = (s: Studio): Fitting => s.fitting ?? FITTING;
export const setFitting = (patch: Partial<Fitting>) => update((s) => ({ ...s, fitting: { ...fittingOf(s), ...patch } }));

/* ---------- pieces and looks ---------- */

export const update = (fn: (s: Studio) => Studio, soon = false) => changed(fn(state.studio), {}, soon);
export const patchPiece = (id: string, patch: Partial<Piece>) => update((s) => ({ ...s, pieces: s.pieces.map((p) => (p.id === id ? { ...p, ...patch, changed: Date.now() } : p)) }));

export function addPiece(spec: Spec, name: string, from?: Piece): Piece {
  const s = state.studio;
  const piece: Piece = {
    id: newId(), name: name.trim() || KIND_NAMES[spec.kind], number: nextNumber(s.pieces), collection: from?.collection ?? s.collections[0] ?? 'First collection',
    price: from?.price ?? '', sizes: from?.sizes ?? ['S', 'M', 'L'], notes: from?.notes ?? '', spec, made: Date.now(), changed: Date.now(),
  };
  update((x) => ({ ...x, collections: x.collections.length ? x.collections : [piece.collection], pieces: [piece, ...x.pieces] }), true);
  return piece;
}
/** Saves the bench into the line, as a new piece or over the one that is open. */
export function savePiece(name: string, asNew: boolean, collection?: string): Piece {
  const { draft } = state.studio;
  const current = openPiece(state.studio);
  let piece: Piece;
  if (current && !asNew) {
    piece = { ...current, spec: draft.spec, changed: Date.now() };
    update((s) => ({ ...s, pieces: s.pieces.map((p) => (p.id === piece.id ? piece : p)) }));
  } else {
    piece = addPiece(draft.spec, name, current);
    if (collection) { piece = { ...piece, collection }; patchPiece(piece.id, { collection }); }
  }
  bench(draft.spec, piece.id);
  return piece;
}
/** Takes a piece out and hands back a way to put it back where it was, looks included. */
export function removePiece(id: string): () => void {
  const before = state.studio;
  const at = before.pieces.findIndex((p) => p.id === id), piece = before.pieces[at];
  const off = (l: Look): Look => ({ ...l, top: l.top === id ? null : l.top, bottom: l.bottom === id ? null : l.bottom, dress: l.dress === id ? null : l.dress, outer: l.outer === id ? null : l.outer });
  update((s) => ({ ...s, pieces: s.pieces.filter((p) => p.id !== id), looks: s.looks.map(off), draft: s.draft.pieceId === id ? { ...s.draft, pieceId: null } : s.draft }), true);
  return () => {
    if (!piece) return;
    update((s) => ({
      ...s, pieces: [...s.pieces.slice(0, at), piece, ...s.pieces.slice(at)],
      looks: s.looks.map((l) => { const was = before.looks.find((x) => x.id === l.id); return was ? { ...l, top: l.top ?? (was.top === id ? id : null), bottom: l.bottom ?? (was.bottom === id ? id : null), dress: l.dress ?? (was.dress === id ? id : null), outer: l.outer ?? (was.outer === id ? id : null) } : l; }),
    }), true);
  };
}
export const saveLook = (look: Look) => update((s) => ({ ...s, looks: s.looks.some((l) => l.id === look.id) ? s.looks.map((l) => (l.id === look.id ? look : l)) : [look, ...s.looks] }), true);
export function removeLook(id: string): () => void {
  const at = state.studio.looks.findIndex((l) => l.id === id), look = state.studio.looks[at];
  update((s) => ({ ...s, looks: s.looks.filter((l) => l.id !== id) }), true);
  return () => { if (look) update((s) => ({ ...s, looks: [...s.looks.slice(0, at), look, ...s.looks.slice(at)] }), true); };
}

/* ---------- backup ---------- */

export function merged(mine: Studio, theirs: Studio): Studio {
  const add = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
  return { ...mine, brand: mine.brand || theirs.brand, tagline: mine.tagline || theirs.tagline, collections: [...new Set([...mine.collections, ...theirs.collections])], pieces: add(mine.pieces, theirs.pieces), looks: add(mine.looks, theirs.looks) };
}
/** Puts a whole studio in place. Throws when it cannot be written, so the caller can roll back. */
export async function replaceAll(studio: Studio) {
  clearTimeout(timer); timer = undefined;
  if (!(await write(studio))) throw new Error('not saved');
  set({ studio, status: 'ready', saving: true, past: [], future: [] });
  channel?.postMessage('saved');
}

export const usedColours = (s: Studio): string[] => {
  const count = new Map<string, number>();
  for (const p of s.pieces) for (const c of [p.spec.body, p.spec.sleeves, p.spec.trim, ...(p.spec.pattern === 'none' ? [] : [p.spec.patternColour])]) count.set(c.toLowerCase(), (count.get(c.toLowerCase()) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c]) => c);
};
