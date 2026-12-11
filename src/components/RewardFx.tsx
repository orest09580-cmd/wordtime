import { useEffect, useState } from 'react';
import { claimRewards, onClaim, onReward, rewardsClaimed, type RewardEvent } from '../lib/fx';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { CoinIcon, StarIcon } from './Icons';
import { Ico } from './Ico';

/** Counts from `from` to `to` with an ease-out, starting after `delay` ms. */
function useCountUp(to: number, from = 0, ms = 700, delay = 0) {
  const [v, setV] = useState(from);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms, delay]);
  return v;
}

type Kind = 'exp' | 'coins' | 'keys' | 'drinks' | 'parcels';

function Chip({ kind, value, i, label }: { kind: Kind; value: number; i: number; label: string }) {
  const n = useCountUp(value, 0, 650, 120 + i * 90);
  const ico = kind === 'exp' ? <StarIcon /> : kind === 'coins' ? <CoinIcon /> : <span className="fx-emoji"><Ico name={kind === 'keys' ? 'key' : kind === 'parcels' ? 'parcel' : 'drink'} /></span>;
  return (
    <div className={`fx-chip fx-${kind}`} aria-label={`+${value} ${label}`} style={{ animationDelay: `${i * 90}ms` }}>
      <span className="fx-chip-ico">{ico}</span>
      <span className="fx-chip-num">+{n.toLocaleString('ru-RU')}</span>
    </div>
  );
}

const SPARKS = Array.from({ length: 12 }, (_, i) => i);

/** «ключ / ключа / ключей», «энергетик / энергетика / энергетиков». */
function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
}

function useChips(e: RewardEvent) {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const keys = e.keys ?? 0;
  const drinks = e.drinks ?? 0;
  const label: Record<Kind, string> = {
    exp: 'EXP',
    coins: 'TIME',
    keys: uk ? plural(keys, 'ключ', 'ключі', 'ключів') : plural(keys, 'ключ', 'ключа', 'ключей'),
    drinks: uk ? plural(drinks, 'енергетик', 'енергетики', 'енергетиків') : plural(drinks, 'энергетик', 'энергетика', 'энергетиков'),
    parcels: uk ? 'посилка' : 'посылка',
  };
  return { chips: ([['coins', e.coins], ['keys', keys], ['drinks', drinks], ['parcels', e.parcels ?? 0], ['exp', e.exp]] as const).filter(([, v]) => v > 0), label };
}

function Burst({ e }: { e: RewardEvent }) {
  const { chips, label } = useChips(e);
  if (!chips.length) return null;
  return (
    <div className="fx-burst" key={e.id}>
      <div className="fx-sparks">
        {SPARKS.map((i) => (
          <i key={i} style={{ '--a': `${i * 30 + (i % 2) * 12}deg`, '--d': `${70 + (i % 3) * 26}px`, '--c': `var(--${['yellow', 'orange', 'green', 'blue', 'pink', 'primary'][i % 6]})` } as React.CSSProperties} />
        ))}
      </div>
      {chips.map(([k, v], i) => <Chip key={k} kind={k} value={v} i={i} label={label[k]} />)}
    </div>
  );
}

/** Global layer that animates every reward as flying gains: one popup with everything an action gave. */
export function RewardFx() {
  const [burst, setBurst] = useState<RewardEvent | null>(null);

  useEffect(() => onClaim(() => setBurst(null)), []);
  useEffect(() => onReward((e) => {
    if (rewardsClaimed()) return; // a result window shows it
    setBurst(e);
    window.setTimeout(() => setBurst((cur) => (cur?.id === e.id ? null : cur)), 2100);
    haptic.tap();
  }), []);

  return burst ? <Burst e={burst} key={burst.id} /> : null;
}

/** The same chips inside a result window (game over, level passed): no popup over the window. */
export function RewardChips({ show }: { show: boolean }) {
  const [e, setE] = useState<RewardEvent | null>(null);
  useEffect(() => {
    if (!show) { setE(null); return; }
    const { recent, release } = claimRewards();
    setE(recent);
    const off = onReward(setE);
    return () => { off(); release(); };
  }, [show]);
  if (!e) return null;
  return <InlineChips e={e} key={e.id} />;
}

function InlineChips({ e }: { e: RewardEvent }) {
  const { chips, label } = useChips(e);
  if (!chips.length) return null;
  return <div className="fx-inline">{chips.map(([k, v], i) => <Chip key={k} kind={k} value={v} i={i} label={label[k]} />)}</div>;
}
