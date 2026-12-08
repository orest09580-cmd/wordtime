// Thin typed wrapper over window.Telegram.WebApp (loaded in index.html).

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

export const haptic = {
  tap: () => tg?.HapticFeedback?.impactOccurred('light') ?? navigator.vibrate?.(10),
  success: () => tg?.HapticFeedback?.notificationOccurred('success') ?? navigator.vibrate?.([20, 40, 20]),
  error: () => tg?.HapticFeedback?.notificationOccurred('error') ?? navigator.vibrate?.(80),
};

export const BOT_APP_URL = import.meta.env.VITE_BOT_APP_URL ?? 'https://t.me/WordTimes_bot/app';
