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

/**
 * Parcels from Baba Zina (Orest, 2026-12-11: «чтобы всё могло выпадать»). One prize per parcel from a weighted table:
 * TIME, energy drinks, keys, food, £, suspicion down, boosts, the fire shield, a crate of drinks, even another parcel.
 * Weights must match public.open_case (migration 032). Opening plays a roulette that stops on the prize.
 */
type Rarity = 'common' | 'good' | 'rare' | 'epic' | 'legend';
const RARITY: Record<string, Rarity> = {
  coins: 'common', power: 'common', keys: 'good', food: 'good', money: 'good', sus: 'rare', boost_min: 'rare',
  keys_boost_min: 'rare', shield_days: 'epic', crate: 'epic', case_normal: 'legend', case_stylish: 'legend', case_premium: 'legend',
};
const LOOT: Record<ParcelKind, [string, number][]> = {
  normal: [['coins', 28], ['power', 20], ['keys', 14], ['food', 8], ['money', 8], ['sus', 6], ['boost_min', 5], ['keys_boost_min', 4], ['shield_days', 3], ['crate', 2], ['case_normal', 2]],
  stylish: [['coins', 26], ['power', 18], ['keys', 14], ['food', 7], ['money', 8], ['sus', 6], ['boost_min', 5], ['keys_boost_min', 5], ['shield_days', 4], ['crate', 3], ['case_normal', 3], ['case_stylish', 1]],
  premium: [['coins', 24], ['power', 16], ['keys', 14], ['food', 5], ['money', 8], ['sus', 6], ['boost_min', 6], ['keys_boost_min', 6], ['shield_days', 5], ['crate', 4], ['case_stylish', 4], ['case_premium', 2]],
};

const TYPES: { id: ParcelKind; color: string; price: number; name: L }[] = [
  { id: 'normal', color: 'orange', price: 200, name: r('Посылка', 'Посилка') },
  { id: 'stylish', color: 'teal', price: 600, name: r('Большая посылка', 'Велика посилка') },
  { id: 'premium', color: 'primary', price: 1500, name: r('Посылка с пирожками', 'Посилка з пиріжками') },
];

const IMG = `${import.meta.env.BASE_URL}story/`;

/** One prize picture: brand icon, emoji, or Zina's face for «suspicion down». */
function PrizeIco({ kind }: { kind: string }) {
  if (kind === 'sus') return <span className="pc-sus"><img src={`${IMG}zina-face.webp`} alt="" /><i>↓</i></span>;
  if (kind === 'money') return <span className="pc-pound">£</span>;
  return <span className="pc-emo"><Emo e={rewardIcon(kind)} />{kind === 'keys_boost_min' || kind === 'boost_min' ? <i className="pc-x2">x2</i> : null}</span>;
}

const TILE = 88; // px: tile 80 + gap 8
const WIN_AT = 34;
const SPIN_MS = 3600;

/** A random strip that looks like the parcel's table, with the real prize at WIN_AT. */
function makeStrip(kind: ParcelKind, prize: string) {
  const table = LOOT[kind];
  const total = table.reduce((n, [, w]) => n + w, 0);
  const draw = () => { let x = Math.random() * total; for (const [k, w] of table) { x -= w; if (x < 0) return k; } return table[0][0]; };
  const strip = Array.from({ length: WIN_AT + 6 }, () => draw());
  // A near miss right next to the prize: a legendary tile just before it makes the stop exciting.
  strip[WIN_AT - 1] = table[table.length - 1][0];
  strip[WIN_AT] = prize;
  return strip;
}

type Loot = { stage: 'opening' | 'spin' | 'reveal'; kind: ParcelKind; reward?: { kind: string; amount: number }; strip?: string[] };

