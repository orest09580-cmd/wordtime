import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../components/Page';
import { IconBack, IconLock } from '../components/Icons';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { speak } from '../lib/tts';
import { shuffle } from '../games/common';
import { CHAPTER_1, CHAPTER_2, JOB_WORDS } from './content';
import {
  TICKET_PRICE, UPGRADES, clientPay, liveEnergy, maxEnergy, stallEarned, stallRate, story, upgradePrice, useStory,
  type StoryState,
} from './state';
import type { Effects, Episode, L, Step, Who } from './types';

const IMG = `${import.meta.env.BASE_URL}story/`;
const CH = CHAPTER_1;
const JOB_COST = 5;
const KEBAB = { price: 5, food: 40 };
const HOSTEL = 8;

/* ── language ─────────────────────────────────────────────── */

function useTx() {
  const { lang } = useI18n();
  const l: keyof L = lang === 'uk' ? 'uk' : 'ru';
  const s = useStory();
  const name = s.name || (l === 'uk' ? 'Онучок' : 'Внучок');
  return (x: L | string, vars?: Record<string, string | number>) => {
    let out = typeof x === 'string' ? x : x[l];
    out = out.replaceAll('{name}', name);
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  };
}

const r = (ru: string, uk: string): L => ({ ru, uk });
const UI = {
  title: r('Ба, я доехал!', 'Ба, я доїхав!'),
  chapter: r('Глава {n}', 'Розділ {n}'),
  goal: r('Цель главы', 'Мета розділу'),
  goalDone: r('Цель выполнена!', 'Мету виконано!'),
  bank: r('Копилка на билет в Лондорф', 'Скарбничка на квиток до Лондорфа'),
  toBank: r('Отложить 10 £', 'Відкласти 10 £'),
  sus: r('Подозрения бабушки', 'Підозри бабусі'),
  money: r('Деньги', 'Гроші'),
  health: r('Здоровье', 'Здоров’я'),
  food: r('Сытость', 'Ситість'),
  energy: r('Энергия', 'Енергія'),
  play: r('Играть', 'Грати'),
  replay: r('Ещё раз', 'Ще раз'),
  episodes: r('Эпизоды', 'Епізоди'),
  needMoney: r('Нужно {n} £', 'Потрібно {n} £'),
  noEnergy: r('Мало энергии. +1 через {t}', 'Замало енергії. +1 через {t}'),
  sideJobs: r('Подработка и жизнь', 'Підробіток і життя'),
  job: r('Час пик у Эша', 'Година пік у Еша'),
  jobDesc: r('Понимай заказы и зарабатывай. До {n} £ за смену', 'Розумій замовлення й заробляй. До {n} £ за зміну'),
  eat: r('Кебаб у Эша', 'Кебаб у Еша'),
  eatDesc: r('+{n} сытости', '+{n} ситості'),
  hostel: r('Ночь в хостеле', 'Ніч у хостелі'),
  hostelDesc: r('Здоровье до 100', 'Здоров’я до 100'),
  bench: r('Поспать на лавке', 'Поспати на лавці'),
  benchDesc: r('Бесплатно. Здоровье 50, но бабушка что-то почует', 'Безкоштовно. Здоров’я 50, але бабуся щось відчує'),
  ups: r('Прокачка', 'Прокачування'),
  upsDesc: r('Вкладывай в себя, как советовал Альберт', 'Вкладай у себе, як радив Альберт'),
  stall: r('Чайный лоток наторговал', 'Чайний лоток наторгував'),
  collect: r('Забрать', 'Забрати'),
  lvl: r('ур. {n}', 'рів. {n}'),
  max: r('Максимум', 'Максимум'),
  next: r('Дальше', 'Далі'),
  check: r('Проверить', 'Перевірити'),
  wrong: r('Не совсем. Подсказка: {h}', 'Не зовсім. Підказка: {h}'),
  nameQ: r('Как тебя зовут?', 'Як тебе звати?'),
  namePh: r('Твоё имя', 'Твоє ім’я'),
  ok: r('Готово', 'Готово'),
  epDone: r('Эпизод пройден!', 'Епізод пройдено!'),
  zinaWrites: r('Баба Зина пишет', 'Баба Зіна пише'),
  toHub: r('К истории', 'До історії'),
  soon: r('скоро', 'незабаром'),
  closedEps: r('Пройдена · {n} эпизодов. Нажми, чтобы вспомнить', 'Пройдено · {n} епізодів. Натисни, щоб згадати'),
  reset: r('Начать историю заново', 'Почати історію заново'),
  resetSure: r('Точно? Нажми ещё раз', 'Точно? Натисни ще раз'),
  learnTap: r('Нажми на слово, чтобы послушать', 'Натисни на слово, щоб послухати'),
  shiftStart: r('Начать смену · ⚡{n}', 'Почати зміну · ⚡{n}'),
  shiftIntro: r('Клиенты заказывают по-английски. Выбери, что им дать. Быстро: очередь ждёт!', 'Клієнти замовляють англійською. Обери, що їм дати. Швидко: черга чекає!'),
  shiftOver: r('Смена окончена!', 'Зміну завершено!'),
  shiftRes: r('Правильно: {c} из {n}', 'Правильно: {c} з {n}'),
  earned: r('Заработано', 'Зароблено'),
  again: r('Ещё смену', 'Ще зміну'),
  please: r('{w}, please!', '{w}, please!'),
  tip: r('Комбо! +1 £ чаевых', 'Комбо! +1 £ чайових'),
  intro: r('Внучек, ты же в Лондорфе? Позвони бабушке!', 'Онучку, ти ж у Лондорфі? Подзвони бабусі!'),
  other: r('Другие игры', 'Інші ігри'),
};

