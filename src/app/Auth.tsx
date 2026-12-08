import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { BOT_APP_URL, isInTelegram, tg, initTelegram } from '../lib/telegram';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../lib/i18n';

type Status = 'loading' | 'ready' | 'outside-telegram' | 'error';
interface AuthState { status: Status; imported: boolean; isNew: boolean }

const Ctx = createContext<AuthState>({ status: 'loading', imported: false, isNew: false });
export const useAuth = () => useContext(Ctx);

/** Telegram user id the current session belongs to (set by auth-telegram in user metadata). */
async function sessionTgId(): Promise<number | null> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.user_metadata?.tg_id;
  return typeof id === 'number' ? id : data.session ? -1 : null;
}

async function loginWithTelegram() {
  const { data, error } = await supabase.functions.invoke('auth-telegram', { body: { initData: tg!.initData } });
  if (error || !data?.session) throw new Error(error?.message ?? 'auth failed');
  const { error: setErr } = await supabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (setErr) throw setErr;
  return { imported: Boolean(data.imported), isNew: Boolean(data.isNew) };
}

/** Moves what the old site kept only in this browser (sparks, records) to the server, once. */
async function importLegacyLocalStorage() {
  if (localStorage.getItem('wt_local_imported')) return;
  const num = (k: string) => parseInt(localStorage.getItem(k) ?? '', 10) || 0;
  const sparks = num('wt_sparks');
  const stats = {
    max_tower: num('wt_max_tower'),
    max_ninja_combo: num('wt_max_ninja_combo'),
    click_power: num('wt_click_power') || 1,
    tf_level: num('wt_tf_lvl') || 1,
  };
  const { error } = await supabase.rpc('import_local_progress' as never, { p_sparks: sparks, p_stats: stats } as never);
  if (!error || /NOT_ALLOWED/.test(error.message)) localStorage.setItem('wt_local_imported', '1');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', imported: false, isNew: false });

  useEffect(() => {
    initTelegram();
    let cancelled = false;
    (async () => {
      try {
        if (isInTelegram) {
          const tgId = tg?.initDataUnsafe.user?.id;
          const current = await sessionTgId();
          if (current !== tgId) {
            const r = await loginWithTelegram();
            if (r.imported) await importLegacyLocalStorage().catch(() => {});
            if (!cancelled) setState({ status: 'ready', ...r });
            return;
          }
          if (!cancelled) setState({ status: 'ready', imported: false, isNew: false });
          return;
        }
        const current = await sessionTgId();
        if (!cancelled) setState({ status: current ? 'ready' : 'outside-telegram', imported: false, isNew: false });
      } catch (e) {
        console.error(e);
        if (!cancelled) setState({ status: 'error', imported: false, isNew: false });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function BootScreen({ text }: { text?: string }) {
  return (
    <div className="wt-boot">
      <div className="wt-boot-logo">Word<b>Time</b></div>
      <div className="wt-boot-bar" />
      {text && <div className="wt-boot-text">{text}</div>}
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();

  if (status === 'loading') return <BootScreen />;
  // Story mode keeps its progress in the browser, so testers can open it outside Telegram too.
  if (pathname.startsWith('/story')) return <>{children}</>;
  if (status === 'error') {
    return (
      <div className="wt-boot">
        <div className="wt-boot-logo">Word<b>Time</b></div>
        <div className="wt-boot-text">{t('auth_err_network', 'Не удалось войти. Проверь интернет и попробуй ещё раз.')}</div>
        <button className="wt-btn-gold" onClick={() => location.reload()}>{t('btn_retry', 'Повторить')}</button>
      </div>
    );
  }
  if (status === 'outside-telegram') {
    return (
      <div className="wt-boot">
        <div className="wt-boot-logo">Word<b>Time</b></div>
        <div className="wt-boot-text">
          {t('auth_open_in_tg', 'WordTime работает внутри Telegram. Открой игру через нашего бота — аккаунт и прогресс подтянутся сами.')}
        </div>
        <a className="wt-btn-gold" href={BOT_APP_URL}>{t('auth_open_bot', 'Открыть в Telegram')}</a>
      </div>
    );
  }
  return <>{children}</>;
}
