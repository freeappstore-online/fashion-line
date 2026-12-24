import { initApp } from '@freeappstore/sdk';
import { type NavItem, Shell } from '@freeappstore/sdk/ui';
import { lazy, Suspense, useEffect, useState } from 'react';
import { redo, start, undo, useStudio } from './lib/store';
import { Line } from './screens/Line';
import { Looks } from './screens/Looks';
import { Studio } from './screens/Studio';
import { Icon, IconButton, ICONS } from './ui';

const Credits = lazy(() => import('./screens/Credits'));
export const fas = initApp({ appId: 'fashion-line' });

const nav: NavItem[] = [
  { label: 'Studio', href: '/', title: 'Fashion Line', icon: <Icon d={ICONS.studio} /> },
  { label: 'My line', href: '/line', title: 'My line | Fashion Line', icon: <Icon d={ICONS.line} /> },
  { label: 'Looks', href: '/looks', title: 'Looks | Fashion Line', icon: <Icon d={ICONS.looks} /> },
];

export default function App() {
  const [path, setPath] = useState(location.pathname);
  const { status, saving, past, future } = useStudio();
  useEffect(() => { void start(); }, []);
  useEffect(() => {
    const sync = () => setPath(location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const go = (href: string) => { history.pushState(null, '', href); setPath(location.pathname); window.scrollTo({ top: 0 }); };
  const studio = path !== '/line' && path !== '/looks' && path !== '/credits';
  useEffect(() => {
    if (!studio) return;
    const keys = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).matches?.('input[type="text"], textarea')) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [studio]);
  return (
    <Shell
      app={fas}
      appName="Fashion Line"
      nav={nav}
      navPlacement="bottom"
      onNavigate={go}
      headerActions={studio ? <><IconButton icon={ICONS.undo} label="Undo" disabled={past.length === 0} onClick={undo} /><IconButton icon={ICONS.redo} label="Redo" disabled={future.length === 0} onClick={redo} /></> : undefined}
      about={<>Design your own line of clothing on a 3D mannequin, with real sewing patterns, cm measurements and real fabrics. Make lookbooks, spec sheets and patterns that print at true size. No account, no adverts and no tracking. Your designs stay on this device. Patterns by FreeSewing, fabric scans by Poly Haven: <a href="/credits">libraries and credits</a>. More free apps at <a href="https://freeappstore.online">freeappstore.online</a>.</>}
    >
      {status === 'unreadable' ? <p role="alert" className="m-0 bg-warning-soft px-4 py-2 text-center text-base">Your saved line could not be read on this device. You can design, but nothing from this visit will be saved. Nothing old was written over.</p>
        : !saving ? <p role="alert" className="m-0 bg-warning-soft px-4 py-2 text-center text-base">Your last change could not be saved on this device. Make a backup file in My line to keep it.</p> : null}
      {status === 'loading' ? <p className="p-6 text-center text-base text-muted">Opening your studio…</p> : path === '/line' ? <Line go={go} /> : path === '/looks' ? <Looks go={go} /> : path === '/credits' ? <Suspense fallback={null}><Credits /></Suspense> : <Studio go={go} />}
    </Shell>
  );
}
