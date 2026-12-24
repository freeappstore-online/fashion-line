/** The tool panels beside the garment. */
import { useToast } from '@freeappstore/sdk/ui';
import { type ReactNode, useRef, useState } from 'react';
import { FACE } from '../art/Garment';
import { Motif } from '../art/Motifs';
import { tile } from '../art/Cloth';
import { artSwatch, printSwatch } from '../art/swatch';
import { cutOf } from '../engine/cut';
import type { Garment } from '../engine/garment';
import { artWidth } from '../engine/surface';
import { family, FABRICS, KIND_NAMES, type Kind, KINDS, MOTIFS, PATTERNS, type Spec, START } from '../lib/model';
import { shrink } from '../lib/photo';
import { edit } from '../lib/store';
import { DESIGNS, FABRIC_NAMES, STYLES } from '../lib/styles';
import { FRONT_NAMES, NECK_NAMES, PATTERN_NAMES, POCKET_NAMES, WAIST_NAMES } from '../lib/words';
import { goTo } from '../lib/go';
import { SCANS } from '../scans';
import { Amount, Button, Choice, Colours, Field, ICONS, show, Slide, Switch } from '../ui';
import { FabricThumb, StyleThumb } from '../view/Thumb';

type Unit = 'cm' | 'in';
const pairs = <T extends string>(names: Record<T, string>, only?: readonly T[]) => (Object.entries(names) as [T, string][]).filter(([k]) => !only || only.includes(k));
const two = 'grid gap-x-5 gap-y-1 min-[420px]:grid-cols-2 lg:grid-cols-1';
const Title = ({ children }: { children: string }) => <h2 className="m-0 mb-2 text-base font-bold">{children}</h2>;

