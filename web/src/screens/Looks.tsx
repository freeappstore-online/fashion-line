import { EmptyState, PageHeader, useToast } from '@freeappstore/sdk/ui';
import { useState } from 'react';
import { Figure } from '../art/Figure';
import { Flat } from '../art/Garment';
import { outfitOf } from '../art/Sheets';
import { FIRST_LOOK, HAIRS, type Look, newId, SHOES, SKINS, type Slot, slotOf, type Piece } from '../lib/model';
import { removeLook, saveLook, useStudio } from '../lib/store';
import { Button, Choice, Colours, Field, Icon, ICONS, Page, Switch } from '../ui';
import { useExport } from './Line';

const SLOTS: [Slot, string][] = [['outer', 'Jackets and coats'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['dress', 'Dresses']];
const wear = (look: Look, slot: Slot, id: string | null): Look => ({ ...look, [slot]: look[slot] === id ? null : id, ...(slot === 'dress' && id && look.dress !== id ? { top: null, bottom: null } : {}), ...((slot === 'top' || slot === 'bottom') && id ? { dress: null } : {}) });
const specs = (look: Look, pieces: Piece[]) => { const o = outfitOf(look, pieces); return { top: o.top?.spec, bottom: o.bottom?.spec, dress: o.dress?.spec, outer: o.outer?.spec }; };

/** The look being put together stays here while other screens are open. */
let kept: Look | null = null;

export function Looks({ go }: { go: (href: string) => void }) {
  const { studio } = useStudio();
  const [look, setLookState] = useState<Look>(() => (kept ??= FIRST_LOOK()));
  const [view, setView] = useState<'front' | 'back'>('front');
  const [tab, setTab] = useState<'clothes' | 'model'>('clothes');
  const [gone, setGone] = useState<(() => void) | null>(null);
  const toast = useToast();
  const { busy, run } = useExport();
  const setLook = (next: Look) => { kept = next; setLookState(next); };
  const set = (patch: Partial<Look>) => setLook({ ...look, ...patch });
  const has = (['top', 'bottom', 'dress', 'outer'] as const).some((k) => studio.pieces.some((p) => p.id === look[k]));
  const stored = studio.looks.some((l) => l.id === look.id);

  if (studio.pieces.length === 0 && studio.looks.length === 0) return (
    <Page><PageHeader title="Looks" /><EmptyState icon={<Icon d={ICONS.looks} className="size-12 text-accent" />} title="Nothing to wear yet" message="Save a few pieces to your line, then dress a figure in them here." action={<Button tone="main" onClick={() => go('/')}>Design a piece</Button>} /></Page>
  );
  const save = () => { const name = look.name.trim() || `Look ${studio.looks.length + (stored ? 0 : 1)}`; saveLook({ ...look, name }); setLook({ ...look, name }); toast.show(`${name} saved`, { variant: 'success' }); };
  return (
    <Page>
      <PageHeader title="Looks" />
      <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="min-w-0 self-start min-[560px]:sticky min-[560px]:top-[73px]">
          <div className="relative overflow-hidden rounded-2xl bg-stage">
            <Figure person={look} outfit={specs(look, studio.pieces)} tucked={look.tucked} view={view} label={`${look.name || 'New look'}, ${view}`} className="block h-[min(52dvh,30rem)] min-h-64 w-full py-2 min-[560px]:h-[calc(100dvh-13rem)]" />
            <Button className="absolute top-2 right-2" icon={ICONS.turn} onClick={() => setView(view === 'front' ? 'back' : 'front')}>{view === 'front' ? 'Back' : 'Front'}</Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2"><Button tone="main" icon={ICONS.save} disabled={!has} onClick={save}>{stored ? 'Save changes' : 'Save look'}</Button><Button icon={ICONS.share} disabled={!has || busy} onClick={() => void run((x) => x.lookPicture(look, studio))}>{busy ? 'Making it…' : 'Picture'}</Button>{stored ? <Button icon={ICONS.plus} onClick={() => setLook({ ...look, id: newId(), name: '', top: null, bottom: null, dress: null, outer: null, made: Date.now() })}>New look</Button> : null}</div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Choice label="Change" value={tab} options={[['clothes', 'Clothes'], ['model', 'Figure']]} onPick={setTab} />
          {tab === 'clothes' ? (
            <>
              {SLOTS.map(([slot, name]) => {
                const list = studio.pieces.filter((p) => slotOf(p.spec.kind) === slot);
                if (!list.length) return null;
                return (
                  <section key={slot} aria-label={name}>
                    <h2 className="m-0 mb-1.5 text-base font-bold">{name}</h2>
                    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(5.500rem,40%),1fr))] gap-2 p-0">
                      {list.map((p) => <li key={p.id}><button type="button" aria-pressed={look[slot] === p.id} onClick={() => setLook(wear(look, slot, p.id))} className={`flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl border-2 bg-paper p-0 text-ink ${look[slot] === p.id ? 'border-accent' : 'border-line hover:border-line-strong'}`}><span className="block w-full bg-stage p-1.5"><Flat spec={p.spec} className="block h-20 w-full" /></span><span className={`flex w-full flex-1 items-center justify-center px-1 py-1.5 text-center text-sm leading-tight font-semibold ${look[slot] === p.id ? 'bg-accent-soft' : ''}`}>{p.name}</span></button></li>)}
                    </ul>
                  </section>
                );
              })}
              {look.top && look.bottom ? <Switch label="Tuck the top in" on={look.tucked} onChange={(tucked) => set({ tucked })} /> : null}
              <Field label="Look name" value={look.name} max={40} placeholder={`Look ${studio.looks.length + 1}`} onChange={(name) => set({ name })} />
            </>
          ) : (
            <>
              <Choice label="Figure" value={look.form} options={[['women', "Women's"], ['men', "Men's"]]} onPick={(form) => set({ form })} />
              <fieldset className="m-0 border-0 p-0"><legend className="mb-1.5 p-0 text-sm font-bold text-muted">Skin</legend><div className="grid grid-cols-6 gap-1.5">{SKINS.map((c, i) => <button key={c} type="button" aria-label={`Skin tone ${i + 1} of ${SKINS.length}`} aria-pressed={look.skin === c} onClick={() => set({ skin: c })} className={`min-h-11 cursor-pointer rounded-lg p-0 ${look.skin === c ? 'border-4 border-accent' : 'border border-line-strong'}`} style={{ background: c }} />)}</div></fieldset>
              <Choice label="Hair" value={look.hair} options={HAIRS.map((h) => [h, { short: 'Short', bob: 'Bob', long: 'Long', bun: 'Bun', curls: 'Curls', scarf: 'Headscarf' }[h]] as const)} onPick={(hair) => set({ hair })} />
              <Colours label={look.hair === 'scarf' ? 'Scarf colour' : 'Hair colour'} value={look.hairColour} onPick={(hairColour) => set({ hairColour })} />
              <Choice label="Shoes" value={look.shoes} options={SHOES.map((h) => [h, h.charAt(0).toUpperCase() + h.slice(1)] as const)} onPick={(shoes) => set({ shoes })} />
              <Colours label="Shoe colour" value={look.shoeColour} onPick={(shoeColour) => set({ shoeColour })} />
            </>
          )}
        </div>
      </div>
      {gone ? <div role="status" className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-panel px-4 py-2 text-base">Look deleted.<Button onClick={() => { gone(); setGone(null); }}>Put it back</Button></div> : null}
      {studio.looks.length ? (
        <section aria-label="Saved looks" className="mt-7">
          <h2 className="m-0 mb-3 text-xl font-bold">Saved looks</h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(8.500rem,100%),1fr))] gap-3 p-0">
            {studio.looks.map((l) => <li key={l.id} className="overflow-hidden rounded-2xl border-2 border-line"><button type="button" aria-label={`Open ${l.name}`} onClick={() => { setLook(l); window.scrollTo({ top: 0 }); }} className="block w-full cursor-pointer border-0 bg-stage p-1.5"><Figure person={l} outfit={specs(l, studio.pieces)} tucked={l.tucked} label={l.name} className="block h-48 w-full" /></button><div className="flex items-center justify-between gap-1 pl-3"><span className="min-w-0 truncate text-base font-bold">{l.name}</span><button type="button" aria-label={`Delete ${l.name}`} onClick={() => { const back = removeLook(l.id); setGone(() => back); }} className="flex size-11 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent text-muted hover:text-danger"><Icon d={ICONS.trash} className="size-5" /></button></div></li>)}
          </ul>
        </section>
      ) : null}
    </Page>
  );
}
