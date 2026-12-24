/** Draws pattern pieces: SVG path data for the screen and files, and tiled PDF pages at true size. */
import type { FSOp } from '../../library/patterns.js';
import type { PatternPiece, Role, SewingPattern } from './plan';

const n = (v: number) => String(Math.round(v * 100) / 100);
export function d(ops: FSOp[], x = 0, y = 0): string {
  let out = '';
  for (const o of ops) {
    if (o.type === 'move') out += `M${n(o.to!.x + x)} ${n(o.to!.y + y)}`;
    else if (o.type === 'line') out += `L${n(o.to!.x + x)} ${n(o.to!.y + y)}`;
    else if (o.type === 'curve') out += `C${n(o.cp1!.x + x)} ${n(o.cp1!.y + y)} ${n(o.cp2!.x + x)} ${n(o.cp2!.y + y)} ${n(o.to!.x + x)} ${n(o.to!.y + y)}`;
    else if (o.type === 'close') out += 'Z';
  }
  return out;
}
const DASH: Record<Role, string> = { cut: '', sew: '', mark: '6 4', fold: '16 5 4 5', grain: '' };
const WIDE: Record<Role, number> = { cut: 0.9, sew: 0.5, mark: 0.35, fold: 0.6, grain: 0.35 };
const INK: Record<Role, string> = { cut: '#111111', sew: '#111111', mark: '#666666', fold: '#111111', grain: '#666666' };
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** Where the label sits, and how big the letters can be. */
export function labelAt(p: PatternPiece): { x: number; y: number; size: number; turn: boolean } {
  const turn = p.w < 90 && p.h > p.w * 1.6, room = turn ? p.h : p.w, across = turn ? p.w : p.h, words = Math.max(p.name.length, p.cut.length);
  return { x: p.w / 2, y: p.h / 2, size: Math.max(3, Math.min(13, (room * 0.8) / (words * 0.55), across / 4)), turn };
}

