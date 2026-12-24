import { type ButtonHTMLAttributes, type ReactNode, useId } from 'react';
import { PALETTES } from './lib/model';
import { colourName, light } from './lib/colour';

export function Icon({ d, className = 'size-6' }: { d: string; className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
export const ICONS = {
  studio: 'M8 3L3 6l2 5 2-1v11h10V10l2 1 2-5-5-3c-.5 2-2 3-4 3S8.500 5 8 3z',
  line: 'M2 5h20M6 5v3M12 5v3M18 5v3M6 8l-3 4v8h6v-8zM12 8l-2 4v8h4v-8zM18 8l-3 4v8h6v-8z',
  looks: 'M12 2.500a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600M8 22l1-8-2-1 1-3h8l1 3-2 1 1 8zM12 16v6',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  save: 'M5 12.500l4.500 4.500L19 7.500',
  dice: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10M8 13.500v.1M16 13.500v.1M16 16.500v.1',
  turn: 'M4 12a8 4 0 0 0 11 3.700M20 12a8 4 0 0 0-16 0M12 13l3 2.700L12.500 19',
  person: 'M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6M6 21v-4a6 6 0 0 1 12 0v4',
  plus: 'M12 5v14M5 12h14',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  palette: 'M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2.200-.6-1.500.3-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10M7.500 12v.1M10 7.500v.1M15 7.500v.1',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'main' | 'plain' | 'danger'; icon?: string };
export function Button({ tone = 'plain', icon, className = '', children, ...props }: ButtonProps) {
  const look = tone === 'main' ? 'border-transparent bg-accent text-paper hover:bg-accent-hover' : tone === 'danger' ? 'border-line bg-paper text-danger hover:bg-danger-soft' : 'border-line bg-paper text-ink hover:border-line-strong';
  return <button type="button" className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-4 py-1.5 text-base font-bold disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`} {...props}>{icon ? <Icon d={icon} className="size-5 shrink-0" /> : null}{children}</button>;
}

export function IconButton({ icon, label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; label: string }) {
  return <button type="button" aria-label={label} title={label} className={`inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border-0 bg-transparent text-ink hover:bg-panel disabled:cursor-not-allowed disabled:opacity-35 ${className}`} {...props}><Icon d={icon} className="size-5" /></button>;
}

/** A row of choices where one is on. */
export function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (id: T) => void }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 p-0 text-sm font-bold text-muted">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([id, name]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onPick(id)} className={`min-h-11 cursor-pointer rounded-xl border-2 px-3 py-1 text-base font-semibold text-ink ${value === id ? 'border-accent bg-accent-soft' : 'border-line bg-paper hover:border-line-strong'}`}>{name}</button>)}
      </div>
    </fieldset>
  );
}

export function Slide({ label, value, low, high, onChange }: { label: string; value: number; low: string; high: string; onChange: (v: number) => void }) {
  const id = useId();
  const word = value < 0.2 ? low : value > 0.8 ? high : value < 0.4 ? `fairly ${low}` : value > 0.6 ? `fairly ${high}` : 'medium';
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2"><label htmlFor={id} className="text-sm font-bold text-muted">{label}</label><span aria-hidden="true" className="text-sm text-muted">{word}</span></div>
      <input id={id} type="range" min="0" max="100" value={Math.round(value * 100)} aria-valuetext={word} onChange={(e) => onChange(Number(e.target.value) / 100)} className="m-0 block h-11 w-full cursor-pointer accent-accent" />
    </div>
  );
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-base font-semibold">
      {label}
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0 cursor-pointer accent-accent" />
    </label>
  );
}

export function Field({ label, value, onChange, placeholder, max = 80, long }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; max?: number; long?: boolean }) {
  const id = useId();
  const look = 'mt-1 block w-full min-w-0 rounded-xl border-2 border-line bg-paper px-3 py-2 text-ink focus:border-accent';
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-bold text-muted">{label}</label>
      {long ? <textarea id={id} rows={3} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={look} /> : <input id={id} type="text" value={value} maxLength={max} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} className={`${look} min-h-11`} />}
    </div>
  );
}

function Swatch({ colour, on, onPick }: { colour: string; on: boolean; onPick: (c: string) => void }) {
  return (
    <button type="button" aria-label={`${colourName(colour)} ${colour}`} aria-pressed={on} onClick={() => onPick(colour)} className="flex aspect-square min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg border border-line-strong p-0" style={{ background: colour }}>
      {on ? <span style={{ color: light(colour) > 0.35 ? '#14121a' : '#ffffff' }}><Icon d={ICONS.save} className="size-5" /></span> : null}
    </button>
  );
}

/** Palettes, the colours already in the line, and any colour at all. */
export function Colours({ label, value, mine = [], onPick }: { label: string; value: string; mine?: string[]; onPick: (c: string) => void }) {
  const rows = mine.length ? [{ name: 'Used in your line', colours: mine }, ...PALETTES] : PALETTES;
  return (
    <div className="flex flex-col gap-3">
      <label className="relative flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 border-line bg-paper px-3 py-1.5">
        <span className="size-7 shrink-0 rounded-md border border-line-strong" style={{ background: value }} />
        <span className="min-w-0 flex-1 text-base"><strong className="block leading-tight">{label}</strong><span className="text-sm text-muted">{colourName(value)}, {value}</span></span>
        <span className="text-sm font-bold text-accent">Any colour</span>
        <input type="color" value={value} aria-label={`Any colour for ${label.toLowerCase()}`} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
      </label>
      {rows.map((p) => (
        <div key={p.name} role="group" aria-label={p.name}>
          <p className="m-0 mb-1 text-sm text-muted">{p.name}</p>
          <div className="grid grid-cols-6 gap-1.5">{p.colours.map((c) => <Swatch key={c} colour={c} on={c.toLowerCase() === value.toLowerCase()} onPick={onPick} />)}</div>
        </div>
      ))}
    </div>
  );
}

export const Page = ({ children }: { children: ReactNode }) => <div className="mx-auto w-full max-w-6xl px-3 py-3 sm:px-6 lg:py-6">{children}</div>;
