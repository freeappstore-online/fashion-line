import { Modal, PageHeader, Tabs, useToast } from '@freeappstore/sdk/ui';
import { type ReactNode, useDeferredValue, useRef, useState } from 'react';
import { Figure } from '../art/Figure';
import { Flat, FONT_STACK } from '../art/Garment';
import { Motif } from '../art/Motifs';
import { family, FABRICS, FIRST_LOOK, IDEAS, KIND_NAMES, KINDS, MOTIFS, PATTERNS, slotOf, type Spec, START, surprise, swap } from '../lib/model';
import { shrink } from '../lib/photo';
import { bench, edit, openPiece, savePiece, unsaved, usedColours, useStudio } from '../lib/store';
import { FRONT_NAMES, NECK_NAMES, PATTERN_NAMES, POCKET_NAMES, WAIST_NAMES } from '../lib/words';
import { Button, Choice, Colours, Field, IconButton, ICONS, Slide, Switch } from '../ui';

const TABS = [{ key: 'garment', label: 'Garment' }, { key: 'cut', label: 'Cut' }, { key: 'colour', label: 'Colour' }, { key: 'pattern', label: 'Pattern' }, { key: 'art', label: 'Artwork' }];
const MANNEQUIN = { ...FIRST_LOOK(), hair: 'bun' as const, shoes: 'flats' as const };
const pairs = <T extends string>(names: Record<T, string>, only?: readonly T[]) => (Object.entries(names) as [T, string][]).filter(([k]) => !only || only.includes(k));
const two = 'grid gap-x-5 gap-y-1 min-[420px]:grid-cols-2';

