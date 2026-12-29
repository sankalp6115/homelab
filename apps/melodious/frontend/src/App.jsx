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

const RouteCurtain = ({ routeKey }) => {
  const isFirstRender = React.useRef(true);
  const [curtainKey, setCurtainKey] = React.useState(null);

  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setCurtainKey(routeKey + '-' + Date.now());
  }, [routeKey]);

  return (
    <AnimatePresence>
      {curtainKey && (
        <motion.div
          key={curtainKey}
          initial={{
            x: '-115%',
            borderTopRightRadius: '50% 60%',
            borderBottomRightRadius: '50% 60%',
            borderTopLeftRadius: '0%',
            borderBottomLeftRadius: '0%',
          }}
          animate={{
            x: ['-115%', '0%', '115%'],
            borderTopRightRadius: ['50% 60%', '0%', '0%'],
            borderBottomRightRadius: ['50% 60%', '0%', '0%'],
            borderTopLeftRadius: ['0%', '0%', '50% 60%'],
            borderBottomLeftRadius: ['0%', '0%', '50% 60%'],
          }}
          transition={{
            duration: 0.62,
            times: [0, 0.45, 1],
            ease: [0.76, 0, 0.24, 1],
          }}
          onAnimationComplete={() => setCurtainKey(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            pointerEvents: 'none',
            background: 'linear-gradient(135deg, #070b14 0%, #0f172a 55%, #1e293b 100%)',
            boxShadow: '0 0 60px rgba(0, 210, 255, 0.18)',
            willChange: 'transform, border-radius',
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
      <RouteCurtain routeKey={location.pathname} />
      <div style={{ position: 'relative', flex: 1, width: '100%', overflow: 'hidden' }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeInOut' }}
            style={{ width: '100%', height: '100%' }}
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
