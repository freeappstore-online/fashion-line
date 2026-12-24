import { EmptyState, Modal, PageHeader, useToast } from '@freeappstore/sdk/ui';
import { exportBackup, importBackup, type BackupSchema, type ImportMode, previewBackup, shareOrDownloadBackup } from '@freeappstore/sdk/backup';
import { useRef, useState } from 'react';
import { Flat } from '../art/Garment';
import { colourName } from '../lib/colour';
import { isStudio, PALETTES, type Piece, SIZES, type Spec, START, type Studio } from '../lib/model';
import { addPiece, bench, getState, merged, patchPiece, removePiece, replaceAll, unsaved, update, useStudio } from '../lib/store';
import { Button, Choice, Field, Icon, ICONS, Page } from '../ui';

type Made = { blob: Blob; name: string };
type Maker = (x: typeof import('../lib/export')) => Promise<Made>;
/** Runs an export with a busy state and says how it went. */
export function useExport() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (make: Maker) => {
    if (busy) return;
    setBusy(true);
    try {
      const tools = await import('../lib/export');
      const { blob, name } = await make(tools);
      const how = await tools.deliver(blob, name);
      if (how !== 'cancelled') toast.show(how === 'shared' ? 'Shared' : `Saved ${name}`, { variant: 'success' });
    } catch { toast.show('That file could not be made. Try again, or try fewer pieces.', { variant: 'error' }); }
    setBusy(false);
  };
  return { busy, run };
}

/** The same piece in a palette, keeping light parts light and dark parts dark. */
export function recolour(s: Spec, colours: string[]): Spec {
  const pick = (i: number) => colours[((i % colours.length) + colours.length) % colours.length]!;
  const seen: string[] = [];
  const to = (c: string) => { let i = seen.indexOf(c); if (i < 0) i = seen.push(c) - 1; return pick([1, 4, 5, 2, 3, 0][i % 6]!); };
  return { ...s, body: to(s.body), sleeves: to(s.sleeves), trim: to(s.trim), patternColour: to(s.patternColour), patternColour2: to(s.patternColour2), detail: to(s.detail), artColour: to(s.artColour) };
}

