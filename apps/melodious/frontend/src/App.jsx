import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import AudioEngine from './components/player/AudioEngine';
import Layout from './components/layout/Layout';
import Oneko from './components/shared/Oneko.jsx';

import Home from './pages/Home';
import Explore from './pages/Explore';
import Playlists from './pages/Playlists';
import Artists from './pages/Artists';
import Settings from './pages/Settings';
import PlaylistDetail from './pages/PlaylistDetail';
import ArtistDetail from './pages/ArtistDetail';
import Recent from './pages/Recent';
import Upload from './pages/Upload';
import Favourites from './pages/Favourites';
const Tuner = lazy(() => import('./pages/Tuner'));

// Components
const PlayerControl = lazy(() => import('./components/player/PlayerControl'));
const EasterEggs = lazy(() => import('./components/shared/EasterEggs'));
const ContextMenu = lazy(() => import('./components/shared/ContextMenu'));

const Loading = () => <div className="loading-screen">Loading Melodious…</div>;

const RouteProgressSweep = ({ routeKey }) => {
  const isFirstRender = React.useRef(true);
  const [sweepKey, setSweepKey] = React.useState(null);

  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setSweepKey(routeKey + '-' + Date.now());
  }, [routeKey]);

  return (
    <AnimatePresence>
      {sweepKey && (
        <motion.div
          key={sweepKey}
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: [0, 1, 1], opacity: [1, 1, 0] }}
          transition={{ duration: 0.45, times: [0, 0.65, 1], ease: [0.22, 1, 0.36, 1] }}
          onAnimationComplete={() => setSweepKey(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            height: '2.5px',
            transformOrigin: 'left center',
            background: 'linear-gradient(90deg, #00d2ff, #7beaff, #ff4ecd)',
            boxShadow: '0 0 12px rgba(0, 210, 255, 0.85)',
            zIndex: 9999,
            pointerEvents: 'none',
          }}
        />
      )}
    </AnimatePresence>
  );
};

const AnimatedRoutes = () => {
  const location = useLocation();
  return (
    <>
      <RouteProgressSweep routeKey={location.pathname} />
      <div style={{ position: 'relative', flex: 1, width: '100%', overflow: 'hidden' }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12, scale: 0.988 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.992 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ width: '100%', height: '100%', willChange: 'transform, opacity' }}
          >
            <Routes location={location}>
              <Route path="/" element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="explore" element={<Explore />} />
                <Route path="playlist/:id" element={<PlaylistDetail />} />
                <Route path="artist/:id" element={<ArtistDetail />} />
                <Route path="playlists" element={<Playlists />} />
                <Route path="artists" element={<Artists />} />
                <Route path="settings" element={<Settings />} />
                <Route path="recent" element={<Recent />} />
                <Route path="favourites" element={<Favourites />} />
                <Route path="upload" element={<Upload />} />
                <Route path="tuner" element={<Tuner />} />
              </Route>
            </Routes>
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  );
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AudioEngine />
      <BrowserRouter>
        <div className="app-container" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
          <Suspense fallback={<Loading />}>
            <AnimatedRoutes />
            <ContextMenu />
            <PlayerControl />
            <Oneko />
            <EasterEggs />
          </Suspense>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
