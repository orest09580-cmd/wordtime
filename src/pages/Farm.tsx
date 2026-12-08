import { useEffect, useState } from 'react';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { isBoostActive, useAction, usePlayer } from '../lib/game';
import { haptic } from '../lib/telegram';
import { toast } from '../lib/toast';
import { fmt } from '../lib/format';

const FARMS = [
  { id: 'v1', icon: '🖥️', name: 'farm_v1', fb: 'ФЕРМА V-1', income: 1, price: 750, old: 1000, theme: 'tier-v1' },
  { id: 'v2', icon: '🗄️', name: 'farm_v2', fb: 'ФЕРМА V-2', income: 6, price: 3750, old: 5000, theme: 'tier-v2' },
  { id: 'v3', icon: '⚛️', name: 'farm_v3', fb: 'ФЕРМА V-3', income: 20, price: 11250, old: 15000, theme: 'tier-v3' },
  { id: 'v4', icon: '🌌', name: 'farm_v4', fb: 'ФЕРМА V-4', income: 75, price: 37500, old: 50000, theme: 'tier-v4' },
] as const;
const MAX_MS = 86_400_000;

export default function Farm() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const [now, setNow] = useState(Date.now());
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const perMin = FARMS.reduce((s, f) => s + (p?.farms[f.id] ?? 0) * f.income, 0);
  const elapsed = p ? Math.min(Math.max(0, now - new Date(p.last_farm_claim).getTime()), MAX_MS) : 0;
  // Display only; the server computes the real amount (and applies the sparks boost).
  const pending = Math.floor((elapsed / 60000) * perMin);
  const boosted = isBoostActive(p?.boost_sparks_until);

  async function claim() {
    if (busy || pending <= 0) return;
    haptic.tap();
    try {
      const r = await run<{ claimedSparks: number }>('farm_claim');
      haptic.success();
      setFlash(t('farm_claimed', '✅ +{n} 🧠', { n: fmt(r.claimedSparks) }));
      setTimeout(() => setFlash(null), 1500);
    } catch { /* toast shown */ }
  }

  async function buy(id: string, price: number) {
    if (busy || !p) return;
    if (p.coins < price) { haptic.error(); toast(t('err_not_enough_coins', 'Не хватает TIME'), 'error'); return; }
    haptic.tap();
    try {
      const r = await run<{ claimedSparks: number }>('farm_buy', { p_farm: id });
      haptic.success();
      if (r.claimedSparks > 0) toast(t('farm_auto_claim', 'Собрано {n} 🧠', { n: fmt(r.claimedSparks) }));
    } catch { /* toast shown */ }
  }

  return (
    <Page name="farm" back="/profile">
      <main id="main-content" className="ready">
        <div className="top-header"><BackLink to="/profile" k="back_to_profile" fb="К ПРОФИЛЮ" /></div>
        <div className="header-title">
          <div className="page-title">{t('farm_title', 'КИБЕР-ФЕРМА')}</div>
          <div className="page-desc">{t('farm_desc', 'Майни искры в фоновом режиме!')}</div>
        </div>

        <div className="claim-box">
          <div className="claim-title">{t('farm_available', 'ДОСТУПНО ДЛЯ СБОРА')}{boosted ? ' ⚡x2' : ''}</div>
          <div className="claim-amount">{fmt(pending)} <span>🧠</span></div>
          <button className="claim-btn" disabled={busy || pending <= 0 || !!flash} onClick={claim}>
            {flash ?? (busy ? t('loading', 'ЗАГРУЗКА...') : t('farm_claim_btn', 'СОБРАТЬ ИСКРЫ'))}
          </button>
          <div className="storage-bar-bg"><div className="storage-bar-fill" style={{ width: `${perMin ? (elapsed / MAX_MS) * 100 : 0}%` }} /></div>
        </div>

        <div className="balance-info">
          <div className="bal-text">{t('farm_balance', 'БАЛАНС КОИНОВ')}</div>
          <div className="bal-val"><span>{fmt(p?.coins ?? 0)}</span> ⏳</div>
        </div>

        <div className="farm-grid">
          {FARMS.map((f) => (
            <div key={f.id} className={`farm-card ${f.theme}`}>
              <div className="discount-badge">-25%</div>
              <div className="f-icon-wrap">{f.icon}</div>
              <div className="f-info">
                <div className="f-name">{t(f.name, f.fb)}</div>
                <div className="f-income">+{f.income} {t('farm_income', 'ИСКР/МИН')}</div>
                <div className="f-owned">{t('farm_owned', 'КУПЛЕНО:')} <span>{p?.farms[f.id] ?? 0}</span></div>
              </div>
              <button className={`f-buy-btn${(p?.coins ?? 0) >= f.price ? '' : ' locked'}`} disabled={busy} onClick={() => buy(f.id, f.price)}>
                <span style={{ fontSize: 8 }}>{t('farm_buy_btn', 'КУПИТЬ')}</span>
                <div className="btn-price">
                  <span className="old-price">{f.old}</span>
                  <span className="new-price">{fmt(f.price)} ⏳</span>
                </div>
              </button>
            </div>
          ))}
        </div>
      </main>
    </Page>
  );
}
