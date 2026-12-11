import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { haptic } from '../lib/telegram';
import { speak } from '../lib/tts';
import { story } from './state';
import type { L } from './types';

/**
 * «Срок годности» (specs/004 4.2): the side job while Ash's stall is closed by the health inspection (chapters 9–10),
 * and its hardest level in chapter 11. Products come one by one with an English label; today is 14 DEC (the story's date).
 * Bin (expired, mouldy, opened long ago, smells bad) · Keep (fresh) · Freezer (KEEP FROZEN). Buttons or swipes:
 * left = bin, right = keep, up = freezer. 20 products, faster towards the end, 3 mistakes end the shift.
 * Gary (not in chapter 10, he is lost there) sometimes flies in to steal a product: tap him away.
 * Pay: 1 £ a right product, +5 £ for a shift without mistakes.
 */

type Tx = (x: L | string, vars?: Record<string, string | number>) => string;
type Act = 'bin' | 'keep' | 'freezer';
type Product = { emoji: string; name: string; label: string; extra?: string; act: Act };

const r = (ru: string, uk: string): L => ({ ru, uk });
const TODAY = 14;
const TOTAL = 20;
const MAX_MISS = 3;
const PERFECT_BONUS = 5;

const UI = {
  title: r('Срок годности', 'Термін придатності'),
  closed: 'CLOSED — Health inspection',
  closedTr: r('Ларёк Эша закрыт санэпидемстанцией. Пока — разбираем холодильник.', 'Кіоск Еша закрила санепідемстанція. Поки що — розбираємо холодильник.'),
  hard: r('Последняя уборка перед проверкой. Самый сложный уровень.', 'Останнє прибирання перед перевіркою. Найскладніший рівень.'),
  rules: r('Смотри на этикетку и дату. Просрочено или испорчено — в мусор. Свежее — оставить. «KEEP FROZEN» — в морозилку.', 'Дивись на етикетку й дату. Прострочене чи зіпсоване — у смітник. Свіже — залишити. «KEEP FROZEN» — у морозилку.'),
  swipe: r('Можно свайпать: ← мусор · → оставить · ↑ морозилка', 'Можна свайпати: ← смітник · → залишити · ↑ морозилка'),
  pay: r('1 £ за продукт · без ошибок +5 £ · 3 ошибки — конец', '1 £ за продукт · без помилок +5 £ · 3 помилки — кінець'),
  start: r('Начать уборку', 'Почати прибирання'),
  bin: r('Мусор', 'Смітник'),
  keep: r('Оставить', 'Залишити'),
  freezer: r('Морозилка', 'Морозилка'),
  gary: r('Гэри! Тапни по нему!', 'Гері! Тапни по ньому!'),
  garyAway: 'Go away, Gary!',
  garyStole: r('Гэри утащил продукт!', 'Гері поцупив продукт!'),
  noGary: r('Тут обычно влетал Гэри. Тихо как-то…', 'Тут зазвичай залітав Гері. Якось тихо…'),
  slow: r('Не успел!', 'Не встиг!'),
  why: { bin: r('Это в мусор', 'Це у смітник'), keep: r('Это свежее', 'Це свіже'), freezer: r('Это в морозилку', 'Це в морозилку') } as Record<Act, L>,
  over: r('Уборка окончена', 'Прибирання закінчено'),
  res: r('Разобрано правильно: {c} из {n}', 'Розібрано правильно: {c} з {n}'),
  perfect: r('Без ошибок! +5 £', 'Без помилок! +5 £'),
  earned: r('Заработано', 'Зароблено'),
  again: r('Ещё смена', 'Ще зміна'),
  hub: r('К истории', 'До історії'),
};

const FRESH = [
  { emoji: '🥛', name: 'MILK' }, { emoji: '🥚', name: 'EGGS' }, { emoji: '🍗', name: 'CHICKEN' }, { emoji: '🐟', name: 'FISH' },
  { emoji: '🍞', name: 'BREAD' }, { emoji: '🧀', name: 'CHEESE' }, { emoji: '🥫', name: 'BEANS' }, { emoji: '🥬', name: 'SALAD' },
  { emoji: '🍅', name: 'TOMATOES' }, { emoji: '🥩', name: 'MINCE' }, { emoji: '🧈', name: 'BUTTER' },
];
const FROZEN = [{ emoji: '🍦', name: 'ICE CREAM' }, { emoji: '🫛', name: 'PEAS' }, { emoji: '🍤', name: 'PRAWNS' }, { emoji: '🍟', name: 'CHIPS' }];
const SPOILED = ['MOULDY', 'OPENED 5 DAYS AGO', 'SMELLS BAD'];