/** A true-size SVG: one unit is one millimetre. */
export function patternSvg(q: SewingPattern, heading: string): string {
  const pad = 20, top = 80, w = q.w + pad * 2, h = q.h + pad + top;
  const body = q.pieces.map((p) => {
    const x = p.x + pad, y = p.y + top, l = labelAt(p);
    return `<g>${p.lines.map((k) => `<path d="${d(k.ops, x, y)}" fill="none" stroke="${INK[k.role]}" stroke-width="${WIDE[k.role]}"${DASH[k.role] ? ` stroke-dasharray="${DASH[k.role]}"` : ''}/>`).join('')}${p.marks.map((m) => (m.kind === 'notch' ? `<circle cx="${n(m.at.x + x)}" cy="${n(m.at.y + y)}" r="2" fill="#111111"/>` : m.kind === 'button' ? `<circle cx="${n(m.at.x + x)}" cy="${n(m.at.y + y)}" r="4" fill="none" stroke="#111111" stroke-width=".5"/>` : `<path d="M${n(m.at.x + x)} ${n(m.at.y + y - 6)}v12m-2 0h4m-4 -12h4" stroke="#111111" stroke-width=".5" fill="none"/>`)).join('')}<g transform="translate(${n(x + l.x)} ${n(y + l.y)})${l.turn ? ' rotate(-90)' : ''}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif"><text font-size="${n(l.size)}" font-weight="700">${esc(p.name)}</text><text y="${n(l.size * 1.2)}" font-size="${n(l.size * 0.75)}">${esc(p.cut)}</text></g></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}"><rect width="100%" height="100%" fill="#ffffff"/><g font-family="Helvetica, Arial, sans-serif"><text x="${pad}" y="32" font-size="16" font-weight="700">${esc(heading)}</text><text x="${pad}" y="50" font-size="9">Drafted with FreeSewing (${esc(q.design)}). Seam allowance ${n(q.seam / 10)} cm included. The square is 5 cm by 5 cm.</text></g><rect x="${n(w - pad - 50)}" y="12" width="50" height="50" fill="none" stroke="#111111" stroke-width=".5"/>${body}</svg>`;
}

/* ---------- PDF ---------- */
export const PAPERS = { A4: [210, 297], Letter: [215.9, 279.4], A0: [841, 1189] } as const;
export type Paper = keyof typeof PAPERS;
const PT = 72 / 25.4;
/** Helvetica in a PDF knows Latin letters only. Anything else is dropped rather than printed wrong. */
const plain = (t: string) => t.replace(/[^\x20-\x7e\xa0-\xff]/g, '').replace(/[\\()]/g, '\\$&');

/** Every page at true size, with a frame to line the sheets up by. Blank sheets are left out. */
export function patternPdf(q: SewingPattern, heading: string, paper: Paper, extra: string[] = []): { bytes: Uint8Array; sheets: number; across: number; down: number } {
  const [W, H] = PAPERS[paper], edge = 12, w = W - edge * 2, h = H - edge * 2, across = Math.ceil(q.w / w), down = Math.ceil(q.h / h);
  const pages: string[] = [], text = (x: number, y: number, size: number, t: string, bold = false) => `BT /${bold ? 'B' : 'F'} ${n(size)} Tf 1 0 0 1 ${n(x * PT)} ${n((H - y) * PT)} Tm (${plain(t)}) Tj ET\n`;
  const code = (c: number, r: number) => `${String.fromCharCode(65 + (r % 26))}${r > 25 ? Math.floor(r / 26) : ''}${c + 1}`;
  const used = new Set<string>();
  const ops = (list: FSOp[], x: number, y: number) => {
    let out = '', at = { x: 0, y: 0 };
    const P = (p: { x: number; y: number }) => `${n((p.x + x) * PT)} ${n((H - (p.y + y)) * PT)}`;
    for (const o of list) { if (o.type === 'move') out += `${P(o.to!)} m `; else if (o.type === 'line') out += `${P(o.to!)} l `; else if (o.type === 'curve') out += `${P(o.cp1!)} ${P(o.cp2!)} ${P(o.to!)} c `; else if (o.type === 'close') out += 'h '; if (o.to) at = o.to; }
    void at;
    return out;
  };
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
    const x0 = c * w, y0 = r * h, near = q.pieces.filter((p) => p.x < x0 + w && p.x + p.w > x0 && p.y < y0 + h && p.y + p.h > y0);
    // A sheet that only touches the empty corner of a piece's box is still printed, so the grid stays easy to follow.
    if (!near.length) continue;
    used.add(code(c, r));
    let s = `q ${n(edge * PT)} ${n(edge * PT)} ${n(w * PT)} ${n(h * PT)} re W n\n`;
    for (const p of near) {
      const x = p.x - x0 + edge, y = p.y - y0 + edge;
      for (const l of p.lines) { const g = INK[l.role] === '#111111' ? '0.07 G' : '0.4 G'; s += `${g} ${n(WIDE[l.role] * PT)} w [${DASH[l.role] ? DASH[l.role].split(' ').map((v) => n(+v * PT)).join(' ') : ''}] 0 d ${ops(l.ops, x, y)}S\n`; }
      for (const m of p.marks) {
        const a = (m.at.x + x) * PT, b = (H - m.at.y - y) * PT, e = (m.kind === 'button' ? 4 : 2) * PT, k = e * 0.5523;
        if (m.kind === 'buttonhole') s += `[] 0 d 0.07 G 1.4 w ${n(a)} ${n(b - 6 * PT)} m ${n(a)} ${n(b + 6 * PT)} l S\n`;
        else s += `[] 0 d 0.07 G 0.07 g 1.4 w ${n(a + e)} ${n(b)} m ${n(a + e)} ${n(b + k)} ${n(a + k)} ${n(b + e)} ${n(a)} ${n(b + e)} c ${n(a - k)} ${n(b + e)} ${n(a - e)} ${n(b + k)} ${n(a - e)} ${n(b)} c ${n(a - e)} ${n(b - k)} ${n(a - k)} ${n(b - e)} ${n(a)} ${n(b - e)} c ${n(a + k)} ${n(b - e)} ${n(a + e)} ${n(b - k)} ${n(a + e)} ${n(b)} c ${m.kind === 'button' ? 'S' : 'f'}\n`;
      }
      const l = labelAt(p), size = l.size * PT, put = (t: string, sz: number, off: number, bold: boolean) => {
        const len = t.length * sz * 0.27, a = (l.x + x) * PT, b = (H - l.y - y) * PT;
        s += l.turn ? `BT /${bold ? 'B' : 'F'} ${n(sz)} Tf 0 1 -1 0 ${n(a + off)} ${n(b - len)} Tm (${plain(t)}) Tj ET\n` : `BT /${bold ? 'B' : 'F'} ${n(sz)} Tf 1 0 0 1 ${n(a - len)} ${n(b - off)} Tm (${plain(t)}) Tj ET\n`;
      };
      s += '0 g '; put(p.name, size, 0, true); put(p.cut, size * 0.75, size * 1.2, false);
    }
    s += `Q\n0.6 G 0.4 w [3 3] 0 d ${n(edge * PT)} ${n(edge * PT)} ${n(w * PT)} ${n(h * PT)} re S 0.3 g\n${text(edge, 8, 9, code(c, r), true)}${text(edge + 12, 8, 7, `${heading}. Line up the dashed frames: ${c + 1 < across ? `${code(c + 1, r)} goes to the right` : 'right edge'}, ${r + 1 < down ? `${code(c, r + 1)} goes below` : 'bottom edge'}.`)}`;
    pages.push(s);
  }
  // The first sheet explains the rest and holds the test square.
  let cover = `0 g ${text(edge, 28, 20, heading, true)}${text(edge, 37, 10, `${q.title}. Drafted with FreeSewing (${q.design}).`)}0.07 G 1 w [] 0 d ${n(edge * PT)} ${n((H - 95) * PT)} ${n(50 * PT)} ${n(50 * PT)} re S ${text(edge + 56, 52, 10, 'Print at 100%, with "fit to page" off.', true)}${text(edge + 56, 59, 10, 'This square must measure 5 cm by 5 cm.')}${text(edge + 56, 66, 10, `Seam allowance of ${n(q.seam / 10)} cm is included.`)}${text(edge + 56, 73, 10, `Pattern sheets: ${pages.length}.`)}${text(edge + 56, 80, 10, 'Trim to the dashed frame, then join the sheets.')}`;
  let y = 108;
  const line = (t: string, bold = false) => { for (const row of fold(t, paper === 'A0' ? 200 : 98)) { if (y > H - 45) return; cover += `0 g ${text(edge, y, bold ? 11 : 9.5, row, bold)}`; y += bold ? 6.5 : 5; } };
  line('Pieces', true); for (const p of q.pieces) line(`${p.name}: ${p.cut}`);
  if (extra.length) { y += 3; for (const e of extra) line(e, !e.includes(' ') || e.endsWith(':')); }
  // The map of sheets
  const cell = Math.min(8, 34 / down), mx = W - edge - across * cell, my = H - edge - down * cell;
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) if (used.has(code(c, r))) cover += `0.5 G 0.5 w ${n((mx + c * cell) * PT)} ${n((H - my - (r + 1) * cell) * PT)} ${n(cell * PT)} ${n(cell * PT)} re S 0.2 g ${text(mx + c * cell + cell * 0.2, my + (r + 0.68) * cell, cell * 1.2, code(c, r))}`;
  return { bytes: file([cover, ...pages], W * PT, H * PT, heading), sheets: pages.length + 1, across, down };
}
function fold(t: string, max: number): string[] {
  const out: string[] = []; let row = '';
  for (const w of t.split(' ')) { if (row && row.length + w.length + 1 > max) { out.push(row); row = w; } else row = row ? `${row} ${w}` : w; }
  return row ? [...out, row] : out;
}
function file(pages: string[], w: number, h: number, title: string): Uint8Array {
  // Latin-1 throughout, so offsets are letters.
  const parts: string[] = ['%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'], at: number[] = []; let size = parts[0]!.length;
  const put = (i: number, s: string) => { at[i] = size; const o = `${i} 0 obj\n${s}\nendobj\n`; parts.push(o); size += o.length; };
  const hex = Array.from({ length: title.length }, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('');
  put(1, '<</Type/Catalog/Pages 2 0 R>>');
  put(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}]>>`);
  put(3, `<</Title<FEFF${hex}>/Producer(Fashion Line)>>`);
  put(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>');
  put(5, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  pages.forEach((s, i) => { put(6 + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(w)} ${n(h)}]/Resources<</Font<</F 4 0 R/B 5 0 R>>>>/Contents ${7 + i * 2} 0 R>>`); put(7 + i * 2, `<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
  const start = size, count = 6 + pages.length * 2;
  parts.push(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${count}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${start}\n%%EOF\n`);
  const all = parts.join(''), out = new Uint8Array(all.length);
  for (let i = 0; i < all.length; i++) out[i] = all.charCodeAt(i) & 255;
  return out;
}
