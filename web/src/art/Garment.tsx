import { memo, useId } from 'react';
import { draw, type Drawing, type Layer } from '../lib/shape';
import type { Spec } from '../lib/model';
import { blend, inkOn, light } from '../lib/colour';
import { Motif } from './Motifs';
import { tile, weave } from './Cloth';

/** Lettering uses fonts every device already has, so saved pictures and PDFs look the same as the screen. */
export const FACE = {
  sans: { fontFamily: 'Helvetica Neue, Arial, sans-serif', fontWeight: 700 },
  serif: { fontFamily: 'Georgia, serif', fontWeight: 700 },
  mono: { fontFamily: 'Courier New, monospace', fontWeight: 700 },
  script: { fontFamily: 'Georgia, serif', fontWeight: 400, fontStyle: 'italic' },
  wide: { fontFamily: 'Arial, sans-serif', fontWeight: 900, letterSpacing: '0.14em' },
} as const satisfies Record<Spec['artFont'], object>;

/** Outlines stay dark, even on black cloth, so a piece keeps its shape against the page. */
const edge = (c: string) => blend(c, '#14121a', light(c) > 0.6 ? 0.62 : 0.6);
const roleColour = (s: Spec, role: 'body' | 'sleeves' | 'trim' | 'inside') => (role === 'inside' ? blend(s.body, '#14121a', 0.34) : s[role]);

function Defs({ s, d, uid }: { s: Spec; d: Drawing; uid: string }) {
  const p = tile(s.pattern, s.patternColour, s.patternColour2);
  const w = weave(s.fabric, light(s.body) < 0.036);
  const [x0, , x1] = d.box;
  const [bx, , bx1] = d.artBox;
  const shine = s.fabric === 'leather' ? 0.34 : s.fabric === 'silk' ? 0.28 : 0.1;
  const shade = s.fabric === 'silk' || s.fabric === 'leather' ? 0.24 : 0.16;
  return (
    <defs>
      {p && <pattern id={`${uid}p`} width={p.w} height={p.h} patternUnits="userSpaceOnUse" patternTransform={`rotate(${Math.round(s.patternAngle * 180)}) scale(${0.35 + s.patternScale * 1.9}) translate(${-p.w / 2} 0)`}>{p.art}</pattern>}
      {w && <pattern id={`${uid}w`} width={w.w} height={w.h} patternUnits="userSpaceOnUse">{w.art}</pattern>}
      <linearGradient id={`${uid}r`} gradientUnits="userSpaceOnUse" x1={bx - 4} x2={bx1 + 4} y1="0" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity={shade} /><stop offset=".22" stopColor="#000" stopOpacity="0" />
        <stop offset=".36" stopColor="#fff" stopOpacity={shine} /><stop offset=".55" stopColor="#fff" stopOpacity="0" />
        <stop offset=".78" stopColor="#000" stopOpacity=".03" /><stop offset="1" stopColor="#000" stopOpacity={shade * 1.35} />
      </linearGradient>
      <linearGradient id={`${uid}s`} gradientUnits="userSpaceOnUse" x1={x0} x2={x1} y1="0" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity=".12" /><stop offset=".1" stopColor="#fff" stopOpacity={shine * 0.7} />
        <stop offset=".3" stopColor="#000" stopOpacity=".2" /><stop offset=".7" stopColor="#000" stopOpacity=".2" />
        <stop offset=".88" stopColor="#fff" stopOpacity={shine * 0.5} /><stop offset="1" stopColor="#000" stopOpacity=".16" />
      </linearGradient>
      <clipPath id={`${uid}c`}><path d={d.bodyPath} /></clipPath>
    </defs>
  );
}

function Artwork({ s, d, uid, view }: { s: Spec; d: Drawing; uid: string; view: 'front' | 'back' }) {
  if (s.art === 'none' || s.artSide !== view) return null;
  const [x0, y0, x1, y1] = d.artBox;
  const x = x0 + (x1 - x0) * s.artX, y = y0 + (y1 - y0) * s.artY, wide = x1 - x0;
  const turn = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.round((s.artAngle > 0.5 ? s.artAngle - 1 : s.artAngle) * 360)})`;
  return (
    <g clipPath={`url(#${uid}c)`}>
      <g transform={turn}>
        {s.art === 'text' && <text textAnchor="middle" dominantBaseline="central" y="0" {...FACE[s.artFont]} fontSize={Math.min(90, (wide * (0.2 + s.artSize * 1.05)) / (Math.max(3, s.artText.length) * (s.artFont === 'wide' ? 0.72 : 0.58))).toFixed(1)} fill={s.artColour}>{s.artText}</text>}
        {s.art === 'motif' && <g transform={`scale(${(0.12 + s.artSize * (wide / 110)).toFixed(3)})`}><Motif name={s.artMotif} colour={s.artColour} gap={s.body} /></g>}
        {s.art === 'picture' && s.artPicture && (() => { const w = 14 + s.artSize * wide * 1.15; return <image href={s.artPicture} x={-w / 2} y={-w / 2} width={w} height={w} preserveAspectRatio="xMidYMid meet" />; })()}
      </g>
    </g>
  );
}

