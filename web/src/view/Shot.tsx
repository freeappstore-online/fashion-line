import { useEffect, useMemo, useRef, useState } from 'react';
import { Flat } from '../art/Garment';
import { small, smallNow, type SmallWant } from '../lib/engine';
import type { Spec } from '../lib/model';

/** A rendered picture of one or more pieces. The technical drawing holds its place until it is ready, and only pictures on screen are made. */
export function Shot({ specs, form, view = 'front', label, className = '', whole, close, tucked, skin }: { specs: Spec[]; form?: Spec['form']; view?: 'front' | 'back'; label?: string; className?: string; whole?: boolean; /** Fills the picture with the cloth itself. */ close?: boolean; tucked?: boolean; skin?: string }) {
  const key = JSON.stringify([specs, form, view, whole, close, tucked, skin]);
  const want = useMemo<SmallWant>(() => ({ order: { layers: specs, form: form ?? specs[0]?.form ?? 'women', whole, tucked, skin }, view, close, w: 240, h: whole ? 480 : close ? 160 : 280 }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [got, setGot] = useState<{ key: string; url: string } | null>(() => { const u = smallNow(want); return u ? { key, url: u } : null; });
  const spot = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (smallNow(want)) { setGot({ key, url: smallNow(want)! }); return; }
    let stop = () => {};
    const begin = () => { stop(); stop = small(want, (url) => setGot({ key, url })); };
    if (typeof IntersectionObserver === 'undefined') { begin(); return () => stop(); }
    const eye = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) begin(); else stop(); }, { rootMargin: '120px' });
    eye.observe(spot.current!);
    return () => { eye.disconnect(); stop(); };
  }, [want, key]);
  const ready = got && (got.key === key || specs.length > 1);
  return (
    <span ref={spot} className={`block ${className}`}>
      {ready || (got && specs.length) ? <img src={got!.url} alt={label ?? ''} className={`block size-full ${close ? 'object-cover' : 'object-contain'} ${got!.key === key ? '' : 'opacity-60'}`} />
        : specs[0] && !close ? <Flat spec={specs[0]} view={view} label={label} className="block size-full opacity-45" /> : close ? <span className="block size-full" style={{ background: specs[0]?.body }} /> : null}
    </span>
  );
}
