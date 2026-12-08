import { useEffect, useRef, useState } from 'react';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer } from '../lib/game';
import { rewardIcon, rewardLabel } from '../lib/rewards';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';

/** Parcels from Baba Zina (the old cases): Сила or TIME inside. */
const TYPES = [
  { id: 'normal', name: 'Посылка', icon: '📦' },
  { id: 'stylish', name: 'Большая посылка', icon: '🧺' },
  { id: 'premium', name: 'Посылка с пирожками', icon: '🥧' },
] as const;

type Loot = { stage: 'opening' | 'reveal'; icon: string; reward?: { kind: string; amount: number }; shown?: boolean };

export default function Cases() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const { run } = useAction();
  const [loot, setLoot] = useState<Loot | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  async function open(type: (typeof TYPES)[number]) {
    if (loot || !p || (p.cases[type.id] ?? 0) <= 0) return;
    haptic.tap();
    setLoot({ stage: 'opening', icon: type.icon });
    const started = Date.now();
    try {
      const r = await run<{ rewardType: string; amount: number }>('open_case', { p_type: type.id });
      // Keep the shaking case on screen for a moment, like before.
      const wait = Math.max(0, 1800 - (Date.now() - started));
      timers.current.push(window.setTimeout(() => {
        haptic.success();
        setLoot({ stage: 'reveal', icon: type.icon, reward: { kind: r.rewardType, amount: r.amount } });
        timers.current.push(window.setTimeout(() => setLoot((l) => (l ? { ...l, shown: true } : l)), 10));
      }, wait));
    } catch {
      setLoot(null);
    }
  }

  return (
    <Page name="cases" back="/shop">
      <main id="main-content" className="ready">
        <div className="top-header"><BackLink to="/shop" k="tab_shop" fb="Магазин" /></div>
        <div className="zina-head">
          <img className="zina-head-img" src={`${import.meta.env.BASE_URL}story/zina-cut.png`} alt="" />
          <div>
            <h1 className="case-name" style={{ fontSize: 20 }}>{t('parcels_title', 'Посылки от бабы Зины')}</h1>
            <div className="zina-head-desc">{t('parcels_desc', 'Внутри сила для истории или TIME')}</div>
          </div>
        </div>

        <div className="resources-bar">
          <div className="res-item"><span className="res-icon">⏳</span><span className="res-val v-time">{fmt(p?.coins ?? 0)}</span></div>
        </div>

        <div className="inventory-grid">
          {TYPES.map((type) => {
            const count = p?.cases[type.id] ?? 0;
            return (
              <div key={type.id} className={`case-card${count === 0 ? ' empty' : ''}`}>
                <div className="case-img">{type.icon}</div>
                <div className="case-info">
                  <div className="case-name">{t(`r_case_${type.id}`, type.name)}</div>
                  <div className="case-count">{t('cases_in_stock', 'В наличии:')} <span>{count} {t('pcs', 'шт.')}</span></div>
                </div>
                <button className="open-btn" disabled={count <= 0 || !!loot} onClick={() => open(type)}>
                  {count > 0 ? t('btn_open', 'ОТКРЫТЬ') : t('cases_empty', 'ПУСТО')}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      <div className={`loot-overlay${loot ? ' show' : ''}`}>
        <div className="loot-box">
          <div style={{ display: loot?.stage === 'reveal' ? 'none' : 'block' }}>
            <div className="spinning-case spin-anim">{loot?.icon ?? '📦'}</div>
            <h2 className="reward-name">{t('opening_process', 'ОТКРЫВАЕМ...')}</h2>
          </div>
          <div className={`reward-reveal${loot?.shown ? ' show' : ''}`} style={{ display: loot?.stage === 'reveal' ? 'block' : 'none' }}>
            <div className="reward-icon">{loot?.reward ? rewardIcon(loot.reward.kind) : '⭐'}</div>
            <h2 className="reward-name">{t('reward_received', 'ПОЛУЧЕНО:')}</h2>
            <div className="reward-val">{loot?.reward ? `+${rewardLabel(t, loot.reward.kind, loot.reward.amount)}` : ''}</div>
            <button className="claim-reward-btn" onClick={() => { haptic.tap(); setLoot(null); }}>{t('btn_great', 'ОТЛИЧНО')}</button>
          </div>
        </div>
      </div>
    </Page>
  );
}
