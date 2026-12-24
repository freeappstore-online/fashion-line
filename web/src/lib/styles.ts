/** The library of established garment styles and cloths. Shapes are common to the trade; names are plain descriptions. */
import { IDEAS, type Kind, type Spec, START } from './model';

const c = (body: string, trim = body, detail = '#1b1a20') => ({ body, sleeves: body, trim, detail });
export interface Style { id: string; name: string; spec: Spec }
const make = (kind: Kind, list: [string, string, Partial<Spec>][]): Style[] => list.map(([id, name, p]) => ({ id, name, spec: { ...START[kind], ...p } }));
const INK = '#22242c', NAVY = '#26314a', SAND = '#cdb892', GREY = '#8f9095';

export const STYLES: Record<Kind, Style[]> = {
  tee: make('tee', [
    ['tee-classic', 'Classic crew', {}],
    ['tee-boxy', 'Boxy heavyweight', { fit: 0.75, length: 0.33, sleeve: 0.24, sleeveWidth: 0.75, ...c('#2c2d31') }],
    ['tee-v', 'Fitted V-neck', { fit: 0.08, neck: 'v', length: 0.36, ...c('#b9c3cc') }],
    ['tee-long', 'Long sleeve', { sleeve: 1, sleeveWidth: 0.3, fit: 0.25, ...c(NAVY) }],
    ['tee-breton', 'Striped boat neck', { neck: 'boat', sleeve: 0.72, pattern: 'breton', patternColour: '#24365e', patternScale: 0.35 }],
    ['tee-tank', 'Sleeveless vest', { sleeve: 0, neck: 'scoop', fit: 0.1, ...c('#ffffff') }],
  ]),
  shirt: make('shirt', [
    ['shirt-classic', 'Classic button-up', {}],
    ['shirt-over', 'Oversized poplin', { fit: 0.85, length: 0.62, sleeveWidth: 0.6, ...c('#ffffff', '#ffffff', '#ffffff') }],
    ['shirt-camp', 'Short-sleeve holiday', { sleeve: 0.18, sleeveWidth: 0.7, fit: 0.65, hem: 'plain', length: 0.4, fabric: 'linen', ...c('#e7dcc3', '#e7dcc3', '#a08d68') }],
    ['shirt-band', 'Stand-collar linen', { neck: 'band', fabric: 'linen', front: 'half', ...c('#a9b7a2', '#a9b7a2', '#f1ead9') }],
    ['shirt-work', 'Denim work shirt', { fabric: 'denim', pocket: 'patch', fit: 0.5, ...c('#5b7ba3', '#5b7ba3', '#e9e2d2') }],
    ['shirt-blouse', 'Silk blouse', { fabric: 'silk', sleeveStyle: 'bell', pocket: 'none', hem: 'plain', length: 0.42, topstitch: false, ...c('#ead7cf', '#ead7cf', '#ead7cf') }],
  ]),
  jumper: make('jumper', [
    ['jumper-crew', 'Crew jumper', {}],
    ['jumper-roll', 'Roll neck', { neck: 'roll', fit: 0.2, ...c('#e9e2d4') }],
    ['jumper-cardigan', 'V-neck cardigan', { neck: 'v', front: 'buttons', pocket: 'patch', ...c('#6f7f63', '#6f7f63', '#3a2d22') }],
    ['jumper-vest', 'Knitted vest', { sleeve: 0, neck: 'v', fit: 0.4, length: 0.36, ...c('#7a4a2b', '#e9e2d4') }],
    ['jumper-chunky', 'Oversized knit', { fit: 1, sleeveWidth: 0.95, length: 0.6, ...c(GREY) }],
  ]),
  hoodie: make('hoodie', [
    ['hoodie-pull', 'Pullover hoodie', {}],
    ['hoodie-zip', 'Zip hoodie', { front: 'zip', ...c('#3b3d44', '#3b3d44', '#c9ccd6') }],
    ['hoodie-sweat', 'Crew sweatshirt', { neck: 'crew', pocket: 'none', ...c('#b9babd') }],
    ['hoodie-crop', 'Cropped hoodie', { length: 0.12, fit: 0.65, ...c('#c9b8e6', '#c9b8e6', '#ffffff') }],
  ]),
  jacket: make('jacket', [
    ['jacket-denim', 'Denim jacket', {}],
    ['jacket-bomber', 'Leather bomber', { neck: 'band', front: 'zip', cuff: 'rib', hem: 'rib', fabric: 'leather', pocket: 'none', fit: 0.55, ...c('#4a2c1f', '#4a2c1f', '#c9ccd6') }],
    ['jacket-blazer', 'Tailored blazer', { neck: 'lapel', front: 'buttons', fabric: 'herringbone', length: 0.6, fit: 0.3, topstitch: false, ...c('#5a5d66', '#5a5d66', '#22242c') }],
    ['jacket-double', 'Double-breasted blazer', { neck: 'lapel', front: 'double', length: 0.62, fit: 0.4, fabric: 'cotton', topstitch: false, ...c(NAVY, NAVY, '#c8a24a') }],
    ['jacket-harrington', 'Light zip jacket', { neck: 'collar', front: 'zip', fabric: 'cotton', pocket: 'patch', ...c(SAND, SAND, '#8a6f45') }],
    ['jacket-velvet', 'Velvet dinner jacket', { neck: 'lapel', front: 'buttons', fabric: 'velvet', length: 0.6, fit: 0.28, pocket: 'none', topstitch: false, ...c('#3d1b2c', '#3d1b2c', '#17161c') }],
  ]),
  coat: make('coat', [
    ['coat-double', 'Double-breasted overcoat', {}],
    ['coat-tweed', 'Wool tweed coat', { fabric: 'tweed', front: 'buttons', length: 0.45, ...c('#8b8377', '#8b8377', '#3a2d22') }],
    ['coat-single', 'Single-breasted topcoat', { front: 'buttons', fabric: 'herringbone', length: 0.5, fit: 0.4, ...c('#54575f', '#54575f', '#1b1a20') }],
    ['coat-belt', 'Belted trench', { waist: 'belt', length: 0.6, topstitch: true, ...c(SAND, SAND, '#4a3422') }],
    ['coat-open', 'Long open coat', { front: 'open', length: 0.8, fit: 0.7, ...c('#7a8c9e') }],
  ]),
  dress: make('dress', [
    ['dress-tea', 'Fit and flare', {}],
    ['dress-shift', 'Sleeveless shift', { sleeve: 0, neck: 'crew', waist: 'none', fit: 0.3, flare: 0.08, length: 0.25, ...c('#c4485f') }],
    ['dress-slip', 'Silk column', { sleeve: 0, neck: 'scoop', waist: 'none', fabric: 'silk', length: 0.9, flare: 0.14, ...c('#2b2f3a') }],
    ['dress-shirt', 'Shirt dress', { neck: 'collar', front: 'buttons', sleeveStyle: 'set', sleeve: 0.55, cuff: 'button', waist: 'belt', fit: 0.3, length: 0.5, flare: 0.3, fabric: 'linen', ...c('#a9b7a2', '#a9b7a2', '#f1ead9') }],
    ['dress-gathered', 'Gathered midi', { pleats: 'gathered', length: 0.65, flare: 0.6, neck: 'v', ...c('#e8c3a4') }],
    ['dress-knit', 'Knitted dress', { fabric: 'knit', neck: 'roll', sleeve: 1, sleeveStyle: 'set', waist: 'none', flare: 0.05, length: 0.45, ...c('#6b5b53') }],
  ]),
  skirt: make('skirt', [
    ['skirt-pleat', 'Knife pleat', {}],
    ['skirt-aline', 'A-line', { pleats: 'none', flare: 0.35, length: 0.42, fabric: 'corduroy', ...c('#8a5a34') }],
    ['skirt-pencil', 'Pencil', { pleats: 'none', flare: 0, length: 0.48, slit: true, ...c(INK) }],
    ['skirt-circle', 'Full circle', { pleats: 'none', flare: 1, length: 0.55, ...c('#2f6b5e') }],
    ['skirt-gather', 'Gathered maxi', { pleats: 'gathered', flare: 0.6, length: 0.92, waist: 'elastic', fabric: 'linen', ...c('#e7dcc3') }],
    ['skirt-button', 'Button-front denim', { pleats: 'none', flare: 0.2, length: 0.3, front: 'buttons', fabric: 'denim', topstitch: true, ...c('#47658c', '#47658c', '#c39a6b') }],
  ]),
  trousers: make('trousers', [
    ['trousers-tailored', 'Tailored straight', {}],
    ['trousers-jeans', 'Straight jeans', { fabric: 'denim', crease: false, topstitch: true, legWidth: 0.35, legFlare: 0.4, ...c('#3f5b80', '#3f5b80', '#c39a6b') }],
    ['trousers-slim', 'Slim taper', { legWidth: 0.08, legFlare: 0.12, crease: false, ...c('#5a5648') }],
    ['trousers-wide', 'Wide leg', { legWidth: 0.9, legFlare: 0.65, rise: 0.9, fabric: 'linen', ...c('#e9e2d2', '#e9e2d2', '#a08d68') }],
    ['trousers-flare', 'Flared', { legWidth: 0.2, legFlare: 0.95, rise: 0.7, crease: false, fabric: 'corduroy', ...c('#7a4a2b') }],
    ['trousers-cargo', 'Cargo', { legPocket: 'cargo', legWidth: 0.6, legFlare: 0.3, crease: false, topstitch: true, ...c('#6b6a4d', '#6b6a4d', '#2f2f24') }],
    ['trousers-jogger', 'Jogger', { fabric: 'fleece', waist: 'elastic', hem: 'rib', legWidth: 0.4, legFlare: 0.3, crease: false, length: 0.97, ...c('#9a9ba0') }],
  ]),
  shorts: make('shorts', [
    ['shorts-chino', 'Chino shorts', {}],
    ['shorts-bermuda', 'Bermuda', { length: 0.6, legWidth: 0.35, crease: true, ...c(NAVY) }],
    ['shorts-running', 'Short sports', { length: 0.02, waist: 'elastic', legPocket: 'none', fabric: 'silk', legWidth: 0.8, ...c('#2f6b5e', '#ffffff') }],
    ['shorts-cargo', 'Cargo shorts', { length: 0.42, legPocket: 'cargo', topstitch: true, ...c('#6b6a4d', '#6b6a4d', '#2f2f24') }],
  ]),
};
export const DESIGNS: Style[] = IDEAS.map((i, n) => ({ id: `idea-${n}`, name: i.name, spec: i.spec }));

export const FABRIC_NAMES: Record<Spec['fabric'], [string, string]> = {
  cotton: ['Cotton', 'Smooth and matt'], linen: ['Linen', 'Slubby, creases softly'], denim: ['Denim', 'Heavy twill'], knit: ['Rib knit', 'Thick and stretchy'], corduroy: ['Corduroy', 'Upright cords'], leather: ['Leather', 'Grainy, with a sheen'],
  silk: ['Silk satin', 'Thin, falls and shines'], fleece: ['Sweatshirt fleece', 'Soft and full'], tweed: ['Wool tweed', 'Keeps its own colours'], velvet: ['Velvet', 'Deep pile'], herringbone: ['Herringbone wool', 'Suiting weight'], own: ['My own cloth', 'From your photo'],
};
