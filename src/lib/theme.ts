import { useSyncExternalStore } from 'react';
import { tg } from './telegram';

export type ThemeChoice = 'light' | 'dark' | 'auto';
const KEY = 'wt_theme';
const listeners = new Set<() => void>();

function systemTheme(): 'light' | 'dark' {
  if (tg?.colorScheme) return tg.colorScheme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getThemeChoice(): ThemeChoice {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export const resolvedTheme = (c: ThemeChoice = getThemeChoice()) => (c === 'auto' ? systemTheme() : c);

/** Puts the theme on <html> and paints Telegram's header and background to match. */
export function applyTheme() {
  const t = resolvedTheme();
  document.documentElement.dataset.theme = t;
  const bg = t === 'dark' ? '#10121D' : '#F3F5FB';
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