/* ── Zina everywhere ─────────────────────────────────────── */

const ZINA = {
  hungry: r('Внучек, ты там не голодаешь? Голос какой-то худой. Сходи к этому своему Эшу, поешь!', 'Онучку, ти там не голодуєш? Голос якийсь худий. Сходи до того свого Еша, поїж!'),
  sick: r('Ты бледный какой-то! Ляг поспи, а то я сама приеду лечить. С банками!', 'Ти якийсь блідий! Ляж поспи, а то я сама приїду лікувати. З банками!'),
  tired: r('Опять до ночи сидишь? Спать надо, полиглот!', 'Знову до ночі сидиш? Спати треба, поліглоте!'),
  sus: r('{name}, ты мне врёшь. Я по глазам вижу. Даже через телефон.', '{name}, ти мені брешеш. Я по очах бачу. Навіть через телефон.'),
  rich: r('Ого, деньги завелись! Только Расти этому не показывай.', 'Ого, гроші завелися! Тільки Расті цьому не показуй.'),
  jobIntro: r('Работа — это хорошо! Только английский не путай: «чай» — это tea, а не «ти».', 'Робота — це добре! Тільки англійську не плутай: «чай» — це tea, а не «ти».'),
  jobGreat: r('Вот это мой внук! Все клиенты довольны! Гале расскажу.', 'Оце мій онук! Усі клієнти задоволені! Галі розкажу.'),
  jobOk: r('Неплохо! Но дед твой в твои годы считал быстрее. Ещё смену!', 'Непогано! Але дід твій у твої роки рахував швидше. Ще зміну!'),
  jobBad: r('Ой, внучек... Ты что там людям наливаешь? Учи слова!', 'Ой, онучку... Ти що там людям наливаєш? Учи слова!'),
  upsIntro: r('Альберт дело говорит: в себя вкладывай. Только не в ерунду!', 'Альберт діло каже: у себе вкладай. Тільки не в дурниці!'),
  buy_phrasebook: r('Книжку купил? Наконец-то! Читай перед сном, а не тикток.', 'Книжку купив? Нарешті! Читай перед сном, а не тікток.'),
  buy_thermos: r('Термос — вещь! Чай с собой носи, а то простудишься.', 'Термос — річ! Чай із собою носи, а то застудишся.'),
  buy_stall: r('Свой бизнес! Весь в прабабку, она семечками торговала.', 'Свій бізнес! Увесь у прабабцю, вона насінням торгувала.'),
  buy_sneakers: r('Кроссовки взял? Бери на размер больше, нога растёт!', 'Кросівки взяв? Бери на розмір більше, нога росте!'),
  eat: r('Поел? Молодец! А то я уже посылку собирать хотела.', 'Поїв? Молодець! А то я вже посилку збирати хотіла.'),
  bank: r('В копилку отложил? Вот это правильно! Билет сам себя не купит.', 'У скарбничку відклав? Оце правильно! Квиток сам себе не купить.'),
};

/** Zina's line for the hub: what worries her most right now. */
function zinaMood(s: StoryState, energy: number, fallback: L): { text: L; mood?: 'angry' | 'shock' } {
  if (s.health <= 30) return { text: ZINA.sick, mood: 'shock' };
  if (s.food <= 20) return { text: ZINA.hungry, mood: 'shock' };
  if (s.sus >= 60) return { text: ZINA.sus, mood: 'angry' };
  if (energy <= 5) return { text: ZINA.tired };
  return { text: fallback };
}

/** A small card where Zina comments on what the player is doing. */
function ZinaSays({ text, mood }: { text: L; mood?: string }) {
  const tx = useTx();
  return (
    <div className="st-zina-says" key={text.ru}>
      <span className="st-zina-av"><img src={`${IMG}zina.png`} alt="" />{mood && <i className="st-mood-badge">{mood === 'angry' ? '😤' : '😱'}</i>}</span>
      <div className="st-zina-text"><div className="st-who">{tx(WHO_ZINA)}</div>{tx(text)}</div>
    </div>
  );
}
const WHO_ZINA = r('Баба Зина', 'Баба Зіна');

/* ── faces ────────────────────────────────────────────────── */

const WHO: Record<Who, { name: L; c: string; emoji?: string }> = {
  zina: { name: r('Баба Зина', 'Баба Зіна'), c: 'orange' },
  me: { name: r('{name}', '{name}'), c: 'blue' },
  ash: { name: r('Эш', 'Еш'), c: 'green', emoji: '🧔🏽' },
  rusty: { name: r('Расти', 'Расті'), c: 'pink', emoji: '🕶️' },
  albert: { name: r('Альберт', 'Альберт'), c: 'teal', emoji: '👴🏻' },
  stewardess: { name: r('Стюардесса', 'Стюардеса'), c: 'blue', emoji: '👩🏼‍✈️' },
  captain: { name: r('Капитан', 'Капітан'), c: 'primary', emoji: '👨🏻‍✈️' },
  clerk: { name: r('Багажная служба', 'Багажна служба'), c: 'yellow', emoji: '👩🏾‍💼' },
  gary: { name: r('Голубь Гэри', 'Голуб Гері'), c: 'red', emoji: '🐦' },
  speaker: { name: r('Объявление', 'Оголошення'), c: 'primary', emoji: '📢' },
  ai: { name: r('Нейросеть', 'Нейромережа'), c: 'teal', emoji: '🤖' },
  narrator: { name: r('', ''), c: 'primary' },
};

