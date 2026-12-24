import { useToast } from '@freeappstore/sdk/ui';
import { useState } from 'react';

type Made = { blob: Blob; name: string };
/** Runs an export with a busy state and says how it went. */
export function useExport() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (make: () => Promise<Made>) => {
    if (busy) return;
    setBusy(true);
    try {
      const { deliver } = await import('./deliver');
      const { blob, name } = await make();
      const how = await deliver(blob, name);
      if (how !== 'cancelled') toast.show(how === 'shared' ? 'Shared' : `Saved ${name}`, { variant: 'success' });
    } catch { toast.show('That file could not be made. Try again, or try fewer pieces.', { variant: 'error' }); }
    setBusy(false);
  };
  const run = (make: (x: typeof import('./export')) => Promise<Made>) => save(async () => make(await import('./export')));
  return { busy, run, save };
}
