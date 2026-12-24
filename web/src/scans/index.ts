import type { Spec } from '../lib/model';
import type { Raster, Scan } from '../engine/surface';

/** Real cloth, photographed and measured. Every scan is CC0, so it may be used in anything you make. */
export interface Library { name: string; by: string; page: string; wide: number; tall: number; dye: number; load: () => Promise<Pictures> }
interface Pictures { colour: Blob; normal: Blob }
/** Each scan comes as a small 3D file. Only its two pictures are needed: the colour first, then the lean of the threads. */
function unpack(file: string): Pictures {
  const all = Uint8Array.from(atob(file), (c) => c.charCodeAt(0)), size = new DataView(all.buffer).getUint32(12, true);
  const list = JSON.parse(new TextDecoder().decode(all.subarray(20, 20 + size))) as { images: { bufferView: number; mimeType: string }[]; bufferViews: { byteOffset?: number; byteLength: number }[] };
  const picture = (i: number) => { const m = list.images[i]!, v = list.bufferViews[m.bufferView]!, at = 28 + size + (v.byteOffset ?? 0); return new Blob([all.slice(at, at + v.byteLength)], { type: m.mimeType }); };
  return { colour: picture(0), normal: picture(1) };
}
const from = (name: 'linen' | 'leather' | 'tweed' | 'velvet' | 'herringbone') => () => import('../../library/scans.js').then((m) => m[name]()).then((m) => unpack(m.default));
export const SCANS: Partial<Record<Spec['fabric'], Library>> = {
  linen: { name: 'Rough linen', by: 'colormass and Rico Cilliers', page: 'https://polyhaven.com/a/rough_linen', wide: 27.1, tall: 27.1, dye: 1, load: from('linen') },
  leather: { name: 'Brown leather', by: 'Rob Tuytel', page: 'https://polyhaven.com/a/brown_leather', wide: 25, tall: 25, dye: 1, load: from('leather') },
  tweed: { name: 'Wool boucle', by: 'colormass and Rico Cilliers', page: 'https://polyhaven.com/a/wool_boucle', wide: 31.5, tall: 39, dye: 0, load: from('tweed') },
  velvet: { name: 'Velour velvet', by: 'colormass and Rico Cilliers', page: 'https://polyhaven.com/a/velour_velvet', wide: 28.4, tall: 27.35, dye: 1, load: from('velvet') },
  herringbone: { name: 'Poly wool herringbone', by: 'colormass and Rico Cilliers', page: 'https://polyhaven.com/a/poly_wool_herringbone', wide: 27, tall: 27.6, dye: 1, load: from('herringbone') },
};
/** The colour picture and the one that says which way each thread leans become one swatch. */
export function weave(colour: Raster, normal: Raster | null, dye: number, strength = 1): Scan {
  let slope: Int8Array | undefined;
  if (normal && normal.w === colour.w && normal.h === colour.h) {
    slope = new Int8Array(colour.w * colour.h * 2);
    for (let i = 0; i < colour.w * colour.h; i++) { const x = normal.rgba[i * 4]! / 127.5 - 1, y = normal.rgba[i * 4 + 1]! / 127.5 - 1, z = Math.max(0.25, Math.sqrt(Math.max(0, 1 - x * x - y * y))); slope[i * 2] = Math.max(-127, Math.min(127, (-x / z) * 127 * strength)); slope[i * 2 + 1] = Math.max(-127, Math.min(127, (y / z) * 127 * strength)); }
  }
  return { ...colour, slope, dye };
}
