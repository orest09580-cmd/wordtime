import { useEffect, useState } from 'react';
import { Emo, Ico } from '../components/Ico';
import { Page } from '../components/Page';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer, wpClaimable, type Player } from '../lib/game';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';
import { story, useStory } from '../story/state';
import { liveStreak, shieldLeft } from './Home';

interface L { ru: string; uk: string }
const r = (ru: string, uk: string): L => ({ ru, uk });

interface Item {
  id: string; price: number; icon: string; color: string; name: L; desc: L; done: L;
  tag?: L;
  /** When the item's effect runs out (ms), to show «ещё 12 мин». */
  until?: (p?: Player) => number;
  /** Bought already / nothing to add right now. */
  full?: (p: Player | undefined, power: number) => L | null;
}

const ts = (v?: string | null) => (v ? Date.parse(v) : 0);

// Prices must match public.shop_buy on the server.
const BOOSTS: Item[] = [
  // 2026-12-11: «Полная сила» became a crate of 10 energy drinks (the server still gives 100% power credit = 10 drinks).
  { id: 'story_power', price: 50, icon: '🥤', color: 'primary', tag: r('Новое', 'Нове'), name: r('Ящик энергетиков', 'Ящик енергетиків'), desc: r('10 энергетиков: пей, когда сила кончится', '10 енергетиків: пий, коли сила скінчиться'), done: r('+10 энергетиков!', '+10 енергетиків!') },
  { id: 'story_boost', price: 150, icon: '⚡', color: 'orange', name: r('Сила x2 · 30 мин', 'Сила x2 · 30 хв'), desc: r('Сила копится вдвое быстрее', 'Сила накопичується вдвічі швидше'), done: r('Сила копится x2', 'Сила накопичується x2'),
    until: (p) => ts(p?.story_boost_until) },
  { id: 'story_boost_3h', price: 600, icon: '🚀', color: 'pink', tag: r('Выгодно', 'Вигідно'), name: r('Сила x2 · 3 часа', 'Сила x2 · 3 години'), desc: r('Вдвое быстрее целых 3 часа', 'Вдвічі швидше цілих 3 години'), done: r('Сила копится x2 три часа', 'Сила накопичується x2 три години'),
    until: (p) => ts(p?.story_boost_until) },
  { id: 'keys_boost', price: 300, icon: '🔑', color: 'yellow', tag: r('Новое', 'Нове'), name: r('Ключи x2 · 1 час', 'Ключі x2 · 1 година'), desc: r('Каждый урок даёт 2 ключа', 'Кожен урок дає 2 ключі'), done: r('Уроки дают по 2 ключа!', 'Уроки дають по 2 ключі!'),
    until: (p) => ts(p?.keys_boost_until) },
];

const SHIELDS: Item[] = [
  { id: 'streak_shield_3', price: 250, icon: '🛡️', color: 'blue', name: r('Щит на 3 дня', 'Щит на 3 дні'), desc: r('Пропустишь день, а огонёк не погаснет', 'Пропустиш день, а вогник не згасне'), done: r('Огонёк под защитой 3 дня', 'Вогник під захистом 3 дні') },
  { id: 'streak_shield_7', price: 500, icon: '🛡️', color: 'primary', tag: r('Выгодно', 'Вигідно'), name: r('Щит на 7 дней', 'Щит на 7 днів'), desc: r('Целая неделя без риска', 'Цілий тиждень без ризику'), done: r('Огонёк под защитой 7 дней', 'Вогник під захистом 7 днів') },
];

const PARCELS: Item[] = [
  { id: 'case_normal', price: 200, icon: '📦', color: 'blue', name: r('Посылка', 'Посилка'), desc: r('Сила или TIME', 'Сила або TIME'), done: r('Посылка ждёт тебя', 'Посилка чекає на тебе') },
  { id: 'case_stylish', price: 600, icon: '🧺', color: 'teal', name: r('Большая', 'Велика'), desc: r('Больше силы и TIME', 'Більше сили й TIME'), done: r('Посылка ждёт тебя', 'Посилка чекає на тебе') },
  { id: 'case_premium', price: 1500, icon: '🥧', color: 'orange', tag: r('Топ', 'Топ'), name: r('С пирожками', 'З пиріжками'), desc: r('Самая щедрая', 'Найщедріша'), done: r('Посылка ждёт тебя', 'Посилка чекає на тебе') },
];

