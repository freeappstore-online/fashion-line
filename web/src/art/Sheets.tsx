import type { Look, Piece, Studio } from '../lib/model';
import { SIZES } from '../lib/model';
import { draw } from '../lib/shape';
import { clip, wrap } from '../lib/text';
import { colourList, describe } from '../lib/words';
import { colourName } from '../lib/colour';
import { Dressed, FIGURE_BOX } from './Figure';
import { frame, GarmentPart } from './Garment';

/* Sheets are always drawn on white paper, whatever the screen theme. */
const SERIF = "Georgia, 'Times New Roman', serif", SANS = "'Helvetica Neue', Arial, sans-serif";
const INK = '#1f1b24', SOFT = '#6b6573', RULE = '#d8d3dc', STAGE = '#f1eff3';
type T = { x: number; y: number; size?: number; children: string; soft?: boolean; bold?: boolean; serif?: boolean; end?: boolean; mid?: boolean };
const Text = ({ x, y, size = 13, children, soft, bold, serif, end, mid }: T) => <text x={x} y={y} fontSize={size} fontFamily={serif ? SERIF : SANS} fontWeight={bold ? 700 : 400} fill={soft ? SOFT : INK} textAnchor={end ? 'end' : mid ? 'middle' : 'start'}>{children}</text>;
const Garment = ({ piece, view = 'front', x, y, w, h, uid }: { piece: Piece; view?: 'front' | 'back'; x: number; y: number; w: number; h: number; uid: string }) => (
  <svg x={x} y={y} width={w} height={h} viewBox={frame(piece.spec).join(' ')} preserveAspectRatio="xMidYMid meet"><GarmentPart spec={piece.spec} view={view} part="back" uid={uid} /><GarmentPart spec={piece.spec} view={view} part="front" uid={uid} /></svg>
);
const brandOf = (s: Studio) => s.brand.trim() || 'My line';
export const PORTRAIT: [number, number] = [794, 1123];
export const LANDSCAPE: [number, number] = [1123, 794];

/** Everything a maker needs for one piece. */
export function SpecSheet({ piece, studio }: { piece: Piece; studio: Studio }) {
  const [W, H] = LANDSCAPE;
  const sizes = draw(piece.spec).sizes;
  const facts = describe(piece.spec), colours = colourList(piece.spec);
  const notes = wrap(piece.notes, 44, 6);
  const x = 742;
  const y2 = 118 + facts.length * 21 + 26, y3 = y2 + 14 + sizes.length * 21 + 32;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" />
      <Text x={40} y={56} size={26} serif bold>{clip(piece.name, 40)}</Text>
      <Text x={W - 40} y={46} size={15} end bold>{clip(brandOf(studio), 34)}</Text>
      <Text x={W - 40} y={64} size={12} end soft>{clip(`Style ${piece.number}   ${piece.collection}`, 52)}</Text>
      <path d={`M40 78H${W - 40}`} stroke={INK} strokeWidth="1.500" />
      {(['front', 'back'] as const).map((view, i) => (
        <g key={view}><rect x={40 + i * 344} y={96} width={332} height={500} rx="6" fill={STAGE} /><Garment piece={piece} view={view} x={52 + i * 344} y={106} w={308} h={452} uid={`s${view}`} /><Text x={206 + i * 344} y={584} size={13} mid soft>{view === 'front' ? 'Front' : 'Back'}</Text></g>
      ))}
      <Text x={x} y={106} size={14} bold>Make</Text>
      {facts.map(([k, v], i) => <g key={k + v}><Text x={x} y={130 + i * 21} soft>{k}</Text><Text x={x + 88} y={130 + i * 21}>{clip(v, 34)}</Text></g>)}
      <Text x={x} y={y2 + 12} size={14} bold>Sample size, about (cm)</Text>
      {sizes.map(([k, v], i) => <g key={k}><Text x={x} y={y2 + 36 + i * 21} soft>{k}</Text><Text x={W - 40} y={y2 + 36 + i * 21} end>{String(v)}</Text></g>)}
      <Text x={x} y={y3 + 14} size={11} soft>Read off the drawing. Check on a sample.</Text>
      <Text x={40} y={628} size={14} bold>Colours</Text>
      {colours.map(([k, c], i) => <g key={k} transform={`translate(${40 + (i % 4) * 170} ${642 + Math.floor(i / 4) * 50})`}><rect width="34" height="34" rx="5" fill={c} stroke={RULE} /><Text x={42} y={14} size={12}>{k}</Text><Text x={42} y={30} size={11} soft>{`${colourName(c)} ${c}`}</Text></g>)}
      <Text x={40} y={764} size={12} soft>{`Sizes: ${SIZES.filter((s) => piece.sizes.includes(s)).join(', ') || 'to be decided'}${piece.price.trim() ? `     Price: ${clip(piece.price, 24)}` : ''}`}</Text>
      {notes.length > 0 && <g><Text x={x} y={y3 + 44} size={14} bold>Notes</Text>{notes.map((n, i) => <Text key={i} x={x} y={y3 + 64 + i * 17} size={12}>{n}</Text>)}</g>}
      <Text x={W - 40} y={764} size={11} end soft>Drawn with Fashion Line on FreeAppStore</Text>
    </svg>
  );
}

