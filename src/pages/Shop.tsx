import { useState } from 'react';
import { Page } from '../components/Page';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer, wpClaimable } from '../lib/game';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';
import { BIG_TANK, BOOST_PRICE, POWER_PRICE, TANK_PRICE, useStory } from '../story/state';

/** Power for the story mode «Ба, я доехал!». The server keeps it; the story page picks it up (useStorySync). */
const POWER_ITEMS = [
  { id: 'story_power', price: POWER_PRICE, icon: '💪', name: 'Сила +100%', name_uk: 'Сила +100%', desc: 'Сразу пройти ещё эпизоды', desc_uk: 'Одразу пройти ще епізоди', done: 'Сила +100%!' },
  { id: 'story_boost', price: BOOST_PRICE, icon: '⚡', name: 'Буст силы x2', name_uk: 'Буст сили x2', desc: 'Сила копится вдвое быстрее 30 минут', desc_uk: 'Сила накопичується вдвічі швидше 30 хвилин', done: 'Сила копится x2 на 30 минут' },
  { id: 'story_tank', price: TANK_PRICE, icon: '🛢️', name: `Бак ${BIG_TANK}%`, name_uk: `Бак ${BIG_TANK}%`, desc: `Сила сама копится до ${BIG_TANK}%. Навсегда`, desc_uk: `Сила сама накопичується до ${BIG_TANK}%. Назавжди`, done: `Теперь бак ${BIG_TANK}%!` },
] as const;

const ITEMS = [
  { id: 'case_normal', price: 200, icon: '📦', name: 'parcel_normal', descKey: 'shop_desc_parcel_normal', desc: 'Сила или TIME внутри', theme: 'blue', done: 'shop_ok_parcel|ПОСЫЛКА {icon} ЖДЁТ ТЕБЯ' },
  { id: 'case_stylish', price: 600, icon: '🧺', name: 'parcel_stylish', descKey: 'shop_desc_parcel_stylish', desc: 'Больше силы или TIME', theme: 'blue', done: 'shop_ok_parcel|ПОСЫЛКА {icon} ЖДЁТ ТЕБЯ' },
  { id: 'case_premium', price: 1500, icon: '🥧', name: 'parcel_premium', descKey: 'shop_desc_parcel_premium', desc: 'Самая щедрая посылка', theme: 'premium', done: 'shop_ok_parcel|ПОСЫЛКА {icon} ЖДЁТ ТЕБЯ' },
  { id: 'role_vip', price: 3000, icon: '👑', name: 'item_role_vip', descKey: 'shop_desc_role_vip', desc: 'Золотой цвет статуса', theme: 'gold', done: 'shop_ok_role|РОЛЬ ОБНОВЛЕНА НА {role}', role: 'VIP' },
  { id: 'role_legend', price: 7500, icon: '🔥', name: 'item_role_legend', descKey: 'shop_desc_role_legend', desc: 'Неоновый цвет статуса', theme: 'premium', done: 'shop_ok_role|РОЛЬ ОБНОВЛЕНА НА {role}', role: 'LEGEND' },
] as const;

const NAMES: Record<string, string> = { parcel_normal: 'Посылка', parcel_stylish: 'Большая посылка', parcel_premium: 'Посылка с пирожками', item_role_vip: 'Роль VIP', item_role_legend: 'Роль LEGEND' };

const SHOP_LINKS = [
  { to: '/topup', icon: '💎', key: 'shop_link_topup', fb: 'Пополнить', c: 'blue' },
  { to: '/cases', icon: '📦', key: 'shop_link_parcels', fb: 'Посылки', c: 'pink' },
  { to: '/wordpass', icon: '❄️', key: 'shop_link_wp', fb: 'Word Pass', c: 'blue' },
  { to: '/calendar', icon: '🥧', key: 'shop_link_gifts', fb: 'Гостинцы', c: 'orange' },
];

