import { useEffect, useState } from 'react';
import { onReward, type RewardEvent } from '../lib/fx';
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

type Kind = 'exp' | 'coins' | 'keys' | 'power';

function Chip({ kind, value, i, label }: { kind: Kind; value: number; i: number; label: string }) {
  const n = useCountUp(value, 0, 650, 120 + i * 90);
  const ico = kind === 'exp' ? <StarIcon /> : kind === 'coins' ? <CoinIcon /> : <span className="fx-emoji"><Ico name={kind === 'keys' ? 'key' : 'power'} /></span>;
  return (
    <div className={`fx-chip fx-${kind}`} style={{ animationDelay: `${i * 90}ms` }}>
      <span className="fx-chip-ico">{ico}</span>
      <span className="fx-chip-num">+{n.toLocaleString('ru-RU')}{kind === 'power' ? '%' : ''}</span>
      <span className="fx-chip-label">{label}</span>
    </div>
  );
}

const SPARKS = Array.from({ length: 12 }, (_, i) => i);

function Burst({ e }: { e: RewardEvent }) {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const keys = e.keys ?? 0;
  const label: Record<Kind, string> = {
    exp: 'EXP',
    coins: 'TIME',
    keys: uk ? (keys === 1 ? 'ключ' : 'ключі') : (keys === 1 ? 'ключ' : 'ключа'),
    power: uk ? 'сили' : 'силы',
  };
  const chips = ([['coins', e.coins], ['keys', keys], ['power', e.power ?? 0], ['exp', e.exp]] as const).filter(([, v]) => v > 0);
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

  useEffect(() => onReward((e) => {
    setBurst(e);
    window.setTimeout(() => setBurst((cur) => (cur?.id === e.id ? null : cur)), 2100);
    haptic.tap();
  }), []);

  return burst ? <Burst e={burst} key={burst.id} /> : null;
}