function Grandson({ size = 44 }: { size?: number }) {
  return (
    <svg className="st-face-svg" width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id="gsbg" cx="40%" cy="35%" r="75%"><stop offset="0" stopColor="#6FC3FF" /><stop offset="1" stopColor="#2E7DE0" /></radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill="url(#gsbg)" />
      <path d="M14 100c2-20 16-30 36-30s34 10 36 30z" fill="#FF9A1F" />
      <path d="M38 72l12 12 12-12" fill="none" stroke="#DB7500" strokeWidth="4" strokeLinecap="round" />
      <rect x="43" y="58" width="14" height="14" rx="5" fill="#F2C3A0" />
      <ellipse cx="50" cy="46" rx="20" ry="22" fill="#F7D2B4" />
      <path d="M29 42c-1-17 10-25 22-25 13 0 22 8 21 24-4-6-9-9-15-10 2 3 2 5 1 7-6-5-15-6-22-3-3 1-5 4-7 7z" fill="#5B3A29" />
      <circle cx="42" cy="48" r="3" fill="#2A2238" />
      <circle cx="58" cy="48" r="3" fill="#2A2238" />
      <path d="M44 58c4 3 8 3 12 0" fill="none" stroke="#B5524A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="37" cy="55" r="4" fill="#FF8C8C" opacity=".45" />
      <circle cx="63" cy="55" r="4" fill="#FF8C8C" opacity=".45" />
    </svg>
  );
}

function Face({ who, size = 44, mood }: { who: Who; size?: number; mood?: string }) {
  const w = WHO[who];
  const cls = `st-face${mood ? ` mood-${mood}` : ''}`;
  const badge = mood === 'angry' ? '😤' : mood === 'shock' ? '😱' : null;
  if (who === 'zina') return <span className="st-face-wrap"><img className={cls} src={`${IMG}zina.png`} width={size} height={size} alt="" />{badge && <i className="st-mood-badge">{badge}</i>}</span>;
  if (who === 'me') return <span className={cls} style={{ width: size, height: size }}><Grandson size={size} /></span>;
  return (
    <span className={cls} style={{ width: size, height: size, background: `var(--${w.c}-soft)`, fontSize: size * 0.52 }}>{w.emoji}</span>
  );
}

const Speaker = ({ text }: { text: string }) => (
  <button className="st-say" aria-label="play" onClick={(e) => { e.stopPropagation(); haptic.tap(); void speak(text, 'en-GB', 0.85); }}>
    <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
  </button>
);

/* ── bits ─────────────────────────────────────────────────── */

function fmtTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function useNow(every = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), every); return () => window.clearInterval(id); }, [every]);
  return now;
}

function Stats({ s, now }: { s: StoryState; now: number }) {
  const tx = useTx();
  const en = liveEnergy(s, now);
  const items: { k: string; ico: string; v: ReactNode; pct?: number; c: string; label: L }[] = [
    { k: 'money', ico: '£', v: s.money, c: 'green', label: UI.money },
    { k: 'health', ico: '❤', v: s.health, pct: s.health, c: 'red', label: UI.health },
    { k: 'food', ico: '🍗', v: s.food, pct: s.food, c: 'orange', label: UI.food },
    { k: 'energy', ico: '⚡', v: en.value, pct: (en.value / maxEnergy(s)) * 100, c: 'yellow', label: UI.energy },
  ];
  return (
    <div className="st-stats">
      {items.map((i) => (
        <div key={i.k} className={`st-stat c-${i.c}${i.pct !== undefined && i.pct <= 20 ? ' low' : ''}`} title={tx(i.label)}>
          <div className="st-stat-top"><span className="st-stat-ico">{i.ico}</span><b>{i.v}</b></div>
          {i.pct !== undefined ? <div className="st-mini"><i style={{ width: `${Math.max(0, Math.min(100, i.pct))}%` }} /></div> : <div className="st-stat-lbl">{tx(i.label)}</div>}
        </div>
      ))}
    </div>
  );
}

function Fx({ fx }: { fx: Effects }) {
  const parts: [string, number, string][] = [];
  if (fx.money) parts.push(['£', fx.money, 'green']);
  if (fx.health) parts.push(['❤', fx.health, 'red']);
  if (fx.food) parts.push(['🍗', fx.food, 'orange']);
  if (fx.energy) parts.push(['⚡', fx.energy, 'yellow']);
  if (fx.bank) parts.push(['🫙', fx.bank, 'teal']);
  if (fx.sus) parts.push(['👵', fx.sus, 'pink']);
  if (!parts.length) return null;
  return (
    <span className="st-fx-row">
      {parts.map(([ico, v, c]) => {
        const good = ico === '👵' ? v < 0 : v > 0;
        return <span key={ico} className={`st-fx ${good ? 'good' : 'bad'} c-${c}`}>{ico} {v > 0 ? `+${v}` : v}</span>;
      })}
    </span>
  );
}

/* ── hub ──────────────────────────────────────────────────── */

