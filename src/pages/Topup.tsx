import { useState } from 'react';
import { Emo, Ico } from '../components/Ico';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { usePlayer } from '../lib/game';
import { supabase } from '../lib/supabase';
import { haptic, tg } from '../lib/telegram';
import { toast } from '../lib/toast';
import { fmt } from '../lib/format';

const starsIcon = `${import.meta.env.BASE_URL}img/stars.svg`;
const Star = () => <img src={starsIcon} className="tx-star" alt="" />;

interface L { ru: string; uk: string }
const r = (ru: string, uk: string): L => ({ ru, uk });

/** Base rate: 40 TIME per Star (the smallest pack). Bigger packs give more per Star. */
const BASE = 40;

// Stars and TIME must match PACKS in supabase/functions/telegram-pay: the server is the source of truth.
const PACKS: { id: string; stars: number; coins: number; icon: string; color: string; name: L; tag?: L; old?: number }[] = [
  { id: 'pack_1', stars: 50, coins: 2000, icon: '⏳', color: 'blue', name: r('Горсть времени', 'Жменя часу') },
  { id: 'pack_2', stars: 150, coins: 6300, icon: '💰', color: 'teal', name: r('Набор игрока', 'Набір гравця') },
  { id: 'pack_3', stars: 199, coins: 11000, icon: '💎', color: 'primary', name: r('VIP пак', 'VIP пак'), tag: r('Хит', 'Хіт'), old: 250 },
  { id: 'pack_4', stars: 399, coins: 24000, icon: '🏆', color: 'orange', name: r('Набор инвестора', 'Набір інвестора'), old: 500 },
  { id: 'pack_5', stars: 999, coins: 65000, icon: '👑', color: 'pink', name: r('Властелин времени', 'Володар часу'), tag: r('Макс. выгода', 'Макс. вигода'), old: 1250 },
];

const bonus = (stars: number, coins: number) => Math.round((coins / (stars * BASE) - 1) * 100);

export default function Topup() {
  const { t, lang } = useI18n();
  const uk = lang === 'uk';
  const tx = (l: L) => (uk ? l.uk : l.ru);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: p } = usePlayer();
  const [pending, setPending] = useState<string | null>(null);


  async function buy(packId: string) {
    if (pending) return;
    haptic.tap();
    if (!tg?.openInvoice) { toast(t('topup_only_tg', 'Оплата Stars работает только в Telegram'), 'error'); return; }
    setPending(packId);
    try {
      const { data, error } = await supabase.functions.invoke('telegram-pay/create-invoice', { body: { packId } });
      let code: string | undefined = data?.error;
      if (error) {
        const ctx = (error as { context?: Response }).context;
        code = (ctx ? (await ctx.json().catch(() => ({})))?.error : undefined) ?? 'SERVER';
      }
      if (code || !data?.invoiceLink) {
        toast(code === 'ALREADY_BOUGHT' ? t('topup_starter_used', 'Стартовый набор уже куплен') : t('topup_error', 'Не удалось создать счёт. Попробуй позже.'), 'error');
        return;
      }
      tg.openInvoice(data.invoiceLink, (status) => {
        if (status === 'paid') {
          haptic.success();
          toast(t('topup_paid', 'Оплата прошла! Баланс обновится через несколько секунд.'));
          // The webhook credits the coins; refresh a few times to pick it up.
          [2000, 5000, 10000].forEach((ms) => setTimeout(() => qc.invalidateQueries({ queryKey: ['player'] }), ms));
          setTimeout(() => navigate('/shop'), 1500);
        }
      });
    } finally {
      setPending(null);
    }
  }


  return (
    <Page name="topup" back="/shop">
      <main>
        <div className="wt-header">
          <BackLink to="/shop" k="tab_shop" fb="Магазин" />
          <div className="wt-pill"><span className="ico"><Ico name="time" /></span>{fmt(p?.coins ?? 0)}</div>
        </div>

        <div className="tx-hero">
          <div className="tx-hero-ico"><Star /></div>
          <div>
            <h1>{uk ? 'Поповнення' : 'Пополнение'}</h1>
            <span>{uk ? 'TIME за Telegram Stars. Чим більший пак, тим вигідніше.' : 'TIME за Telegram Stars. Чем больше пак, тем выгоднее.'}</span>
          </div>
        </div>

        {!p?.starter_bought && (
          <button className="tx-starter" onClick={() => buy('starter')}>
            <span className="tx-starter-badge">{uk ? 'Тільки 1 раз' : 'Только 1 раз'} · −67%</span>
            <div className="tx-starter-top">
              <span className="tx-starter-ico"><Ico name="rocket" /></span>
              <div>
                <b>{uk ? 'Стартовий набір' : 'Стартовый набор'}</b>
                <small>{uk ? 'Найвигідніша пропозиція в грі' : 'Самое выгодное предложение в игре'}</small>
              </div>
            </div>
            <div className="tx-starter-items">
              <span><Ico name="time" /> 8 000</span>
              <span><Ico name="basket" /> ×2</span>
              <span><Ico name="boost" /> {uk ? 'x2 сила на добу' : 'x2 сила на сутки'}</span>
            </div>
            <div className="tx-starter-buy">
              <s>299</s>
              {pending === 'starter' ? '…' : <><Star /> 99</>}
            </div>
          </button>
        )}

        <h2 className="wt-section-title">{uk ? 'Паки TIME' : 'Паки TIME'}</h2>
        <div className="tx-packs">
          {PACKS.map((pk, i) => {
            const b = bonus(pk.stars, pk.coins);
            return (
              <button
                key={pk.id}
                className={`tx-pack${pk.tag ? ' hot' : ''}`}
                style={{ '--c': `var(--${pk.color})`, '--cs': `var(--${pk.color}-soft)`, '--cd': `var(--${pk.color}-d)`, '--i': i } as React.CSSProperties}
                onClick={() => buy(pk.id)}
              >
                {pk.tag && <span className="tx-pack-tag">{tx(pk.tag)}</span>}
                <span className="tx-pack-ico"><Emo e={pk.icon} /></span>
                <span className="tx-pack-text">
                  <small>{tx(pk.name)}</small>
                  <b>{fmt(pk.coins)} <Ico name="time" /></b>
                  {b > 0 && <em>+{b}% {uk ? 'вигоди' : 'выгоды'}</em>}
                </span>
                <span className="tx-pack-buy">
                  {pk.old && <s>{pk.old}</s>}
                  <span className="tx-pack-price">{pending === pk.id ? '…' : <><Star /> {pk.stars}</>}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="tx-note">
          {t('topup_note', uk ? 'Оплата через Telegram Stars. TIME зараховується за кілька секунд після оплати.' : 'Оплата через Telegram Stars. TIME зачисляется через несколько секунд после оплаты.')}
        </div>
      </main>
    </Page>
  );
}
