import { Modal, PageHeader, useToast } from '@freeappstore/sdk/ui';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flat } from '../art/Garment';
import { useExport } from '../lib/useExport';
import { KIND_NAMES, type Spec, START, surprise } from '../lib/model';
import { bench, edit, openPiece, fittingOf, savePiece, unsaved, usedColours, useStudio } from '../lib/store';
import { MeasureTab } from '../studio/Measure';
import { PatternPanel, PatternStage, usePattern } from '../studio/PatternView';
import { ArtTab, ColourTab, CutTab, FabricTab, PrintTab, StylesTab } from '../studio/tabs';
import { Button, Choice, Field, IconButton, ICONS } from '../ui';
import { Viewport } from '../view/Viewport';

export function SaveDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (name: string) => void }) {
  const { studio } = useStudio();
  const piece = openPiece(studio);
  const [name, setName] = useState('');
  const [collection, setCollection] = useState('');
  const done = (asNew: boolean) => { const p = savePiece(name, asNew, collection || undefined); setName(''); setCollection(''); onClose(); onSaved(p.name); };
  return (
    <Modal open={open} onClose={onClose} title="Save to my line">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); done(true); }}>
        {piece ? <div className="rounded-lg bg-panel p-3"><p className="m-0 mb-2 text-base">You opened <strong>{piece.name}</strong> from your line.</p><Button tone="main" icon={ICONS.save} onClick={() => done(false)}>Save the changes to it</Button><p className="m-0 mt-3 text-base">Or keep it as it was, and save this as a new piece:</p></div> : null}
        <Field label="Name" value={name} placeholder={KIND_NAMES[studio.draft.spec.kind]} onChange={setName} />
        {studio.collections.length > 1 ? <Choice label="Collection" value={collection || piece?.collection || studio.collections[0]!} options={studio.collections.map((c) => [c, c] as const)} onPick={setCollection} /> : null}
        <Button type="submit" tone={piece ? 'plain' : 'main'} icon={ICONS.plus}>{piece ? 'Save as a new piece' : 'Save this piece'}</Button>
      </form>
    </Modal>
  );
}


type Mode = 'dressed' | 'pattern' | 'drawing';
const TABS = [['styles', 'Styles'], ['cut', 'Cut'], ['measure', 'Measure'], ['fabric', 'Fabric'], ['colour', 'Colour'], ['print', 'Print'], ['artwork', 'Artwork']].map(([id, label]) => ({ key: id!, label: label! }));
const useWide = (q: string) => { const [on, setOn] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => setOn(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]); return on; };
const STAGE = 'h-[min(46dvh,26rem)] min-h-64 w-full rounded-lg min-[700px]:h-[calc(100dvh-13.500rem)] lg:h-[calc(100dvh-14.750rem)]';
const PANEL = 'min-w-0 lg:h-[calc(100dvh-7.250rem)] lg:overflow-y-auto lg:pr-2';

