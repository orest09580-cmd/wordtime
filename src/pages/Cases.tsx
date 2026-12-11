import { useEffect, useRef, useState } from 'react';
import { Emo, Ico } from '../components/Ico';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { ParcelArt, type ParcelKind } from '../components/ParcelArt';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer } from '../lib/game';
import { rewardIcon, rewardLabel } from '../lib/rewards';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';

interface L { ru: string; uk: string }
const r = (ru: string, uk: string): L => ({ ru, uk });

/** Parcels from Baba Zina (the old cases): energy drinks (power in % on the server) or TIME inside. Ranges match public.open_case. */
const TYPES: { id: ParcelKind; color: string; price: number; name: L; time: string; power: string }[] = [
  { id: 'normal', color: 'orange', price: 200, name: r('Посылка', 'Посилка'), time: '60–400', power: '2–6' },
  { id: 'stylish', color: 'teal', price: 600, name: r('Большая посылка', 'Велика посилка'), time: '200–1 200', power: '5–15' },
  { id: 'premium', color: 'primary', price: 1500, name: r('Посылка с пирожками', 'Посилка з пиріжками'), time: '500–3 000', power: '10–30' },
];

type Loot = { stage: 'opening' | 'reveal'; kind: ParcelKind; reward?: { kind: string; amount: number } };

export default function Cases() {
  const { t, lang } = useI18n();
  const uk = lang === 'uk';
  const tx = (l: L) => (uk ? l.uk : l.ru);
  const navigate = useNavigate();
  const { data: p } = usePlayer();
  const { run } = useAction();
  const [loot, setLoot] = useState<Loot | null>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const total = TYPES.reduce((n, x) => n + (p?.cases[x.id] ?? 0), 0);

  async function open(type: (typeof TYPES)[number]) {
    if (loot || !p || (p.cases[type.id] ?? 0) <= 0) return;
    haptic.tap();
    setLoot({ stage: 'opening', kind: type.id });
    const started = Date.now();
    try {
      const res = await run<{ rewardType: string; amount: number }>('open_case', { p_type: type.id });
      // Keep the shaking parcel on screen for a moment.
      const wait = Math.max(0, 1700 - (Date.now() - started));
      timers.current.push(window.setTimeout(() => {
        haptic.success();
        setLoot({ stage: 'reveal', kind: type.id, reward: { kind: res.rewardType, amount: res.amount } });
      }, wait));
    } catch {
      setLoot(null);
    }
  }

  return (
    <Page name="cases" back="/shop">
      <main id="main-content">
        <div className="wt-header">
          <BackLink to="/shop" k="tab_shop" fb="Магазин" />
          <div className="wt-pill"><span className="ico"><Ico name="time" /></span>{fmt(p?.coins ?? 0)}</div>
        </div>

        <div className="pc-hero">
          <img src={`${import.meta.env.BASE_URL}story/zina.webp`} alt="" />
          <div>
            <h1>{t('parcels_title', 'Посылки от бабы Зины')}</h1>
            <span>{uk ? 'Всередині енергетики або TIME' : 'Внутри энергетики или TIME'}</span>
            <b>{uk ? `У тебе: ${total}` : `У тебя: ${total}`}</b>
          </div>
        </div>

        <div className="pc-list">
          {TYPES.map((type, i) => {
            const count = p?.cases[type.id] ?? 0;
            return (
              <div
                key={type.id}
                className={`pc-card${count === 0 ? ' empty' : ''}`}
                style={{ '--c': `var(--${type.color})`, '--cs': `var(--${type.color}-soft)`, '--cd': `var(--${type.color}-d)`, '--i': i } as React.CSSProperties}
              >
                <div className="pc-stage">
                  <ParcelArt kind={type.id} className={count > 0 ? 'idle' : ''} />
                  {count > 0 && <span className="pc-count">×{count}</span>}
                </div>
                <div className="pc-info">
                  <b>{tx(type.name)}</b>
                  <div className="pc-odds">
                    <span><Ico name="time" /> {type.time}</span>
                    <i>{uk ? 'або' : 'или'}</i>
                    <span><Ico name="drink" /> {type.power}</span>
                  </div>
                  {count > 0 ? (
                    <button className="pc-btn" disabled={!!loot} onClick={() => open(type)}>{uk ? 'Відкрити' : 'Открыть'}</button>
                  ) : (
                    <button className="pc-btn ghost" onClick={() => { haptic.tap(); navigate('/shop'); }}>{uk ? 'Купити' : 'Купить'} · <Ico name="time" /> {fmt(type.price)}</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <div className={`pc-overlay${loot ? ' show' : ''}`} onClick={() => loot?.stage === 'reveal' && setLoot(null)}>
        {loot && (
          <div className="pc-loot" onClick={(e) => e.stopPropagation()}>
            <div className={`pc-rays${loot.stage === 'reveal' ? ' on' : ''}`} />
            {loot.stage === 'opening' ? (
              <>
                <ParcelArt kind={loot.kind} className="shake" />
                <div className="pc-loot-title">{uk ? 'Відкриваємо…' : 'Открываем…'}</div>
              </>
            ) : (
              <>
                <div className="pc-prize"><Emo e={loot.reward ? rewardIcon(loot.reward.kind) : '🎁'} /></div>
                <div className="pc-loot-sub">{uk ? 'Бабуся передала' : 'Бабушка передала'}</div>
                <div className="pc-loot-title">{loot.reward ? `+${rewardLabel(t, loot.reward.kind, loot.reward.amount)}` : ''}</div>
                <button className="pc-btn big" onClick={() => { haptic.tap(); setLoot(null); }}>{uk ? 'Чудово' : 'Отлично'}</button>
              </>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}
