import type { ReactElement } from 'react';
import type { Spec } from '../lib/model';

/** Small original drawings, each inside a circle of radius 50 around 0,0. */
export function Motif({ name, colour, gap }: { name: Spec['artMotif']; colour: string; gap: string }): ReactElement {
  const around = (n: number, item: (i: number) => ReactElement) => Array.from({ length: n }, (_, i) => <g key={i} transform={`rotate(${(360 / n) * i})`}>{item(i)}</g>);
  switch (name) {
    case 'sun': return <g fill={colour}><circle r="21" />{around(12, (i) => <path d={i % 2 ? 'M-4 -27L0 -40L4 -27Z' : 'M-5 -27L0 -49L5 -27Z'} />)}</g>;
    case 'moon': return <g fill={colour}><path d="M12 -44A45 45 0 1 0 40 24A37 37 0 0 1 12 -44Z" /><path d="M32 -30l3 8l8 3l-8 3l-3 8l-3 -8l-8 -3l8 -3Z" /><circle cx="18" cy="-4" r="3" /></g>;
    case 'flower': return <g fill={colour}>{around(7, () => <path d="M0 -10C-17 -26 -10 -48 0 -48C10 -48 17 -26 0 -10Z" />)}<circle r="10" fill={gap} /><circle r="6" /></g>;
    case 'star': return <path fill={colour} d="M0 -48L12 -16L46 -15L19 6L29 39L0 20L-29 39L-19 6L-46 -15L-12 -16Z" />;
    case 'bolt': return <path fill={colour} d="M10 -49L-30 8L-5 8L-13 49L31 -14L5 -14Z" />;
    case 'wave': return <g fill="none" stroke={colour} strokeWidth="8" strokeLinecap="round">{[-24, 0, 24].map((y) => <path key={y} d={`M-45 ${y}q11 -18 22.500 0t22.500 0t22.500 0t22.500 0`} />)}</g>;
    case 'mountain': return <g fill={colour}><path d="M-49 34L-14 -30L4 2L16 -16L49 34Z" /><path d="M-14 -30L-25 -10L-17 -14L-11 -6L-4 -12Z" fill={gap} /><circle cx="28" cy="-32" r="9" /></g>;
    case 'heart': return <path fill={colour} d="M0 42C-60 2 -46 -42 -20 -40C-8 -39 -2 -30 0 -23C2 -30 8 -39 20 -40C46 -42 60 2 0 42Z" />;
    case 'eye': return <g fill={colour}><path fillRule="evenodd" d="M-48 4Q0 -44 48 4Q0 48 -48 4ZM-34 4Q0 34 34 4Q0 -28 -34 4Z" /><circle cy="3" r="13" />{[-50, -25, 0, 25, 50].map((a) => <path key={a} transform={`rotate(${a})`} d="M-2.500 -30L0 -46L2.500 -30Z" />)}</g>;
    case 'bird': return <path fill={colour} d="M-48 -8C-30 -12 -16 -8 -6 2C-10 -20 -2 -38 14 -46C12 -28 16 -16 24 -8C32 -14 42 -12 48 -2L36 2C30 22 10 34 -14 30L-34 40L-28 24C-34 14 -38 4 -48 -8Z" />;
    case 'leaf': return <g><path fill={colour} d="M-34 44C-54 -10 -14 -46 44 -46C46 10 14 50 -34 44Z" /><path d="M-40 48C-20 18 4 -8 30 -32M-14 14l-4 -24M-14 14l26 -2M6 -8l-2 -20M6 -8l22 -1" fill="none" stroke={gap} strokeWidth="4" strokeLinecap="round" /></g>;
    default: return <g><path d="M-18 14C-14 -14 0 -34 24 -44C20 -22 22 -4 24 8" fill="none" stroke={colour} strokeWidth="5" strokeLinecap="round" /><circle cx="-19" cy="28" r="19" fill={colour} /><circle cx="24" cy="24" r="18" fill={colour} /><path d="M24 -44C4 -50 -14 -46 -26 -32C-8 -24 12 -28 24 -44Z" fill={colour} /></g>;
  }
}
