import { EmptyState, PageHeader, useToast } from '@freeappstore/sdk/ui';
import { useMemo, useState } from 'react';
import { FIRST_LOOK, type Look, newId, SKINS, type Slot, slotOf } from '../lib/model';
import { orderOf } from '../lib/outfit';
import { removeLook, saveLook, useStudio } from '../lib/store';
import { useExport } from '../lib/useExport';
import { Button, Choice, Field, Icon, ICONS, Page, Switch } from '../ui';
import { Shot } from '../view/Shot';
import { Viewport } from '../view/Viewport';

/** Shop window grey and charcoal first, then the skin tones. */
const MANNEQUINS = ['#d7d4d0', '#38383c', ...SKINS];

const SLOTS: [Slot, string][] = [['outer', 'Jackets and coats'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['dress', 'Dresses']];
const wear = (look: Look, slot: Slot, id: string | null): Look => ({ ...look, [slot]: look[slot] === id ? null : id, ...(slot === 'dress' && id && look.dress !== id ? { top: null, bottom: null } : {}), ...((slot === 'top' || slot === 'bottom') && id ? { dress: null } : {}) });

function LookShot({ look }: { look: Look }) {
  const { studio } = useStudio(), o = orderOf(look, studio.pieces);
  return <Shot specs={o.layers} form={o.form} whole tucked={o.tucked} skin={o.skin} label={look.name} className="block h-64 w-full" />;
}

/** The look being put together stays here while other screens are open. */
let kept: Look | null = null;

export function Looks({ go }: { go: (href: string) => void }) {
  const { studio } = useStudio();
  const [look, setLookState] = useState<Look>(() => (kept ??= { ...FIRST_LOOK(), skin: MANNEQUINS[0]! }));
  const [tab, setTab] = useState<'clothes' | 'model'>('clothes');
  const [gone, setGone] = useState<(() => void) | null>(null);
  const toast = useToast();
  const { busy, run } = useExport();
  const setLook = (next: Look) => { kept = next; setLookState(next); };
  const set = (patch: Partial<Look>) => setLook({ ...look, ...patch });
  const has = (['top', 'bottom', 'dress', 'outer'] as const).some((k) => studio.pieces.some((p) => p.id === look[k]));
  const order = useMemo(() => orderOf(look, studio.pieces), [look, studio.pieces]);
  const stored = studio.looks.some((l) => l.id === look.id);

  if (studio.pieces.length === 0 && studio.looks.length === 0) return (
    <Page><PageHeader title="Looks" /><EmptyState icon={<Icon d={ICONS.looks} className="size-12 text-muted" />} title="Nothing to wear yet" message="Save a few pieces to your line, then dress a mannequin in them here." action={<Button tone="main" onClick={() => go('/')}>Design a piece</Button>} /></Page>
  );
  const save = () => { const name = look.name.trim() || `Look ${studio.looks.length + (stored ? 0 : 1)}`; saveLook({ ...look, name }); setLook({ ...look, name }); toast.show(`${name} saved`, { variant: 'success' }); };
  return (
    <Page>
      <PageHeader title="Looks" />
      <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="min-w-0 self-start min-[560px]:sticky min-[560px]:top-[73px]">
          <Viewport order={order} label={look.name || 'New look'} className="h-[min(60dvh,34rem)] min-h-72 w-full rounded-lg min-[560px]:h-[calc(100dvh-11rem)]" />
          <div className="mt-3 flex flex-wrap gap-2"><Button tone="main" icon={ICONS.save} disabled={!has} onClick={save}>{stored ? 'Save changes' : 'Save look'}</Button><Button icon={ICONS.share} disabled={!has || busy} onClick={() => void run((x) => x.lookPicture(look, studio))}>{busy ? 'Making it…' : 'Picture'}</Button>{stored ? <Button icon={ICONS.plus} onClick={() => setLook({ ...look, id: newId(), name: '', top: null, bottom: null, dress: null, outer: null, made: Date.now() })}>New look</Button> : null}</div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Choice label="Change" value={tab} options={[['clothes', 'Clothes'], ['model', 'Mannequin']]} onPick={setTab} />
          {tab === 'clothes' ? (
            <>
              {SLOTS.map(([slot, name]) => {
                const list = studio.pieces.filter((p) => slotOf(p.spec.kind) === slot);
                if (!list.length) return null;
                return (
                  <section key={slot} aria-label={name}>
                    <h2 className="m-0 mb-1.5 text-base font-bold">{name}</h2>
                    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(5.500rem,40%),1fr))] gap-2 p-0">
                      {list.map((p) => <li key={p.id}><button type="button" aria-pressed={look[slot] === p.id} onClick={() => setLook(wear(look, slot, p.id))} className={`flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-lg border bg-paper p-0 text-ink ${look[slot] === p.id ? 'border-ink' : 'border-line hover:border-line-strong'}`}><span className="block w-full bg-stage p-1.5"><Shot specs={[p.spec]} className="block h-24 w-full" /></span><span className={`flex w-full flex-1 items-center justify-center px-1 py-1.5 text-center text-sm leading-tight font-semibold ${look[slot] === p.id ? 'bg-ink text-paper' : ''}`}>{p.name}</span></button></li>)}
                    </ul>
                  </section>
                );
              })}
              {look.top && look.bottom ? <Switch label="Tuck the top in" on={look.tucked} onChange={(tucked) => set({ tucked })} /> : null}
              <Field label="Look name" value={look.name} max={40} placeholder={`Look ${studio.looks.length + 1}`} onChange={(name) => set({ name })} />
            </>
          ) : (
            <>
              <Choice label="Cut and body" value={look.form} options={[['women', "Women's"], ['men', "Men's"]]} onPick={(form) => set({ form })} />
              <fieldset className="m-0 border-0 p-0"><legend className="mb-1.5 p-0 text-sm font-semibold text-muted">Mannequin colour</legend><div className="grid grid-cols-4 gap-1.5">{MANNEQUINS.map((c, i) => <button key={c} type="button" aria-label={`Colour ${i + 1} of ${MANNEQUINS.length}`} aria-pressed={look.skin === c} onClick={() => set({ skin: c })} className={`min-h-11 cursor-pointer rounded-lg p-0 ${look.skin === c ? 'border-4 border-ink' : 'border border-line-strong'}`} style={{ background: c }} />)}</div></fieldset>
            </>
          )}
        </div>
      </div>
      {gone ? <div role="status" className="mt-5 flex items-center justify-between gap-3 rounded-lg bg-panel px-4 py-2 text-base">Look deleted.<Button onClick={() => { gone(); setGone(null); }}>Put it back</Button></div> : null}
      {studio.looks.length ? (
        <section aria-label="Saved looks" className="mt-7">
          <h2 className="m-0 mb-3 text-xl font-bold">Saved looks</h2>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(8.500rem,100%),1fr))] gap-3 p-0">
            {studio.looks.map((l) => <li key={l.id} className="overflow-hidden rounded-lg border border-line"><button type="button" aria-label={`Open ${l.name}`} onClick={() => { setLook(l); window.scrollTo({ top: 0 }); }} className="block w-full cursor-pointer border-0 bg-stage p-1.5"><LookShot look={l} /></button><div className="flex items-center justify-between gap-1 pl-3"><span className="min-w-0 truncate text-base font-bold">{l.name}</span><button type="button" aria-label={`Delete ${l.name}`} onClick={() => { const back = removeLook(l.id); setGone(() => back); }} className="flex size-11 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent text-muted hover:text-danger"><Icon d={ICONS.trash} className="size-5" /></button></div></li>)}
          </ul>
        </section>
      ) : null}
    </Page>
  );
}