/** Pieces side by side, nine to a page, for showing a shop. */
export function LineSheet({ pieces, studio, title, page, pages }: { pieces: Piece[]; studio: Studio; title: string; page: number; pages: number }) {
  const [W, H] = PORTRAIT;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" />
      <Text x={40} y={62} size={28} serif bold>{clip(brandOf(studio), 32)}</Text>
      <Text x={W - 40} y={62} size={14} end soft>{clip(title, 36)}</Text>
      <path d={`M40 78H${W - 40}`} stroke={INK} strokeWidth="1.500" />
      {pieces.map((p, i) => {
        const x = 40 + (i % 3) * 244, y = 98 + Math.floor(i / 3) * 326;
        const colours = [...new Set([p.spec.body, p.spec.sleeves, p.spec.trim, ...(p.spec.pattern === 'none' ? [] : [p.spec.patternColour])])].slice(0, 4);
        return (
          <g key={p.id}><rect x={x} y={y} width={226} height={236} rx="6" fill={STAGE} /><Garment piece={p} x={x + 10} y={y + 8} w={206} h={220} uid={`p${i}`} />
            <Text x={x} y={y + 256} size={14} bold>{clip(p.name, 28)}</Text>
            <Text x={x} y={y + 274} size={12} soft>{clip(`Style ${p.number}  ${p.spec.fabric}`, 34)}</Text>
            <Text x={x} y={y + 291} size={12} soft>{clip(SIZES.filter((s) => p.sizes.includes(s)).join(' '), 24)}</Text>
            {p.price.trim() && <Text x={x + 226} y={y + 256} size={14} end>{clip(p.price, 10)}</Text>}
            {colours.map((c, j) => <circle key={c} cx={x + 218 - j * 18} cy={y + 282} r="7" fill={c} stroke={RULE} />)}
          </g>
        );
      })}
      <Text x={40} y={H - 26} size={11} soft>Drawn with Fashion Line on FreeAppStore</Text>
      <Text x={W - 40} y={H - 26} size={11} end soft>{`${page} of ${pages}`}</Text>
    </svg>
  );
}

export const outfitOf = (look: Look, pieces: Piece[]) => {
  const find = (id: string | null) => pieces.find((p) => p.id === id) ?? null;
  return { top: find(look.top), bottom: find(look.bottom), dress: find(look.dress), outer: find(look.outer) };
};
const specs = (o: ReturnType<typeof outfitOf>) => ({ top: o.top?.spec, bottom: o.bottom?.spec, dress: o.dress?.spec, outer: o.outer?.spec });

export function LookPage({ look, studio, number }: { look: Look; studio: Studio; number?: number }) {
  const [W, H] = PORTRAIT;
  const worn = outfitOf(look, studio.pieces);
  const list = [worn.outer, worn.dress, worn.top, worn.bottom].filter((p): p is Piece => p !== null);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" /><rect x="40" y="40" width={W - 80} height="880" rx="8" fill={STAGE} />
      <svg x="60" y="56" width={W - 120} height="850" viewBox={FIGURE_BOX}><Dressed person={look} outfit={specs(worn)} tucked={look.tucked} uid="look" /></svg>
      <Text x={40} y={962} size={26} serif bold>{clip(look.name || (number ? `Look ${number}` : 'Look'), 34)}</Text>
      <Text x={W - 40} y={962} size={14} end soft>{clip(brandOf(studio), 30)}</Text>
      {list.map((p, i) => <g key={p.id}><Text x={40} y={990 + i * 21} size={14}>{clip(p.name, 48)}</Text><Text x={W - 40} y={990 + i * 21} size={13} end soft>{`Style ${p.number}${p.price.trim() ? `   ${clip(p.price, 14)}` : ''}`}</Text></g>)}
      <Text x={40} y={H - 26} size={11} soft>Drawn with Fashion Line on FreeAppStore</Text>
    </svg>
  );
}

export function Cover({ studio, pieces, title }: { studio: Studio; pieces: Piece[]; title: string }) {
  const [W, H] = PORTRAIT;
  const name = wrap(brandOf(studio), 16, 3);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" />
      {pieces.slice(0, 4).map((p, i) => <g key={p.id}><rect x={40 + (i % 2) * 362} y={40 + Math.floor(i / 2) * 362} width="352" height="352" rx="8" fill={STAGE} /><Garment piece={p} x={60 + (i % 2) * 362} y={56 + Math.floor(i / 2) * 362} w={312} h={320} uid={`c${i}`} /></g>)}
      {name.map((n, i) => <Text key={i} x={40} y={840 + i * 62} size={58} serif bold>{n}</Text>)}
      {wrap(studio.tagline, 60, 2).map((n, i) => <Text key={n} x={40} y={840 + name.length * 62 - 12 + i * 22} size={17} soft>{n}</Text>)}
      <Text x={40} y={H - 40} size={15}>{clip(title, 60)}</Text>
      <Text x={W - 40} y={H - 40} size={15} end soft>{new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
    </svg>
  );
}

/** One garment on its own, on a plain backdrop or none. */
export function Picture({ piece, view, plain }: { piece: Piece; view: 'front' | 'back'; plain: boolean }) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">{plain ? null : <rect width="1080" height="1350" fill={STAGE} />}<Garment piece={piece} view={view} x={70} y={70} w={940} h={1210} uid="pic" /></svg>;
}
