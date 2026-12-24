import { useEffect, useState } from 'react';
import { type Cut, cutOf, limits, type Measure, measuresOf, sliderCut } from '../engine/cut';
import { SHAPES } from '../engine/body';
import { sew } from '../lib/engine';
import { family, type Spec } from '../lib/model';
import { edit, fittingOf, setFitting, useStudio } from '../lib/store';
import { MEASURE_NAMES } from '../lib/words';
import { SIZE_NAMES, type Size } from '../pattern/sizes';
import { Amount, Button, Choice, show } from '../ui';
import { resetCut } from './tabs';

export function useChart(s: Spec): Record<Size, Cut> | null {
  const key = JSON.stringify([s.kind, s.form, cutOf(s)]), [got, setGot] = useState<{ key: string; chart: Record<Size, Cut> } | null>(null);
  useEffect(() => { let on = true; const t = setTimeout(() => { sew({ spec: s, size: 'M', own: {}, seam: 1, chartOnly: true }).then((r) => { if (on) setGot({ key, chart: r.chart }); }, () => {}); }, 250); return () => { on = false; clearTimeout(t); }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return got?.chart ?? null;
}

/** Every finished measurement of the sample size, to the millimetre. */
export function MeasureTab({ s }: { s: Spec }) {
  const { studio } = useStudio(), { unit } = fittingOf(studio), cut = cutOf(s), plain = sliderCut(s), chart = useChart(s), list = measuresOf(s), b = SHAPES[s.form];
  const upper = family(s.kind) === 'top' || family(s.kind) === 'dress';
  const ease = (m: Measure) => { const on = m === 'chest' ? b.bust : m === 'waist' && upper ? b.waist : m === 'hip' ? b.hips : 0; return on ? `${show(Math.max(0, cut[m] - on), unit)} ${unit} looser than the body` : undefined; };
  const set = (m: Measure, cm: number) => { const next = { ...s.cm, [m]: cm }; if (Math.abs(cm - plain[m]) < 0.005) delete next[m]; edit({ cm: Object.keys(next).length ? next : undefined }, `cm-${m}`); };
  return (
    <div className="flex flex-col gap-4">
      <Choice label="Show in" value={unit} options={[['cm', 'Centimetres'], ['in', 'Inches']]} onPick={(u) => setFitting({ unit: u })} />
      <section aria-label="Finished measurements">
        <h2 className="m-0 text-base font-bold">Sample size M, finished</h2>
        <p className="m-0 mb-2 text-sm text-muted">Cut for a {show(b.bust, unit)} {unit} chest. Widths go all the way round.</p>
        <div className="flex flex-col divide-y divide-solid divide-line border-0">
          {list.map((m) => { const [lo, hi] = limits(s, m); return <Amount key={m} label={MEASURE_NAMES[m]} value={cut[m]} low={lo} high={hi} unit={unit} mark={s.cm?.[m] !== undefined} note={ease(m)} onChange={(v) => set(m, v)} />; })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">{s.cm ? <Button onClick={() => edit({ cm: undefined })}>Undo typed measurements</Button> : null}<Button onClick={() => edit(resetCut(s))}>Reset the cut</Button></div>
      </section>
      <section aria-label="Size chart">
        <h2 className="m-0 mb-1 text-base font-bold">Size chart, {unit}</h2>
        {chart ? (
          <div className="overflow-x-auto rounded-lg border border-line" tabIndex={0} role="group" aria-label="Size chart, scrolls sideways">
            <table className="w-full border-collapse text-sm tabular-nums"><thead><tr className="bg-panel"><th scope="col" className="sticky left-0 bg-panel px-2 py-2 text-left">Size</th>{SIZE_NAMES.map((z) => <th key={z} scope="col" className="px-2 py-2 text-right">{z}</th>)}</tr></thead>
              <tbody>{list.map((m) => <tr key={m} className="border-0 border-t border-solid border-line"><th scope="row" className="sticky left-0 min-w-24 bg-paper px-2 py-1.5 text-left font-semibold">{MEASURE_NAMES[m]}</th>{SIZE_NAMES.map((z) => <td key={z} className={`px-2 py-1.5 text-right ${z === 'M' ? 'font-bold' : ''}`}>{show(chart[z][m], unit)}</td>)}</tr>)}</tbody></table>
          </div>
        ) : <p role="status" className="m-0 text-sm text-muted">Working out the sizes…</p>}
      </section>
    </div>
  );
}
