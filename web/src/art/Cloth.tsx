import type { ReactElement } from 'react';
import { blend } from '../lib/colour';
import type { Spec } from '../lib/model';

/** Houndstooth as it is really woven: four dark and four light threads in a two-up, two-down twill. */
const HOUND = Array.from({ length: 64 }, (_, n) => [n % 8, Math.floor(n / 8)] as const)
  .filter(([x, y]) => ((x + y) % 4 < 2 ? x < 4 : y < 4)).map(([x, y]) => `M${x * 3} ${y * 3}h3.050v3.050h-3.050z`).join('');

/** The repeat of a printed or woven pattern. The cloth colour shows through the gaps. */
export function tile(name: Spec['pattern'], a: string, b: string): { w: number; h: number; art: ReactElement } | null {
  switch (name) {
    case 'stripes': return { w: 400, h: 20, art: <rect width="400" height="10" fill={a} /> };
    case 'breton': return { w: 400, h: 24, art: <rect width="400" height="6" fill={a} /> };
    case 'pinstripe': return { w: 14, h: 400, art: <rect x="6" width="1.600" height="400" fill={a} /> };
    case 'gingham': return { w: 20, h: 20, art: <g fill={a}><rect width="10" height="20" opacity=".5" /><rect width="20" height="10" opacity=".5" /></g> };
    case 'tartan': return { w: 48, h: 48, art: <g><g fill={a} opacity=".5"><rect x="4" width="16" height="48" /><rect y="4" width="48" height="16" /></g><g fill={b} opacity=".85"><rect x="32" width="2" height="48" /><rect y="32" width="48" height="2" /></g><g fill={b} opacity=".5"><rect x="11" width="2" height="48" /><rect y="11" width="48" height="2" /></g></g> };
    case 'windowpane': return { w: 30, h: 36, art: <g fill={a}><rect width="1.800" height="36" /><rect width="30" height="1.800" /></g> };
    case 'houndstooth': return { w: 24, h: 24, art: <path fill={a} d={HOUND} /> };
    case 'dots': return { w: 24, h: 24, art: <g fill={a}><circle cx="6" cy="6" r="4" /><circle cx="18" cy="18" r="4" /></g> };
    case 'zigzag': return { w: 24, h: 18, art: <path d="M-6 13L6 3L18 13L30 3" fill="none" stroke={a} strokeWidth="4.500" /> };
    case 'diamonds': return { w: 36, h: 52, art: <g><path d="M18 0L36 26L18 52L0 26Z" fill={a} /><path d="M0 0L36 52M36 0L0 52" stroke={b} strokeWidth="1.200" strokeDasharray="4 3" fill="none" /></g> };
    case 'waves': return { w: 40, h: 18, art: <g fill="none" strokeWidth="3.200"><path d="M-10 5q10 -9 20 0t20 0t20 0" stroke={a} /><path d="M-10 14q10 -9 20 0t20 0t20 0" stroke={b} /></g> };
    case 'flowers': {
      const flower = (x: number, y: number, s: number, c: string, d: string) => <g transform={`translate(${x} ${y}) scale(${s})`}>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cy="-5" rx="3.600" ry="5" fill={c} transform={`rotate(${r})`} />)}<circle r="2.600" fill={d} /></g>;
      const leaf = (x: number, y: number, r: number) => <path d="M0 0C3 -5 9 -5 12 0C9 4 3 4 0 0Z" fill={b} transform={`translate(${x} ${y}) rotate(${r})`} />;
      return { w: 56, h: 56, art: <g>{leaf(20, 20, 30)}{leaf(10, 24, 110)}{leaf(40, 36, -50)}{leaf(47, 9, 40)}{flower(14, 15, 1.05, a, '#fff6d8')}{flower(42, 42, 1.2, a, '#fff6d8')}{flower(40, 13, 0.6, a, b)}{flower(14, 44, 0.65, a, b)}</g> };
    }
    case 'leaves': {
      const sprig = (x: number, y: number, r: number, c: string) => <g transform={`translate(${x} ${y}) rotate(${r})`} fill={c}><path d="M0 16V-14" stroke={c} strokeWidth="1.200" />{[-10, -3, 4, 11].map((q) => <g key={q}><path d={`M0 ${q}C3 ${q - 6} 8 ${q - 8} 11 ${q - 7}C10 ${q - 2} 5 ${q + 1} 0 ${q}Z`} /><path d={`M0 ${q}C-3 ${q - 6} -8 ${q - 8} -11 ${q - 7}C-10 ${q - 2} -5 ${q + 1} 0 ${q}Z`} /></g>)}</g>;
      return { w: 60, h: 60, art: <g>{sprig(16, 20, 18, a)}{sprig(44, 42, -150, b)}</g> };
    }
    case 'leopard': return { w: 48, h: 48, art: <g>{[[10, 11, 0], [33, 8, 70], [22, 28, 140], [41, 30, 20], [9, 38, 200], [31, 42, 280]].map(([x, y, r], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}><ellipse rx="4.600" ry="3.600" fill={b} /><path d="M-6 1C-7 -4 -2 -6 1 -5L0 -3C-3 -3 -4 -1 -3 2ZM3 -5C7 -4 7 1 5 3L3 2C4 0 4 -2 2 -3ZM-3 4C-1 7 3 6 4 4L2 3C1 4 0 4 -2 3Z" fill={a} /></g>)}{[[22, 14], [2, 24], [34, 20], [20, 46], [45, 45]].map(([x, y]) => <ellipse key={`${x}`} cx={x} cy={y} rx="1.800" ry="1.200" fill={a} />)}</g> };
    case 'camo': {
      const deep = blend(a, '#14121a', 0.45);
      const blobs = (one: string, two: string) => <g><path fill={one} d="M8 10C20 0 38 6 40 16C42 26 28 24 22 32C14 40 0 34 2 24C3 18 4 14 8 10ZM56 44C70 36 84 46 82 58C80 68 66 62 60 70C52 78 40 72 44 60C46 52 50 48 56 44ZM10 66C18 60 30 64 28 74C26 84 8 86 6 76C5 72 7 68 10 66Z" /><path fill={two} d="M54 6C64 0 82 6 80 16C78 26 64 20 58 26C50 32 42 22 46 14C48 10 50 8 54 6ZM22 40C34 34 46 42 40 50C36 58 24 52 16 56C6 60 4 50 10 45C14 42 18 42 22 40ZM62 78C70 74 82 78 78 84C74 90 58 88 58 82C58 80 60 79 62 78Z" /></g>;
      return { w: 90, h: 90, art: <g>{[[-45, -45], [45, -45], [-45, 45], [45, 45]].map(([x, y]) => <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>{blobs(b, deep)}</g>)}{blobs(a, b)}</g> };
    }
    case 'stars': return { w: 36, h: 36, art: <g fill={a}><path d="M9 2L11 7L16 7.300L12 10.500L13.400 15.500L9 12.500L4.600 15.500L6 10.500L2 7.300L7 7Z" /><path transform="translate(18 18)" d="M9 2L11 7L16 7.300L12 10.500L13.400 15.500L9 12.500L4.600 15.500L6 10.500L2 7.300L7 7Z" /></g> };
    case 'terrazzo': return { w: 60, h: 60, art: <g><g fill={a}><path d="M6 8L16 5L19 13L9 17Z" /><path d="M38 24L46 21L50 30L41 32Z" /><path d="M14 42L22 38L25 47L17 51Z" /><path d="M50 48L56 46L57 54L51 55Z" /><path d="M29 6L33 4L35 9L30 10Z" /></g><g fill={b}><path d="M46 6L54 9L50 16L44 13Z" /><path d="M24 24L30 22L32 29L26 32Z" /><path d="M4 28L10 26L11 34L5 35Z" /><path d="M34 44L42 42L40 52L33 51Z" /></g></g> };
    default: return null;
  }
}

