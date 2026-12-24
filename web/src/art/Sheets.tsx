import type { Look, Piece, Studio } from '../lib/model';
import { SIZES } from '../lib/model';
import type { Sewing } from '../pattern/sewing';
import { SIZE_NAMES } from '../pattern/sizes';
import { cutOf, measuresOf } from '../engine/cut';
import { outfitOf } from '../lib/outfit';
import { FABRIC_NAMES } from '../lib/styles';
import { clip, wrap } from '../lib/text';
import { colourList, describe, MEASURE_NAMES } from '../lib/words';
import { colourName } from '../lib/colour';
import { frame, GarmentPart } from './Garment';

/* Sheets are always drawn on white paper, whatever the screen theme. */
const INK = '#18191c', SOFT = '#5a5d66', RULE = '#d5d6da', STAGE = '#eeeff1';
type T = { x: number; y: number; size?: number; children: string; soft?: boolean; bold?: boolean; serif?: boolean; end?: boolean; mid?: boolean };
const Text = ({ x, y, size = 13, children, soft, bold, serif, end, mid }: T) => <text x={x} y={y} fontSize={size} fontFamily={serif ? 'Georgia, serif' : 'Helvetica Neue, Arial, sans-serif'} fontWeight={bold ? 700 : 400} fill={soft ? SOFT : INK} textAnchor={end ? 'end' : mid ? 'middle' : 'start'}>{children}</text>;
/** Rendered pictures made ahead of the sheet, by name. Where one is missing the technical drawing is used. */
export type Shots = Record<string, string>;
export const shotName = (id: string, view: 'front' | 'back' = 'front') => `${id}-${view}`;
type G = { piece: Piece; view?: 'front' | 'back'; x: number; y: number; w: number; h: number; uid: string };
const Drawing = ({ piece, view = 'front', x, y, w, h, uid }: G) => (
  <svg x={x} y={y} width={w} height={h} viewBox={frame(piece.spec).join(' ')} preserveAspectRatio="xMidYMid meet"><GarmentPart spec={piece.spec} view={view} part="back" uid={uid} /><GarmentPart spec={piece.spec} view={view} part="front" uid={uid} /></svg>
);
const Garment = ({ shots, ...g }: G & { shots: Shots }) => { const p = shots[shotName(g.piece.id, g.view)]; return p ? <image href={p} x={g.x} y={g.y} width={g.w} height={g.h} preserveAspectRatio="xMidYMid meet" /> : <Drawing {...g} />; };
const brandOf = (s: Studio) => s.brand.trim() || 'My line';
export const PORTRAIT: [number, number] = [794, 1123];
export const LANDSCAPE: [number, number] = [1123, 794];

/** Everything a maker needs for one piece: first how it looks, then how it measures. */
export function SpecSheet({ piece, studio, shots }: { piece: Piece; studio: Studio; shots: Shots }) {
  const [W, H] = LANDSCAPE;
  const facts = describe(piece.spec), colours = colourList(piece.spec), notes = wrap(piece.notes, 44, 9);
  const x = 800, y2 = 118 + facts.length * 21 + 30;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Head piece={piece} studio={studio} />
      <rect x={40} y={96} width={400} height={510} rx="4" fill={STAGE} /><Garment shots={shots} piece={piece} x={44} y={100} w={392} h={502} uid="sheet" />
      {(['front', 'back'] as const).map((view, i) => <g key={view}><rect x={452} y={96 + i * 259} width={324} height={251} rx="4" fill="#fff" stroke={RULE} /><Drawing piece={piece} view={view} x={462} y={102 + i * 259} w={304} h={222} uid={`s${view}`} /><Text x={614} y={338 + i * 259} size={12} mid soft>{view === 'front' ? 'Front' : 'Back'}</Text></g>)}
      <Text x={x} y={106} size={14} bold>Make</Text>
      {facts.map(([k, v], i) => <g key={k + v}><Text x={x} y={130 + i * 21} soft>{k}</Text><Text x={x + 88} y={130 + i * 21}>{clip(v, 30)}</Text></g>)}
      {notes.length > 0 && <g><Text x={x} y={y2 + 12} size={14} bold>Notes</Text>{notes.map((n, i) => <Text key={i} x={x} y={y2 + 34 + i * 17} size={12}>{n}</Text>)}</g>}
      <Text x={40} y={638} size={14} bold>Colours</Text>
      {colours.map(([k, c], i) => <g key={k} transform={`translate(${40 + (i % 5) * 170} ${650 + Math.floor(i / 5) * 46})`}><rect width="34" height="34" rx="4" fill={c} stroke={RULE} /><Text x={42} y={14} size={12}>{k}</Text><Text x={42} y={30} size={11} soft>{`${colourName(c)} ${c}`}</Text></g>)}
      <Text x={40} y={766} size={12} soft>{`Sizes: ${SIZES.filter((s) => piece.sizes.includes(s)).join(', ') || 'to be decided'}${piece.price.trim() ? `     Price: ${clip(piece.price, 24)}` : ''}`}</Text>
      <Text x={W - 40} y={766} size={11} end soft>Made with Fashion Line on FreeAppStore, 1 of 2</Text>
    </svg>
  );
}
const Head = ({ piece, studio }: { piece: Piece; studio: Studio }) => { const [W, H] = LANDSCAPE; return <g><rect width={W} height={H} fill="#fff" /><Text x={40} y={56} size={26} bold>{clip(piece.name, 40)}</Text><Text x={W - 40} y={46} size={15} end bold>{clip(brandOf(studio), 34)}</Text><Text x={W - 40} y={64} size={12} end soft>{clip(`Style ${piece.number}   ${piece.collection}`, 52)}</Text><path d={`M40 78H${W - 40}`} stroke={INK} strokeWidth="1.500" /></g>; };

