/** The parts of FreeSewing this app uses. */
export interface FSPoint { x: number; y: number }
export interface FSOp { type: 'move' | 'line' | 'curve' | 'close' | 'noop'; to?: FSPoint; cp1?: FSPoint; cp2?: FSPoint }
export interface FSPath { ops: FSOp[]; hidden: boolean; attributes: { list: Record<string, string[]> } }
export interface FSSnippet { def: string; anchor: FSPoint }
export interface FSPart { points: Record<string, FSPoint>; paths: Record<string, FSPath>; snippets: Record<string, FSSnippet>; hidden: boolean; context?: unknown }
export interface FSPattern { draft(): FSPattern; parts: Record<string, FSPart>[]; setStores: { cutlist?: unknown; get(k: string, d?: unknown): unknown }[] }
export type FSDesign = new (settings: { measurements: Record<string, number>; options?: Record<string, unknown>; sa?: number; complete?: boolean; paperless?: boolean; locale?: string; units?: string; only?: string[] }) => FSPattern;
export declare const Brian: FSDesign, Aaron: FSDesign, Teagan: FSDesign, Sven: FSDesign, Simon: FSDesign, Hugo: FSDesign, Huey: FSDesign, Carlton: FSDesign, Carlita: FSDesign, Jaeger: FSDesign, Wahid: FSDesign, Penelope: FSDesign, Sandy: FSDesign, Charlie: FSDesign, Paco: FSDesign, Titan: FSDesign, Breanna: FSDesign, Bella: FSDesign;
export declare const cisFemaleAdult: Record<string, Record<string, number>>, cisMaleAdult: Record<string, Record<string, number>>;
