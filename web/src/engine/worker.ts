/** Runs the kitchen away from the page, so buttons stay quick while cloth is falling. */
import type { Spec } from '../lib/model';
import { Kitchen, type Order } from './kitchen';
import { sewing, type Sewing, type SewWant } from '../pattern/sewing';
import type { Paints, Raster, Scan } from './surface';
import type { Stage, View } from './view';

export interface LayerNote { spec: Spec; /** Names of pictures sent earlier. */ print?: string; art?: string; scan?: string }
export type OrderNote = Omit<Order, 'layers'> & { layers: LayerNote[] };
export type Ask =
  | { do: 'keep'; name: string; raster: Raster | Scan }
  | { do: 'shoot'; id: number; order: OrderNote; view: View; w: number; h: number; /** Which steps to show, quickest first. */ stages: Stage[]; sharp: number; /** Small pictures wait until nothing else is asked for. */ low?: boolean }
  | { do: 'sew'; id: number; want: SewWant }
  | { do: 'stop'; id: number };
export type Answer = { id: number; stage: Stage; w: number; h: number; rgba: ArrayBuffer; last: boolean } | { id: number; failed: string } | { id: number; sewn: Sewing };

const shelf = new Map<string, Raster | Scan>(), queue: Extract<Ask, { do: 'shoot' }>[] = [], dead = new Set<number>();
let now: { id: number; low: boolean } | null = null;
class Dropped extends Error {}
const breath = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
const pause = async () => {
  await breath();
  if (now && dead.has(now.id)) throw new Dropped();
  if (now?.low && queue.some((q) => !q.low)) throw new Dropped();
};
const kitchen = new Kitchen(pause);
const post = (a: Answer, move: Transferable[] = []) => (self as unknown as { postMessage: (a: Answer, m: Transferable[]) => void }).postMessage(a, move);

async function run() {
  if (now) return;
  for (;;) {
    const at = queue.findIndex((q) => !q.low), job = queue.splice(at < 0 ? 0 : at, 1)[0];
    if (!job) return;
    if (dead.delete(job.id)) continue;
    now = { id: job.id, low: !!job.low };
    try {
      const pick = (n?: string) => (n ? shelf.get(n) ?? null : null);
      const order: Order = { ...job.order, layers: job.order.layers.map((l) => ({ spec: l.spec, stamp: `${l.print}|${l.art}|${l.scan}`, paints: { print: pick(l.print), art: pick(l.art), scan: pick(l.scan) as Scan | null } satisfies Paints })) };
      for (let i = 0; i < job.stages.length; i++) {
        const stage = job.stages[i]!, last = i === job.stages.length - 1;
        const s = await kitchen.shoot(order, stage, job.view, job.w, job.h, last ? job.sharp : 1);
        await pause();
        post({ id: job.id, stage, w: s.w, h: s.h, rgba: s.rgba.buffer as ArrayBuffer, last }, [s.rgba.buffer as ArrayBuffer]);
      }
    } catch (e) {
      if (!(e instanceof Dropped)) post({ id: job.id, failed: e instanceof Error ? e.message : String(e) });
      else if (!dead.has(job.id)) queue.push(job);
    }
    dead.delete(job.id); now = null;
  }
}
self.onmessage = (e: MessageEvent<Ask>) => {
  const a = e.data;
  if (a.do === 'keep') { shelf.set(a.name, a.raster); if (shelf.size > 60) shelf.delete(shelf.keys().next().value!); return; }
  if (a.do === 'sew') { try { post({ id: a.id, sewn: sewing(a.want) }); } catch (x) { post({ id: a.id, failed: x instanceof Error ? x.message : String(x) }); } return; }
  if (a.do === 'stop') { const at = queue.findIndex((q) => q.id === a.id); if (at >= 0) queue.splice(at, 1); else if (now?.id === a.id) dead.add(a.id); return; }
  queue.push(a); void run();
};