function Hub() {
  const s = useStory();
  const tx = useTx();
  const navigate = useNavigate();
  const now = useNow();
  const [resetArm, setResetArm] = useState(false);
  const en = liveEnergy(s, now);
  const has = (id: string) => s.done.includes(id);
  const jobOpen = has('c1e6');
  const upsOpen = has('c1e7');
  const lastDone = [...CH.episodes].reverse().find((e) => has(e.id));
  const chapterDone = CH.episodes.every((e) => has(e.id));
  const goalDone = has('c1e9');
  const current = CH.episodes.find((e) => !has(e.id));
  const stallGot = stallEarned(s, now);
  const heroLine = zinaMood(s, en.value, lastDone ? lastDone.zinaAfter : UI.intro);
  const [showDone, setShowDone] = useState(false);
  const [said, setSaid] = useState<L | null>(null);
  useEffect(() => { if (!said) return; const id = window.setTimeout(() => setSaid(null), 4000); return () => window.clearTimeout(id); }, [said]);

  const open = (ep: Episode) => {
    if (ep.needMoney && s.money < ep.needMoney) { haptic.error(); return; }
    if (!story.spend(ep.cost)) { haptic.error(); return; }
    haptic.tap();
    navigate(`/story/ep/${ep.id}`);
  };

  return (
    <Page name="story" back="/">
      <main className="st-hub">
        <div className="wt-header">
          <div className="wt-back" role="button" onClick={() => navigate('/')}><IconBack /> <span>{tx(UI.other)}</span></div>
          <div className="wt-pill st-money">£ {s.money}</div>
        </div>

        <section className="st-hero">
          <div className="st-hero-bg" />
          <img className="st-hero-zina" src={`${IMG}zina-cut.png`} alt="" />
          <div className="st-hero-text">
            <div className="st-kicker">{tx(UI.chapter, { n: CH.n })} · {tx(CH.title)}</div>
            <h1>{tx(UI.title)}</h1>
            <div className={`st-hero-bubble${heroLine.mood ? ` mood-${heroLine.mood}` : ''}`} key={heroLine.text.ru}>{tx(heroLine.text)}</div>
          </div>
        </section>

        <div className="st-sus">
          <span>👵 {tx(UI.sus)}</span>
          <div className="st-sus-bar"><i style={{ width: `${s.sus}%` }} /></div>
          <b>{s.sus}%</b>
        </div>

        <Stats s={s} now={now} />
        {en.nextIn > 0 && <div className="st-regen">⚡ +1 · {fmtTime(en.nextIn)}</div>}

        <section className="st-goals">
          <div className={`wt-card st-goal${goalDone ? ' done' : ''}`}>
            <div className="st-goal-lbl">{tx(UI.goal)}</div>
            <div className="st-goal-title">{goalDone ? tx(UI.goalDone) : tx(CH.goal)}</div>
            <div className="wt-progress"><i style={{ width: `${goalDone ? 100 : Math.min(100, (s.money / CH.goalMoney) * 100)}%` }} /></div>
            <div className="st-goal-num">{goalDone ? '✓' : `${Math.min(s.money, CH.goalMoney)} / ${CH.goalMoney} £`}</div>
          </div>
          <div className={`wt-card st-goal bank${s.flags.includes('dream') ? '' : ' locked'}`}>
            <div className="st-goal-lbl">🫙 {tx(UI.bank)}</div>
            <div className="wt-progress"><i style={{ width: `${Math.min(100, (s.bank / TICKET_PRICE) * 100)}%` }} /></div>
            <div className="st-goal-row">
              <div className="st-goal-num">{s.bank} / {TICKET_PRICE} £</div>
              {s.flags.includes('dream') && goalDone && (
                <button className="wt-btn sm ghost" disabled={s.money < 10} onClick={() => { story.toBank(10); haptic.success(); setSaid(ZINA.bank); }}>{tx(UI.toBank)}</button>
              )}
            </div>
          </div>
        </section>

        {stallGot > 0 && (
          <div className="wt-card st-stall">
            <span className="st-ico-big">🫖</span>
            <div><div className="st-row-title">{tx(UI.stall)}</div><div className="st-row-sub">+{stallGot} £ · {stallRate(s)} £/h</div></div>
            <button className="wt-btn green sm" onClick={() => { story.collectStall(); haptic.success(); }}>{tx(UI.collect)}</button>
          </div>
        )}

        {chapterDone && (
          <>
            <div className="wt-card st-chapter-next">
              <div className="st-kicker">{tx(UI.chapter, { n: 2 })} · {tx(UI.soon)}</div>
              <div className="st-chapter-next-title">{tx(CHAPTER_2.title)}</div>
              <div className="st-row-sub">{tx(CHAPTER_2.goal)}</div>
              <ZinaSays text={CHAPTER_2.zina} />
            </div>
            <div className="wt-card tap st-chapter-closed" onClick={() => setShowDone(!showDone)}>
              <span className="st-ep-num done-num">✓</span>
              <div className="st-row-main"><div className="st-row-title">{tx(UI.chapter, { n: CH.n })} · {tx(CH.title)}</div><div className="st-row-sub">{tx(UI.closedEps, { n: CH.episodes.length })}</div></div>
              <span className="st-tag">{showDone ? '▴' : '▾'}</span>
            </div>
          </>
        )}
        {(!chapterDone || showDone) && <h2 className="wt-section-title">{tx(UI.episodes)}</h2>}
        {(!chapterDone || showDone) && <div className="st-path">
          {CH.episodes.map((ep, i) => {
            const done = has(ep.id);
            const isCur = ep === current;
            const locked = !done && !isCur;
            const short = isCur && ep.needMoney && s.money < ep.needMoney;
            const tired = isCur && en.value < ep.cost;
            return (
              <div key={ep.id} className={`st-ep${done ? ' done' : ''}${isCur ? ' cur' : ''}${locked ? ' locked' : ''}${ep.needMoney ? ' boss' : ''}`}>
                <div className="st-ep-num">{done ? '✓' : locked ? <IconLock /> : i + 1}</div>
                <div className="st-ep-body">
                  <div className="st-ep-title">{tx(ep.title)}</div>
                  <div className="st-ep-teaser">{tx(ep.teaser)}</div>
                  {isCur && (
                    <>
                      <button className="wt-btn green block st-ep-play" disabled={!!short || tired} onClick={() => open(ep)}>
                        {short ? tx(UI.needMoney, { n: ep.needMoney! }) : tired ? tx(UI.noEnergy, { t: fmtTime(en.nextIn) }) : `${tx(UI.play)}${ep.cost ? ` · ⚡${ep.cost}` : ''}`}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>}

        {(jobOpen || upsOpen) && <h2 className="wt-section-title">{tx(UI.sideJobs)}</h2>}
        {jobOpen && (
          <div className="wt-card tap st-row" onClick={() => { haptic.tap(); navigate('/story/job'); }}>
            <span className="st-ico-big" style={{ background: 'var(--green-soft)' }}>🥙</span>
            <div className="st-row-main"><div className="st-row-title">{tx(UI.job)}</div><div className="st-row-sub">{tx(UI.jobDesc, { n: clientPay(s) * 8 + 4 })}</div></div>
            <span className="st-tag">⚡{JOB_COST}</span>
          </div>
        )}
        {upsOpen && (
          <div className="wt-card tap st-row" onClick={() => { haptic.tap(); navigate('/story/up'); }}>
            <span className="st-ico-big" style={{ background: 'var(--primary-soft)' }}>📈</span>
            <div className="st-row-main"><div className="st-row-title">{tx(UI.ups)}</div><div className="st-row-sub">{tx(UI.upsDesc)}</div></div>
            <span className="st-tag">›</span>
          </div>
        )}
        {jobOpen && (
          <div className="st-row-pair">
            <button className="wt-card st-small" disabled={s.money < KEBAB.price || s.food >= 100} onClick={() => { if (story.eat(KEBAB.price, KEBAB.food)) { haptic.success(); setSaid(ZINA.eat); } }}>
              <span>🥙</span><b>{tx(UI.eat)}</b><small>{tx(UI.eatDesc, { n: KEBAB.food })} · {KEBAB.price} £</small>
            </button>
            {s.money >= HOSTEL || s.health > 30 ? (
              <button className="wt-card st-small" disabled={s.money < HOSTEL || s.health >= 100} onClick={() => { if (story.rest(HOSTEL)) haptic.success(); }}>
                <span>🛏️</span><b>{tx(UI.hostel)}</b><small>{tx(UI.hostelDesc)} · {HOSTEL} £</small>
              </button>
            ) : (
              <button className="wt-card st-small" onClick={() => { story.apply({ health: 50 - s.health, sus: 10 }); haptic.tap(); }}>
                <span>🌙</span><b>{tx(UI.bench)}</b><small>{tx(UI.benchDesc)}</small>
              </button>
            )}
          </div>
        )}

        {said && <div className="st-toast"><ZinaSays text={said} /></div>}

        <button className="st-reset" onClick={() => { if (resetArm) { story.reset(); setResetArm(false); } else setResetArm(true); }}>
          {resetArm ? tx(UI.resetSure) : tx(UI.reset)}
        </button>
      </main>
    </Page>
  );
}

/* ── episode player ───────────────────────────────────────── */

type Item =
  | { t: 'scene'; place: L; bg: string }
  | { t: 'say'; who: Who; text: L; mood?: string }
  | { t: 'en'; who: Who; en: string; tr: L }
  | { t: 'sign'; title: L; en: string; tr: L }
  | { t: 'learn'; title: L; words: { en: string; tr: L }[] }
  | { t: 'fx'; fx: Effects; text: L }
  | { t: 'answer'; text: L | string; en?: boolean; fx?: Effects };

const isInteractive = (s: Step) => s.k === 'pick' || s.k === 'build' || s.k === 'choice' || s.k === 'name';

/** Moves through passive steps until one needs a tap or an answer. Scenes and branches pass through on their own. */
function pump(queue: Step[], feed: Item[], flags: string[]): { queue: Step[]; feed: Item[] } {
  const q = [...queue];
  const f = [...feed];
  while (q.length) {
    const st = q[0];
    if (st.k === 'scene') { q.shift(); f.push({ t: 'scene', place: st.place, bg: st.bg }); continue; }
    if (st.k === 'if') { q.shift(); q.unshift(...(flags.includes(st.flag) ? st.then : st.else ?? [])); continue; }
    if (isInteractive(st)) break;
    q.shift();
    if (st.k === 'say') f.push({ t: 'say', who: st.who, text: st.text, mood: st.mood });
    else if (st.k === 'en') { f.push({ t: 'en', who: st.who, en: st.en, tr: st.tr }); void speak(st.en, 'en-GB', 0.85); }
    else if (st.k === 'sign') f.push({ t: 'sign', title: st.title, en: st.en, tr: st.tr });
    else if (st.k === 'learn') f.push({ t: 'learn', title: st.title, words: st.words });
    else if (st.k === 'fx') { story.apply(st.fx); f.push({ t: 'fx', fx: st.fx, text: st.text }); }
    break;
  }
  return { queue: q, feed: f };
}

function FeedItem({ it }: { it: Item }) {
  const tx = useTx();
  switch (it.t) {
    case 'scene':
      return <div className={`st-scene bg-${it.bg}`}><span>📍 {tx(it.place)}</span></div>;
    case 'say':
      if (it.who === 'narrator') return <div className="st-narr">{tx(it.text)}</div>;
      return (
        <div className={`st-msg${it.who === 'me' ? ' me' : ''}${it.who === 'zina' ? ' zina' : ''}`}>
          <Face who={it.who} mood={it.mood} />
          <div className={`st-bubble${it.mood ? ` mood-${it.mood}` : ''}`}>
            <div className="st-who">{tx(WHO[it.who].name)}</div>
            {tx(it.text)}
          </div>
        </div>
      );
    case 'en':
      return (
        <div className="st-msg en">
          <Face who={it.who} />
          <div className="st-bubble">
            <div className="st-who">{tx(WHO[it.who].name)}</div>
            <div className="st-en"><span>{it.en}</span><Speaker text={it.en} /></div>
            <div className="st-tr">{tx(it.tr)}</div>
          </div>
        </div>
      );
    case 'sign':
      return (
        <div className="st-sign">
          <div className="st-sign-title">{tx(it.title)}</div>
          <pre className="st-sign-en">{it.en}</pre>
          <Speaker text={it.en.replace(/\n/g, '. ')} />
          <div className="st-sign-tr">{tx(it.tr)}</div>
        </div>
      );
    case 'learn':
      return (
        <div className="st-learn">
          <div className="st-learn-title">📚 {tx(it.title)}</div>
          <div className="st-learn-sub">{tx(UI.learnTap)}</div>
          <div className="st-words">
            {it.words.map((w) => (
              <button key={w.en} className="st-word" onClick={(e) => { e.stopPropagation(); haptic.tap(); void speak(w.en, 'en-GB', 0.8); }}>
                <b>{w.en}</b><span>{tx(w.tr)}</span>
              </button>
            ))}
          </div>
        </div>
      );
    case 'fx':
      return <div className="st-fxline"><span>{tx(it.text)}</span><Fx fx={it.fx} /></div>;
    case 'answer':
      return (
        <div className="st-msg me">
          <Face who="me" />
          <div className="st-bubble">
            <div className="st-who">{tx(WHO.me.name)}</div>
            {it.en ? <div className="st-en"><span>{typeof it.text === 'string' ? it.text : tx(it.text)}</span></div> : tx(it.text)}
            {it.fx && <Fx fx={it.fx} />}
          </div>
        </div>
      );
  }
}

function Player() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tx = useTx();
  const s = useStory();
  const ep = CH.episodes.find((e) => e.id === id);
  const [{ queue, feed }, setRun] = useState(() => (ep ? pump(ep.steps, [], story.get().flags) : { queue: [], feed: [] }));
  const [miss, setMiss] = useState<string | null>(null);
  const [built, setBuilt] = useState<number[]>([]);
  const [name, setName] = useState('');
  const [done, setDone] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const [start] = useState(() => ({ money: s.money, health: s.health, food: s.food, sus: s.sus, bank: s.bank }));

  const head = queue[0];
  const tiles = useMemo(() => (head?.k === 'build' ? shuffle([...head.answer, ...head.extra]) : []), [head]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [feed.length, head, miss, done]);

  if (!ep) return null;

  const advance = (extra: Item[] = [], rest: Step[] = queue.slice(1)) => {
    setMiss(null);
    setBuilt([]);
    setRun(pump(rest, [...feed, ...extra], story.get().flags));
  };

  const next = () => {
    if (!queue.length) {
      story.finish(ep.id);
      haptic.success();
      setDone(true);
      return;
    }
    haptic.tap();
    setRun(pump(queue, feed, story.get().flags));
  };

  const wrong = (h: L) => { haptic.error(); setMiss(tx(UI.wrong, { h: tx(h) })); };

  let panel: ReactNode = null;
  if (done) {
    const e = story.get();
    const total: Effects = { money: e.money - start.money, health: e.health - start.health, food: e.food - start.food, sus: e.sus - start.sus, bank: e.bank - start.bank };
    const last = ep === CH.episodes[CH.episodes.length - 1];
    panel = (
      <div className="st-done">
        <div className="st-done-title">{last ? '🎉 ' : ''}{tx(UI.epDone)}</div>
        <Fx fx={total} />
        <div className="st-call">
          <img src={`${IMG}zina.png`} alt="" />
          <div><div className="st-who">{tx(UI.zinaWrites)}</div>{tx(ep.zinaAfter)}</div>
        </div>
        <button className="wt-btn green big block" onClick={() => navigate('/story')}>{tx(UI.toHub)}</button>
      </div>
    );
  } else if (!head) {
    panel = <button className="wt-btn green big block" onClick={next}>{tx(UI.next)}</button>;
  } else if (head.k === 'name') {
    panel = (
      <form className="st-name" onSubmit={(e) => { e.preventDefault(); const n = name.trim().slice(0, 20); if (!n) return; story.setName(n); haptic.success(); advance([{ t: 'answer', text: { ru: `Ба, это я, ${n}!`, uk: `Ба, це я, ${n}!` } }]); }}>
        <label>{tx(UI.nameQ)}</label>
        <input autoFocus value={name} maxLength={20} placeholder={tx(UI.namePh)} onChange={(e) => setName(e.target.value)} />
        <button className="wt-btn green big block" disabled={!name.trim()}>{tx(UI.ok)}</button>
      </form>
    );
  } else if (head.k === 'pick') {
    panel = (
      <div className="st-ask">
        <div className="st-q">{tx(head.q)}</div>
        <div className="st-opts">
          {head.options.map((o, i) => (
            <button key={i} className="st-opt" onClick={() => {
              if (i !== head.answer) return wrong(head.hint);
              haptic.success();
              advance([{ t: 'answer', text: o }]);
            }}>{tx(o)}</button>
          ))}
        </div>
        {miss && <div className="st-miss">{miss}</div>}
      </div>
    );
  } else if (head.k === 'build') {
    const words = built.map((i) => tiles[i]);
    panel = (
      <div className="st-ask">
        <div className="st-q">{tx(head.q)}</div>
        <div className="st-line">{words.length ? words.map((w, j) => <button key={j} className="st-tile on" onClick={() => setBuilt(built.filter((_, k) => k !== j))}>{w}</button>) : <span className="st-line-ph">…</span>}</div>
        <div className="st-tiles">
          {tiles.map((w, i) => <button key={i} className="st-tile" disabled={built.includes(i)} onClick={() => { haptic.tap(); setBuilt([...built, i]); }}>{w}</button>)}
        </div>
        <button className="wt-btn green big block" disabled={!built.length} onClick={() => {
          if (words.join(' ') !== head.answer.join(' ')) { setBuilt([]); return wrong(head.hint); }
          haptic.success();
          const text = `${head.answer.join(' ')}.`;
          void speak(text, 'en-GB', 0.85);
          advance([{ t: 'answer', text, en: true }]);
        }}>{tx(UI.check)}</button>
        {miss && <div className="st-miss">{miss}</div>}
      </div>
    );
  } else if (head.k === 'choice') {
    panel = (
      <div className="st-ask">
        <div className="st-q">{tx(head.q)}</div>
        <div className="st-opts">
          {head.options.map((o, i) => (
            <button key={i} className={`st-opt${o.en ? ' en' : ''}`} onClick={() => {
              haptic.tap();
              if (o.en) void speak(tx(o.label), 'en-GB', 0.85);
              if (o.fx) story.apply(o.fx);
              advance([{ t: 'answer', text: o.label, en: o.en, fx: o.fx }], [...o.then, ...queue.slice(1)]);
            }}>{tx(o.label)}</button>
          ))}
        </div>
      </div>
    );
  } else {
    panel = <button className="wt-btn green big block" onClick={next}>{tx(UI.next)}</button>;
  }

  const total = ep.steps.length;
  const left = queue.length;
  return (
    <Page name="story" back="/story" className="st-play-page">
      <div className="st-play">
        <div className="st-top">
          <button className="st-x" onClick={() => navigate('/story')} aria-label="close"><IconBack /></button>
          <div className="st-top-title">{tx(ep.title)}</div>
          <div className="st-top-stats"><span>£{s.money}</span><span>❤{s.health}</span><span>👵{s.sus}%</span></div>
        </div>
        <div className="st-top-bar"><i style={{ width: `${done ? 100 : Math.max(4, 100 - (left / Math.max(total, left)) * 100)}%` }} /></div>
        <div className="st-feed" onClick={() => { if (!done && head && !isInteractive(head)) next(); }}>
          {feed.map((it, i) => <div key={i} className="st-in"><FeedItem it={it} /></div>)}
          <div ref={endRef} />
        </div>
        <div className="st-panel">{panel}</div>
      </div>
    </Page>
  );
}

/* ── job: rush hour at Ash's ──────────────────────────────── */

const CUSTOMERS = ['👩🏻', '🧔🏻', '👵🏼', '👨🏾', '👧🏼', '👮🏻‍♂️', '🧑🏽‍🎤', '👷🏻'];
const ROUNDS = 8;
const SHIFT_MS = 45_000;

function Job() {
  const s = useStory();
  const tx = useTx();
  const { lang } = useI18n();
  const l: keyof L = lang === 'uk' ? 'uk' : 'ru';
  const navigate = useNavigate();
  const now = useNow(200);
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro');
  const [round, setRound] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [score, setScore] = useState({ c: 0, combo: 0, earned: 0 });
  const [flash, setFlash] = useState<{ i: number; ok: boolean } | null>(null);
  const [orders, setOrders] = useState<{ word: (typeof JOB_WORDS)[number]; opts: string[]; who: string }[]>([]);

  const begin = () => {
    if (!story.spend(JOB_COST)) { haptic.error(); return; }
    const picks = shuffle(JOB_WORDS).slice(0, ROUNDS);
    setOrders(picks.map((w) => ({
      word: w,
      who: CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)],
      opts: shuffle([w.tr[l], ...shuffle(JOB_WORDS.filter((x) => x !== w)).slice(0, 3).map((x) => x.tr[l])]),
    })));
    setRound(0); setScore({ c: 0, combo: 0, earned: 0 }); setStartAt(Date.now()); setPhase('play');
  };

  const order = orders[round];
  useEffect(() => { if (phase === 'play' && order) void speak(`${order.word.en}, please!`, 'en-GB', 0.85); }, [phase, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeLeft = phase === 'play' ? Math.max(0, SHIFT_MS - (now - startAt)) : SHIFT_MS;
  const end = (sc = score) => { story.shiftDone(sc.earned, sc.c); setScore(sc); setPhase('end'); haptic.success(); };
  useEffect(() => { if (phase === 'play' && timeLeft <= 0) end(); }, [timeLeft, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (i: number) => {
    if (flash || !order) return;
    const ok = order.opts[i] === order.word.tr[l];
    const combo = ok ? score.combo + 1 : 0;
    const pay = ok ? clientPay(s) + (combo > 0 && combo % 3 === 0 ? 1 : 0) : 0;
    const sc = { c: score.c + (ok ? 1 : 0), combo, earned: score.earned + pay };
    if (ok) haptic.success(); else haptic.error();
    setFlash({ i, ok });
    setScore(sc);
    window.setTimeout(() => {
      setFlash(null);
      if (round + 1 >= ROUNDS) end(sc); else setRound(round + 1);
    }, ok ? 450 : 900);
  };

  const en = liveEnergy(s, now);
  return (
    <Page name="story" back="/story">
      <main className="st-job">
        <div className="wt-header">
          <div className="wt-back" role="button" onClick={() => navigate('/story')}><IconBack /> <span>{tx(UI.title)}</span></div>
          <div className="wt-pill st-money">£ {s.money}</div>
        </div>
        <div className="st-job-head"><span className="st-ico-big">🥙</span><h1>{tx(UI.job)}</h1></div>

        {phase === 'intro' && (
          <div className="wt-card st-job-intro">
            <div className="st-msg"><Face who="ash" /><div className="st-bubble"><div className="st-who">{tx(WHO.ash.name)}</div>{tx(UI.shiftIntro)}</div></div>
            <ZinaSays text={ZINA.jobIntro} />
            <div className="st-job-pay">£ {clientPay(s)} / 1 · 🔥 3 = +1 £</div>
            <button className="wt-btn green big block" disabled={en.value < JOB_COST} onClick={begin}>
              {en.value < JOB_COST ? tx(UI.noEnergy, { t: fmtTime(en.nextIn) }) : tx(UI.shiftStart, { n: JOB_COST })}
            </button>
          </div>
        )}

        {phase === 'play' && order && (
          <>
            <div className="st-job-bar"><i style={{ width: `${(timeLeft / SHIFT_MS) * 100}%` }} /></div>
            <div className="st-job-meta"><span>{round + 1}/{ROUNDS}</span><span>+£{score.earned}</span>{score.combo >= 2 && <span className="st-combo">🔥{score.combo}</span>}</div>
            <div className="st-customer" key={round}>
              <div className="st-cust-face">{order.who}</div>
              <div className="st-cust-bubble"><span>{tx(UI.please, { w: order.word.en[0].toUpperCase() + order.word.en.slice(1) })}</span><Speaker text={`${order.word.en}, please!`} /></div>
            </div>
            <div className="st-opts grid">
              {order.opts.map((o, i) => (
                <button key={i} className={`st-opt${flash?.i === i ? (flash.ok ? ' ok' : ' bad') : ''}${flash && !flash.ok && o === order.word.tr[l] ? ' ok' : ''}`} onClick={() => answer(i)}>{o}</button>
              ))}
            </div>
            {score.combo > 0 && score.combo % 3 === 0 && flash?.ok && <div className="st-tip">{tx(UI.tip)}</div>}
          </>
        )}

        {phase === 'end' && (
          <div className="wt-card st-job-end">
            <div className="st-done-title">{tx(UI.shiftOver)}</div>
            <div className="st-job-res">{tx(UI.shiftRes, { c: score.c, n: ROUNDS })}</div>
            <div className="st-job-earn"><small>{tx(UI.earned)}</small><b>+{score.earned} £</b></div>
            <ZinaSays text={score.c >= 7 ? ZINA.jobGreat : score.c >= 4 ? ZINA.jobOk : ZINA.jobBad} mood={score.c < 4 ? 'angry' : undefined} />
            <button className="wt-btn green big block" disabled={en.value < JOB_COST} onClick={begin}>{tx(UI.again)} · ⚡{JOB_COST}</button>
            <button className="wt-btn ghost block" onClick={() => navigate('/story')}>{tx(UI.toHub)}</button>
          </div>
        )}
      </main>
    </Page>
  );
}

/* ── upgrades (idle) ──────────────────────────────────────── */

const UP_ICON: Record<string, string> = { phrasebook: '📖', thermos: '☕', stall: '🫖', sneakers: '👟' };

function Upgrades() {
  const s = useStory();
  const tx = useTx();
  const navigate = useNavigate();
  const now = useNow();
  const got = stallEarned(s, now);
  const [said, setSaid] = useState<L | null>(null);
  return (
    <Page name="story" back="/story">
      <main className="st-ups">
        <div className="wt-header">
          <div className="wt-back" role="button" onClick={() => navigate('/story')}><IconBack /> <span>{tx(UI.title)}</span></div>
          <div className="wt-pill st-money">£ {s.money}</div>
        </div>
        <div className="st-job-head"><span className="st-ico-big">📈</span><h1>{tx(UI.ups)}</h1></div>
        <ZinaSays text={said ?? ZINA.upsIntro} />

        {s.up.stall > 0 && (
          <div className="wt-card st-stall">
            <span className="st-ico-big">🫖</span>
            <div><div className="st-row-title">{tx(UI.stall)}</div><div className="st-row-sub">+{got} £ · {stallRate(s)} £/h</div></div>
            <button className="wt-btn green sm" disabled={got <= 0} onClick={() => { story.collectStall(); haptic.success(); }}>{tx(UI.collect)}</button>
          </div>
        )}

        <div className="st-up-list">
          {UPGRADES.map((u) => {
            const lvl = s.up[u.id];
            const maxed = lvl >= u.max;
            const price = upgradePrice(u, lvl);
            return (
              <div key={u.id} className="wt-card st-up">
                <span className="st-ico-big">{UP_ICON[u.id]}</span>
                <div className="st-row-main">
                  <div className="st-row-title">{tx(u.title)} <span className="st-lvl">{tx(UI.lvl, { n: lvl })}</span></div>
                  <div className="st-row-sub">{tx(u.desc)}</div>
                  <div className="st-pips">{Array.from({ length: u.max }, (_, i) => <i key={i} className={i < lvl ? 'on' : ''} />)}</div>
                </div>
                <button className="wt-btn green sm st-buy" disabled={maxed || s.money < price} onClick={() => { if (story.buy(u.id, price)) { haptic.success(); setSaid(ZINA[`buy_${u.id}`]); } }}>
                  {maxed ? tx(UI.max) : `${price} £`}
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </Page>
  );
}

export default function StoryApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="ep/:id" element={<Player />} />
      <Route path="job" element={<Job />} />
      <Route path="up" element={<Upgrades />} />
    </Routes>
  );
}