const any = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const day = (fresh: boolean) => (fresh ? TODAY + 1 + Math.floor(Math.random() * 6) : TODAY - 1 - Math.floor(Math.random() * 6));
const dd = (n: number) => `${String(n).padStart(2, '0')} DEC`;

function makeProduct(level: number): Product {
  const roll = Math.random();
  if (roll < 0.22) { const p = any(FROZEN); return { ...p, label: 'KEEP FROZEN', extra: `BEST BEFORE ${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')} MAR`, act: 'freezer' }; }
  const p = any(FRESH);
  const kind = Math.random() < 0.5 ? 'BEST BEFORE' : 'USE BY';
  // From level 2: the date is fine but the product is not (mould, opened long ago; level 3 also «smells bad»).
  if (level >= 2 && roll > 0.78) return { ...p, label: `${kind} ${dd(day(true))}`, extra: any(SPOILED.slice(0, level >= 3 ? 3 : 2)), act: 'bin' };
  const fresh = Math.random() < 0.5;
  return { ...p, label: `${kind} ${dd(day(fresh))}`, act: fresh ? 'keep' : 'bin' };
}

/** Time for one product: shorter towards the end of the shift and on harder levels. */
const timeFor = (level: number, n: number) => {
  const [from, to] = level >= 3 ? [5000, 2800] : level === 2 ? [6000, 3400] : [7000, 4000];
  return Math.round(from - ((from - to) * n) / (TOTAL - 1));
};

