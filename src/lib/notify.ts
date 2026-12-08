import { tg } from './telegram';

/** Asks Telegram for permission for the bot to write to the player. Resolves true if allowed. */
export function askWriteAccess(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!tg?.requestWriteAccess) return resolve(false);
    if (tg.initDataUnsafe.user?.allows_write_to_pm) return resolve(true);
    try { tg.requestWriteAccess((ok) => resolve(!!ok)); } catch { resolve(false); }
  });
}