export default function Shop() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const uk = lang === 'uk';
  const st = useStory();
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const [success, setSuccess] = useState<{ icon: string; text: string } | null>(null);
  const coins = p?.coins ?? 0;
  const wpReady = wpClaimable(p);

  async function buy(item: (typeof ITEMS)[number]) {
    if (busy || coins < item.price) return;
    haptic.tap();
    try {
      await run('shop_buy', { p_item: item.id });
      haptic.success();
      const [k, fb] = item.done.split('|');
      setSuccess({ icon: item.icon, text: t(k, fb, { icon: item.icon, role: 'role' in item ? item.role : '' }) });
    } catch { /* toast shown */ }
  }

  async function buyPower(item: (typeof POWER_ITEMS)[number]) {
    if (busy || coins < item.price) return;
    haptic.tap();
    try {
      await run('shop_buy', { p_item: item.id });
      haptic.success();
      setSuccess({ icon: item.icon, text: item.done });
    } catch { /* toast shown */ }
  }

  return (
    <Page name="shop" tab="shop">
      <main id="main-content">
        <div className="wt-header">
          <h1>{t('tab_shop', 'Магазин')}</h1>
          <button className="wt-pill" onClick={() => navigate('/topup')}><span className="ico">⏳</span>{fmt(coins)} <b className="shop-plus">+</b></button>
        </div>

        <div className="shop-links">
          {SHOP_LINKS.map((l) => (
            <button key={l.to} className="shop-link" style={{ '--c': `var(--${l.c})`, '--cs': `var(--${l.c}-soft)` } as React.CSSProperties} onClick={() => navigate(l.to)}>
              <span className="shop-link-ico">{l.icon}</span>
              <span>{t(l.key, l.fb)}</span>
              {l.to === '/wordpass' && wpReady > 0 && <span className="wt-count">{wpReady}</span>}
            </button>
          ))}
        </div>

        <h2 className="wt-section-title">💪 {uk ? 'Сила для історії' : 'Сила для истории'}</h2>
        <div className="shop-grid">
          {POWER_ITEMS.map((item) => {
            const owned = item.id === 'story_tank' && Math.max(st.tank, p?.story_tank ?? 0) >= BIG_TANK;
            const locked = owned || coins < item.price;
            return (
              <div key={item.id} className="shop-item green">
                <div className="item-icon">{item.icon}</div>
                <div className="item-name">{uk ? item.name_uk : item.name}</div>
                <div className="item-desc">{uk ? item.desc_uk : item.desc}</div>
                <button className={`buy-btn${locked ? ' locked' : ''}`} disabled={busy} onClick={() => !locked && buyPower(item)}>
                  {owned ? t('shop_owned', 'КУПЛЕНО') : `${item.price} ⏳`}
                </button>
              </div>
            );
          })}
        </div>

        <h2 className="wt-section-title">{t('shop_parcels_title', 'Посылки и статусы')}</h2>

        <div className="shop-grid">
          {ITEMS.map((item) => {
            const owned = 'role' in item && p?.title === item.role;
            const locked = owned || coins < item.price;
            return (
              <div key={item.id} className={`shop-item ${item.theme}`}>
                <div className="item-icon">{item.icon}</div>
                <div className="item-name">{t(item.name, NAMES[item.name])}</div>
                <div className="item-desc">{t(item.descKey, item.desc)}</div>
                <button className={`buy-btn${locked ? ' locked' : ''}`} disabled={busy} onClick={() => !locked && buy(item)}>
                  {owned ? t('shop_owned', 'КУПЛЕНО') : `${item.price} ⏳`}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      <div className={`success-overlay${success ? ' show' : ''}`}>
        <div className="success-card">
          <div className="s-icon">{success?.icon ?? '✅'}</div>
          <div className="s-title">{t('buy_success', 'УСПЕШНО!')}</div>
          <div className="s-desc">{success?.text}</div>
          <button className="s-btn" onClick={() => { haptic.tap(); setSuccess(null); }}>{t('btn_great', 'ОТЛИЧНО')}</button>
        </div>
      </div>
    </Page>
  );
}
