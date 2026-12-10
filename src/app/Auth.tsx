import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MOCK } from '../lib/devMock';
import { supabase } from '../lib/supabase';
import { BOT_APP_URL, isInTelegram, tg, initTelegram } from '../lib/telegram';
import { useLocation } from 'react-router-dom';
import { useI18n } from '../lib/i18n';

type Status = 'loading' | 'ready' | 'outside-telegram' | 'error' | 'beta-closed';

/** The developer's Telegram: closed-beta players are sent there to ask for an invite. */
const DEV_CONTACT = 'orestbaker';

class BetaClosed extends Error {}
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
  if (error) {
    // The server answers BETA_CLOSED when a new player came without the developer's invite link.
    const ctx = (error as { context?: Response }).context;
    const code = ctx ? (await ctx.json().catch(() => ({})))?.error : undefined;
    if (code === 'BETA_CLOSED') throw new BetaClosed();
  }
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
        if (e instanceof BetaClosed) { if (!cancelled) setState({ status: 'beta-closed', imported: false, isNew: false }); return; }
        console.error(e);
        if (!cancelled) setState({ status: 'error', imported: false, isNew: false });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

const BOOT_TIPS: Record<'ru' | 'uk', string[]> = {
  ru: ['Баба Зина уже ставит чайник…', 'Внук ищет розетку в аэропорту…', 'Гэри опять что-то уронил…', 'Пакуем английские слова в чемодан…'],
  uk: ['Баба Зіна вже ставить чайник…', 'Онук шукає розетку в аеропорту…', 'Гері знову щось упустив…', 'Пакуємо англійські слова у валізу…'],
};

/** The loading screen: Zina in a glowing ring, the logo, a running bar and a funny line that changes. */
export function BootScreen({ text }: { text?: string }) {
  const uk = document.documentElement.lang === 'uk';
  const tips = BOOT_TIPS[uk ? 'uk' : 'ru'];
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % tips.length), 2200);
    return () => window.clearInterval(id);
  }, [tips.length]);
  return (
    <div className="wt-boot wt-load">
      <div className="wt-load-ring"><img src={`${import.meta.env.BASE_URL}story/zina-front-face.webp`} alt="" /></div>
      <div className="wt-boot-logo">Word<b>Time</b></div>
      <div className="wt-load-sub">{uk ? 'Ба, я доїхав!' : 'Ба, я доехал!'}</div>
      <div className="wt-boot-bar" />
      <div className="wt-load-tip" key={i}>{text ?? tips[i]}</div>
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();

  if (MOCK) return <>{children}</>; // dev only, see devMock.ts
  if (status === 'loading') return <BootScreen />;
  // Before the story exception: without an invite nothing is playable.
  if (status === 'beta-closed') return <BetaClosedScreen />;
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

function BetaClosedScreen() {
  const uk = (tg?.initDataUnsafe.user?.language_code ?? '').startsWith('uk');
  const url = `https://t.me/${DEV_CONTACT}`;
  return (
    <div className="wt-boot wt-beta">
      <span className="wt-beta-zina"><img src={`${import.meta.env.BASE_URL}story/zina-front-face.webp`} alt="" /></span>
      <div className="wt-beta-tag">🔒 {uk ? 'ЗАКРИТИЙ БЕТА-ТЕСТ' : 'ЗАКРЫТЫЙ БЕТА-ТЕСТ'}</div>
      <div className="wt-boot-logo">Word<b>Time</b></div>
      <div className="wt-boot-text">
        {uk
          ? 'Зараз грають лише запрошені тестери. Хочеш потрапити? Напиши розробнику — і баба Зіна чекатиме на тебе!'
          : 'Сейчас играют только приглашённые тестеры. Хочешь попасть? Напиши разработчику — и баба Зина будет ждать тебя!'}
      </div>
      <button className="wt-btn-gold" onClick={() => (tg ? tg.openTelegramLink(url) : window.open(url, '_blank'))}>
        ✉️ {uk ? 'Написати' : 'Написать'} @{DEV_CONTACT}
      </button>
    </div>
  );
}
