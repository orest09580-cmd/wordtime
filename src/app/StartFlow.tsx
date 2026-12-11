import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MOCK } from '../lib/devMock';
import { story } from '../story/state';
import { PROLOGUE_FLAG, PROLOGUE_ID, PROLOGUE_KEY, onCallRequest } from '../story/prologue';
import { IncomingCall } from './IncomingCall';
import { Emo, Ico } from '../components/Ico';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer, type Player } from '../lib/game';
import { feedback } from '../lib/sfx';
import { rewardIcon } from '../lib/rewards';
import { giftOfDay } from '../lib/gifts';
import { liveStreak } from '../pages/Home';
import { BootScreen } from './Auth';

/*
 * What a player sees when opening the app, in this order:
 * 1. First launch ever: a short tour (what the game is, how to play), then app language, study language, «Начать игру».
 *    A brand-new player (no story yet) then gets the incoming call «Бабуля 👵» → the prologue → episode 1 (spec 002):
 *    the story first. The fire, the gift and the home tour wait until they come to the home screen on their own.
 * 2. First launch of the day: the streak fire on the whole screen, with sound and vibration.
 * 3. Then today's gift from Baba Zina, if it is not taken yet.
 */
const ONBOARD_KEY = 'wt_onboarded';
const FIRE_KEY = 'wt_fire_day';
const IMG = `${import.meta.env.BASE_URL}story/`;
const INTERFACE_LANGS = ['ru', 'uk'];

type R = { ru: string; uk: string };
const r = (ru: string, uk: string): R => ({ ru, uk });

const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } } };

/** `home`: after the prologue the fire and the gift wait until the player opens the home screen on their own. */
type Step = 'onboard' | 'call' | 'home' | 'fire' | 'gift' | 'done';

// Development only: /?demo=onboard|fire|gift|call shows a screen without Telegram (never in the real build).
const DEMO = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') as Step | null : null;
const DEMO_ME = { streak: 6, last_played_date: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10), streak_shield_until: null, calendar_month: '', calendar_claimed: [], target_lang: 'en' } as unknown as Player;

// dev only: games check without the start flow (except `?mock&demo=call`, the prologue check)
export function StartFlow() { return MOCK && DEMO !== 'call' ? null : <StartFlowInner />; }

/** The daily screens: the fire once a day, then the gift if it is not taken. */
const daily = (p: Player): Step => (store.get(FIRE_KEY) !== todayLocal() ? 'fire' : giftWaiting(p) ? 'gift' : 'done');

/** The call goes only to a brand-new player: no story yet and the prologue never seen (on this phone or on the server). */
function needsCall(p: Player) {
  const s = story.get();
  return !store.get(PROLOGUE_KEY) && (p.story_eps ?? 0) === 0 && s.done.length === 0 && !s.flags.includes(PROLOGUE_FLAG);
}

function StartFlowInner() {
  const { data: real } = usePlayer();
  const me = real ?? (DEMO ? DEMO_ME : undefined);
  const [step, setStep] = useState<Step | null>(DEMO);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  /** The call came right after the first start (not a replay from Settings): the daily screens wait for the home screen. */
  const fresh = useRef(DEMO === 'call');
  /** Left the home screen after the call: coming back to it shows the daily screens. */
  const away = useRef(false);

  // Decide once, when the player is loaded.
  useEffect(() => {
    if (!me || step !== null) return;
    setStep(!store.get(ONBOARD_KEY) ? 'onboard' : daily(me));
  }, [me, step]);

  // Settings → «Пересмотреть звонок бабули».
  useEffect(() => onCallRequest(() => { fresh.current = false; setStep('call'); }), []);

  // After the prologue: the fire and the gift come the first time the player opens the home screen.
  useEffect(() => {
    if (step !== 'home' || !me) return;
    if (pathname !== '/') away.current = true;
    else if (away.current) setStep(daily(me));
  }, [step, pathname, me]);

  const answer = () => {
    store.set(PROLOGUE_KEY, '1');
    if (!story.get().flags.includes(PROLOGUE_FLAG)) story.apply({ flag: PROLOGUE_FLAG }); // saved on the server with the meters
    away.current = false;
    setStep(fresh.current ? 'home' : 'done');
    navigate(`/story/ep/${PROLOGUE_ID}`);
  };

  if (import.meta.env.DEV && (DEMO as string) === 'boot') return <div className="wt-start" style={{ padding: 0, display: 'block' }}><BootScreen /></div>;
  if (!me || !step || step === 'done' || step === 'home') return null;
  if (step === 'onboard') {
    return <Onboarding onDone={() => {
      store.set(ONBOARD_KEY, '1');
      if (needsCall(me)) { fresh.current = true; setStep('call'); } else setStep(daily(me));
    }} />;
  }
  if (step === 'call') return <IncomingCall onAnswer={answer} />;
  if (step === 'fire') return <DailyFire me={me} onDone={() => { store.set(FIRE_KEY, todayLocal()); setStep(giftWaiting(me) ? 'gift' : 'done'); }} />;
  return <DailyGift onDone={() => setStep('done')} />;
}