export default function Cases() {
  const { t, lang } = useI18n();
  const uk = lang === 'uk';
  const tx = (l: L) => (uk ? l.uk : l.ru);
  const navigate = useNavigate();
  const { data: p } = usePlayer();
  const { run } = useAction();
  const [loot, setLoot] = useState<Loot | null>(null);
  const [offset, setOffset] = useState(0);
  const winRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const total = TYPES.reduce((n, x) => n + (p?.cases[x.id] ?? 0), 0);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  async function open(type: (typeof TYPES)[number]) {
    if (loot || !p || (p.cases[type.id] ?? 0) <= 0) return;
    haptic.tap();
    setLoot({ stage: 'opening', kind: type.id });
    setOffset(0);
    const started = Date.now();
    try {
      const res = await run<{ rewardType: string; amount: number }>('open_case', { p_type: type.id });
      const reward = { kind: res.rewardType, amount: res.amount };
      later(() => {
        setLoot({ stage: 'spin', kind: type.id, reward, strip: makeStrip(type.id, reward.kind) });
        // Next frame: slide the strip so the prize tile stops under the marker (a little off-centre, like a real wheel).
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const w = winRef.current?.clientWidth ?? 300;
          const jitter = (Math.random() - 0.5) * (TILE - 30);
          setOffset(WIN_AT * TILE + (TILE - 8) / 2 - w / 2 + jitter);
        }));
        later(() => { haptic.success(); setLoot((cur) => (cur ? { ...cur, stage: 'reveal' } : cur)); }, SPIN_MS + 250);
      }, Math.max(0, 700 - (Date.now() - started)));
    } catch {
      setLoot(null);
    }
  }

  const rarity = loot?.reward ? RARITY[loot.reward.kind] ?? 'common' : 'common';

  return (
    <Page name="cases" back="/shop">
      <main id="main-content">
        <div className="wt-header">
          <BackLink to="/shop" k="tab_shop" fb="Магазин" />
          <div className="wt-pill"><span className="ico"><Ico name="time" /></span>{fmt(p?.coins ?? 0)}</div>
        </div>

        <div className="pc-hero">
          <img src={`${IMG}zina.webp`} alt="" />
          <div>
            <h1>{t('parcels_title', 'Посылки от бабы Зины')}</h1>
            <span>{uk ? 'Всередині що завгодно: TIME, енергетики, ключі, бусти, щит і навіть ще одна посилка' : 'Внутри что угодно: TIME, энергетики, ключи, бусты, щит и даже ещё одна посылка'}</span>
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
                  <div className="pc-can">
                    {LOOT[type.id].map(([k]) => (
                      <span key={k} className={`pc-mini r-${RARITY[k]}`}><PrizeIco kind={k} /></span>
                    ))}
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
          <div className={`pc-loot${loot.stage === 'spin' ? ' wide' : ''} r-${loot.stage === 'reveal' ? rarity : 'common'}`} onClick={(e) => e.stopPropagation()}>
            <div className={`pc-rays${loot.stage === 'reveal' ? ' on' : ''}`} />
            {loot.stage === 'opening' && (
              <>
                <ParcelArt kind={loot.kind} className="shake" />
                <div className="pc-loot-title">{uk ? 'Відкриваємо…' : 'Открываем…'}</div>
              </>
            )}
            {loot.stage === 'spin' && loot.strip && (
              <>
                <div className="pc-loot-sub">{uk ? 'Що ж там бабуся поклала?' : 'Что же там бабушка положила?'}</div>
                <div className="pc-wheel" ref={winRef}>
                  <div className="pc-marker" />
                  <div className="pc-strip" style={{ transform: `translateX(${-offset}px)`, transition: offset ? `transform ${SPIN_MS}ms cubic-bezier(.08,.75,.12,1)` : 'none' }}>
                    {loot.strip.map((k, i) => (
                      <span key={i} className={`pc-tile r-${RARITY[k] ?? 'common'}`}><PrizeIco kind={k} /></span>
                    ))}
                  </div>
                </div>
              </>
            )}
            {loot.stage === 'reveal' && loot.reward && (
              <>
                <div className={`pc-prize r-${rarity}`}><PrizeIco kind={loot.reward.kind} /></div>
                <div className="pc-loot-sub">{rarity === 'legend' ? (uk ? 'Ого! Посилка в посилці!' : 'Ого! Посылка в посылке!') : rarity === 'epic' ? (uk ? 'Рідкісна штука!' : 'Редкая штука!') : uk ? 'Бабуся передала' : 'Бабушка передала'}</div>
                <div className="pc-loot-title">+{rewardLabel(t, loot.reward.kind, loot.reward.amount)}</div>
                <button className="pc-btn big" onClick={() => { haptic.tap(); setLoot(null); }}>{uk ? 'Чудово' : 'Отлично'}</button>
              </>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}