export function Expiry({ level, tx, closed }: { level: number; tx: Tx; closed: boolean }) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro');
  const [n, setN] = useState(0);
  const [prod, setProd] = useState<Product>(() => makeProduct(level));
  const [right, setRight] = useState(0);
  const [miss, setMiss] = useState(0);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [gary, setGary] = useState<'in' | 'away' | null>(null);
  const [lonely, setLonely] = useState(false);
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(0);
  const [lonelyAt] = useState(() => 5 + Math.floor(Math.random() * 6));
  const touch = useRef<{ x: number; y: number } | null>(null);
  const limit = timeFor(level, n);
  const left = Math.max(0, limit - (now - at));

  useEffect(() => {
    if (phase !== 'play') return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(t);
  }, [phase]);

  const begin = () => {
    haptic.tap();
    setN(0); setRight(0); setMiss(0); setFlash(null); setGary(null); setLonely(false);
    setProd(makeProduct(level)); setAt(Date.now()); setNow(Date.now()); setPhase('play');
  };

  const finish = (c: number, m: number, all: boolean) => {
    const earned = c + (all && m === 0 ? PERFECT_BONUS : 0);
    story.shiftDone(earned, 0);
    if (m === 0) haptic.win();
    setPhase('end');
  };

  /** The next product, or the end of the shift. Gary may fly in (levels 1 and 3), or his empty spot shows once (level 2). */
  const nextProduct = (c: number, m: number) => {
    window.setTimeout(() => {
      setFlash(null);
      if (m >= MAX_MISS) { finish(c, m, false); return; }
      if (n + 1 >= TOTAL) { finish(c, m, true); return; }
      const k = n + 1;
      setN(k); setProd(makeProduct(level)); setAt(Date.now());
      if (level !== 2 && k >= 2 && Math.random() < 0.18) setGary('in');
      if (level === 2 && k === lonelyAt) setLonely(true);
    }, 650);
  };

  const choose = (a: Act) => {
    if (phase !== 'play' || flash || gary === 'in') return;
    const ok = a === prod.act;
    if (ok) haptic.right(); else haptic.wrong();
    const c = right + (ok ? 1 : 0), m = miss + (ok ? 0 : 1);
    setRight(c); setMiss(m);
    setFlash({ ok, text: ok ? '+1 £' : tx(UI.why[prod.act]) });
    nextProduct(c, m);
  };

  // Too slow: counts as a mistake. Gary not chased away in 2 s: he steals the product (a mistake too).
  useEffect(() => {
    if (phase !== 'play' || flash) return;
    if (gary === 'in') {
      const t = window.setTimeout(() => {
        haptic.wrong(); setGary(null);
        const m = miss + 1; setMiss(m); setFlash({ ok: false, text: tx(UI.garyStole) }); nextProduct(right, m);
      }, 2000);
      return () => window.clearTimeout(t);
    }
    if (gary) return; // flying away
    const t = window.setTimeout(() => {
      haptic.wrong();
      const m = miss + 1; setMiss(m); setFlash({ ok: false, text: tx(UI.slow) }); nextProduct(right, m);
    }, Math.max(0, limit - (Date.now() - at)));
    return () => window.clearTimeout(t);
  }, [phase, flash, gary, at, limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const chaseGary = () => {
    if (gary !== 'in') return;
    haptic.tap();
    void speak(UI.garyAway, 'en-GB', 0.9, 'me');
    setGary('away'); setAt(Date.now());
    window.setTimeout(() => setGary(null), 900);
  };

  const onDown = (e: React.PointerEvent) => { touch.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: React.PointerEvent) => {
    const t = touch.current; touch.current = null;
    if (!t) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.abs(dx) < 50 && Math.abs(dy) < 50) return;
    if (-dy > Math.abs(dx)) choose('freezer'); else if (dx < 0) choose('bin'); else choose('keep');
  };

  const earned = right + (phase === 'end' && miss === 0 && n + 1 >= TOTAL ? PERFECT_BONUS : 0);
  return (
    <Page name="story" exactBack back="/story">
      <main className="wt-main st-main ex-job">
        {closed && <div className="xp-closed"><b>{UI.closed}</b><span>{tx(UI.closedTr)}</span></div>}
        <div className="xp-today">TODAY: {dd(TODAY)}</div>

        {phase === 'intro' && (
          <div className="wt-card xp-intro">
            <div className="xp-intro-title">🧊 {tx(UI.title)}</div>
            {level >= 3 && <p className="xp-hard">{tx(UI.hard)}</p>}
            <p>{tx(UI.rules)}</p>
            <p className="xp-small">{tx(UI.swipe)}</p>
            <p className="xp-small">{tx(UI.pay)}</p>
            <button className="wt-btn green big block" onClick={begin}>{tx(UI.start)}</button>
          </div>
        )}

        {phase === 'play' && (
          <>
            <div className="xp-meta">
              <span>{n + 1}/{TOTAL}</span>
              <span className="xp-miss">{Array.from({ length: MAX_MISS }, (_, i) => (i < miss ? '✖' : '○')).join(' ')}</span>
              <span>+£{right}</span>
            </div>
            <div className={`st-job-bar${left < 1500 ? ' hurry' : ''}`}><i style={{ width: `${gary ? 100 : (left / limit) * 100}%` }} /></div>
            <div className={`xp-card${flash ? (flash.ok ? ' ok' : ' bad') : ''}`} key={n} onPointerDown={onDown} onPointerUp={onUp}>
              <div className="xp-emoji">{prod.emoji}</div>
              <div className="xp-name">{prod.name}</div>
              <div className="xp-label">{prod.label}</div>
              {prod.extra && <div className={`xp-label extra${prod.act === 'bin' ? ' warn' : ''}`}>{prod.extra}</div>}
              {flash && <div className="xp-flash">{flash.text}</div>}
              {gary && <button className={`xp-gary ${gary}`} onClick={chaseGary} aria-label="Gary">🐦{gary === 'away' && <span>{UI.garyAway}</span>}</button>}
            </div>
            {gary === 'in' && <div className="st-tip bad">{tx(UI.gary)}</div>}
            {lonely && <div className="xp-lonely" onAnimationEnd={() => setLonely(false)}>🪶 {tx(UI.noGary)}</div>}
            <div className="xp-btns">
              <button className="xp-btn bin" onClick={() => choose('bin')}><b>🗑</b>Bin<small>{tx(UI.bin)}</small></button>
              <button className="xp-btn frz" onClick={() => choose('freezer')}><b>❄</b>Freezer<small>{tx(UI.freezer)}</small></button>
              <button className="xp-btn keep" onClick={() => choose('keep')}><b>✅</b>Keep<small>{tx(UI.keep)}</small></button>
            </div>
          </>
        )}

        {phase === 'end' && (
          <div className="wt-card st-job-end">
            <div className="st-done-title">{tx(UI.over)}</div>
            <div className="st-job-res">{tx(UI.res, { c: right, n: TOTAL })}</div>
            {miss === 0 && <div className="xp-perfect">{tx(UI.perfect)}</div>}
            <div className="st-job-earn"><small>{tx(UI.earned)}</small><b>+{earned} £</b></div>
            <button className="wt-btn green big block" onClick={begin}>{tx(UI.again)}</button>
            <button className="wt-btn ghost block" onClick={() => navigate('/story')}>{tx(UI.hub)}</button>
          </div>
        )}
      </main>
    </Page>
  );
}