const ROLES: Item[] = [
  { id: 'role_vip', price: 3000, icon: '👑', color: 'yellow', name: r('Статус VIP', 'Статус VIP'), desc: r('Золотой статус в профиле и топе', 'Золотий статус у профілі й топі'), done: r('Теперь ты VIP', 'Тепер ти VIP'),
    full: (p) => (p?.title === 'VIP' || p?.title === 'LEGEND' ? r('Уже твой', 'Вже твій') : null) },
  { id: 'role_legend', price: 7500, icon: '🔥', color: 'red', name: r('Статус LEGEND', 'Статус LEGEND'), desc: r('Самый яркий статус в игре', 'Найяскравіший статус у грі'), done: r('Теперь ты LEGEND', 'Тепер ти LEGEND'),
    full: (p) => (p?.title === 'LEGEND' ? r('Уже твой', 'Вже твій') : null) },
];

const LINKS = [
  { to: '/topup', icon: '💎', ru: 'Пополнить', uk: 'Поповнити', c: 'blue' },
  { to: '/cases', icon: '📦', ru: 'Посылки', uk: 'Посилки', c: 'teal' },
  { to: '/wordpass', icon: '❄️', ru: 'WordPass', uk: 'WordPass', c: 'primary' },
  { to: '/calendar', icon: '🥧', ru: 'Гостинцы', uk: 'Гостинці', c: 'orange' },
];

const vars = (c: string) => ({ '--c': `var(--${c})`, '--cs': `var(--${c}-soft)`, '--cd': `var(--${c}-d)` } as React.CSSProperties);

function left(ms: number, uk: boolean) {
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return uk ? `ще ${m} хв` : `ещё ${m} мин`;
  const h = Math.floor(m / 60), mm = m % 60;
  return uk ? `ще ${h} год${mm ? ` ${mm} хв` : ''}` : `ещё ${h} ч${mm ? ` ${mm} мин` : ''}`;
}

