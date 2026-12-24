/** Breaks words into lines of about `max` letters, for drawing text on a sheet. */
export function wrap(text: string, max: number, lines = 6): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    let row = '';
    for (const raw of para.split(/\s+/).filter(Boolean)) {
      // A word longer than the line, or a language without spaces, is cut to fit.
      for (const word of raw.length > max ? raw.match(new RegExp(`.{1,${max}}`, 'gsu')) ?? [raw] : [raw]) {
        if (row && row.length + 1 + word.length > max) { out.push(row); row = word; } else row = row ? `${row} ${word}` : word;
      }
    }
    if (row) out.push(row);
  }
  if (out.length > lines) return [...out.slice(0, lines - 1), `${out[lines - 1]!.slice(0, max - 1)}…`];
  return out;
}
export const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
export const slug = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 50) || 'fashion-line';
