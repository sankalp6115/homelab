import React, { useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import RightPanel from './RightPanel';

const AnimatedOutlet = () => {
  const o = useOutlet();
  const [outlet] = useState(o);
  return outlet;
};

const Layout = () => {
  const location = useLocation();
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const isTunerPage = location.pathname === '/tuner';

  return (
    <div className="layout-root">
      <Navbar onToggleSidebar={() => setSidebarOpen(!isSidebarOpen)} />
      <div className="whole">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} />
        <main className="main-section" style={isTunerPage ? { padding: '8px 12px' } : undefined}>
          <section className="playlist-container" style={{ position: 'relative', width: '100%', height: '100%' }}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.992 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}
              >
                <AnimatedOutlet />
              </motion.div>
            </AnimatePresence>
          </section>
        </main>
        {!isTunerPage && <RightPanel />}
      </div>
    </div>
  );
};

export default Layout;
