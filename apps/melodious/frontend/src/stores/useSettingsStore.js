import { create } from 'zustand';
import { getStoredApiBase, setApiBase as setGlobalApiBase } from '../utils/api';

const DEFAULT_WALLPAPER = '/assets/images/backgrounds/BG2.jpg';

const readSaved = (key, fallback) => {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
};

export const useSettingsStore = create((set) => ({
  apiBase: getStoredApiBase(),
  wallpaper: readSaved('melodious_wallpaper:v1', DEFAULT_WALLPAPER)?.trim() || DEFAULT_WALLPAPER,
  isOnekoEnabled: (() => {
    try {
      const saved = localStorage.getItem('melodious_oneko:v1');
      return saved ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  })(),
  maxRecents: (() => {
    try {
      const saved = localStorage.getItem('melodious_max_recents:v1');
      return saved ? Number(saved) : 10;
    } catch {
      return 10;
    }
  })(),

  updateApiBase: (value) => {
    const normalized = setGlobalApiBase(value);
    set({ apiBase: normalized });
  },

  updateWallpaper: (value) => {
    try {
      localStorage.setItem('melodious_wallpaper:v1', value);
    } catch {}
    set({ wallpaper: value });
  },

  setIsOnekoEnabled: (val) => {
    set((state) => {
      const next = typeof val === 'function' ? val(state.isOnekoEnabled) : val;
      try {
        localStorage.setItem('melodious_oneko:v1', JSON.stringify(next));
      } catch {}
      return { isOnekoEnabled: next };
    });
  },

  setMaxRecents: (val) => {
    try {
      localStorage.setItem('melodious_max_recents:v1', String(val));
    } catch {}
    set({ maxRecents: val });
  },
}));
