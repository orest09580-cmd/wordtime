import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { usePlayer } from '../lib/game';
import { supabase } from '../lib/supabase';
import { haptic, tg } from '../lib/telegram';
import { toast } from '../lib/toast';

const starsIcon = `${import.meta.env.BASE_URL}img/stars.svg`;
const Stars = ({ n }: { n: number }) => (
  <div className="new-price"><img src={starsIcon} className="stars-icon" alt="" /> {n}</div>
);

export default function Topup() {
  const { t } = useI18n();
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
      <div className="bg-pattern" />
      <main id="topup-page" className="ready">
        <div className="top-header"><BackLink to="/shop" k="tab_shop" fb="Магазин" /></div>

        <div className="header-title">
          <div className="page-title">{t('topup_title', 'ПОПОЛНЕНИЕ')}</div>
          <div className="page-desc">{t('topup_desc', 'Купи TIME для быстрого развития!')}</div>
        </div>

        {!p?.starter_bought && (
          <div className="starter-section">
            <div className="starter-pack" onClick={() => buy('starter')}>
              <div className="profit-badge" style={{ background: 'var(--green)', color: '#fff' }}>{t('badge_very_profitable', 'ОЧЕНЬ ВЫГОДНО')}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                <div style={{ fontSize: 50 }}>🚀</div>
                <div style={{ flex: 1 }}>
                  <div className="pack-name" style={{ color: 'var(--green)', fontSize: 18 }}>{t('topup_starter_title', 'СТАРТОВЫЙ НАБОР')}</div>
                  <div className="pack-desc" style={{ color: 'var(--muted)' }}>{t('topup_starter_desc', '8000 ⏳ + 2 Стильных Кейса + Буст. ДОСТУПНО ТОЛЬКО 1 РАЗ!')}</div>
                  <button className="stars-btn" style={{ marginTop: 15, background: 'var(--green)', color: '#fff', boxShadow: '0 4px 0 var(--green-d)' }}>
                    <div className="price-row">
                      <span className="old-price" style={{ color: 'rgba(255,255,255,0.7)' }}>299</span>
                      {pending === 'starter' ? '...' : <Stars n={99} />}
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="packs-container">
          <div className="pack-card" onClick={() => buy('pack_1')}>
            <div className="pack-left">
              <div className="pack-name">{t('pack_1_name', 'ГОРДОСТЬ ВРЕМЕНИ')}</div>
              <div className="pack-desc">{t('pack_1_desc', 'Первый шаг к успеху')}</div>
            </div>
            <div className="pack-right">
              <div className="pack-val">2 000 ⏳</div>
              <button className="stars-btn">{pending === 'pack_1' ? '...' : <Stars n={50} />}</button>
            </div>
          </div>

          <div className="pack-card" onClick={() => buy('pack_2')}>
            <div className="profit-badge">{t('badge_profitable', 'ВЫГОДНО')}</div>
            <div className="pack-left">
              <div className="pack-name">{t('pack_2_name', 'НАБОР ИГРОКА')}</div>
              <div className="pack-desc">{t('pack_2_desc', 'Хватает на покупку кейсов и бусты')}</div>
            </div>
            <div className="pack-right">
              <div className="pack-val">6 300 ⏳</div>
              <span className="pack-bonus-val">+300 {t('bonus', 'БОНУС')}</span>
              <button className="stars-btn">{pending === 'pack_2' ? '...' : <Stars n={150} />}</button>
            </div>
          </div>

          <div className="pack-card premium" onClick={() => buy('pack_3')}>
            <div className="profit-badge" style={{ background: 'var(--gold)' }}>{t('badge_discount', 'СКИДКА')}</div>
            <div className="pack-left">
              <div className="pack-name" style={{ color: 'var(--gold-light)' }}>{t('pack_3_name', 'VIP ПАК')}</div>
              <div className="pack-desc">{t('pack_3_desc', 'Идеально для WordPass')}</div>
            </div>
            <div className="pack-right">
              <div className="pack-val">11 000 ⏳</div>
              <span className="pack-bonus-val">+1000 {t('bonus', 'БОНУС')}</span>
              <button className="stars-btn" style={{ background: 'var(--orange)', color: '#fff', boxShadow: '0 4px 0 var(--orange-d)' }}>
                <div className="price-row">
                  <span className="old-price" style={{ color: 'rgba(255,255,255,0.7)' }}>250</span>
                  {pending === 'pack_3' ? '...' : <Stars n={199} />}
                </div>
              </button>
            </div>
          </div>

          <div className="pack-card" onClick={() => buy('pack_4')}>
            <div className="profit-badge">{t('badge_sale', 'АКЦИЯ')}</div>
            <div className="pack-left">
              <div className="pack-name">{t('pack_4_name', 'НАБОР ИНВЕСТОРА')}</div>
              <div className="pack-desc">{t('pack_4_desc', 'Для крутой Фермы и Роли')}</div>
            </div>
            <div className="pack-right">
              <div className="pack-val">24 000 ⏳</div>
              <span className="pack-bonus-val">+4000 {t('bonus', 'БОНУС')}</span>
              <button className="stars-btn">
                <div className="price-row">
                  <span className="old-price">500</span>
                  {pending === 'pack_4' ? '...' : <Stars n={399} />}
                </div>
              </button>
            </div>
          </div>

          <div className="pack-card whale" onClick={() => buy('pack_5')}>
            <div className="profit-badge" style={{ background: 'var(--blue-light)' }}>{t('badge_max_profit', 'МАКС. ВЫГОДА')}</div>
            <div className="pack-left">
              <div className="pack-name" style={{ color: 'var(--blue-light)' }}>{t('pack_5_name', 'ВЛАСТЕЛИН ВРЕМЕНИ')}</div>
              <div className="pack-desc">{t('pack_5_desc', 'Хватит на все')}</div>
            </div>
            <div className="pack-right">
              <div className="pack-val">65 000 ⏳</div>
              <span className="pack-bonus-val">+15000 {t('bonus', 'БОНУС')}</span>
              <button className="stars-btn" style={{ background: 'linear-gradient(45deg, var(--blue-stars), var(--blue-light))' }}>
                <div className="price-row">
                  <span className="old-price">1250</span>
                  {pending === 'pack_5' ? '...' : <Stars n={999} />}
                </div>
              </button>
            </div>
          </div>
        </div>
      </main>
    </Page>
  );
}