export default function Shop() {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const tx = (l: L) => (uk ? l.uk : l.ru);
  const st = useStory();
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const [pick, setPick] = useState<Item | null>(null);
  const [success, setSuccess] = useState<Item | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 20_000); return () => window.clearInterval(id); }, []);
  const coins = p?.coins ?? 0;
  const wpReady = wpClaimable(p);
  const streak = p ? liveStreak(p.streak, p.last_played_date, p.streak_shield_until) : 0;
  const shield = shieldLeft(p?.streak_shield_until);

  async function buy(item: Item) {
    if (busy || coins < item.price) return;
    haptic.tap();
    try {
      await run('shop_buy', { p_item: item.id });
      if (item.id === 'story_power') void story.sync().catch(() => undefined); // the drinks arrive with the save
      haptic.success();
      setPick(null);
      setSuccess(item);
    } catch { /* toast shown */ }
  }

  const card = (item: Item, wide = false) => {
    const active = item.until ? item.until(p) - now : 0;
    const full = item.full?.(p, st.power) ?? null;
    return (
      <button key={item.id} className={`sx-item${wide ? ' wide' : ''}${full ? ' owned' : ''}`} style={vars(item.color)} onClick={() => { haptic.tap(); setPick(item); }}>
        {item.tag && !full && <span className="sx-tag">{tx(item.tag)}</span>}
        <span className="sx-item-ico"><Emo e={item.icon} /></span>
        <span className="sx-item-text">
          <b>{tx(item.name)}</b>
          <small>{tx(item.desc)}</small>
          {active > 0 && <em className="sx-live">● {left(active, uk)}</em>}
        </span>
        <span className={`sx-price${coins < item.price && !full ? ' short' : ''}`}>{full ? tx(full) : <><Ico name="time" /> {fmt(item.price)}</>}</span>
      </button>
    );
  };

  const pickFull = pick?.full?.(p, st.power) ?? null;
  const pickActive = pick?.until ? pick.until(p) - now : 0;

  return (
    <Page name="shop" tab="shop">
      <main id="main-content">
        <div className="wt-header">
          <h1>{uk ? 'Магазин' : 'Магазин'}</h1>
          <button className="wt-pill" onClick={() => navigate('/topup')}><span className="ico"><Ico name="time" /></span>{fmt(coins)} <b className="shop-plus">+</b></button>
        </div>

        <div className="sx-wallet">
          <div className="sx-wallet-top">
            <div>
              <small>{uk ? 'Твій баланс' : 'Твой баланс'}</small>
              <b><Ico name="time" /> {fmt(coins)}</b>
            </div>
            <button className="sx-wallet-btn" onClick={() => { haptic.tap(); navigate('/topup'); }}><Ico name="gem" /> {uk ? 'Поповнити' : 'Пополнить'}</button>
          </div>
          <div className="sx-links">
            {LINKS.slice(1).map((l) => (
              <button key={l.to} className="sx-link" onClick={() => { haptic.tap(); navigate(l.to); }}>
                <span><Emo e={l.icon} /></span>{uk ? l.uk : l.ru}
                {l.to === '/wordpass' && wpReady > 0 && <span className="wt-count">{wpReady}</span>}
              </button>
            ))}
          </div>
        </div>

        <h2 className="wt-section-title">{uk ? 'Сила і бусти' : 'Сила и бусты'}</h2>
        <div className="sx-grid">{BOOSTS.map((i) => card(i))}</div>

        <h2 className="wt-section-title">{uk ? 'Вогник' : 'Огонёк'}</h2>
        <div className="sx-streak">
          <div className="sx-streak-top">
            <div className="sx-flame"><Ico name="fire" /><b>{streak}</b></div>
            <div className="sx-streak-text">
              <b>{uk ? `Серія ${streak} дн.` : `Серия ${streak} дн.`}</b>
              <small>
                {shield >= 0
                  ? <><Ico name="shield" /> {uk ? `Щит діє ще ${Math.max(1, shield)} дн.` : `Щит действует ещё ${Math.max(1, shield)} дн.`}</>
                  : (uk ? 'Пропустиш день, і серія згорить. Щит її збереже.' : 'Пропустишь день, и серия сгорит. Щит её сохранит.')}
              </small>
            </div>
          </div>
          <div className="sx-streak-opts">{SHIELDS.map((i) => card(i))}</div>
        </div>

        <h2 className="wt-section-title">{uk ? 'Посилки від бабусі' : 'Посылки от бабушки'}</h2>
        <div className="sx-row3">{PARCELS.map((i) => card(i))}</div>

        <h2 className="wt-section-title">{uk ? 'Статус' : 'Статус'}</h2>
        <div className="sx-list">{ROLES.map((i) => card(i, true))}</div>
      </main>

      <div className={`sx-sheet-bg${pick ? ' show' : ''}`} onClick={() => setPick(null)}>
        <div className="sx-sheet" onClick={(e) => e.stopPropagation()} style={pick ? vars(pick.color) : undefined}>
          {pick && (
            <>
              <div className="sx-sheet-grip" />
              <div className="sx-sheet-ico"><Emo e={pick.icon} /></div>
              <div className="sx-sheet-name">{tx(pick.name)}</div>
              <div className="sx-sheet-desc">{tx(pick.desc)}</div>
              {pickActive > 0 && <div className="sx-sheet-note">{uk ? 'Вже працює' : 'Уже работает'}: {left(pickActive, uk)}. {uk ? 'Час додасться.' : 'Время добавится.'}</div>}
              {pickFull ? (
                <button className="sx-sheet-btn" disabled>{tx(pickFull)}</button>
              ) : coins < pick.price ? (
                <>
                  <div className="sx-sheet-note">{uk ? 'Не вистачає' : 'Не хватает'} <Ico name="time" /> {fmt(pick.price - coins)}</div>
                  <button className="sx-sheet-btn alt" onClick={() => { setPick(null); navigate('/topup'); }}><Ico name="gem" /> {uk ? 'Поповнити' : 'Пополнить'}</button>
                </>
              ) : (
                <button className="sx-sheet-btn" disabled={busy} onClick={() => buy(pick)}>{uk ? 'Купити за' : 'Купить за'} <Ico name="time" /> {fmt(pick.price)}</button>
              )}
              <button className="sx-sheet-cancel" onClick={() => setPick(null)}>{uk ? 'Скасувати' : 'Отмена'}</button>
            </>
          )}
        </div>
      </div>

      <div className={`success-overlay${success ? ' show' : ''}`}>
        <div className="success-card">
          <div className="s-icon"><Emo e={success?.icon ?? '✅'} /></div>
          <div className="s-title">{uk ? 'Готово!' : 'Готово!'}</div>
          <div className="s-desc">{success ? tx(success.done) : ''}</div>
          <button className="s-btn" onClick={() => { haptic.tap(); setSuccess(null); }}>{uk ? 'Чудово' : 'Отлично'}</button>
        </div>
      </div>
    </Page>
  );
}
