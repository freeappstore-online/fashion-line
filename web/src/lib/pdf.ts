/** A small PDF writer: one full-page JPEG on each page. */
export interface PdfPage { jpeg: Uint8Array; pixels: [number, number]; points: [number, number] }

export function makePdf(pages: PdfPage[], title: string): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (data: string | Uint8Array) => { const b = typeof data === 'string' ? enc.encode(data) : data; parts.push(b); size += b.length; };
  const object = (n: number, body: () => void) => { offsets[n] = size; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
  // Text in UTF-16 so any brand name reads right.
  const words = `<FEFF${Array.from({ length: title.length }, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
  put('%PDF-1.4\n');
  put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object(1, () => put('<</Type/Catalog/Pages 2 0 R>>'));
  object(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]>>`));
  object(3, () => put(`<</Title${words}/Producer(Fashion Line)>>`));
  pages.forEach((p, i) => {
    const n = 4 + i * 3, [w, h] = p.points;
    const draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    object(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    object(n + 1, () => { put(`<</Type/XObject/Subtype/Image/Width ${p.pixels[0]}/Height ${p.pixels[1]}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpeg.length}>>\nstream\n`); put(p.jpeg); put('\nendstream'); });
    object(n + 2, () => put(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream`));
  });
  const at = size, count = 4 + pages.length * 3;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${count}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${at}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}