export function Studio({ go }: { go: (href: string) => void }) {
  const state = useStudio();
  const { studio } = state;
  const s = studio.draft.spec, shown = useDeferredValue(s);
  const [tab, setTab] = useState('styles');
  const [mode, setMode] = useState<Mode>('dressed');
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [bare, setBare] = useState(false);
  const [saving, setSaving] = useState(false);
  const [waiting, setWaiting] = useState<Spec | null>(null);
  const toast = useToast(), { busy, save } = useExport();
  const roomy = useWide('(min-width: 1280px)');
  const piece = openPiece(studio), mine = usedColours(studio), dirty = unsaved(state), { unit } = fittingOf(studio);
  const name = piece?.name ?? KIND_NAMES[s.kind];
  const order = useMemo(() => ({ layers: [shown], form: shown.form, hideBody: bare }), [shown, bare]);
  const start = (spec: Spec) => { if (dirty) setWaiting(spec); else bench(spec, null); };
  const saved = (n: string) => { toast.show(`${n} is in your line`, { variant: 'success' }); if (waiting) { bench(waiting, null); setWaiting(null); } };
  const now = roomy && tab === 'measure' ? 'cut' : tab;
  return (
    <div className="mx-auto w-full max-w-[100rem] px-3 pb-3 sm:px-5">
      <PageHeader title="Studio" />
      <div className="grid grid-cols-1 gap-x-5 min-[700px]:grid-cols-[minmax(0,1.100fr)_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)_20rem]">
        <div className="top-[49px] z-10 min-w-0 self-start bg-paper py-2 sm:top-[61px] lg:order-2 [@media(min-height:560px)]:sticky">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 min-w-0 flex-1 text-base leading-tight"><strong className="block truncate">{piece ? name : `New ${name.toLowerCase()}`}</strong><span className="block truncate text-sm text-muted">{piece ? (dirty ? 'Changed since you saved it' : 'Saved in your line') : 'Not in your line yet'}</span></p>
            <div className="flex shrink-0 items-center gap-1">
              <IconButton icon={ICONS.dice} label="Surprise me" onClick={() => edit(surprise(s))} />
              {mode === 'dressed' ? <IconButton icon={ICONS.person} label={bare ? 'Show the mannequin' : 'Hide the mannequin'} aria-pressed={bare} onClick={() => setBare(!bare)} className={bare ? 'bg-ink text-paper hover:bg-ink' : ''} /> : null}
              <Button tone="main" icon={ICONS.save} disabled={piece !== undefined && !dirty} onClick={() => setSaving(true)}>Save</Button>
            </div>
          </div>
          {mode === 'pattern' ? <PatternMode s={shown} roomy={roomy} busy={busy} save={save} /> : mode === 'dressed' ? <Viewport order={order} label={`${name} on a mannequin`} side={side} onSide={setSide} className={STAGE} />
            : <div className={`grid grid-cols-2 gap-2 bg-white p-3 ${STAGE}`}>{(['front', 'back'] as const).map((v) => <Flat key={v} spec={shown} view={v} label={`${name}, ${v}, technical drawing`} className="block size-full min-h-0 min-w-0" />)}</div>}
          <div role="group" aria-label="View" className="mt-2 grid grid-cols-3 overflow-hidden rounded-lg border border-line bg-paper">
            {([['dressed', '3D'], ['pattern', 'Pattern'], ['drawing', 'Drawing']] as const).map(([m, label]) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-11 cursor-pointer border-0 px-2 text-sm font-semibold ${mode === m ? 'bg-ink text-paper' : 'bg-transparent text-ink hover:bg-panel'}`}>{label}</button>)}
          </div>
        </div>
        <div className={`${PANEL} py-2 lg:order-1`}>
          {mode === 'pattern' && !roomy ? <div id="pattern-side" /> : null}
          <div className={mode === 'pattern' && !roomy ? 'hidden' : ''}>
            <div role="group" aria-label="What to change" className={`grid gap-1 rounded-xl bg-panel p-1 ${roomy ? 'grid-cols-3' : 'grid-cols-4'}`}>
              {TABS.filter((t) => !roomy || t.key !== 'measure').map((t) => <button key={t.key} type="button" aria-pressed={now === t.key} onClick={() => setTab(t.key)} className={`min-h-11 min-w-0 cursor-pointer whitespace-nowrap rounded-lg border-0 px-1 text-sm font-semibold ${now === t.key ? 'bg-ink text-paper' : 'bg-transparent text-ink hover:bg-paper'}`}>{t.label}</button>)}
            </div>
            <div className="pt-4">
              {now === 'styles' ? <StylesTab s={s} onPick={start} /> : now === 'cut' ? <CutTab s={s} /> : now === 'measure' ? <MeasureTab s={s} /> : now === 'fabric' ? <FabricTab s={s} unit={unit} /> : now === 'colour' ? <ColourTab s={s} mine={mine} /> : now === 'print' ? <PrintTab s={s} mine={mine} unit={unit} /> : <ArtTab s={s} mine={mine} unit={unit} onSide={(v) => { setSide(v); }} />}
            </div>
            {piece ? <div className="mt-5 flex flex-wrap gap-2 border-0 border-t border-solid border-line pt-4"><Button icon={ICONS.plus} onClick={() => start(START[s.kind])}>Start a new piece</Button><Button onClick={() => go('/line')}>See my line</Button></div> : null}
          </div>
        </div>
        {roomy ? <aside aria-label={mode === 'pattern' ? 'Pattern' : 'Measurements'} className={`${PANEL} order-3 py-2`}>{mode === 'pattern' ? <div id="pattern-side" /> : <MeasureTab s={s} />}</aside> : null}
      </div>
      <SaveDialog open={saving} onClose={() => setSaving(false)} onSaved={saved} />
      <Modal open={waiting !== null && !saving} onClose={() => setWaiting(null)} title="Save this design first?">
        <p className="m-0 mb-4 text-base">The design you are working on has changes that are not in your line.</p>
        <div className="flex flex-wrap gap-2"><Button tone="main" onClick={() => setSaving(true)}>Save it</Button><Button tone="danger" onClick={() => { if (waiting) bench(waiting, null); setWaiting(null); }}>Let it go</Button></div>
      </Modal>
    </div>
  );
}

/** One draft feeds both the drawing in the middle and the panel at the side. */
function PatternMode({ s, roomy, busy, save }: { s: Spec; roomy: boolean; busy: boolean; save: (make: () => Promise<{ blob: Blob; name: string }>) => Promise<void> }) {
  const p = usePattern(s), [side, setSide] = useState<HTMLElement | null>(null);
  useEffect(() => { setSide(document.getElementById('pattern-side')); }, [roomy]);
  return <><PatternStage p={p} className={STAGE} />{side ? createPortal(<PatternPanel p={p} busy={busy} run={save} />, side) : null}</>;
}