function Tile({ on, label, children, onClick }: { on?: boolean; label: string; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border-2 p-0 text-ink ${on ? 'border-accent' : 'border-line hover:border-line-strong'} bg-paper`}>
      <span className="block w-full bg-stage p-1.5">{children}</span>
      <span className={`flex min-h-9 w-full flex-1 items-center justify-center px-1 py-1 text-center text-sm leading-tight font-semibold ${on ? 'bg-accent-soft' : ''}`}>{label}</span>
    </button>
  );
}
const tiles = 'grid grid-cols-[repeat(auto-fill,minmax(min(5.500rem,40%),1fr))] gap-2';

function GarmentTab({ s, onIdea }: { s: Spec; onIdea: (spec: Spec) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <div className={tiles}>{KINDS.map((k) => <Tile key={k} on={s.kind === k} label={KIND_NAMES[k]} onClick={() => edit(swap(k, s))}><Flat spec={START[k]} className="block h-16 w-full" /></Tile>)}</div>
      <Choice label="Sample figure" value={s.form} options={[['women', "Women's"], ['men', "Men's"]]} onPick={(form) => edit({ form })} />
      <section aria-label="Ideas to start from">
        <h2 className="m-0 mb-1 text-lg font-bold">Ideas to start from</h2>
        <p className="m-0 mb-2 text-base text-muted">Open one and make it yours.</p>
        <div className={tiles}>{IDEAS.map((i) => <Tile key={i.name} label={i.name} onClick={() => onIdea({ ...i.spec, form: s.form })}><Flat spec={i.spec} className="block h-20 w-full" /></Tile>)}</div>
      </section>
    </div>
  );
}

function CutTab({ s }: { s: Spec }) {
  const fam = family(s.kind), upper = fam === 'top' || fam === 'dress', full = fam === 'dress' || fam === 'skirt';
  const long = s.sleeve > 0.6;
  const slide = (key: 'fit' | 'length' | 'sleeve' | 'sleeveWidth' | 'flare' | 'rise' | 'legWidth' | 'legFlare', label: string, low: string, high: string) => <Slide key={key} label={label} value={s[key]} low={low} high={high} onChange={(v) => edit({ [key]: v }, key)} />;
  const necks = s.kind === 'hoodie' ? (['hood', 'crew', 'band'] as const) : undefined;
  return (
    <div className="flex flex-col gap-5">
      <div className={two}>
        {slide('fit', 'Fit', 'close', 'oversized')}
        {slide('length', 'Length', 'short', 'long')}
        {upper ? slide('sleeve', 'Sleeve length', 'none', 'long') : null}
        {upper && s.sleeve > 0.02 ? slide('sleeveWidth', 'Sleeve width', 'slim', 'wide') : null}
        {fam !== 'legs' ? slide('flare', full ? 'Skirt fullness' : 'Flare', 'straight', 'full') : null}
        {fam === 'legs' ? slide('legWidth', 'Leg width', 'slim', 'wide') : null}
        {fam === 'legs' ? slide('legFlare', 'Hem width', 'tapered', 'flared') : null}
        {fam === 'legs' ? slide('rise', 'Waist height', 'low', 'high') : null}
      </div>
      {upper ? <Choice label="Neckline" value={s.neck} options={pairs(NECK_NAMES, necks)} onPick={(neck) => edit({ neck })} /> : null}
      {upper && s.sleeve > 0.02 ? <Choice label="Sleeve shape" value={s.sleeveStyle} options={[['set', 'Straight'], ['puff', 'Puff'], ['bell', 'Bell']]} onPick={(sleeveStyle) => edit({ sleeveStyle })} /> : null}
      {upper && s.sleeve > 0.02 ? <Choice label="Cuffs" value={s.cuff} options={[['plain', 'Plain'], ['rib', 'Ribbed'], ['button', long ? 'Buttoned' : 'Turned up']]} onPick={(cuff) => edit({ cuff })} /> : null}
      {upper ? <Choice label="Front" value={s.front} options={pairs(FRONT_NAMES)} onPick={(front) => edit({ front })} /> : null}
      {fam === 'skirt' ? <Choice label="Front" value={s.front === 'buttons' ? 'buttons' : 'plain'} options={[['plain', 'Plain'], ['buttons', 'Buttons']]} onPick={(front) => edit({ front })} /> : null}
      {upper ? <Choice label="Pockets" value={s.pocket} options={pairs(POCKET_NAMES)} onPick={(pocket) => edit({ pocket })} /> : null}
      {fam === 'legs' ? <Choice label="Pockets" value={s.legPocket} options={[['none', 'None'], ['side', 'Side and back'], ['cargo', 'Cargo']]} onPick={(legPocket) => edit({ legPocket })} /> : null}
      <Choice label="Waist" value={s.waist} options={pairs(WAIST_NAMES, upper ? undefined : ['none', 'belt', 'elastic'])} onPick={(waist) => edit({ waist })} />
      {full ? <Choice label="Folds" value={s.pleats} options={[['none', 'Soft'], ['knife', 'Pleats'], ['gathered', 'Gathers']]} onPick={(pleats) => edit({ pleats })} /> : null}
      {fam !== 'skirt' ? <Choice label="Hem" value={fam === 'legs' && s.hem === 'curved' ? 'plain' : s.hem} options={fam === 'legs' ? [['plain', 'Plain'], ['rib', 'Ribbed']] : [['plain', 'Plain'], ['rib', 'Ribbed'], ['curved', 'Curved']]} onPick={(hem) => edit({ hem })} /> : null}
      <div>
        {full ? <Switch label="Slit" on={s.slit} onChange={(slit) => edit({ slit })} /> : null}
        {fam === 'legs' ? <Switch label="Pressed crease" on={s.crease} onChange={(crease) => edit({ crease })} /> : null}
        <Switch label="Visible stitching" on={s.topstitch} onChange={(topstitch) => edit({ topstitch })} />
      </div>
      <div><Button onClick={() => edit({ ...START[s.kind], ...pickColours(s) })}>Reset the cut</Button></div>
    </div>
  );
}
const pickColours = (s: Spec): Partial<Spec> => { const { fit: _f, ...rest } = swap(s.kind, s); void _f; return { ...rest, fit: START[s.kind].fit }; };

type Part = 'body' | 'sleeves' | 'trim' | 'detail';
function ColourTab({ s, mine }: { s: Spec; mine: string[] }) {
  const [part, setPart] = useState<Part>('body');
  const fam = family(s.kind), sleeved = (fam === 'top' || fam === 'dress') && s.sleeve > 0.02;
  const now: Part = part === 'sleeves' && !sleeved ? 'body' : part;
  const names: Record<Part, string> = { body: 'Main', sleeves: 'Sleeves', trim: fam === 'legs' || fam === 'skirt' ? 'Waistband' : 'Collar and cuffs', detail: 'Buttons and zip' };
  const parts = (['body', 'sleeves', 'trim', 'detail'] as const).filter((p) => p !== 'sleeves' || sleeved);
  return (
    <div className="flex flex-col gap-5">
      <Choice label="Which part" value={now} options={parts.map((p) => [p, names[p]] as const)} onPick={setPart} />
      <Colours label={names[now]} value={s[now]} mine={mine} onPick={(c) => {
        // Parts that match the main colour keep matching it, until they are given their own.
        if (now === 'body') edit({ body: c, ...(s.sleeves === s.body ? { sleeves: c } : {}), ...(s.trim === s.body ? { trim: c } : {}) }, 'colour-body');
        else edit({ [now]: c }, `colour-${now}`);
      }} />
      {s.trim !== s.body || s.sleeves !== s.body ? <div><Button onClick={() => edit({ sleeves: s.body, trim: s.body })}>Use the main colour all over</Button></div> : null}
      <Choice label="Fabric" value={s.fabric} options={FABRICS.map((f) => [f, f.charAt(0).toUpperCase() + f.slice(1)] as const)} onPick={(fabric) => edit({ fabric })} />
    </div>
  );
}

const TWO_COLOURS: Spec['pattern'][] = ['tartan', 'diamonds', 'waves', 'flowers', 'leaves', 'leopard', 'camo', 'terrazzo'];
function PatternTab({ s, mine }: { s: Spec; mine: string[] }) {
  const [which, setWhich] = useState<'patternColour' | 'patternColour2'>('patternColour');
  const second = TWO_COLOURS.includes(s.pattern), now = second ? which : 'patternColour';
  const sleeved = (family(s.kind) === 'top' || family(s.kind) === 'dress') && s.sleeve > 0.02;
  return (
    <div className="flex flex-col gap-5">
      <div className={tiles}>{PATTERNS.map((p) => <Tile key={p} on={s.pattern === p} label={PATTERN_NAMES[p]} onClick={() => edit({ pattern: p })}><Flat spec={{ ...START.tee, fit: 0.7, length: 0.1, body: s.body, sleeves: s.body, trim: s.body, patternColour: s.patternColour, patternColour2: s.patternColour2, patternScale: 0.4, pattern: p }} className="block h-16 w-full" /></Tile>)}</div>
      {s.pattern !== 'none' ? (
        <>
          <div className={two}>
            <Slide label="Size" value={s.patternScale} low="small" high="large" onChange={(patternScale) => edit({ patternScale }, 'patternScale')} />
            <Slide label="Turn" value={s.patternAngle} low="level" high="turned" onChange={(patternAngle) => edit({ patternAngle }, 'patternAngle')} />
          </div>
          <div className="flex flex-wrap gap-1.5">{([[0, 'Level'], [0.25, 'Diagonal'], [0.5, 'Upright']] as const).map(([a, name]) => <Button key={name} aria-pressed={s.patternAngle === a} onClick={() => edit({ patternAngle: a })}>{name}</Button>)}</div>
          {sleeved ? <Choice label="Where" value={s.patternOn} options={[['all', 'All over'], ['body', 'Body only'], ['sleeves', 'Sleeves only']]} onPick={(patternOn) => edit({ patternOn })} /> : null}
          {second ? <Choice label="Pattern colour" value={now} options={[['patternColour', 'First'], ['patternColour2', 'Second']]} onPick={setWhich} /> : null}
          <Colours label={now === 'patternColour' ? 'Pattern colour' : 'Second pattern colour'} value={s[now]} mine={mine} onPick={(c) => edit({ [now]: c }, now)} />
        </>
      ) : null}
    </div>
  );
}

function ArtTab({ s, mine, onSide }: { s: Spec; mine: string[]; onSide: (v: 'front' | 'back') => void }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const load = async (f?: File) => {
    if (!f) return;
    try { edit({ art: 'picture', artPicture: await shrink(f) }); } catch (e) { toast.show((e as Error).message, { variant: 'error' }); }
  };
  return (
    <div className="flex flex-col gap-5">
      <Choice label="Put on it" value={s.art} options={[['none', 'Nothing'], ['text', 'Words'], ['motif', 'Drawing'], ['picture', 'My picture']]} onPick={(art) => { edit({ art }); if (art !== 'none') onSide(s.artSide); }} />
      {s.art === 'text' ? (
        <>
          <Field label="Words" value={s.artText} max={40} onChange={(artText) => edit({ artText }, 'artText')} />
          <fieldset className="m-0 border-0 p-0"><legend className="mb-1.5 p-0 text-sm font-bold text-muted">Lettering</legend><div className="flex flex-wrap gap-1.5">{(['sans', 'serif', 'mono', 'script', 'wide'] as const).map((f) => <button key={f} type="button" aria-pressed={s.artFont === f} onClick={() => edit({ artFont: f })} className={`min-h-11 cursor-pointer rounded-xl border-2 px-4 text-lg text-ink ${s.artFont === f ? 'border-accent bg-accent-soft' : 'border-line bg-paper'}`} style={{ fontFamily: FONT_STACK[f] }}>{{ sans: 'Clean', serif: 'Classic', mono: 'Typed', script: 'Script', wide: 'Bold' }[f]}</button>)}</div></fieldset>
        </>
      ) : null}
      {s.art === 'motif' ? <div className={tiles}>{MOTIFS.map((m) => <Tile key={m} on={s.artMotif === m} label={m.charAt(0).toUpperCase() + m.slice(1)} onClick={() => edit({ artMotif: m })}><svg viewBox="-60 -60 120 120" className="block h-14 w-full" aria-hidden="true"><Motif name={m} colour="#1b1a20" gap="#eceaee" /></svg></Tile>)}</div> : null}
      {s.art === 'picture' ? (
        <div>
          <input ref={file} type="file" accept="image/*" aria-label="Choose a picture" className="sr-only" tabIndex={-1} onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
          <Button tone={s.artPicture ? 'plain' : 'main'} icon={ICONS.plus} onClick={() => file.current?.click()}>{s.artPicture ? 'Choose another picture' : 'Choose a picture'}</Button>
          <p className="m-0 mt-2 text-sm text-muted">A drawing with a clear background works best. It stays on this device.</p>
        </div>
      ) : null}
      {s.art !== 'none' ? (
        <>
          <Choice label="Side" value={s.artSide} options={[['front', 'Front'], ['back', 'Back']]} onPick={(artSide) => { edit({ artSide }); onSide(artSide); }} />
          <div className={two}>
            <Slide label="Size" value={s.artSize} low="small" high="large" onChange={(artSize) => edit({ artSize }, 'artSize')} />
            <Slide label="Turn" value={s.artAngle > 0.5 ? s.artAngle - 0.5 : s.artAngle + 0.5} low="left" high="right" onChange={(v) => edit({ artAngle: Math.abs(v - 0.5) < 0.02 ? 0 : v < 0.5 ? v + 0.5 : v - 0.5 }, 'artAngle')} />
            <Slide label="Across" value={s.artX} low="left" high="right" onChange={(v) => edit({ artX: Math.abs(v - 0.5) < 0.02 ? 0.5 : v }, 'artX')} />
            <Slide label="Up and down" value={s.artY} low="top" high="bottom" onChange={(artY) => edit({ artY }, 'artY')} />
          </div>
          {s.art !== 'picture' ? <Colours label="Artwork colour" value={s.artColour} mine={mine} onPick={(artColour) => edit({ artColour }, 'artColour')} /> : null}
        </>
      ) : null}
    </div>
  );
}

export function SaveDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (name: string) => void }) {
  const { studio } = useStudio();
  const piece = openPiece(studio);
  const [name, setName] = useState('');
  const [collection, setCollection] = useState('');
  const done = (asNew: boolean) => { const p = savePiece(name, asNew, collection || undefined); setName(''); setCollection(''); onClose(); onSaved(p.name); };
  return (
    <Modal open={open} onClose={onClose} title="Save to my line">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); done(true); }}>
        {piece ? <div className="rounded-xl bg-panel p-3"><p className="m-0 mb-2 text-base">You opened <strong>{piece.name}</strong> from your line.</p><Button tone="main" icon={ICONS.save} onClick={() => done(false)}>Save the changes to it</Button><p className="m-0 mt-3 text-base">Or keep it as it was, and save this as a new piece:</p></div> : null}
        <Field label="Name" value={name} placeholder={KIND_NAMES[studio.draft.spec.kind]} onChange={setName} />
        {studio.collections.length > 1 ? <Choice label="Collection" value={collection || piece?.collection || studio.collections[0]!} options={studio.collections.map((c) => [c, c] as const)} onPick={setCollection} /> : null}
        <Button type="submit" tone={piece ? 'plain' : 'main'} icon={ICONS.plus}>{piece ? 'Save as a new piece' : 'Save this piece'}</Button>
      </form>
    </Modal>
  );
}

export function Studio({ go }: { go: (href: string) => void }) {
  const state = useStudio();
  const { studio } = state;
  const s = studio.draft.spec, shown = useDeferredValue(s);
  const [tab, setTab] = useState('garment');
  const [view, setView] = useState<'front' | 'back'>('front');
  const [worn, setWorn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [waiting, setWaiting] = useState<Spec | null>(null);
  const toast = useToast();
  const piece = openPiece(studio), mine = usedColours(studio), dirty = unsaved(state);
  const label = `${piece?.name ?? KIND_NAMES[s.kind]}, ${view}`;
  const idea = (spec: Spec) => { if (dirty) setWaiting(spec); else bench(spec, null); };
  const saved = (name: string) => { toast.show(`${name} is in your line`, { variant: 'success' }); if (waiting) { bench(waiting, null); setWaiting(null); } };
  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-3 sm:px-6 lg:pt-5">
      <PageHeader title="Studio" />
      <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-[minmax(0,1fr)_minmax(0,1.150fr)] min-[560px]:gap-5 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="top-[49px] z-10 min-w-0 self-start bg-paper pt-2 min-[560px]:sticky min-[560px]:pt-3 sm:top-[61px] lg:pt-0 max-[559px]:[@media(min-height:600px)]:sticky">
          <div className="relative overflow-hidden rounded-2xl bg-stage">
            {worn ? <Figure person={{ ...MANNEQUIN, form: s.form }} outfit={{ [slotOf(s.kind)]: shown }} tucked={false} view={view} label={label} className="block h-[min(38dvh,24rem)] w-full py-2 min-[560px]:h-[calc(100dvh-12rem)] min-[560px]:min-h-56 lg:h-[calc(100dvh-13rem)]" />
              : <Flat spec={shown} view={view} label={label} className="block h-[min(38dvh,24rem)] w-full p-2 min-[560px]:h-[calc(100dvh-12rem)] min-[560px]:min-h-56 lg:h-[calc(100dvh-13rem)] lg:p-6" />}
            <div className="absolute top-1.5 right-1.5 flex flex-col gap-1.5">
              <IconButton icon={ICONS.turn} label={view === 'front' ? 'Show the back' : 'Show the front'} onClick={() => setView(view === 'front' ? 'back' : 'front')} className="bg-paper hover:bg-panel" />
              <IconButton icon={ICONS.person} label={worn ? 'Lay it flat' : 'Show it on a figure'} aria-pressed={worn} onClick={() => setWorn(!worn)} className={worn ? 'bg-accent text-paper hover:bg-accent-hover' : 'bg-paper'} />
              <IconButton icon={ICONS.dice} label="Surprise me" onClick={() => edit(surprise(s))} className="bg-paper" />
            </div>
          </div>
          <div className="flex min-h-12 items-center justify-between gap-2 py-1.5">
            <p className="m-0 min-w-0 text-base leading-tight"><strong className="block truncate">{piece?.name ?? `New ${KIND_NAMES[s.kind].toLowerCase()}`}</strong><span className="text-sm text-muted">{piece ? (dirty ? 'Changed since you saved it' : 'Saved in your line') : 'Not in your line yet'}</span></p>
            <Button tone="main" icon={ICONS.save} disabled={piece !== undefined && !dirty} onClick={() => setSaving(true)} className="shrink-0">Save</Button>
          </div>
        </div>
        <div className="min-w-0 min-[560px]:pt-3 lg:pt-0">
          <Tabs tabs={TABS} active={tab} onChange={setTab} />
          <div className="pt-4">
            {tab === 'garment' ? <GarmentTab s={s} onIdea={idea} /> : tab === 'cut' ? <CutTab s={s} /> : tab === 'colour' ? <ColourTab s={s} mine={mine} /> : tab === 'pattern' ? <PatternTab s={s} mine={mine} /> : <ArtTab s={s} mine={mine} onSide={setView} />}
          </div>
          {piece ? <div className="mt-5 flex flex-wrap gap-2 border-0 border-t border-solid border-line pt-4"><Button icon={ICONS.plus} onClick={() => idea(START[s.kind])}>Start a new piece</Button><Button onClick={() => go('/line')}>See my line</Button></div> : null}
        </div>
      </div>
      <SaveDialog open={saving} onClose={() => { setSaving(false); }} onSaved={saved} />
      <Modal open={waiting !== null && !saving} onClose={() => setWaiting(null)} title="Save this design first?">
        <p className="m-0 mb-4 text-base">The design you are working on has changes that are not in your line.</p>
        <div className="flex flex-wrap gap-2"><Button tone="main" onClick={() => setSaving(true)}>Save it</Button><Button tone="danger" onClick={() => { if (waiting) bench(waiting, null); setWaiting(null); }}>Let it go</Button></div>
      </Modal>
    </div>
  );
}