export function Tile({ on, label, note, children, onClick }: { on?: boolean; label: string; note?: string; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg border bg-paper p-0 text-left text-ink ${on ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-line-strong'}`}>
      <span className="block w-full bg-stage">{children}</span>
      <span className="flex min-h-11 w-full flex-1 flex-col justify-center px-2 py-1.5 text-sm leading-tight font-semibold"><span>{label}</span>{note ? <span className="font-normal text-muted">{note}</span> : null}</span>
    </button>
  );
}
const tiles = 'grid grid-cols-[repeat(auto-fill,minmax(min(6.500rem,45%),1fr))] gap-2';

export function StylesTab({ s, onPick }: { s: Spec; onPick: (spec: Spec, name: string) => void }) {
  const [kind, setKind] = useState<Kind | 'designs'>(s.kind);
  const list = kind === 'designs' ? DESIGNS : STYLES[kind];
  return (
    <div className="flex flex-col gap-4">
      <Choice label="Pattern block" value={s.form} options={[['women', "Women's"], ['men', "Men's"]]} onPick={(form) => edit({ form })} />
      <div>
        <label htmlFor="style-kind" className="mb-1.5 block text-sm font-semibold text-muted">Garment</label>
        <select id="style-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="block min-h-11 w-full cursor-pointer rounded-lg border border-line bg-paper px-3 text-ink">
          {KINDS.map((k) => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}
          <option value="designs">Finished designs</option>
        </select>
      </div>
      <div className={tiles}>{list.map((x) => <Tile key={x.id} label={x.name} onClick={() => onPick({ ...x.spec, form: s.form }, x.name)}><StyleThumb spec={x.spec} form={s.form} /></Tile>)}</div>
      <p className="m-0 text-sm text-muted">Every style is drafted from a real sewing pattern block, so whatever you change can be printed as pattern pieces.</p>
    </div>
  );
}

export function CutTab({ s }: { s: Spec }) {
  const fam = family(s.kind), upper = fam === 'top' || fam === 'dress', full = fam === 'dress' || fam === 'skirt', long = s.sleeve > 0.6;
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
      {upper ? <Choice label="Front" value={s.front} options={pairs(FRONT_NAMES)} onPick={(front) => edit({ front })} /> : null}
      {upper && s.sleeve > 0.02 ? <Choice label="Sleeve shape" value={s.sleeveStyle} options={[['set', 'Straight'], ['puff', 'Puff'], ['bell', 'Bell']]} onPick={(sleeveStyle) => edit({ sleeveStyle })} /> : null}
      {upper && s.sleeve > 0.02 ? <Choice label="Cuffs" value={s.cuff} options={[['plain', 'Plain'], ['rib', 'Ribbed'], ['button', long ? 'Buttoned' : 'Turned up']]} onPick={(cuff) => edit({ cuff })} /> : null}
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
    </div>
  );
}

export function FabricTab({ s, unit }: { s: Spec; unit: Unit }) {
  const toast = useToast(), file = useRef<HTMLInputElement>(null), lib = SCANS[s.fabric];
  const load = async (f?: File) => { if (!f) return; try { edit({ fabric: 'own', clothPicture: await shrink(f, true), clothWide: s.clothWide ?? 20, pattern: 'none' }); } catch (e) { toast.show((e as Error).message, { variant: 'error' }); } };
  return (
    <div className="flex flex-col gap-4">
      <div className={tiles}>
        {FABRICS.filter((f) => f !== 'own').map((f) => <Tile key={f} on={s.fabric === f} label={FABRIC_NAMES[f][0]} note={SCANS[f] ? 'Real scan' : undefined} onClick={() => edit({ fabric: f })}><FabricThumb fabric={f} /></Tile>)}
      </div>
      <p className="m-0 text-sm"><strong>{FABRIC_NAMES[s.fabric][0]}.</strong> {FABRIC_NAMES[s.fabric][1]}. {lib ? `Scanned from real cloth by ${lib.by}. ` : ''}{s.fabric === 'tweed' ? 'Main colours and prints do not show on it.' : 'It takes any colour.'} <a href="/credits" className="text-ink underline" onClick={(e) => { e.preventDefault(); goTo('/credits'); }}>Where fabrics come from</a></p>
      <section className="rounded-lg border border-line p-3">
        <Title>Use your own fabric</Title>
        <p className="m-0 mb-3 text-sm text-muted">Photograph a flat piece of cloth from straight above. It is repeated at true size and stays on this device.</p>
        <input ref={file} type="file" accept="image/*" aria-label="Choose a photo of cloth" className="sr-only" tabIndex={-1} onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
        <div className="flex flex-wrap items-center gap-2">
          {s.clothPicture ? <img src={s.clothPicture} alt="Your cloth" className="size-16 rounded-md border border-line object-cover" /> : null}
          {s.clothPicture && s.fabric !== 'own' ? <Button onClick={() => edit({ fabric: 'own' })}>Use it</Button> : null}
          <Button icon={ICONS.plus} onClick={() => file.current?.click()}>{s.clothPicture ? 'Another photo' : 'Add a photo'}</Button>
        </div>
        {s.fabric === 'own' && s.clothPicture ? <div className="mt-2"><Amount label="Width of cloth in the photo" value={s.clothWide ?? 20} low={2} high={200} step={1} unit={unit} onChange={(clothWide) => edit({ clothWide }, 'clothWide')} note={unit} /></div> : null}
      </section>
    </div>
  );
}

type Part = 'body' | 'sleeves' | 'trim' | 'detail';
export function ColourTab({ s, mine }: { s: Spec; mine: string[] }) {
  const [part, setPart] = useState<Part>('body');
  const fam = family(s.kind), sleeved = (fam === 'top' || fam === 'dress') && s.sleeve > 0.02;
  const now: Part = part === 'sleeves' && !sleeved ? 'body' : part;
  const names: Record<Part, string> = { body: 'Main', sleeves: 'Sleeves', trim: fam === 'legs' || fam === 'skirt' ? 'Waistband' : 'Collar and cuffs', detail: 'Buttons and zip' };
  const parts = (['body', 'sleeves', 'trim', 'detail'] as const).filter((p) => p !== 'sleeves' || sleeved);
  return (
    <div className="flex flex-col gap-4">
      <Choice label="Which part" value={now} options={parts.map((p) => [p, names[p]] as const)} onPick={setPart} />
      <Colours label={names[now]} value={s[now]} mine={mine} onPick={(c) => {
        // Parts that match the main colour keep matching it, until they are given their own.
        if (now === 'body') edit({ body: c, ...(s.sleeves === s.body ? { sleeves: c } : {}), ...(s.trim === s.body ? { trim: c } : {}) }, 'colour-body');
        else edit({ [now]: c }, `colour-${now}`);
      }} />
      {s.trim !== s.body || s.sleeves !== s.body ? <div><Button onClick={() => edit({ sleeves: s.body, trim: s.body })}>Use the main colour all over</Button></div> : null}
    </div>
  );
}

const TWO_COLOURS: Spec['pattern'][] = ['tartan', 'diamonds', 'waves', 'flowers', 'leaves', 'leopard', 'camo', 'terrazzo'];
function PrintTile({ s, p }: { s: Spec; p: Spec['pattern'] }) {
  const t = tile(p, s.patternColour, s.patternColour2), id = `print-${p}`;
  if (!t) return <span className="block h-16 w-full" style={{ background: s.body }} />;
  const k = Math.max(1, Math.ceil(56 / t.w));
  return <svg viewBox={`0 0 ${t.w * k} ${t.w * k * 0.72}`} preserveAspectRatio="xMidYMid slice" className="block h-16 w-full" aria-hidden="true"><defs><pattern id={id} width={t.w} height={t.h} patternUnits="userSpaceOnUse">{t.art}</pattern></defs><rect width="100%" height="100%" fill={s.body} /><rect width="100%" height="100%" fill={`url(#${id})`} /></svg>;
}
export function PrintTab({ s, mine, unit }: { s: Spec; mine: string[]; unit: Unit }) {
  const [which, setWhich] = useState<'patternColour' | 'patternColour2'>('patternColour');
  const second = TWO_COLOURS.includes(s.pattern), now = second ? which : 'patternColour';
  const sleeved = (family(s.kind) === 'top' || family(s.kind) === 'dress') && s.sleeve > 0.02, repeat = printSwatch(s)?.wide;
  return (
    <div className="flex flex-col gap-4">
      <div className={tiles}>{PATTERNS.map((p) => <Tile key={p} on={s.pattern === p} label={PATTERN_NAMES[p]} onClick={() => edit({ pattern: p })}><PrintTile s={s} p={p} /></Tile>)}</div>
      {s.fabric === 'tweed' && s.pattern !== 'none' ? <p role="status" className="m-0 rounded-lg bg-warning-soft p-3 text-sm">Wool tweed keeps its own colours, so this print does not show. Pick another fabric to see it.</p> : null}
      {s.pattern !== 'none' ? (
        <>
          <div className={two}>
            <Slide label="Size" value={s.patternScale} low="small" high="large" onChange={(patternScale) => edit({ patternScale }, 'patternScale')} />
            <Slide label="Turn" value={s.patternAngle} low="level" high="turned" onChange={(patternAngle) => edit({ patternAngle }, 'patternAngle')} />
          </div>
          {repeat ? <p className="m-0 text-sm text-muted">Repeats every {show(repeat, unit)} {unit} on the cloth.</p> : null}
          <div className="flex flex-wrap gap-1.5">{([[0, 'Level'], [0.25, 'Diagonal'], [0.5, 'Upright']] as const).map(([a, name]) => <Button key={name} aria-pressed={s.patternAngle === a} onClick={() => edit({ patternAngle: a })}>{name}</Button>)}</div>
          {sleeved ? <Choice label="Where" value={s.patternOn} options={[['all', 'All over'], ['body', 'Body only'], ['sleeves', 'Sleeves only']]} onPick={(patternOn) => edit({ patternOn })} /> : null}
          {second ? <Choice label="Print colour" value={now} options={[['patternColour', 'First'], ['patternColour2', 'Second']]} onPick={setWhich} /> : null}
          <Colours label={now === 'patternColour' ? 'Print colour' : 'Second print colour'} value={s[now]} mine={mine} onPick={(c) => edit({ [now]: c }, now)} />
        </>
      ) : null}
    </div>
  );
}

export function ArtTab({ s, mine, onSide, unit }: { s: Spec; mine: string[]; onSide: (v: 'front' | 'back') => void; unit: Unit }) {
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const load = async (f?: File) => {
    if (!f) return;
    try { edit({ art: 'picture', artPicture: await shrink(f) }); } catch (e) { toast.show((e as Error).message, { variant: 'error' }); }
  };
  const wide = s.art !== 'none' ? artSwatch(s, artWidth({ spec: s, cut: cutOf(s) } as Garment))?.wide : undefined;
  return (
    <div className="flex flex-col gap-4">
      <Choice label="Put on it" value={s.art} options={[['none', 'Nothing'], ['text', 'Words'], ['motif', 'Drawing'], ['picture', 'My picture']]} onPick={(art) => { edit({ art }); if (art !== 'none') onSide(s.artSide); }} />
      {s.art === 'text' ? (
        <>
          <Field label="Words" value={s.artText} max={40} onChange={(artText) => edit({ artText }, 'artText')} />
          <fieldset className="m-0 border-0 p-0"><legend className="mb-1.5 p-0 text-sm font-semibold text-muted">Lettering</legend><div className="flex flex-wrap gap-1.5">{(['sans', 'serif', 'mono', 'script', 'wide'] as const).map((f) => <button key={f} type="button" aria-pressed={s.artFont === f} onClick={() => edit({ artFont: f })} className={`min-h-11 cursor-pointer rounded-lg border px-4 text-lg ${s.artFont === f ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-ink'}`} style={FACE[f]}>{{ sans: 'Clean', serif: 'Classic', mono: 'Typed', script: 'Italic', wide: 'Wide' }[f]}</button>)}</div></fieldset>
        </>
      ) : null}
      {s.art === 'motif' ? <div className={tiles}>{MOTIFS.map((m) => <Tile key={m} on={s.artMotif === m} label={m.charAt(0).toUpperCase() + m.slice(1)} onClick={() => edit({ artMotif: m })}><svg viewBox="-60 -60 120 120" className="block h-14 w-full" aria-hidden="true"><Motif name={m} colour="#1b1a20" gap="#e8e9eb" /></svg></Tile>)}</div> : null}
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
          {wide ? <p className="m-0 text-sm text-muted">Printed about {show(wide, unit)} {unit} wide on the sample size.</p> : null}
          {s.art !== 'picture' ? <Colours label="Artwork colour" value={s.artColour} mine={mine} onPick={(artColour) => edit({ artColour }, 'artColour')} /> : null}
        </>
      ) : null}
    </div>
  );
}
export const resetCut = (s: Spec): Partial<Spec> => { const { kind, form: _f, fabric: _c, body: _b, sleeves: _s, trim: _t, detail: _d, pattern: _p, patternColour: _1, patternColour2: _2, patternScale: _3, patternAngle: _4, patternOn: _5, art: _6, artText: _7, artFont: _8, artMotif: _9, artPicture: _10, artColour: _11, artX: _12, artY: _13, artSize: _14, artAngle: _15, artSide: _16, ...cut } = START[s.kind]; return { kind, ...cut, cm: undefined }; };
