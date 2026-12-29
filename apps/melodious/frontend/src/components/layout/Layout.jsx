import React, { useState } from 'react';
import { useLocation, Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import RightPanel from './RightPanel';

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
            <Outlet />
          </section>
        </main>
        {!isTunerPage && <RightPanel />}
      </div>
    </div>
  );
};

export default Layout;
