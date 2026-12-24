/** The sewing pattern of the design: real pieces at true size, for a standard size or for one body. */
import { goTo } from '../lib/go';
import { Modal, useToast } from '@freeappstore/sdk/ui';
import { useEffect, useState } from 'react';
import { sew } from '../lib/engine';
import { KIND_NAMES, type Spec } from '../lib/model';
import { fittingOf, openPiece, setFitting, useStudio } from '../lib/store';
import { slug } from '../lib/text';
import { MEASURE_NAMES } from '../lib/words';
import { BODY_KEYS, BODY_LIMITS, BODY_NAMES, type BodyKey, SIZE_NAMES } from '../pattern/sizes';
import type { Sewing } from '../pattern/sewing';
import { Amount, Button, Choice, ICONS, show } from '../ui';

const tools = () => import('../pattern/draw');
const nameSize = (size: string) => (size === 'own' ? 'my measurements' : `size ${size}`);
interface Drafted { key: string; sewn: Sewing; svg: string; url: string }

export function usePattern(s: Spec) {
  const { studio } = useStudio(), fit = fittingOf(studio);
  const { body: _b, sleeves: _s, trim: _t, detail: _d, art: _a, artPicture: _p, clothPicture: _c, ...shape } = s;
  const key = JSON.stringify([shape, fit.size, fit.size === 'own' ? fit.own : 0, fit.seam]);
  const heading = `${openPiece(studio)?.name ?? KIND_NAMES[s.kind]}, ${nameSize(fit.size)}`;
  const [got, setGot] = useState<Drafted | null>(null), [failed, setFailed] = useState('');
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => {
      Promise.all([sew({ spec: s, size: fit.size, own: fit.own, seam: fit.seam }), tools()]).then(([sewn, d]) => {
        if (!on || !sewn.pattern) return;
        const svg = d.patternSvg(sewn.pattern, heading);
        setGot({ key, sewn, svg, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
      }).catch(() => { if (on) setFailed(key); });
    }, 200);
    return () => { on = false; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { got, fresh: got?.key === key, failed: failed === key, heading };
}

/** The drawing of the pieces, for the middle of the screen. */
export function PatternStage({ p, className = '' }: { p: ReturnType<typeof usePattern>; className?: string }) {
  const [zoom, setZoom] = useState(1), q = p.got?.sewn.pattern;
  const tool = 'min-h-11 min-w-11 cursor-pointer border-0 bg-transparent px-3 text-sm font-semibold text-ink disabled:opacity-35';
  return (
    <div className={`relative overflow-hidden bg-stage ${className}`}>
      <div className="absolute inset-0 overflow-auto" tabIndex={0} role="group" aria-label="Pattern pieces, scrolls when zoomed in">
        {q && p.got ? <img src={p.got.url} alt={`Pattern pieces for ${p.heading}: ${q.pieces.map((x) => x.name).join(', ')}`} className={`mx-auto block bg-paper ${p.fresh ? '' : 'opacity-50'} ${zoom === 1 ? 'size-full object-contain' : 'max-w-none'}`} style={zoom === 1 ? undefined : { width: `${zoom * 100}%` }} /> : null}
      </div>
      {p.failed ? <p role="alert" className="absolute inset-x-6 top-1/3 m-0 text-center text-base">This cut could not be drafted. Change a measurement and it tries again.</p> : <p role="status" className={`pointer-events-none absolute top-2 left-2 m-0 rounded-md bg-paper px-2.5 py-1 text-sm font-semibold ${p.fresh ? 'opacity-0' : ''}`}>{p.fresh ? '' : 'Drafting the pattern…'}</p>}
      <div role="group" aria-label="Zoom the pattern" className="absolute right-2 bottom-2 flex overflow-hidden rounded-lg border border-line bg-paper"><button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom / 1.6))} className={tool}>−</button><button type="button" aria-label="Zoom in" disabled={zoom > 6} onClick={() => setZoom(zoom * 1.6)} className={tool}>+</button></div>
    </div>
  );
}

