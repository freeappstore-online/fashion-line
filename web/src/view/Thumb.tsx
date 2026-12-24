import type { Form, Spec } from '../lib/model';
import { START } from '../lib/model';
import { Shot } from './Shot';

const CLOTH: Record<string, string> = { cotton: '#d9dadd', linen: '#d8c9a8', denim: '#47658c', knit: '#c9bfae', corduroy: '#8a5a34', leather: '#5a3524', silk: '#c9a5a0', fleece: '#8f9399', tweed: '#8b8377', velvet: '#5a2540', herringbone: '#6a6d75' };
/** A style from the library, on the chosen figure. */
export const StyleThumb = ({ spec, form }: { spec: Spec; form: Form }) => <Shot specs={[{ ...spec, form }]} form={form} className="h-32 w-full" />;
/** A close look at how a fabric falls. */
export function FabricThumb({ fabric }: { fabric: Spec['fabric'] }) {
  const c = CLOTH[fabric] ?? '#c9c9c9';
  return <Shot close specs={[{ ...START.skirt, form: 'women', pleats: 'none', flare: 0.55, length: 0.5, fabric, body: c, sleeves: c, trim: c }]} className="h-20 w-full overflow-hidden" />;
}
