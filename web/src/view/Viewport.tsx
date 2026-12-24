import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Flat } from '../art/Garment';
import { shapeKey } from '../engine/view';
import { canRender, FRONT, type Ordered, type Picture, shoot, type Stage, type View } from '../lib/engine';

const SIDES: [string, number][] = [['Front', 0], ['Side', Math.PI / 2], ['Back', Math.PI]];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/** The garment on its mannequin. Drag to turn it, pinch or scroll to come closer. It shows a quick picture first and a finished one after. */
export function Viewport({ order, label, className = '', children, side, onSide }: { order: Ordered; label: string; className?: string; children?: React.ReactNode; /** Turns to this side when it changes. */ side?: 'front' | 'back'; onSide?: (s: 'front' | 'back') => void }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>(FRONT);
  const [state, setState] = useState<'working' | 'rough' | 'ready' | 'none'>(canRender ? 'working' : 'none');
  const key = JSON.stringify(order), shape = order.layers.map(shapeKey).join() + order.form + order.tucked;
  const m = useRef({ order, key, shape, view, drag: false, busy: false, long: false, stop: () => {}, warm: new Set<string>(), done: { key: '', view: '', level: 0 }, tries: 0, dead: false, pending: '' }).current;

  const pump = useCallback(() => {
    const el = box.current, c = canvas.current;
    if (!el || !c || m.dead || !canRender) return;
    const seen = JSON.stringify(m.view), same = m.done.key === m.key && m.done.view === seen, warm = m.warm.has(m.shape);
    if (m.busy) { if (m.long && !(m.pending === m.key)) { m.stop(); m.busy = false; } else return; }
    const have = same ? m.done.level : 0;
    if (have >= 3 || (m.drag && have > 0)) return;
    const level = m.drag ? (warm ? 2 : 1) : have === 0 ? (warm ? 2 : 1) : have + 1, stage: Stage = level === 1 ? 0 : 2;
    const W = el.clientWidth, H = el.clientHeight;
    if (W < 20 || H < 20) return;
    const most = Math.sqrt(1_150_000 / (W * H)), k = level === 3 ? Math.min(devicePixelRatio || 1, 2, most) : m.drag ? Math.min(1, Math.sqrt(170_000 / (W * H))) : Math.min(1, most);
    const at = { key: m.key, view: seen, level, shape: m.shape };
    m.busy = true; m.long = stage === 2 && !warm; m.pending = m.key;
    m.stop = shoot({ order: m.order, view: m.view, w: Math.round(W * k), h: Math.round(H * k), stages: [stage], sharp: level === 3 ? 2 : 1 }, (p: Picture) => {
      m.busy = false; m.tries = 0;
      if (stage === 2) { m.warm.add(at.shape); if (m.warm.size > 5) m.warm.delete(m.warm.values().next().value!); }
      if (c.width !== p.w || c.height !== p.h) { c.width = p.w; c.height = p.h; }
      c.getContext('2d')?.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0);
      m.done = at;
      setState(m.key !== at.key ? 'working' : level === 1 ? 'rough' : 'ready');
      pump();
    }, () => { m.busy = false; if (++m.tries < 3) pump(); else setState('none'); });
  }, [m]);

  useEffect(() => { m.dead = false; const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { m.done.level = 0; pump(); }); if (box.current) ro?.observe(box.current); return () => { m.dead = true; m.stop(); m.busy = false; ro?.disconnect(); }; }, [m, pump]);
  useEffect(() => { m.order = order; m.shape = shape; if (m.key !== key) { m.key = key; if (canRender) setState((s) => (s === 'none' ? s : 'working')); } const t = setTimeout(pump, 30); return () => clearTimeout(t); }, [m, key, shape, order, pump]);
  useEffect(() => { m.view = view; pump(); }, [m, view, pump]);
  useEffect(() => { if (side) setView((v) => (Math.abs(wrap(v.yaw - (side === 'back' ? Math.PI : 0))) < 1.2 ? v : { ...v, yaw: side === 'back' ? Math.PI : 0 })); }, [side]);

  /* ---------- turning and zooming ---------- */
  const fingers = useRef(new Map<number, { x: number; y: number }>()).current;
  const down = (e: PointerEvent<HTMLDivElement>) => { if (e.button > 0) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.currentTarget.setPointerCapture?.(e.pointerId); m.drag = true; };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const was = fingers.get(e.pointerId), el = box.current; if (!was || !el) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y, other = [...fingers.entries()].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (other) { const a = Math.hypot(was.x - other.x, was.y - other.y), b = Math.hypot(e.clientX - other.x, e.clientY - other.y); setView((v) => ({ ...v, zoom: clamp((v.zoom * b) / (a || 1), 1, 6) })); return; }
    setView((v) => v.zoom > 1.02
      ? { ...v, ...(e.shiftKey ? { panX: clamp(v.panX - dx / el.clientHeight, -0.5, 0.5) } : { yaw: wrap(v.yaw - (dx / el.clientWidth) * 3.2 / Math.sqrt(v.zoom)) }), panY: clamp(v.panY + dy / el.clientHeight, -0.5 * v.zoom, 0.5 * v.zoom) }
      : { ...v, yaw: wrap(v.yaw - (dx / el.clientWidth) * 3.2), pitch: e.pointerType === 'mouse' ? clamp(v.pitch + (dy / el.clientHeight) * 1.6, -0.25, 0.6) : v.pitch });
  };
  const up = (e: PointerEvent<HTMLDivElement>) => { fingers.delete(e.pointerId); if (fingers.size === 0) { m.drag = false; pump(); const back = Math.cos(m.view.yaw) < 0; onSide?.(back ? 'back' : 'front'); } };
  const zoom = (k: number) => setView((v) => { const z = clamp(v.zoom * k, 1, 6); return { ...v, zoom: z, panX: z === 1 ? 0 : v.panX, panY: z === 1 ? 0 : (v.panY * z) / v.zoom }; });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey && document.activeElement !== el) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0022)); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const keys = (e: KeyboardEvent) => {
    const turn = { ArrowLeft: 0.26, ArrowRight: -0.26 }[e.key];
    if (turn) { e.preventDefault(); setView((v) => ({ ...v, yaw: wrap(v.yaw + turn) })); } else if (e.key === '+' || e.key === '=') zoom(1.3); else if (e.key === '-') zoom(1 / 1.3);
  };
  const near = SIDES.reduce((a, b) => (Math.abs(wrap(view.yaw - b[1])) < Math.abs(wrap(view.yaw - a[1])) ? b : a))[0];
  const tool = 'min-h-11 min-w-11 cursor-pointer border-0 bg-transparent px-3 text-sm font-semibold text-ink';
  const failed = state === 'none', spec = order.layers[order.layers.length - 1];
  return (
    <div className={`relative overflow-hidden bg-stage ${className}`}>
      <div ref={box} tabIndex={0} role="group" aria-label="Turn the garment with the arrow keys, and zoom with plus and minus" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} className={`absolute inset-0 cursor-grab select-none active:cursor-grabbing ${view.zoom > 1.02 ? 'touch-none' : 'touch-pan-y'}`}>
        {failed && spec ? <Flat spec={spec} view={Math.cos(view.yaw) < 0 ? 'back' : 'front'} label={label} className="block size-full p-6" /> : <canvas ref={canvas} role="img" aria-label={label} className="block size-full" />}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-2">
        <div role="group" aria-label="Side" className="pointer-events-auto flex overflow-hidden rounded-lg border border-line bg-paper">{SIDES.map(([name, yaw]) => <button key={name} type="button" aria-pressed={near === name} onClick={() => { setView((v) => ({ ...FRONT, yaw, zoom: v.zoom, panY: v.panY })); if (name !== 'Side') onSide?.(name === 'Back' ? 'back' : 'front'); }} className={`${tool} ${near === name ? 'bg-accent-soft' : 'hover:bg-panel'}`}>{name}</button>)}</div>
        {failed ? null : <div role="group" aria-label="Zoom" className="pointer-events-auto flex overflow-hidden rounded-lg border border-line bg-paper"><button type="button" aria-label="Zoom out" disabled={view.zoom <= 1} onClick={() => zoom(1 / 1.5)} className={`${tool} disabled:opacity-35`}>−</button><button type="button" aria-label="Zoom in" disabled={view.zoom >= 6} onClick={() => zoom(1.5)} className={`${tool} disabled:opacity-35`}>+</button></div>}
      </div>
      <p role="status" className={`pointer-events-none absolute top-2 left-2 m-0 rounded-md bg-paper px-2.5 py-1 text-sm font-semibold transition-opacity ${state === 'working' || state === 'rough' ? 'opacity-100' : 'opacity-0'}`}>{state === 'working' ? 'Sewing and draping…' : state === 'rough' ? 'Settling the cloth…' : failed ? 'Technical drawing' : ''}</p>
      {children}
    </div>
  );
}