/** A faint weave so the cloth reads as denim, knit, corduroy and so on. */
export function weave(name: Spec['fabric'], dark: boolean): { w: number; h: number; art: ReactElement } | null {
  const c = dark ? '#ffffff' : '#000000';
  const k = dark ? 0.75 : 1;
  switch (name) {
    case 'denim': return { w: 4, h: 4, art: <path d="M-1 5L5 -1M-1 1L1 -1M3 5L5 3" stroke="#ffffff" strokeWidth=".7" opacity=".26" /> };
    case 'linen': return { w: 7, h: 7, art: <path d="M0 1.500H4M3 5H7M1.500 3V7M5.500 0V3" stroke={c} strokeWidth=".6" opacity={0.16 * k} /> };
    case 'knit': return { w: 7, h: 6, art: <path d="M0 0L3.500 4.500L7 0" fill="none" stroke={c} strokeWidth="1" opacity={0.17 * k} /> };
    case 'corduroy': return { w: 6, h: 6, art: <g><rect width="1.600" height="6" fill="#000" opacity=".2" /><rect x="3" width="1.200" height="6" fill="#fff" opacity=".16" /></g> };
    case 'fleece': return { w: 9, h: 9, art: <g fill={c} opacity={0.1 * k}><circle cx="2" cy="2" r=".8" /><circle cx="6.500" cy="4" r=".7" /><circle cx="3.500" cy="7" r=".8" /></g> };
    case 'tweed': return { w: 10, h: 10, art: <g fill={c} opacity={0.2 * k}><circle cx="2" cy="3" r="1" /><circle cx="7" cy="1.500" r=".7" /><circle cx="5" cy="7" r="1.100" /><circle cx="9" cy="8" r=".7" /></g> };
    case 'herringbone': return { w: 10, h: 5, art: <path d="M0 0L5 5M5 5L10 0M0 5L0 5M0 -5L5 0M5 0L10 -5" stroke={c} strokeWidth=".8" opacity={0.2 * k} /> };
    default: return null;
  }
}
