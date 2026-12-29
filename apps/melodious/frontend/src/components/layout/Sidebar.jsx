import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';

const MENU_ITEMS = [
  { to: '/explore', label: 'Explore', icon: '/assets/images/ui/cd.png' },
  { to: '/', label: 'Playlists', icon: '/assets/images/ui/playlist.png' },
  { to: '/artists', label: 'Artists', icon: '/assets/images/ui/mic.png' },
];

const LIBRARY_ITEMS = [
  { to: '/recent', label: 'Recent', icon: '/assets/images/ui/recent.png' },
  { to: '/favourites', label: 'Favourites', icon: '/assets/images/ui/heart.png' },
  { to: '/upload', label: 'Upload', icon: '/assets/images/ui/upload.png' },
  { to: '/tuner', label: 'Tuner', lucide: SlidersHorizontal },
  { to: '/settings', label: 'Settings', icon: '/assets/images/ui/settings.png' },
];

const SidebarLink = ({ item, isActive, onClick }) => {
  const IconComp = item.lucide;
  return (
    <motion.div whileHover={{ x: 4 }} whileTap={{ scale: 0.97 }} transition={{ duration: 0.14 }}>
      <NavLink
        className="left-menu-option"
        to={item.to}
        onClick={onClick}
        style={{ position: 'relative' }}
      >
        {isActive && (
          <motion.span
            layoutId="sidebar-active-pill"
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '10px',
              background: 'linear-gradient(90deg, rgba(0, 210, 255, 0.22), rgba(0, 210, 255, 0.05))',
              borderLeft: '3px solid #00d2ff',
              boxShadow: 'inset 0 0 12px rgba(0, 210, 255, 0.15)',
              zIndex: 0,
              pointerEvents: 'none',
            }}
          />
        )}
        <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center' }}>
          {IconComp ? (
            <IconComp size={18} style={{ marginRight: '10px', opacity: 0.9, flexShrink: 0 }} />
          ) : (
            <img src={item.icon} alt="ui" />
          )}
          {item.label}
        </span>
      </NavLink>
    </motion.div>
  );
};

const Sidebar = ({ isOpen, onClose }) => {
  const location = useLocation();
  const [greeting, setGreeting] = useState('');
  const [name] = useState('Sankalp');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) setGreeting('Good Morning');
    else if (hour >= 12 && hour < 18) setGreeting('Good Afternoon');
    else setGreeting('Good Evening');
  }, []);

  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}
      <section className={`left-section ${isOpen ? 'open' : ''}`}>
        <button type="button" className="sidebar-close-btn" onClick={onClose} aria-label="Close Menu">
          &times;
        </button>
        <div className="greeting-div">
          <h1 className="greeting">{greeting} <br /> {name}</h1>
          <span>What do you want to hear today ?</span>
        </div>

        <h4 className="left-menu-heading">Menu</h4>
        {MENU_ITEMS.map((item) => (
          <SidebarLink
            key={item.to}
            item={item}
            isActive={location.pathname === item.to}
            onClick={onClose}
          />
        ))}

        <h4 className="left-menu-heading">Library</h4>
        {LIBRARY_ITEMS.map((item) => (
          <SidebarLink
            key={item.to}
            item={item}
            isActive={location.pathname === item.to}
            onClick={onClose}
          />
        ))}
      </section>
    </>
  );
};

export default Sidebar;