function PieceDialog({ piece, studio, onClose, onRemoved, go }: { piece: Piece; studio: Studio; onClose: () => void; onRemoved: (name: string, back: () => void) => void; go: (href: string) => void }) {
  const [part, setPart] = useState<'details' | 'colours' | 'files'>('details');
  const toast = useToast();
  const { busy, run } = useExport();
  const [ask, setAsk] = useState(false);
  const change = (patch: Partial<Piece>) => patchPiece(piece.id, patch);
  const edit = () => { bench(piece.spec, piece.id); onClose(); go('/'); };
  const remove = () => { const back = removePiece(piece.id); onClose(); onRemoved(piece.name, back); };
  return (
    <Modal open onClose={onClose} title={piece.name} maxWidth={720}>
      <div className="grid grid-cols-1 gap-4 min-[600px]:grid-cols-[2fr_3fr]">
        <div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-stage p-2 min-[600px]:grid-cols-1"><Flat spec={piece.spec} label={`${piece.name}, front`} className="block h-44 w-full min-[600px]:h-56" /><Flat spec={piece.spec} view="back" label={`${piece.name}, back`} className="block h-44 w-full min-[600px]:h-40" /></div>
          <Button tone="main" icon={ICONS.pencil} className="mt-3 w-full" onClick={() => (unsaved() && getState().studio.draft.pieceId !== piece.id ? setAsk(true) : getState().studio.draft.pieceId === piece.id ? (onClose(), go('/')) : edit())}>Open in Studio</Button>
          {ask ? <div role="alert" className="mt-3 rounded-xl bg-warning-soft p-3"><p className="m-0 mb-2 text-base">The design in Studio has changes that are not in your line. Opening this one lets them go.</p><div className="flex flex-wrap gap-2"><Button onClick={edit}>Open anyway</Button><Button onClick={() => { onClose(); go('/'); }}>Go and save it</Button></div></div> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Choice label="Show" value={part} options={[['details', 'Details'], ['colours', 'New colours'], ['files', 'Files']]} onPick={setPart} />
          {part === 'details' ? (
            <>
              <Field label="Name" value={piece.name} onChange={(name) => change({ name })} />
              <div className="grid grid-cols-2 gap-3"><Field label="Style number" value={piece.number} max={20} onChange={(number) => change({ number })} /><Field label="Price" value={piece.price} max={20} placeholder="Such as $45" onChange={(price) => change({ price })} /></div>
              <fieldset className="m-0 border-0 p-0"><legend className="mb-1.5 p-0 text-sm font-bold text-muted">Sizes</legend><div className="flex flex-wrap gap-1.5">{SIZES.map((z) => { const on = piece.sizes.includes(z); return <button key={z} type="button" aria-pressed={on} onClick={() => change({ sizes: on ? piece.sizes.filter((x) => x !== z) : [...piece.sizes, z] })} className={`min-h-11 min-w-11 cursor-pointer rounded-xl border-2 px-2.5 text-base font-semibold text-ink ${on ? 'border-accent bg-accent-soft' : 'border-line bg-paper'}`}>{z}</button>; })}</div></fieldset>
              {studio.collections.length > 1 ? <Choice label="Collection" value={piece.collection} options={studio.collections.map((c) => [c, c] as const)} onPick={(collection) => change({ collection })} /> : null}
              <Field label="Notes for the maker" value={piece.notes} max={400} long placeholder="Fabric weight, lining, buttons" onChange={(notes) => change({ notes })} />
              <div className="flex flex-wrap gap-2"><Button icon={ICONS.copy} onClick={() => { addPiece(piece.spec, `${piece.name} copy`, piece); toast.show('Copy added to your line', { variant: 'success' }); }}>Copy</Button><Button tone="danger" icon={ICONS.trash} onClick={remove}>Delete</Button></div>
            </>
          ) : part === 'colours' ? (
            <>
              <p className="m-0 text-base">Tap a version to add it to your line as its own piece.</p>
              <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">{PALETTES.map((p) => { const spec = recolour(piece.spec, p.colours); return <button key={p.name} type="button" onClick={() => { const made = addPiece(spec, `${piece.name}, ${colourName(spec.body)}`, piece); toast.show(`${made.name} added`, { variant: 'success' }); }} className="cursor-pointer overflow-hidden rounded-xl border-2 border-line bg-paper p-0 text-ink hover:border-accent"><span className="block bg-stage p-1.5"><Flat spec={spec} className="block h-24 w-full" /></span><span className="block py-1.5 text-sm font-semibold">{p.name}</span></button>; })}</div>
            </>
          ) : (
            <div className="flex flex-col gap-2">
              <Button disabled={busy} icon={ICONS.share} onClick={() => void run((x) => x.picture(piece, 'front', false))}>Picture of the front</Button>
              <Button disabled={busy} icon={ICONS.share} onClick={() => void run((x) => x.picture(piece, 'back', false))}>Picture of the back</Button>
              <Button disabled={busy} icon={ICONS.share} onClick={() => void run((x) => x.picture(piece, 'front', true))}>Front with a clear background</Button>
              <Button disabled={busy} tone="main" icon={ICONS.share} onClick={() => void run((x) => x.specSheet(piece, studio))}>Spec sheet for a maker (PDF)</Button>
              <p role="status" className="m-0 text-sm text-muted">{busy ? 'Making your file…' : 'The spec sheet has both sides, colours, rough measurements in cm and your notes.'}</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

const schema: BackupSchema<Studio> = { supportedVersions: [1], validate: isStudio, counts: (d) => ({ pieces: d.pieces.length, looks: d.looks.length }) };

export function FilesDialog({ open, onClose, pieces, title }: { open: boolean; onClose: () => void; pieces: Piece[]; title: string }) {
  const { studio } = useStudio();
  const { busy, run } = useExport();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<{ raw: unknown; counts: Record<string, number> } | null>(null);
  const [plainText, setPlainText] = useState('');
  const backUp = async () => {
    const made = await exportBackup({ appId: 'fashion-line', data: studio });
    const sent = made.ok ? await shareOrDownloadBackup({ envelope: made.value }) : null;
    if (!sent?.ok) return void toast.show('The backup could not be made', { variant: 'error' });
    if (sent.value.method === 'text') setPlainText((sent.value as { text?: string }).text ?? ''); else toast.show('Backup made', { variant: 'success' });
  };
  const look = async (f?: File) => {
    if (!f) return;
    const raw = await f.text();
    const got = await previewBackup(raw, schema);
    if (got.ok) setFound({ raw, counts: got.value.preview.counts }); else toast.show('That file is not a Fashion Line backup', { variant: 'error' });
  };
  const restore = async (mode: ImportMode) => {
    if (!found) return;
    const got = await importBackup({ raw: found.raw, mode, schema, snapshot: async () => getState().studio, apply: async (d, m) => replaceAll(m === 'replace' ? d : merged(getState().studio, d)), restore: replaceAll });
    setFound(null);
    toast.show(got.ok ? 'Your line is back' : 'Nothing was changed. The backup could not be saved on this device.', { variant: got.ok ? 'success' : 'error' });
    if (got.ok) onClose();
  };
  const none = pieces.length === 0;
  return (
    <Modal open={open} onClose={onClose} title="Share and save">
      <div className="flex flex-col gap-2">
        {none ? null : <p className="m-0 mb-1 text-base">{title}: {pieces.length} {pieces.length === 1 ? 'piece' : 'pieces'}</p>}
        <Button tone="main" disabled={busy || none} icon={ICONS.share} onClick={() => void run((x) => x.lookbook(pieces, studio, title))}>Lookbook (PDF)</Button>
        <Button disabled={busy || none} icon={ICONS.share} onClick={() => void run((x) => x.lineSheet(pieces, studio, title))}>Line sheet for shops (PDF)</Button>
        <Button disabled={busy || none} icon={ICONS.share} onClick={() => void run((x) => x.specPack(pieces, studio, title))}>Spec sheets for a maker (PDF)</Button>
        <p role="status" className="m-0 text-sm text-muted">{busy ? 'Making your file…' : 'A lookbook has a cover, your looks and every piece.'}</p>
        <h3 className="m-0 mt-4 text-lg">Keep a copy</h3>
        <p className="m-0 text-base text-muted">Your line lives only on this device. A backup file lets you move it to another one.</p>
        <Button disabled={none && studio.looks.length === 0} onClick={() => void backUp()}>Make a backup file</Button>
        <input ref={file} type="file" accept=".json,application/json" aria-label="Choose a backup file" tabIndex={-1} className="sr-only" onChange={(e) => { void look(e.target.files?.[0]); e.target.value = ''; }} />
        <Button onClick={() => file.current?.click()}>Open a backup file</Button>
        {plainText ? <textarea readOnly aria-label="Backup text to copy" rows={4} value={plainText} className="w-full rounded-xl border-2 border-line bg-paper p-2 text-ink" /> : null}
        {found ? <div role="alert" className="rounded-xl bg-accent-soft p-3"><p className="m-0 mb-2 text-base">This backup has {found.counts.pieces} pieces and {found.counts.looks} looks.</p><div className="flex flex-wrap gap-2"><Button onClick={() => void restore('merge')}>Add to what is here</Button><Button tone="danger" onClick={() => void restore('replace')}>Replace what is here</Button></div></div> : null}
      </div>
    </Modal>
  );
}

function LineDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { studio } = useStudio();
  const [fresh, setFresh] = useState('');
  const rename = (from: string, to: string) => update((s) => ({ ...s, collections: s.collections.map((c) => (c === from ? to : c)), pieces: s.pieces.map((p) => (p.collection === from ? { ...p, collection: to } : p)) }));
  const add = () => { const name = fresh.trim(); if (name && !studio.collections.includes(name)) update((s) => ({ ...s, collections: [...s.collections, name] })); setFresh(''); };
  return (
    <Modal open={open} onClose={onClose} title="Name your line">
      <div className="flex flex-col gap-4">
        <Field label="Label name" value={studio.brand} max={40} placeholder="What your label is called" onChange={(brand) => update((s) => ({ ...s, brand }))} />
        <Field label="A line about it" value={studio.tagline} max={100} placeholder="Shown on the lookbook cover" onChange={(tagline) => update((s) => ({ ...s, tagline }))} />
        <fieldset className="m-0 border-0 p-0"><legend className="p-0 text-sm font-bold text-muted">Collections</legend>
          {studio.collections.map((c, i) => {
            const used = studio.pieces.some((p) => p.collection === c);
            return <div key={i} className="mt-2 flex items-end gap-2"><div className="min-w-0 flex-1"><CollectionName name={c} taken={studio.collections} onRename={(to) => rename(c, to)} /></div>{!used && studio.collections.length > 1 ? <Button aria-label={`Remove ${c}`} icon={ICONS.trash} onClick={() => update((s) => ({ ...s, collections: s.collections.filter((x) => x !== c) }))} /> : null}</div>;
          })}
          <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}><div className="min-w-0 flex-1"><Field label="New collection" value={fresh} max={40} placeholder="Such as Winter" onChange={setFresh} /></div><Button type="submit" icon={ICONS.plus}>Add</Button></form>
        </fieldset>
        <Button tone="main" onClick={() => { add(); onClose(); }}>Done</Button>
      </div>
    </Modal>
  );
}
function CollectionName({ name, taken, onRename }: { name: string; taken: string[]; onRename: (to: string) => void }) {
  const [value, setValue] = useState(name);
  const keep = () => { const to = value.trim(); if (to && to !== name && !taken.includes(to)) onRename(to); else setValue(name); };
  return <input type="text" aria-label={`Name of ${name}`} value={value} maxLength={40} onChange={(e) => setValue(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep(); }} className="block min-h-11 w-full min-w-0 rounded-xl border-2 border-line bg-paper px-3 text-ink focus:border-accent" />;
}

export function Line({ go }: { go: (href: string) => void }) {
  const { studio } = useStudio();
  const [group, setGroup] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [files, setFiles] = useState(false);
  const [gone, setGone] = useState<{ name: string; back: () => void } | null>(null);
  const pieces = group ? studio.pieces.filter((p) => p.collection === group) : studio.pieces;
  const piece = studio.pieces.find((p) => p.id === openId);
  const fresh = () => { if (!unsaved()) bench(START.tee, null); go('/'); };
  return (
    <Page>
      <PageHeader title="My line" />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setNaming(true)} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-ink">
          <span className="min-w-0"><span className="block font-display text-2xl leading-tight font-bold">{studio.brand || 'Name your line'}</span>{studio.tagline ? <span className="block text-base text-muted">{studio.tagline}</span> : null}</span><Icon d={ICONS.pencil} className="size-5 shrink-0 text-muted" />
        </button>
        <div className="flex flex-wrap gap-2"><Button icon={ICONS.plus} onClick={fresh}>New piece</Button><Button icon={ICONS.share} onClick={() => setFiles(true)}>Share and save</Button></div>
      </div>
      {gone ? <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2 text-base">{gone.name} deleted.<Button onClick={() => { gone.back(); setGone(null); }}>Put it back</Button></div> : null}
      {studio.collections.length > 1 && studio.pieces.length > 0 ? <div className="mb-4"><Choice label="Collection" value={group} options={[['', 'All'], ...studio.collections.map((c) => [c, c] as const)]} onPick={setGroup} /></div> : null}
      {pieces.length === 0 ? (
        <EmptyState icon={<Icon d={ICONS.line} className="size-12 text-accent" />} title={studio.pieces.length ? 'Nothing in this collection yet' : 'Your line starts here'} message={studio.pieces.length ? 'Open a piece and choose this collection for it.' : 'Design something in Studio and save it. Every piece you save hangs here.'} action={studio.pieces.length ? undefined : <Button tone="main" onClick={() => go('/')}>Design a piece</Button>} />
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(10rem,100%),1fr))] gap-3 p-0">
          {pieces.map((p) => (
            <li key={p.id}><button type="button" onClick={() => setOpenId(p.id)} className="flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border-2 border-line bg-paper p-0 text-left text-ink hover:border-accent"><span className="block w-full bg-stage p-3"><Flat spec={p.spec} className="block h-40 w-full" /></span><span className="block w-full px-3 py-2"><span className="block text-base leading-tight font-bold">{p.name}</span><span className="flex justify-between gap-2 text-sm text-muted"><span>{p.number}</span><span>{p.price}</span></span></span></button></li>
          ))}
        </ul>
      )}
      {piece ? <PieceDialog key={piece.id} piece={piece} studio={studio} onClose={() => setOpenId(null)} onRemoved={(name, back) => setGone({ name, back })} go={go} /> : null}
      <LineDialog open={naming} onClose={() => setNaming(false)} />
      <FilesDialog open={files} onClose={() => setFiles(false)} pieces={pieces} title={group || (studio.collections.length === 1 ? studio.collections[0]! : 'All pieces')} />
    </Page>
  );
}