function Layers({ s, d, uid, view, list }: { s: Spec; d: Drawing; uid: string; view: 'front' | 'back'; list: Layer[] }) {
  const ink = inkOn(s.body);
  const fold = blend(s.body, '#0b0a10', light(s.body) > 0.6 ? 0.5 : 0.72);
  const textured = weave(s.fabric, light(s.body) < 0.036) !== null;
  const printed = (role: string) => s.pattern !== 'none' && role !== 'inside' && (s.patternOn === 'all' ? role !== 'trim' || s.trim === s.body : s.patternOn === role);
  const stitch = s.fabric === 'denim' ? s.detail : ink;
  return (
    <>
      {list.map((l, i) => {
        if (l.t === 'art') return <Artwork key={i} s={s} d={d} uid={uid} view={view} />;
        if (l.t === 'button') return <g key={i}><circle cx={l.x} cy={l.y} r={l.r} fill={s.detail} stroke={inkOn(s.detail)} strokeWidth=".8" />{l.r > 2.5 && <path d={`M${l.x - l.r * 0.32} ${l.y}h.01M${l.x + l.r * 0.32} ${l.y}h.01`} stroke={inkOn(s.detail)} strokeWidth="1" strokeLinecap="round" />}</g>;
        if (l.t === 'line') {
          const p = { d: l.d, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
          if (l.look === 'stitch') return <path key={i} {...p} stroke={stitch} strokeWidth=".9" strokeDasharray="3 2.400" strokeLinecap="butt" opacity=".8" />;
          if (l.look === 'fold') return <path key={i} {...p} stroke={fold} strokeWidth="1.100" opacity=".45" />;
          if (l.look === 'light') return <path key={i} {...p} stroke="#fff" strokeWidth="1.600" opacity=".3" />;
          if (l.look === 'rib') return <path key={i} {...p} stroke={inkOn(s.trim)} strokeWidth=".8" opacity=".45" />;
          if (l.look === 'zip') return <g key={i}><path {...p} stroke={s.detail} strokeWidth="4" strokeLinecap="butt" /><path {...p} stroke={inkOn(s.detail)} strokeWidth="2.400" strokeDasharray="1.300 1.300" strokeLinecap="butt" /></g>;
          return <path key={i} {...p} stroke={ink} strokeWidth={l.look === 'detail' ? 1.6 : 1.1} opacity={l.look === 'detail' ? 1 : 0.85} />;
        }
        const colour = roleColour(s, l.role);
        return (
          <g key={i}>
            <path d={l.d} fill={colour} />
            {printed(l.role) && <path d={l.d} fill={`url(#${uid}p)`} />}
            {textured && l.role !== 'inside' && <path d={l.d} fill={`url(#${uid}w)`} />}
            {l.tone ? <path d={l.d} fill="#000" opacity={Math.abs(l.tone)} /> : null}
            {l.shade === 'round' && <path d={l.d} fill={`url(#${uid}r)`} />}
            {l.shade === 'sleeve' && <path d={l.d} fill={`url(#${uid}s)`} />}
            <path d={l.d} fill="none" stroke={edge(colour)} strokeWidth="1.500" strokeLinejoin="round" />
          </g>
        );
      })}
    </>
  );
}

/** One layer of a garment, for stacking pieces on the figure. */
export function GarmentPart({ spec, part, view, uid }: { spec: Spec; part: 'back' | 'front'; view: 'front' | 'back'; uid: string }) {
  const d = draw(spec, view);
  return <g>{part === 'back' && <Defs s={spec} d={d} uid={uid} />}<Layers s={spec} d={d} uid={uid} view={view} list={d[part]} /></g>;
}

export const cleanId = (id: string) => `g${id.replace(/[^a-z0-9]/gi, '')}`;

/** The box that frames a garment with a little room around it. */
export function frame(spec: Spec, room = 14): [number, number, number, number] {
  const a = draw(spec, 'front').box, b = draw(spec, 'back').box;
  const x = Math.max(-a[0], a[2], -b[0], b[2]) + room, y0 = Math.min(a[1], b[1]) - room, y1 = Math.max(a[3], b[3]) + room;
  return [-x, y0, x * 2, y1 - y0];
}

export const Flat = memo(function Flat({ spec, view = 'front', label, className }: { spec: Spec; view?: 'front' | 'back'; label?: string; className?: string }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox={frame(spec).join(' ')} className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} preserveAspectRatio="xMidYMid meet">
      <GarmentPart spec={spec} view={view} part="back" uid={uid} />
      <GarmentPart spec={spec} view={view} part="front" uid={uid} />
    </svg>
  );
});