function giftWaiting(p: Player) {
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`;
  const claimed = p.calendar_month === monthKey ? p.calendar_claimed : [];
  return !claimed.includes(now.getUTCDate());
}

/* ── 1. First launch ─────────────────────────────────────────── */

const SLIDES: { art: 'zina' | string; title: R; text: R }[] = [
  {
    art: 'zina',
    title: r('Ба, я доехал!', 'Ба, я доїхав!'),
    text: r('Внук сел не в тот самолёт и застрял в чужой стране — без чемодана, без английского и без нейросети. А баба Зина думает, что у него всё отлично.',
      'Онук сів не в той літак і застряг у чужій країні — без валізи, без англійської і без нейромережі. А баба Зіна думає, що в нього все чудово.'),
  },
  {
    art: '💬',
    title: r('Твои решения — его жизнь', 'Твої рішення — його життя'),
    text: r('Каждый эпизод — живой чат. Отвечай по-английски, выбирай, что сказать, и выкручивайся. От ответов зависит, как пойдёт история.',
      'Кожен епізод — живий чат. Відповідай англійською, обирай, що сказати, і викручуйся. Від відповідей залежить, як піде історія.'),
  },
  {
    art: '🔑',
    title: r('Уроки дают ключи и энергетики', 'Уроки дають ключі й енергетики'),
    text: r('Играй в мини-игры со словами: за каждый урок — 🔑 ключ и 🥤 энергетик (+10% силы). Ими открываются новые эпизоды. Ошибся три раза — эпизод заново.',
      'Грай у міні-ігри зі словами: за кожен урок — 🔑 ключ і 🥤 енергетик (+10% сили). Ними відкриваються нові епізоди. Помилився тричі — епізод заново.'),
  },
  {
    art: '🔥',
    title: r('Заходи каждый день', 'Заходь щодня'),
    text: r('Каждый день — огонёк серии и гостинец от бабы Зины. Не пропускай, и английский сам начнёт заходить в голову.',
      'Щодня — вогник серії й гостинець від баби Зіни. Не пропускай, і англійська сама почне заходити в голову.'),
  },
];

function Onboarding({ onDone }: { onDone: () => void }) {
  const { lang, setLang, languages } = useI18n();
  const { run, busy } = useAction();
  const { data: me } = usePlayer();
  const [i, setI] = useState(0);
  const [ui, setUi] = useState(INTERFACE_LANGS.includes(lang) ? lang : 'ru');
  const [target, setTarget] = useState(me?.target_lang && me.target_lang !== 'nb' ? me.target_lang : 'en');
  const L = (x: R) => x[ui === 'uk' ? 'uk' : 'ru'];

  const uiLangs = languages.filter((l) => l.is_ui && INTERFACE_LANGS.includes(l.code));
  const targets = languages.filter((l) => l.is_target && l.code !== 'nb');
  const setup = i >= SLIDES.length;

  async function start() {
    feedback('success');
    setLang(ui);
    try { await run('set_languages', { p_ui: ui, p_native: ui, p_target: target }, { silent: true }); } catch { /* can be changed in Settings */ }
    onDone();
  }

  return (
    <div className="wt-start wt-onb">
      {!setup ? (
        <div className="wt-onb-slide" key={i}>
          <div className="wt-onb-art">
            {SLIDES[i].art === 'zina' ? <img src={`${IMG}zina-front-face.webp`} alt="" /> : <span><Emo e={SLIDES[i].art} /></span>}
          </div>
          <h1>{L(SLIDES[i].title)}</h1>
          <p>{L(SLIDES[i].text)}</p>
        </div>
      ) : (
        <div className="wt-onb-slide wt-onb-setup" key="setup">
          <div className="wt-onb-art small"><img src={`${IMG}zina-front-face.webp`} alt="" /></div>
          <h1>{L(r('Почти готово!', 'Майже готово!'))}</h1>
          <div className="wt-onb-label">{L(r('Язык приложения', 'Мова застосунку'))}</div>
          <div className="wt-onb-choices">
            {uiLangs.map((l) => (
              <button key={l.code} className={ui === l.code ? 'active' : ''} onClick={() => setUi(l.code)}>
                {l.flag} {l.native_name}
              </button>
            ))}
          </div>
          {/* Only English for now (Orest, 2026-12-10): the choice shows again once there are two languages. */}
          {targets.length > 1 && <div className="wt-onb-label">{L(r('Какой язык учим', 'Яку мову вчимо'))}</div>}
          {targets.length > 1 && <div className="wt-onb-choices">
            {targets.map((l) => (
              <button key={l.code} className={target === l.code ? 'active' : ''} onClick={() => setTarget(l.code)}>
                {l.flag} {l.native_name}
              </button>
            ))}
          </div>}
        </div>
      )}

      <div className="wt-onb-foot">
        <div className="wt-onb-dots">
          {[...SLIDES, null].map((_, n) => <i key={n} className={n === i ? 'on' : ''} />)}
        </div>
        {setup ? (
          <button className="wt-btn-gold" disabled={busy} onClick={start}>{L(r('Начать игру 🚀', 'Почати гру 🚀'))}</button>
        ) : (
          <button className="wt-btn-gold" onClick={() => setI(i + 1)}>{L(r('Дальше', 'Далі'))}</button>
        )}
        {!setup && <button className="wt-onb-skip" onClick={() => setI(SLIDES.length)}>{L(r('Пропустить', 'Пропустити'))}</button>}
      </div>
    </div>
  );
}

/* ── 2. First launch of the day: the fire ────────────────────── */

function DailyFire({ me, onDone }: { me: Player; onDone: () => void }) {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const streak = liveStreak(me.streak, me.last_played_date, me.streak_shield_until);
  const today = new Date().toISOString().slice(0, 10);
  const playedToday = me.last_played_date === today;

  useEffect(() => { feedback('fire'); }, []);

  const title = streak > 0
    ? (uk ? `${streak} ${streak === 1 ? 'день' : 'днів'} поспіль!` : `${streak} ${dayWord(streak)} подряд!`)
    : (uk ? 'Новий день!' : 'Новый день!');
  const sub = playedToday
    ? (uk ? 'Сьогодні вже зараховано. Так тримати!' : 'Сегодня уже засчитано. Так держать!')
    : streak > 0
      ? (uk ? `Пройди сьогодні урок — і вогник стане ${streak + 1} 🔥` : `Пройди сегодня урок — и огонёк станет ${streak + 1} 🔥`)
      : (uk ? 'Пройди урок — і запали свій перший вогник!' : 'Пройди урок — и зажги свой первый огонёк!');

  return (
    <div className="wt-start wt-fire" onClick={onDone}>
      <div className="wt-fire-glow" />
      <div className="wt-fire-flame"><Ico name="fire" /></div>
      <div className="wt-fire-num">{streak}</div>
      <h1>{title}</h1>
      <p>{sub}</p>
      <button className="wt-btn-gold" onClick={(e) => { e.stopPropagation(); onDone(); }}>{uk ? 'Погнали!' : 'Погнали!'}</button>
    </div>
  );
}

function dayWord(n: number) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return 'день';
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'дня';
  return 'дней';
}

/* ── 3. Today's gift ─────────────────────────────────────────── */

function DailyGift({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n();
  const uk = lang === 'uk';
  const { run, busy } = useAction();
  const gift = giftOfDay(new Date().getUTCDate());
  const [got, setGot] = useState<{ icon: string; amount: string } | null>(null);

  async function claim() {
    try {
      const res = await run<{ rewardType: string; amount: number }>('claim_calendar');
      feedback('gift');
      const isCase = res.rewardType.startsWith('case_');
      setGot({
        icon: rewardIcon(res.rewardType),
        amount: isCase ? t('gifts_parcel_added', '+1 посылка') : res.rewardType === 'power' ? `+${Math.ceil(res.amount / 10)} ${uk ? 'енергетиків' : 'энергетиков'}` : `+${res.amount} TIME`,
      });
    } catch { onDone(); }
  }

  return (
    <div className="wt-start wt-gift">
      <div className="wt-gift-card">
        <span className="wt-gift-zina"><img src={`${IMG}zina-face.webp`} alt="" /></span>
        {!got ? (
          <>
            <h2>{uk ? 'Гостинець від баби Зіни!' : 'Гостинец от бабы Зины!'}</h2>
            <p>{uk ? 'Онучку, я тобі дещо передала. Забирай, поки не охололо!' : 'Внучок, я тебе кое-что передала. Забирай, пока не остыло!'}</p>
            <div className="wt-gift-box"><Emo e={gift.icon} /></div>
            <button className="wt-btn-gold" disabled={busy} onClick={claim}>{busy ? '…' : uk ? 'Забрати' : 'Забрать'}</button>
            <button className="wt-onb-skip" onClick={onDone}>{uk ? 'Пізніше' : 'Позже'}</button>
          </>
        ) : (
          <>
            <h2>{uk ? 'Тримай!' : 'Держи!'}</h2>
            <div className="wt-gift-box got"><Emo e={got.icon} /></div>
            <div className="wt-gift-amount">{got.amount}</div>
            <button className="wt-btn-gold" onClick={onDone}>{uk ? 'Дякую, бабусю!' : 'Спасибо, бабуль!'}</button>
          </>
        )}
      </div>
    </div>
  );
}
