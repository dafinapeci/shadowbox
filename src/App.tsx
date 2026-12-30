import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Sprout } from './disguise/Sprout';
import { useVault } from './state/vault';

// The disguise loads first and alone; everything else loads when it is needed.
const Unlock = lazy(() => import('./vault/Unlock').then((m) => ({ default: m.Unlock })));
const VaultApp = lazy(() => import('./vault/VaultApp').then((m) => ({ default: m.VaultApp })));
const Welcome = lazy(() => import('./pages/Welcome').then((m) => ({ default: m.Welcome })));
const Verify = lazy(() => import('./pages/Verify').then((m) => ({ default: m.Verify })));

function Home() {
  const { screen, session } = useVault();
  useEffect(() => {
    document.title = 'Sprout';
  }, []);
  if (screen === 'vault' && session) return <VaultApp />;
  if (screen === 'unlock' || screen === 'setup') return <Unlock setup={screen === 'setup'} />;
  return <Sprout />;
}

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh' }} />}>
      <Routes>
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Suspense>
  );
}
