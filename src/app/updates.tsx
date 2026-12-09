import { useEffect, useState } from 'react';

/*
 * Always the newest version. Every build writes version.json with its id (vite.config.ts).
 * - On launch: if the server already has a newer build, the app reloads at once, before the player does anything
 *   (Telegram can serve a cached index.html for up to 10 minutes).
 * - While playing: checked every minute and when the app comes back to the screen; a newer build shows
 *   «Вышло обновление» in the middle of the screen with an «Обновить» button.
 */
declare const __APP_VERSION__: string;
const CURRENT = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const GUARD = 'wt_update_reload';

async function serverVersion(): Promise<string | null> {
  if (CURRENT === 'dev' || !import.meta.env.PROD) return null;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as { v?: string };
    return j.v ?? null;
  } catch { return null; }
}

const isNewer = (v: string | null) => v !== null && Number(v) > Number(CURRENT);

export function reloadToLatest() {
  const url = new URL(location.href);
  url.searchParams.set('v', String(Date.now())); // a new address: the cached index.html is skipped
  location.replace(url.toString());
}

/** Launch check: a silent reload when this copy is already outdated (at most once a minute, so it can never loop). */
export async function checkOnLaunch(): Promise<boolean> {
  const v = await serverVersion();
  if (!isNewer(v)) return false;
  try {
    const last = Number(sessionStorage.getItem(GUARD) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(GUARD, String(Date.now()));
  } catch { /* no storage */ }
  reloadToLatest();
  return true;
}

/** The «Вышло обновление» window, shown while the app is open when a newer build appears. */
export function UpdateWatcher() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stop = false;
    const check = async () => { if (!stop && isNewer(await serverVersion())) setReady(true); };
    const id = window.setInterval(check, 60_000);
    const onShow = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onShow); };
  }, []);

  if (!ready) return null;
  const uk = document.documentElement.lang === 'uk';
  return (
    <div className="wt-update">
      <div className="wt-update-card">
        <div className="wt-update-ico">🚀</div>
        <h2>{uk ? 'Вийшло оновлення!' : 'Вышло обновление!'}</h2>
        <p>{uk ? 'Нова версія WordTime вже готова. Онови, щоб грати в найсвіжішу.' : 'Новая версия WordTime уже готова. Обнови, чтобы играть в самую свежую.'}</p>
        <button className="wt-btn-gold" onClick={reloadToLatest}>{uk ? 'Оновити' : 'Обновить'}</button>
      </div>
    </div>
  );
}
