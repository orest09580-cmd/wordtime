import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ico, withIcons } from '../components/Ico';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useTheme, type ThemeChoice } from '../lib/theme';
import { newYearSeason, setNewYear, useNewYear } from '../lib/season';
import { replayTour } from '../components/HomeTour';
import { requestCall } from '../story/prologue';
import { feedbackPrefs } from '../lib/sfx';
import { chooseVoice, chosenVoice, loadVoices, speakLive, voicesFor } from '../lib/tts';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer } from '../lib/game';
import { supabase } from '../lib/supabase';
import { BOT_APP_URL, haptic, tg } from '../lib/telegram';
import { toast } from '../lib/toast';
import { askWriteAccess } from '../lib/notify';

const INTERFACE_LANGS = ['ru', 'uk'];
// Old login/password accounts are no longer carried over (full reset on 2026-12-08).
const SHOW_LEGACY_LINK = false;

const THEMES: { id: ThemeChoice; icon: string; key: string; fb: string }[] = [
  { id: 'light', icon: '☀️', key: 'theme_light', fb: 'Светлая' },
  { id: 'dark', icon: '🌙', key: 'theme_dark', fb: 'Тёмная' },
  { id: 'auto', icon: '📱', key: 'theme_auto', fb: 'Авто' },
];

type BtnState = { text: string; kind: 'ok' | 'err' } | null;

/** Temporarily replaces a button's label with a success or error message, like the old site did. */
function useFlash() {
  const [state, setState] = useState<BtnState>(null);
  const flash = (text: string, kind: 'ok' | 'err', ms = 2000) => {
    setState({ text, kind });
    setTimeout(() => setState(null), ms);
  };
  const style = (base?: React.CSSProperties): React.CSSProperties | undefined =>
    state ? { ...base, background: state.kind === 'ok' ? 'var(--green)' : 'var(--red)', color: state.kind === 'ok' ? '#000' : '#fff' } : base;
  return { state, flash, style };
}

