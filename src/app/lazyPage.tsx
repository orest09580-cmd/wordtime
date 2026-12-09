import { Component, lazy, type ComponentType, type ReactNode } from 'react';

/*
 * After a new version is deployed, the old page files are gone from the server. Telegram can still show the old
 * version from its cache (the site's index.html is cached for 10 minutes), and that version asks for the old files:
 * the screen stayed black. Now a page that fails to load reloads the app once, which picks up the new version.
 */
const KEY = 'wt_reloaded_at';

function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 30_000) return false; // already tried just now: do not loop
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* no storage: still try once */ }
  const url = new URL(location.href);
  url.searchParams.set('v', String(Date.now())); // skip the cached index.html
  location.replace(url.toString());
  return true;
}

// Vite reports a failed preload of a page's files here.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (e) => { if (reloadOnce()) e.preventDefault(); });
}

/** Like React.lazy, but a page whose files are missing reloads the app instead of leaving a black screen. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => load().catch((err) => {
    if (reloadOnce()) return new Promise<{ default: T }>(() => {}); // the page is reloading
    throw err;
  }));
}

/** Shows a way out instead of a black screen if a page still fails. */
export class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: unknown) { console.error(err); }
  render() {
    if (!this.state.failed) return this.props.children;
    const uk = document.documentElement.lang === 'uk';
    return (
      <div className="wt-boot">
        <div className="wt-boot-logo">Word<b>Time</b></div>
        <p style={{ textAlign: 'center', fontWeight: 800, maxWidth: 280 }}>
          {uk ? 'Гра оновилася. Натисни, щоб завантажити нову версію.' : 'Игра обновилась. Нажми, чтобы загрузить новую версию.'}
        </p>
        <button className="wt-btn" onClick={() => {
          try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
          const url = new URL(location.href);
          url.searchParams.set('v', String(Date.now()));
          location.replace(url.toString());
        }}>
          {uk ? 'Оновити' : 'Обновить'}
        </button>
      </div>
    );
  }
}
