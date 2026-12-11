import { useSyncExternalStore } from 'react';

/**
 * New Year look «Новогодняя ночь» (Orest picked it on 2026-12-11): dark night palette with gold, a blinking garland on
 * top of every screen and falling snow. On by itself from 11 December to 14 January; the player can switch it off in
 * Settings. Development previews: /?ny=1 or /?ny=0.
 */
const KEY = 'wt_ny';
const listeners = new Set<() => void>();

export function newYearSeason(now = new Date()) {
  const m = now.getMonth(), d = now.getDate();
  return (m === 11 && d >= 11) || (m === 0 && d <= 14);
}

export function newYearOn() {
  if (import.meta.env.DEV) { const q = /[?&]ny=([01])/.exec(location.search); if (q) return q[1] === '1'; }
  return newYearSeason() && localStorage.getItem(KEY) !== 'off';
}

export function setNewYear(on: boolean) {
  if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off');
  listeners.forEach((l) => l());
}

export function onSeasonChange(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }

export const useNewYear = () => useSyncExternalStore(onSeasonChange, newYearOn);
