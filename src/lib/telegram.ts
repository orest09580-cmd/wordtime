// Thin typed wrapper over window.Telegram.WebApp (loaded in index.html).
import { feedback } from './sfx';

export interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; username?: string; first_name?: string; language_code?: string; allows_write_to_pm?: boolean }; start_param?: string };
  platform: string;
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  close(): void;
  openInvoice(url: string, cb?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void): void;
  openTelegramLink(url: string): void;
  openLink(url: string): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  disableVerticalSwipes?(): void;
  requestWriteAccess?(cb?: (granted: boolean) => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
    selectionChanged(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export const tg: TgWebApp | undefined = window.Telegram?.WebApp;

/** True only when opened inside Telegram with signed initData. */
export const isInTelegram = Boolean(tg?.initData);

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.();
}

/** Vibration plus a quiet sound (see sfx.ts; each can be switched off in Settings). */
export const haptic = {
  /** Taps on cards, tabs and links: no sound, no vibration (action buttons vibrate by themselves, see sfx.ts). */
  tap: () => feedback('tap'),
  success: () => feedback('success'),
  error: () => feedback('error'),
  /** Story episodes only: a click for a right answer, a knock for a wrong one, a short tune for a finished episode. */
  right: () => feedback('right'),
  wrong: () => feedback('wrong'),
  win: () => feedback('win'),
};

export const BOT_APP_URL = import.meta.env.VITE_BOT_APP_URL ?? 'https://t.me/WordTimes_bot/app';
