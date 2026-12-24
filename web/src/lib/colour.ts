type Rgb = [number, number, number];
const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex = (rgb: number[]) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const blend = (a: string, b: string, t: number) => { const x = parse(a), y = parse(b); return hex(x.map((v, i) => v + (y[i]! - v) * t)); };
export function light(colour: string): number {
  const [r, g, b] = parse(colour).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The line colour that shows up on a cloth colour. */
export const inkOn = (colour: string) => (light(colour) < 0.036 ? blend(colour, '#ffffff', 0.42) : blend(colour, '#14121a', light(colour) > 0.6 ? 0.62 : 0.55));
const NAMES: [string, string][] = [
  ['white', '#ffffff'], ['ivory', '#f7f1e1'], ['cream', '#f3e6c4'], ['light grey', '#cfcdd0'], ['grey', '#8b898f'], ['charcoal', '#3a3942'], ['black', '#141318'],
  ['sand', '#dcc7a0'], ['camel', '#c39a6b'], ['tan', '#b07a4a'], ['brown', '#6d4027'], ['dark brown', '#3b221b'], ['rust', '#a94a2a'], ['terracotta', '#c96a4a'],
  ['red', '#d02a35'], ['burgundy', '#6f2038'], ['coral', '#f07a66'], ['pink', '#f3b4c4'], ['hot pink', '#e0348c'], ['rose', '#c4485f'], ['orange', '#ef7d28'],
  ['mustard', '#cf9a2a'], ['yellow', '#f5cf3d'], ['lime', '#c2e64a'], ['olive', '#6b6a3d'], ['sage', '#a7b894'], ['green', '#3f9150'], ['forest green', '#1f4d3a'],
  ['mint', '#a9dfcf'], ['teal', '#1f7f82'], ['sky blue', '#a8cdea'], ['blue', '#2c6fc3'], ['denim blue', '#47658c'], ['navy', '#1f2a4c'], ['lilac', '#c9b8e6'], ['purple', '#6a3aa8'],
];
export function colourName(c: string): string {
  const a = parse(c);
  let best = '', near = Infinity;
  for (const [name, h] of NAMES) { const b = parse(h); const d = 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2; if (d < near) { near = d; best = name; } }
  return best;
}