export function MeasureSheet({ piece, studio, sewn, pattern }: { piece: Piece; studio: Studio; sewn: Sewing | null; /** A picture of the pattern pieces */ pattern?: string }) {
  const [W, H] = LANDSCAPE, list = measuresOf(piece.spec), cut = cutOf(piece.spec), q = sewn?.pattern;
  const cm = (v: number) => (Math.round(v * 10) / 10).toFixed(1), want = SIZE_NAMES.filter((z) => piece.sizes.includes(z)), sizes = sewn ? (want.length ? want : SIZE_NAMES) : (['M'] as const), col = Math.min(56, 392 / sizes.length);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Head piece={piece} studio={studio} />
      <Text x={40} y={110} size={14} bold>Finished garment, cm</Text>
      {sizes.map((z, i) => <Text key={z} x={230 + (i + 1) * col} y={110} size={13} end bold>{z}</Text>)}
      {list.map((m, r) => <g key={m}><path d={`M40 ${120 + r * 26}H${230 + sizes.length * col}`} stroke={RULE} /><Text x={40} y={138 + r * 26}>{MEASURE_NAMES[m]}</Text>{sizes.map((z, i) => <Text key={z} x={230 + (i + 1) * col} y={138 + r * 26} end>{cm(sewn ? sewn.chart[z][m] : cut[m])}</Text>)}</g>)}
      <Text x={40} y={150 + list.length * 26} size={11} soft>Widths go all the way round. Check them on a sample garment.</Text>
      {pattern ? <g><Text x={668} y={110} size={14} bold>Sewing pattern, size M</Text><rect x={668} y={120} width={415} height={360} rx="4" fill="#fff" stroke={RULE} /><image href={pattern} x={674} y={126} width={403} height={348} preserveAspectRatio="xMidYMid meet" /></g> : null}
      {q ? <g><Text x={668} y={506} size={12}>{`${q.pieces.length} pieces, about ${q.cloth} m of cloth ${q.clothWide} cm wide.`}</Text><Text x={668} y={524} size={12} soft>True-size files are in the Pattern view in Studio.</Text>{q.notes.length ? <Text x={668} y={552} size={13} bold>Not in the pattern</Text> : null}{q.notes.flatMap((n) => wrap(n, 68, 3)).slice(0, 11).map((n, i) => <Text key={i} x={668} y={571 + i * 16} size={11.500}>{n}</Text>)}</g> : null}
      <Text x={40} y={766} size={12} soft>{`Fabric: ${FABRIC_NAMES[piece.spec.fabric][0]}`}</Text>
      <Text x={W - 40} y={766} size={11} end soft>{`Made with Fashion Line on FreeAppStore, 2 of 2${q ? '. Pattern by FreeSewing' : ''}`}</Text>
    </svg>
  );
}

