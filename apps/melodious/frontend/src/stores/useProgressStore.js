import { create } from 'zustand';

export const useProgressStore = create((set) => ({
  currentTime: 0,
  duration: 0,
  setProgress: (currentTime, duration) => set({ currentTime, duration }),
  setCurrentTime: (currentTime) => set({ currentTime }),
}));
