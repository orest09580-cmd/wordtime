import { useSyncExternalStore } from 'react';
import { tg } from './telegram';
import { newYearOn, onSeasonChange } from './season';

export type ThemeChoice = 'light' | 'dark' | 'auto';
const KEY = 'wt_theme';
const listeners = new Set<() => void>();

function systemTheme(): 'light' | 'dark' {
  if (tg?.colorScheme) return tg.colorScheme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getThemeChoice(): ThemeChoice {
  // Development previews only: /?theme=dark
  if (import.meta.env.DEV) { const q = /[?&]theme=(dark|light)/.exec(location.search); if (q) return q[1] as ThemeChoice; }
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export const resolvedTheme = (c: ThemeChoice = getThemeChoice()) => (c === 'auto' ? systemTheme() : c);

/** Puts the theme on <html> and paints Telegram's header and background to match. */
export function applyTheme() {
  // The New Year night look is always dark (its own palette in global.css under [data-season='ny']).
  const ny = newYearOn();
  const t = ny ? 'dark' : resolvedTheme();
  document.documentElement.dataset.theme = t;
  if (ny) document.documentElement.dataset.season = 'ny'; else delete document.documentElement.dataset.season;
  const bg = ny ? '#0E0B24' : t === 'dark' ? '#0B0912' : '#F5F3FC';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  tg?.setHeaderColor?.(bg);
  tg?.setBackgroundColor?.(bg);
}

export function setThemeChoice(c: ThemeChoice) {
  if (c === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, c);
  applyTheme();
  listeners.forEach((l) => l());
}

export function useTheme() {
  const choice = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    getThemeChoice,
  );
  return { choice, theme: resolvedTheme(choice), setTheme: setThemeChoice };
}

onSeasonChange(applyTheme);