/** Sizes, files and honest notes about the pattern. */
export function PatternPanel({ p, run, busy }: { p: ReturnType<typeof usePattern>; busy: boolean; run: (make: () => Promise<{ blob: Blob; name: string }>) => Promise<void> }) {
  const { studio } = useStudio(), fit = fittingOf(studio), [asking, setAsking] = useState(false), q = p.fresh ? p.got?.sewn.pattern : null;
  const file = slug(`${p.heading} pattern`);
  const pdf = () => run(async () => {
    const d = await tools();
    const body = p.got!.sewn.body, extra = [`Drafted for ${nameSize(fit.size)}: ${BODY_KEYS.slice(0, 4).map((k) => `${BODY_NAMES[k].toLowerCase()} ${show(body[k], fit.unit)} ${fit.unit}`).join(', ')}.`, ...q!.notes, 'Sew a test garment in cheap cloth before you cut the real one.'];
    return { blob: new Blob([d.patternPdf(q!, p.heading, fit.paper, extra).bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), name: `${file}-${fit.paper.toLowerCase()}.pdf` };
  });
  const off = q?.checks.filter((c) => Math.abs(c.got - c.wanted) > 0.75) ?? [];
  return (
    <div className="flex flex-col gap-4">
      <Choice label="Draft it for" value={fit.size} options={[...SIZE_NAMES.map((z) => [z, z] as const), ['own', 'My measurements']]} onPick={(size) => { setFitting({ size }); if (size === 'own') setAsking(true); }} />
      {fit.size === 'own' ? <div><Button icon={ICONS.pencil} onClick={() => setAsking(true)}>Change my measurements</Button></div> : null}
      <Amount label="Seam allowance" value={fit.seam} low={0} high={2.5} step={fit.unit === 'in' ? 0.125 : 0.25} unit={fit.unit} note={fit.unit} onChange={(seam) => setFitting({ seam })} />
      <Choice label="Paper" value={fit.paper} options={[['A4', 'A4'], ['Letter', 'Letter'], ['A0', 'A0 plotter']]} onPick={(paper) => setFitting({ paper })} />
      <div className="flex flex-wrap gap-2">
        <Button tone="main" icon={ICONS.file} disabled={!q || busy} onClick={() => void pdf()}>Print at true size (PDF)</Button>
        <Button disabled={!q || busy} onClick={() => void run(async () => ({ blob: new Blob([p.got!.svg], { type: 'image/svg+xml' }), name: `${file}.svg` }))}>Cutting file (SVG)</Button>
      </div>
      {q ? (
        <>
          <section aria-label="About the pattern"><h2 className="m-0 mb-1 text-base font-bold">{q.title}</h2><p className="m-0 text-sm">{q.about}</p><p className="m-0 mt-1 text-sm text-muted">{q.pieces.length} pieces. About {fit.unit === 'in' ? `${(q.cloth * 1.0936).toFixed(1)} yards` : `${q.cloth} m`} of cloth, {show(q.clothWide, fit.unit)} {fit.unit} wide.</p></section>
          <div className="rounded-lg border border-line bg-panel p-3 text-sm"><strong className="block">Sew a test garment first</strong>The pieces come from a tested open pattern library, but nobody has sewn this exact design yet. Try it in cheap cloth before you cut the real one. <a href="/credits" className="text-ink underline" onClick={(e) => { e.preventDefault(); goTo('/credits'); }}>Patterns by FreeSewing</a></div>
          {q.notes.length ? <section aria-label="Not in the pattern"><h2 className="m-0 mb-1 text-base font-bold">Still to add by hand</h2><ul className="m-0 flex flex-col gap-1 pl-5 text-sm">{q.notes.map((n) => <li key={n}>{n}</li>)}</ul></section> : null}
          <section aria-label="Pattern check">
            <h2 className="m-0 mb-1 text-base font-bold">Measured on the pieces, {fit.unit}</h2>
            <table className="w-full border-collapse text-sm tabular-nums"><thead><tr><th scope="col" className="py-1.5 text-left">Finished</th><th scope="col" className="py-1.5 text-right">Design</th><th scope="col" className="py-1.5 text-right">Pattern</th></tr></thead>
              <tbody>{q.checks.map((c) => <tr key={c.measure} className="border-0 border-t border-solid border-line"><th scope="row" className="py-1.5 text-left font-normal">{MEASURE_NAMES[c.measure]}</th><td className="py-1.5 text-right">{show(c.wanted, fit.unit)}</td><td className={`py-1.5 text-right ${off.includes(c) ? 'font-bold' : ''}`}>{show(c.got, fit.unit)}</td></tr>)}</tbody></table>
            {off.length ? <p className="m-0 mt-2 text-sm text-muted">Bold numbers differ because the pattern block sets them. The pattern is what you would sew.</p> : null}
          </section>
        </>
      ) : null}
      <OwnDialog open={asking} onClose={() => setAsking(false)} />
    </div>
  );
}

function OwnDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { studio } = useStudio(), fit = fittingOf(studio), form = studio.draft.spec.form, toast = useToast();
  const [body, setBody] = useState<Record<BodyKey, number> | null>(null), own = JSON.stringify(fit.own);
  useEffect(() => { if (!open) return; let on = true; sew({ spec: studio.draft.spec, size: 'own', own: fit.own, seam: 1, chartOnly: true }).then((r) => { if (on) setBody(r.body); }, () => toast.show('The measurements could not be opened', { variant: 'error' })); return () => { on = false; }; }, [open, own, form]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} onClose={onClose} title="My measurements">
      <p className="m-0 mb-3 text-base">Measure over light clothes with a soft tape. Start with the chest, and the rest follow until you set them. They stay on this device.</p>
      <Choice label="Show in" value={fit.unit} options={[['cm', 'Centimetres'], ['in', 'Inches']]} onPick={(unit) => setFitting({ unit })} />
      {body ? <div className="mt-2 flex flex-col divide-y divide-solid divide-line">{BODY_KEYS.map((k) => { const [lo, hi] = BODY_LIMITS[k]; return <Amount key={k} label={BODY_NAMES[k]} value={fit.own[k] ?? body[k]} low={lo} high={hi} unit={fit.unit} mark={fit.own[k] !== undefined} onChange={(v) => setFitting({ own: { ...fit.own, [k]: v } })} />; })}</div> : <p role="status">Opening…</p>}
      <div className="mt-4 flex flex-wrap gap-2"><Button tone="main" onClick={onClose}>Done</Button>{Object.keys(fit.own).length ? <Button onClick={() => setFitting({ own: {} })}>Start again</Button> : null}</div>
    </Modal>
  );
}
