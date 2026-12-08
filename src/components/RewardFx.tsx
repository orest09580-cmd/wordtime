import { useEffect, useRef, useState } from 'react';
import { onReward, type RewardEvent } from '../lib/fx';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { cap, petImage, PET_LEVELS } from '../lib/format';
import { MODES } from '../pages/Mode';
import { Mascot } from './Mascot';
import { CoinIcon, SparkIcon, StarIcon } from './Icons';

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

function Chip({ kind, value, i }: { kind: 'exp' | 'coins' | 'sparks'; value: number; i: number }) {
  const { t } = useI18n();
  const n = useCountUp(value, 0, 650, 120 + i * 90);
  const label = kind === 'exp' ? 'EXP' : kind === 'coins' ? 'TIME' : t('reward_sparks_v2', 'искр');
  return (
    <div className={`fx-chip fx-${kind}`} style={{ animationDelay: `${i * 90}ms` }}>
      <span className="fx-chip-ico">{kind === 'exp' ? <StarIcon /> : kind === 'coins' ? <CoinIcon /> : <SparkIcon />}</span>
      <span className="fx-chip-num">+{n.toLocaleString('ru-RU')}</span>
      <span className="fx-chip-label">{label}</span>
    </div>
  );
}

const SPARKS = Array.from({ length: 12 }, (_, i) => i);

function Burst({ e }: { e: RewardEvent }) {
  const chips = ([['exp', e.exp], ['coins', e.coins], ['sparks', e.sparks]] as const).filter(([, v]) => v > 0);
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

/** Falling confetti in the theme's colours, drawn on a canvas for a few seconds. */
function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    const w = (c.width = innerWidth * dpr);
    const h = (c.height = innerHeight * dpr);
    const css = getComputedStyle(document.documentElement);
    const cols = ['--pink', '--orange', '--yellow', '--green', '--blue', '--primary'].map((v) => css.getPropertyValue(v).trim());
    const parts = Array.from({ length: 140 }, () => ({
      x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.38,
      vx: (Math.random() - 0.5) * 22 * dpr, vy: (-Math.random() * 20 - 8) * dpr,
      s: (6 + Math.random() * 7) * dpr, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      c: cols[Math.floor(Math.random() * cols.length)], round: Math.random() < 0.3,
    }));
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const el = now - t0;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = el > 2600 ? Math.max(0, 1 - (el - 2600) / 900) : 1;
      for (const p of parts) {
        p.vy += 0.55 * dpr; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 7); ctx.fill(); }
        else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      if (el < 3500) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="fx-confetti" />;
}

function LevelUp({ from, to, onClose }: { from: number; to: number; onClose: () => void }) {
  const { t } = useI18n();
  const n = useCountUp(to, from, 900, 350);
  const games = MODES.filter((m) => m.req > from && m.req <= to);
  const pet = PET_LEVELS.filter((l) => l > from && l <= to).pop();
  useEffect(() => { haptic.success(); }, []);

  return (
    <div className="fx-overlay" onClick={onClose}>
      <Confetti />
      <div className="fx-lvl-card" onClick={(e) => e.stopPropagation()}>
        <div className="fx-medal-wrap">
          <svg className="fx-rays" viewBox="0 0 200 200" aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <path key={i} d="M100 100 L94 0 L106 0 Z" transform={`rotate(${i * 22.5} 100 100)`} />
            ))}
          </svg>
          <div className="fx-medal">
            <span className="fx-medal-lbl">LVL</span>
            <span className="fx-medal-num">{n}</span>
          </div>
          <div className="fx-mascot"><Mascot size={72} mood="cheer" bob /></div>
        </div>
        <div className="fx-lvl-title">{t('lvlup_title_v2', 'Новый уровень!')}</div>
        <div className="fx-lvl-sub">{t('lvlup_sub_v2', 'Так держать! Ты уже на {lvl} уровне.', { lvl: to })}</div>
        {(games.length > 0 || pet) && (
          <div className="fx-unlocks">
            {games.map((m) => (
              <div key={m.id} className="fx-unlock" style={{ '--c': `var(--${m.color})`, '--cs': `var(--${m.color}-soft)` } as React.CSSProperties}>
                <span className="fx-unlock-ico">{m.icon}</span>
                <span><small>{t('lvlup_new_game', 'Открыта игра')}</small>{cap(t(`${m.key}_title`, m.title))}</span>
              </div>
            ))}
            {pet && (
              <div className="fx-unlock" style={{ '--c': 'var(--primary)', '--cs': 'var(--primary-soft)' } as React.CSSProperties}>
                <img className="fx-unlock-pet" src={petImage(pet)} alt="" />
                <span><small>{t('lvlup_new_pet', 'Новый питомец')}</small>{t('lvlup_pet_hint', 'Загляни в профиль')}</span>
              </div>
            )}
          </div>
        )}
        <button className="wt-btn green block" onClick={onClose}>{t('btn_continue_v2', 'Продолжить')}</button>
      </div>
    </div>
  );
}

/** Global layer that animates every reward: flying gains and the level-up celebration. */
export function RewardFx() {
  const [burst, setBurst] = useState<RewardEvent | null>(null);
  const [lvl, setLvl] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => onReward((e) => {
    setBurst(e);
    window.setTimeout(() => setBurst((cur) => (cur?.id === e.id ? null : cur)), 1700);
    if (e.toLevel > e.fromLevel) {
      window.setTimeout(() => setLvl((cur) => ({ from: cur?.from ?? e.fromLevel, to: e.toLevel })), e.exp > 0 ? 950 : 0);
    } else if (e.exp > 0 || e.coins > 0) {
      haptic.tap();
    }
  }), []);

  return (
    <>
      {burst && !lvl && <Burst e={burst} key={burst.id} />}
      {lvl && <LevelUp from={lvl.from} to={lvl.to} onClose={() => setLvl(null)} />}
    </>
  );
}
