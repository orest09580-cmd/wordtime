import { useEffect, useState } from 'react';
import { onReward, type RewardEvent } from '../lib/fx';
import { haptic } from '../lib/telegram';
import { CoinIcon, StarIcon } from './Icons';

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

function Chip({ kind, value, i }: { kind: 'exp' | 'coins'; value: number; i: number }) {
  const n = useCountUp(value, 0, 650, 120 + i * 90);
  const label = kind === 'exp' ? 'EXP' : 'TIME';
  return (
    <div className={`fx-chip fx-${kind}`} style={{ animationDelay: `${i * 90}ms` }}>
      <span className="fx-chip-ico">{kind === 'exp' ? <StarIcon /> : <CoinIcon />}</span>
      <span className="fx-chip-num">+{n.toLocaleString('ru-RU')}</span>
      <span className="fx-chip-label">{label}</span>
    </div>
  );
}

const SPARKS = Array.from({ length: 12 }, (_, i) => i);

function Burst({ e }: { e: RewardEvent }) {
  const chips = ([['exp', e.exp], ['coins', e.coins]] as const).filter(([, v]) => v > 0);
  if (!chips.length) return null;
  return (
    <div className="fx-burst" key={e.id}>
      <div className="fx-sparks">
        {SPARKS.map((i) => (
          <i key={i} style={{ '--a': `${i * 30 + (i % 2) * 12}deg`, '--d': `${70 + (i % 3) * 26}px`, '--c': `var(--${['yellow', 'orange', 'green', 'blue', 'pink', 'primary'][i % 6]})` } as React.CSSProperties} />
        ))}
      </div>
      {chips.map(([k, v], i) => <Chip key={k} kind={k} value={v} i={i} />)}
    </div>
  );
}

/** Global layer that animates every reward as flying gains. */
export function RewardFx() {
  const [burst, setBurst] = useState<RewardEvent | null>(null);

  useEffect(() => onReward((e) => {
    setBurst(e);
    window.setTimeout(() => setBurst((cur) => (cur?.id === e.id ? null : cur)), 1700);
    if (e.exp > 0 || e.coins > 0) haptic.tap();
  }), []);

  return burst ? <Burst e={burst} key={burst.id} /> : null;
}
