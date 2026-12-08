import { useState } from 'react';
import { Page } from '../components/Page';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer, wpClaimable } from '../lib/game';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';

const ITEMS = [
  { id: 'case_normal', price: 200, icon: '📦', name: 'case_normal', descKey: 'shop_desc_case_normal', desc: '+1 Обычный Кейс', theme: 'blue', done: 'shop_ok_case|ДОБАВЛЕН {icon} В ИНВЕНТАРЬ' },
  { id: 'case_stylish', price: 600, icon: '🧰', name: 'case_stylish', descKey: 'shop_desc_case_stylish', desc: '+1 Стильный Кейс', theme: 'blue', done: 'shop_ok_case|ДОБАВЛЕН {icon} В ИНВЕНТАРЬ' },
  { id: 'case_premium', price: 1500, icon: '💎', name: 'case_premium', descKey: 'shop_desc_case_premium', desc: '+1 Премиум Кейс', theme: 'premium', done: 'shop_ok_case|ДОБАВЛЕН {icon} В ИНВЕНТАРЬ' },
  { id: 'boost_exp', price: 250, icon: '🧪', name: 'item_boost_exp', descKey: 'shop_desc_boost_exp', desc: 'x2 ОПЫТ на 30 минут', theme: 'green', done: 'shop_ok_boost|БУСТЕР АКТИВИРОВАН НА {min} МИН', min: 30 },
  { id: 'boost_sparks', price: 150, icon: '⚡', name: 'item_boost_sparks', descKey: 'shop_desc_boost_sparks', desc: 'x2 ИСКРЫ на 15 минут', theme: 'blue', done: 'shop_ok_boost|БУСТЕР АКТИВИРОВАН НА {min} МИН', min: 15 },
  { id: 'role_vip', price: 3000, icon: '👑', name: 'item_role_vip', descKey: 'shop_desc_role_vip', desc: 'Золотой цвет статуса', theme: 'gold', done: 'shop_ok_role|РОЛЬ ОБНОВЛЕНА НА {role}', role: 'VIP' },
  { id: 'role_legend', price: 7500, icon: '🔥', name: 'item_role_legend', descKey: 'shop_desc_role_legend', desc: 'Неоновый цвет статуса', theme: 'premium', done: 'shop_ok_role|РОЛЬ ОБНОВЛЕНА НА {role}', role: 'LEGEND' },
] as const;

const NAMES: Record<string, string> = {"case_normal": "Обычный Кейс", "case_stylish": "Стильный Кейс", "case_premium": "Премиум Кейс", "item_boost_exp": "Буст Опыта", "item_boost_sparks": "Буст Искр", "item_role_vip": "Роль VIP", "item_role_legend": "Роль LEGEND"};

const SHOP_LINKS = [
  { to: '/topup', icon: '💎', key: 'shop_link_topup', fb: 'Пополнить', c: 'blue' },
  { to: '/cases', icon: '🎁', key: 'shop_link_cases', fb: 'Кейсы', c: 'pink' },
  { to: '/wordpass', icon: '🏆', key: 'shop_link_wp', fb: 'Word Pass', c: 'yellow' },
  { to: '/farm', icon: '⚡', key: 'shop_link_farm', fb: 'Ферма', c: 'primary' },
];

export default function Shop() {
  const navigate = useNavigate();
  const { t } = useI18n();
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
      setSuccess({ icon: item.icon, text: t(k, fb, { icon: item.icon, min: 'min' in item ? item.min : 0, role: 'role' in item ? item.role : '' }) });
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

        <h2 className="wt-section-title">{t('shop_boosts_title', 'Бусты и статусы')}</h2>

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