export default function Settings() {
  const { t, lang, setLang, languages } = useI18n();
  const ny = useNewYear();
  const navigate = useNavigate();
  const uk = lang === 'uk';
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const { choice, setTheme } = useTheme();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [promo, setPromo] = useState('');
  const [legacyUser, setLegacyUser] = useState('');
  const [legacyPass, setLegacyPass] = useState('');
  const [linking, setLinking] = useState(false);
  const [sfxOn, setSfxOn] = useState(feedbackPrefs.sound);
  const [vibroOn, setVibroOn] = useState(feedbackPrefs.vibro);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voice, setVoice] = useState(chosenVoice() ?? '');
  useEffect(() => { void loadVoices().then(() => setVoices(voicesFor('en-GB'))); }, []);
  const copyBtn = useFlash();
  const promoBtn = useFlash();
  const nameBtn = useFlash();

  useEffect(() => { if (p) setName(p.username); }, [p?.username]); // eslint-disable-line react-hooks/exhaustive-deps

  const refLink = p?.tg_id ? `${BOT_APP_URL}?startapp=r${p.tg_id}` : BOT_APP_URL;
  const uiLangs = languages.filter((l) => l.is_ui);
  // Interface texts exist for Russian and Ukrainian so far.
  const interfaceLangs = uiLangs.filter((l) => INTERFACE_LANGS.includes(l.code));
  // Norwegian is hidden for new players: the story is English only. Who already learns it keeps it.
  const targetLangs = languages.filter((l) => l.is_target && (l.code !== 'nb' || p?.target_lang === 'nb'));

  function copyRef() {
    void navigator.clipboard?.writeText(refLink);
    haptic.success();
    copyBtn.flash(t('settings_copied', 'СКОПИРОВАНО!'), 'ok');
  }

  function shareRef() {
    const text = t('ref_share_text', 'Учи английский и норвежский играя — WordTime!');
    tg?.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${encodeURIComponent(text)}`);
  }

  async function applyPromo() {
    const code = promo.trim().toUpperCase();
    if (!code || busy) return;
    haptic.tap();
    try {
      const res = await run<{ rewardType: string; amount: number }>('redeem_promo', { p_code: code }, { silent: true });
      setPromo('');
      haptic.success();
      promoBtn.flash(`+${res.amount} ${res.rewardType.toUpperCase()}!`, 'ok', 3000);
    } catch (e) {
      haptic.error();
      const code = (e as { code?: string }).code ?? 'SERVER';
      const msg: Record<string, [string, string]> = {
        NOT_FOUND: ['promo_not_found', 'КОД НЕ НАЙДЕН'],
        LIMIT: ['promo_limit', 'ЛИМИТ ИСЧЕРПАН'],
        USED: ['promo_used', 'УЖЕ ИСПОЛЬЗОВАН'],
      };
      const [k, fb] = msg[code] ?? ['msg_error', 'ОШИБКА'];
      promoBtn.flash(t(k, fb), 'err');
    }
  }

  async function saveName() {
    const n = name.trim();
    if (!p || !n || n.toLowerCase() === p.username.toLowerCase() || busy) return;
    if (!/^[A-Za-z0-9_]{4,16}$/.test(n)) { haptic.error(); nameBtn.flash(t('msg_only_eng', 'ТОЛЬКО A-Z (4-16)'), 'err'); return; }
    haptic.tap();
    try {
      await run('set_username', { p_name: n }, { silent: true });
      haptic.success();
      nameBtn.flash(t('msg_ok', 'ОК!'), 'ok', 1500);
    } catch (e) {
      haptic.error();
      const code = (e as { code?: string }).code ?? 'SERVER';
      if (code === 'COOLDOWN' && p.username_changed_at) {
        const left = Math.ceil((new Date(p.username_changed_at).getTime() + 86_400_000 - Date.now()) / 3_600_000);
        nameBtn.flash(`${t('msg_wait_hours', 'ЖДИТЕ')} ${left} ${t('msg_hours_short', 'Ч.')}`, 'err');
      } else {
        const map: Record<string, [string, string]> = {
          NAME_TAKEN: ['msg_name_taken', 'ИМЯ ЗАНЯТО'],
          NOT_ENOUGH_COINS: ['msg_no_coins', 'МАЛО ⏳'],
          BAD_NAME: ['msg_only_eng', 'ТОЛЬКО A-Z (4-16)'],
        };
        const [k, fb] = map[code] ?? ['msg_error', 'ОШИБКА'];
        nameBtn.flash(t(k, fb), 'err');
      }
    }
  }

  async function changeLang(kind: 'ui' | 'native' | 'target', code: string) {
    haptic.tap();
    if (kind === 'ui') setLang(code);
    const args = kind === 'ui' ? { p_ui: code } : kind === 'native' ? { p_native: code } : { p_target: code };
    try {
      await run('set_languages', args);
      if (kind !== 'ui') qc.invalidateQueries({ queryKey: ['words'] });
    } catch { /* toast shown */ }
  }

  async function toggleNotify(on: boolean) {
    haptic.tap();
    if (on && tg?.initData && !(await askWriteAccess())) {
      toast(t('notify_denied', 'Разреши боту писать тебе, чтобы получать напоминания'), 'error');
      return;
    }
    try { await run('set_notify', { p_on: on }); } catch { /* toast shown */ }
  }

  async function linkLegacy() {
    if (!tg?.initData || !legacyUser.trim() || !legacyPass || linking) return;
    setLinking(true);
    try {
      const { data, error } = await supabase.functions.invoke('auth-telegram', {
        body: { initData: tg.initData, action: 'link_legacy', username: legacyUser.trim(), password: legacyPass },
      });
      let code: string | undefined = data?.error;
      if (error) {
        const ctx = (error as { context?: Response }).context;
        code = ctx ? (await ctx.json().catch(() => ({})))?.error : 'SERVER';
      }
      if (code) {
        haptic.error();
        const map: Record<string, string> = {
          BAD_CREDENTIALS: t('link_bad_credentials', 'Неверный логин или пароль'),
          HAS_TELEGRAM: t('link_has_telegram', 'Этот аккаунт уже привязан к Telegram'),
          ALREADY_LINKED: t('link_already', 'Старый аккаунт уже привязан'),
          TOO_MANY_TRIES: t('link_too_many', 'Слишком много попыток. Попробуй через час'),
        };
        toast(map[code] ?? t('err_server', 'Ошибка сети. Попробуй ещё раз'), 'error');
        return;
      }
      haptic.success();
      toast(t('link_done', 'Готово! Прогресс старого аккаунта перенесён'));
      setLegacyPass('');
      qc.invalidateQueries();
    } finally {
      setLinking(false);
    }
  }

  return (
    <Page name="settings" tab="settings" back="/profile">
      <main id="main-content">
        <div className="wt-header">
          <BackLink to="/profile" k="tab_profile_v2" fb="Профиль" />
        </div>
        <h1 className="settings-title">{t('settings_title_v2', 'Настройки')}</h1>

        <div className="settings-container">
          <div className="settings-group">
            <label className="notify-row">
              <span className="notify-text">
                <b>{t('settings_notify_label', 'Напоминания в Telegram')}</b>
                <small>{t('settings_notify_hint', 'Раз в день: баба Зина напомнит про серию, гостинец и новый эпизод')}</small>
              </span>
              <input type="checkbox" className="wt-switch" checked={p?.notify_enabled !== false && !p?.bot_blocked} disabled={busy} onChange={(e) => toggleNotify(e.target.checked)} />
            </label>
          </div>

          <div className="settings-group">
            <label className="notify-row">
              <span className="notify-text">
                <b>{t('settings_sfx_label', 'Звуки')}</b>
                <small>{t('settings_sfx_hint', 'Щелчки в эпизодах истории, огонёк и подарки')}</small>
              </span>
              <input type="checkbox" className="wt-switch" checked={sfxOn} onChange={(e) => { feedbackPrefs.setSound(e.target.checked); setSfxOn(e.target.checked); }} />
            </label>
            <label className="notify-row" style={{ marginTop: 14 }}>
              <span className="notify-text">
                <b>{t('settings_vibro_label', 'Вибрация')}</b>
                <small>{t('settings_vibro_hint', 'Лёгкий отклик на нажатия и ответы')}</small>
              </span>
              <input type="checkbox" className="wt-switch" checked={vibroOn} onChange={(e) => { feedbackPrefs.setVibro(e.target.checked); setVibroOn(e.target.checked); }} />
            </label>
          </div>

          {voices.length > 0 && (
            <div className="settings-group">
              <span className="group-label">{t('settings_voice_label', 'Голос телефона для слов')}</span>
              <div className="input-row">
                <select className="styled-input" value={voice || voices[0].voiceURI}
                  onChange={(e) => { setVoice(e.target.value); chooseVoice(e.target.value); speakLive('Good morning! How are you today?', 'en-GB'); }}>
                  {voices.map((v, i) => (
                    <option key={v.voiceURI} value={v.voiceURI}>{i === 0 ? '⭐ ' : ''}{v.name} ({v.lang.replace('_', '-')})</option>
                  ))}
                </select>
                <button className="save-btn" onClick={() => speakLive('Good morning! How are you today?', 'en-GB')}>▶</button>
              </div>
              <div className="input-hint">{t('settings_voice_hint', 'В историях звучит наш записанный голос. Этот — для слов в мини-играх. ⭐ — лучший на твоём телефоне.')}</div>
            </div>
          )}

          <div className="settings-group">
            <span className="group-label">{t('settings_theme_label', 'Оформление')}</span>
            <div className="wt-seg">
              {THEMES.map((th) => (
                <button key={th.id} className={choice === th.id ? 'active' : ''} onClick={() => { haptic.tap(); setTheme(th.id); }}>
                  <span>{th.icon}</span> {t(th.key, th.fb)}
                </button>
              ))}
            </div>
          </div>

          {/* New Year look, only during the season (src/lib/season.ts). While it is on, the app is always in its night colours. */}
          {newYearSeason() && (
            <div className="settings-group">
              <span className="group-label">{uk ? 'Новорічне оформлення' : 'Новогоднее оформление'}</span>
              <div className="wt-seg">
                <button className={ny ? 'active' : ''} onClick={() => { haptic.tap(); setNewYear(true); }}>🎄 {uk ? 'Увімкнено' : 'Включено'}</button>
                <button className={!ny ? 'active' : ''} onClick={() => { haptic.tap(); setNewYear(false); }}>{uk ? 'Вимкнено' : 'Выключено'}</button>
              </div>
            </div>
          )}

          {/* The home tour with Zina again (components/HomeTour.tsx) and the prologue call (story/prologue.ts, spec 002). */}
          <div className="settings-group">
            <span className="group-label">{uk ? 'Навчання' : 'Обучение'}</span>
            <div className="wt-seg">
              <button onClick={() => { haptic.tap(); replayTour(); navigate('/'); }}>👵 {uk ? 'Тур головною' : 'Тур по главной'}</button>
              <button onClick={() => { haptic.tap(); requestCall(); }}>📞 {uk ? 'Дзвінок бабусі' : 'Звонок бабули'}</button>
            </div>
          </div>

          <div className="ref-card">
            <div className="ref-header">
              <span className="ref-title">{t('settings_ref_label', 'ПРИГЛАСИ ДРУГА')}</span>
              <span className="ref-reward">+300 <Ico name="time" /></span>
            </div>
            <div className="ref-stats">
              <div className="r-stat">
                <span>{t('ref_stat_invited', 'ПРИГЛАШЕНО:')}</span>
                <strong>{p?.referrals_count ?? 0}</strong>
              </div>
              <div className="r-stat" style={{ alignItems: 'flex-end' }}>
                <span>{t('ref_stat_earned', 'ЗАРАБОТАНО:')}</span>
                <strong className="earned">{(p?.referrals_count ?? 0) * 300} <Ico name="time" /></strong>
              </div>
            </div>
            <div className="input-wrapper">
              <div className="input-row">
                <input type="text" className="styled-input" readOnly value={refLink} onFocus={(e) => e.currentTarget.select()} />
                <button className="save-btn" style={copyBtn.style({ background: 'linear-gradient(45deg, var(--blue), #00ffcc)' })} onClick={copyRef}>
                  {copyBtn.state?.text ?? t('settings_copy_btn', 'КОПИЯ')}
                </button>
              </div>
              {tg && (
                <button className="save-btn wt-share-btn" onClick={shareRef}>{t('settings_share_btn', 'ОТПРАВИТЬ ДРУГУ')}</button>
              )}
              <div className="input-hint">{t('settings_ref_hint', 'Отправь ссылку другу и получи 300 TIME за его регистрацию!')}</div>
            </div>
          </div>

          {/* Only English for now (Orest, 2026-12-10). */}
          {targetLangs.length > 1 && <div className="settings-group">
            <span className="group-label">{t('settings_target_label', 'ИЗУЧАЮ ЯЗЫК')}</span>
            <div className="lang-toggle-wrapper">
              {targetLangs.map((l) => (
                <button key={l.code} className={`lang-btn${p?.target_lang === l.code ? ' active' : ''}`} disabled={busy} onClick={() => changeLang('target', l.code)}>
                  {l.flag} {l.native_name.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="input-hint">{t('settings_target_hint', 'Прогресс по каждому языку хранится отдельно.')}</div>
          </div>}

          <div className="settings-group">
            <span className="group-label">{t('settings_native_label', 'ПЕРЕВОД СЛОВ НА')}</span>
            <div className="lang-toggle-wrapper wt-wrap">
              {uiLangs.filter((l) => l.code !== p?.target_lang).map((l) => (
                <button key={l.code} className={`lang-btn${p?.native_lang === l.code ? ' active' : ''}`} disabled={busy} onClick={() => changeLang('native', l.code)}>
                  {l.native_name.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-group">
            <span className="group-label">{t('settings_promo_label', 'ПРОМОКОД')}</span>
            <div className="input-wrapper">
              <div className="input-row">
                <input
                  type="text" className="styled-input" placeholder={t('promo_placeholder', 'Введите код...')}
                  style={{ textTransform: 'uppercase' }} value={promo} onChange={(e) => setPromo(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && applyPromo()}
                />
                <button className="save-btn" style={promoBtn.style()} disabled={busy || !!promoBtn.state} onClick={applyPromo}>
                  {promoBtn.state?.text ?? (busy ? '...' : t('settings_apply_btn', 'ВВОД'))}
                </button>
              </div>
            </div>
          </div>

          <div className="settings-group">
            <span className="group-label">{t('settings_name_label', 'ИГРОВОЕ ИМЯ')}</span>
            <div className="input-wrapper">
              <div className="input-row">
                <input
                  type="text" className="styled-input" placeholder={t('name_placeholder', 'Имя...')} maxLength={16}
                  value={name} onChange={(e) => setName(e.target.value)}
                />
                <button className="save-btn" style={nameBtn.style()} disabled={busy || !!nameBtn.state} onClick={saveName}>
                  {withIcons(nameBtn.state?.text ?? t('settings_save_btn_paid', 'СМЕНИТЬ (50 ⏳)'))}
                </button>
              </div>
              <div className="input-hint">{withIcons(t('settings_name_hint_paid', 'Цена: 50 ⏳. От 4 до 16 символов (A-Z, 0-9). Изменить можно раз в 24 часа.'))}</div>
            </div>
          </div>

          <div className="settings-group">
            <span className="group-label">{t('settings_lang_label', 'ЯЗЫК ИНТЕРФЕЙСА')}</span>
            <div className="lang-toggle-wrapper wt-wrap">
              {interfaceLangs.map((l) => (
                <button key={l.code} className={`lang-btn${lang === l.code ? ' active' : ''}`} onClick={() => changeLang('ui', l.code)}>
                  {l.native_name.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {SHOW_LEGACY_LINK && p && !p.legacy_username && tg?.initData && (
            <div className="settings-group">
              <span className="group-label">{t('link_label', 'СТАРЫЙ АККАУНТ (ЛОГИН/ПАРОЛЬ)')}</span>
              <div className="input-wrapper">
                <input type="text" className="styled-input wt-mb" placeholder={t('link_user_ph', 'Старый логин')} autoComplete="username"
                  value={legacyUser} onChange={(e) => setLegacyUser(e.target.value)} />
                <div className="input-row">
                  <input type="password" className="styled-input" placeholder={t('link_pass_ph', 'Пароль')} autoComplete="current-password"
                    value={legacyPass} onChange={(e) => setLegacyPass(e.target.value)} />
                  <button className="save-btn" disabled={linking} onClick={linkLegacy}>{linking ? '...' : t('link_btn', 'ПРИВЯЗАТЬ')}</button>
                </div>
                <div className="input-hint">
                  {t('link_hint', 'Если раньше играл по логину и паролю — введи их один раз, и прогресс старого аккаунта заменит текущий.')}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </Page>
  );
}
