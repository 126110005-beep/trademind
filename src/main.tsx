import { createRoot } from 'react-dom/client';
import { lazy, Suspense, useEffect, useState } from 'react';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import { Shell } from './app/Shell';

const Landing = lazy(() => import('./landing/Landing'));

function Root() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => { setHash(location.hash); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const [, root, page] = hash.split('/');
  return root === 'app' ? <Shell page={page || 'home'} /> : <Suspense fallback={<p className="loading">Loading…</p>}><Landing /></Suspense>;
}
createRoot(document.getElementById('root')!).render(<Root />);