/** Pieces side by side, nine to a page, for showing a shop. */
export function LineSheet({ pieces, studio, title, page, pages, shots }: { shots: Shots; pieces: Piece[]; studio: Studio; title: string; page: number; pages: number }) {
  const [W, H] = PORTRAIT;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" />
      <Text x={40} y={62} size={28} bold>{clip(brandOf(studio), 32)}</Text>
      <Text x={W - 40} y={62} size={14} end soft>{clip(title, 36)}</Text>
      <path d={`M40 78H${W - 40}`} stroke={INK} strokeWidth="1.500" />
      {pieces.map((p, i) => {
        const x = 40 + (i % 3) * 244, y = 98 + Math.floor(i / 3) * 326;
        const colours = [...new Set([p.spec.body, p.spec.sleeves, p.spec.trim, ...(p.spec.pattern === 'none' ? [] : [p.spec.patternColour])])].slice(0, 4);
        return (
          <g key={p.id}><rect x={x} y={y} width={226} height={236} rx="6" fill={STAGE} /><Garment shots={shots} piece={p} x={x + 10} y={y + 8} w={206} h={220} uid={`p${i}`} />
            <Text x={x} y={y + 256} size={14} bold>{clip(p.name, 28)}</Text>
            <Text x={x} y={y + 274} size={12} soft>{clip(`Style ${p.number}  ${FABRIC_NAMES[p.spec.fabric][0]}`, 34)}</Text>
            <Text x={x} y={y + 291} size={12} soft>{clip(SIZES.filter((s) => p.sizes.includes(s)).join(' '), 24)}</Text>
            {p.price.trim() && <Text x={x + 226} y={y + 256} size={14} end>{clip(p.price, 10)}</Text>}
            {colours.map((c, j) => <circle key={c} cx={x + 218 - j * 18} cy={y + 282} r="7" fill={c} stroke={RULE} />)}
          </g>
        );
      })}
      <Text x={40} y={H - 26} size={11} soft>Made with Fashion Line on FreeAppStore</Text>
      <Text x={W - 40} y={H - 26} size={11} end soft>{`${page} of ${pages}`}</Text>
    </svg>
  );
}

export function LookPage({ look, studio, number, shots }: { shots: Shots; look: Look; studio: Studio; number?: number }) {
  const [W, H] = PORTRAIT;
  const worn = outfitOf(look, studio.pieces);
  const list = [worn.outer, worn.dress, worn.top, worn.bottom].filter((p): p is Piece => p !== null);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" /><rect x="40" y="40" width={W - 80} height="880" rx="8" fill={STAGE} />
      {shots[shotName(look.id)] ? <image href={shots[shotName(look.id)]} x="44" y="44" width={W - 88} height="872" preserveAspectRatio="xMidYMid meet" /> : list.map((p, i) => <Drawing key={p.id} piece={p} x={70 + (i % 2) * 335} y={70 + Math.floor(i / 2) * 420} w={320} h={400} uid={`l${i}`} />)}
      <Text x={40} y={962} size={26} bold>{clip(look.name || (number ? `Look ${number}` : 'Look'), 34)}</Text>
      <Text x={W - 40} y={962} size={14} end soft>{clip(brandOf(studio), 30)}</Text>
      {list.map((p, i) => <g key={p.id}><Text x={40} y={990 + i * 21} size={14}>{clip(p.name, 48)}</Text><Text x={W - 40} y={990 + i * 21} size={13} end soft>{`Style ${p.number}${p.price.trim() ? `   ${clip(p.price, 14)}` : ''}`}</Text></g>)}
      <Text x={40} y={H - 26} size={11} soft>Made with Fashion Line on FreeAppStore</Text>
    </svg>
  );
}

export function Cover({ studio, pieces, title, shots }: { shots: Shots; studio: Studio; pieces: Piece[]; title: string }) {
  const [W, H] = PORTRAIT;
  const name = wrap(brandOf(studio), 16, 3);
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect width={W} height={H} fill="#fff" />
      {pieces.slice(0, 4).map((p, i) => <g key={p.id}><rect x={40 + (i % 2) * 362} y={40 + Math.floor(i / 2) * 362} width="352" height="352" rx="8" fill={STAGE} /><Garment shots={shots} piece={p} x={60 + (i % 2) * 362} y={56 + Math.floor(i / 2) * 362} w={312} h={320} uid={`c${i}`} /></g>)}
      {name.map((n, i) => <Text key={i} x={40} y={840 + i * 62} size={58} bold>{n}</Text>)}
      {wrap(studio.tagline, 60, 2).map((n, i) => <Text key={n} x={40} y={840 + name.length * 62 - 12 + i * 22} size={17} soft>{n}</Text>)}
      <Text x={40} y={H - 40} size={15}>{clip(title, 60)}</Text>
      <Text x={W - 40} y={H - 40} size={15} end soft>{new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
    </svg>
  );
}

/** One garment on its own, on a plain backdrop or none. */
export function Picture({ piece, view, plain, shots }: { shots: Shots; piece: Piece; view: 'front' | 'back'; plain: boolean }) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">{plain ? null : <rect width="1080" height="1350" fill={STAGE} />}<Garment shots={shots} piece={piece} view={view} x={0} y={0} w={1080} h={1350} uid="pic" /></svg>;
}
