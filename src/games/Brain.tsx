import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { useAction, usePlayer, type Player, type WordItem } from '../lib/game';
import { haptic } from '../lib/telegram';
import { useKnownWords } from './useWordSample';
import { shuffle } from './common';

const TAPS_TO_BOSS = 100;
const DAILY_EXP_CAP = 150;
/** Same formula as brain_boss on the server. */
const bossExp = (power: number) => 4 + Math.floor(power / 5);

type Float = { id: number; x: number; y: number; text: string };
type Boss = { word: WordItem; options: WordItem[]; answered?: { id: string; ok: boolean } };

export default function Brain() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { data: p } = usePlayer();
  const words = useKnownWords();
  const { run } = useAction();

  const [pending, setPending] = useState(0);
  const pendingRef = useRef(0);
  const [floats, setFloats] = useState<Float[]>([]);
  const [locked, setLocked] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [boss, setBoss] = useState<Boss | null>(null);
  const [bossTimer, setBossTimer] = useState(false);
  const clickTimes = useRef<number[]>([]);
  const lastPos = useRef<{ x: number; y: number; same: number }>({ x: -1, y: -1, same: 0 });
  const lastTap = useRef(0);
  const usedBoss = useRef(new Set<string>());
  const bossTimeout = useRef<number>(0);
  const bossRef = useRef<Boss | null>(null);
  bossRef.current = boss;

  const power = Math.max(1, Number(p?.stats.click_power ?? 1));
  const serverLeft = Number(p?.stats.clicks_to_boss ?? TAPS_TO_BOSS);
  const tapsLeft = Math.max(0, serverLeft - pending);
  const today = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
  const usedToday = Number(p?.stats.brain_day) === today ? Number(p?.stats.brain_exp ?? 0) : 0;
  const capLeft = Math.max(0, DAILY_EXP_CAP - usedToday);
  const reward = Math.min(bossExp(power), capLeft);

  const flush = useCallback(async () => {
    const taps = pendingRef.current;
    if (!taps) return;
    try {
      const res = await rpc<{ player: Player }>('brain_tap', { p_taps: taps });
      pendingRef.current -= taps;
      setPending(pendingRef.current);
      qc.setQueryData(['player'], (old: Player | undefined) => ({ ...(old ?? {}), ...res.player }) as Player);
    } catch { /* retried on the next flush */ }
  }, [qc]);

  useEffect(() => {
    const id = setInterval(flush, 1500);
    return () => { clearInterval(id); void flush(); };
  }, [flush]);

  function isAutoclicker(x: number, y: number) {
    const now = Date.now();
    clickTimes.current = [...clickTimes.current, now].filter((ts) => now - ts < 1000);
    if (clickTimes.current.length > 20) return true;
    const lp = lastPos.current;
    lp.same = x === lp.x && y === lp.y ? lp.same + 1 : 0;
    lp.x = x; lp.y = y;
    return lp.same > 60;
  }

  function tap(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || !p) return;
    const now = Date.now();
    if (now - lastTap.current < 40) return;
    lastTap.current = now;
    if (boss || countdown !== null || locked || tapsLeft <= 0) return;
    if (isAutoclicker(e.clientX, e.clientY)) {
      // Taps from this burst are dropped and tapping pauses for 3 s.
      haptic.error();
      pendingRef.current = 0; setPending(0);
      clickTimes.current = []; lastPos.current.same = 0;
      setLocked(true);
      setTimeout(() => setLocked(false), 3000);
      return;
    }
    haptic.tap();
    pendingRef.current += 1;
    setPending(pendingRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    const f: Float = {
      id: Math.random(), text: '+1',
      x: rect.left + rect.width / 2 + (Math.random() - 0.5) * 80 - 10,
      y: rect.top + rect.height / 2 + (Math.random() - 0.5) * 80 - 20,
    };
    setFloats((fs) => [...fs, f]);
    setTimeout(() => setFloats((fs) => fs.filter((i) => i.id !== f.id)), 600);
    if (tapsLeft - 1 <= 0) void startCountdown();
  }

  async function startCountdown() {
    await flush();
    let n = 3;
    setCountdown(n);
    haptic.tap();
    const step = () => {
      n -= 1;
      if (n > 0) { setCountdown(n); haptic.tap(); setTimeout(step, 500); return; }
      setCountdown(0);
      startBoss();
      setTimeout(() => setCountdown(null), 400);
    };
    setTimeout(step, 500);
  }

  function startBoss() {
    const all = words.data ?? [];
    if (all.length < 3) { void answer(null, true); return; }
    let avail = all.filter((w) => !usedBoss.current.has(w.item_id));
    if (!avail.length) { usedBoss.current.clear(); avail = all; }
    const word = avail[Math.floor(Math.random() * avail.length)];
    const others = shuffle(all.filter((w) => w.item_id !== word.item_id && w.native !== word.native)).slice(0, 2);
    haptic.error();
    setBoss({ word, options: shuffle([word, ...others]) });
    setBossTimer(false);
    setTimeout(() => setBossTimer(true), 200);
    bossTimeout.current = window.setTimeout(() => void answer(null), 3200);
  }

  async function answer(opt: WordItem | null, forceOk = false) {
    clearTimeout(bossTimeout.current);
    const b = bossRef.current;
    if (b?.answered) return;
    const ok = forceOk || (!!b && !!opt && opt.item_id === b.word.item_id);
    if (b) {
      if (ok) usedBoss.current.add(b.word.item_id);
      setBoss({ ...b, answered: { id: opt?.item_id ?? '', ok } });
    }
    if (ok) haptic.success(); else haptic.error();
    try { await run('brain_boss', { p_correct: ok }, { silent: true }); } catch { /* resync below */ }
    setTimeout(() => setBoss(null), 800);
  }

  return (
    <Page name="brain" back="/play">
      <div className="bg-pattern" />
      <main id="main-content" className="ready">
        <div className="top-header">
          <BackLink to="/play" k="back_to_modes" />
        </div>

        <div className="stats-panel">
          <div className="stat-block">
            <div className="stat-label">{t('stat_boss_reward', 'ЗА БОССА')}</div>
            <div className="stat-val">{capLeft > 0 ? `+${reward} ⭐` : '✓'}</div>
          </div>
          <div className="stat-divider" />
          <div className="stat-block">
            <div className="stat-label">{t('stat_power', 'СИЛА')}</div>
            <div className="stat-val">{power}</div>
          </div>
        </div>

        <div className="clicker-area">
          <div className="reactor-core">
            <div className="reactor-ring" />
            <div className="brain-btn" onPointerDown={tap}>🧠</div>
          </div>
          <div className="progress-to-boss">
            <div className="ptb-text"><span>{t('progress_boss', 'ДО БОССА:')}</span> <span>{tapsLeft}</span></div>
            <div className="ptb-bar"><div className="ptb-fill" style={{ width: `${((TAPS_TO_BOSS - tapsLeft) / TAPS_TO_BOSS) * 100}%` }} /></div>
          </div>
        </div>
      </main>

      {floats.map((f) => (
        <div key={f.id} className="floating-text" style={{ left: f.x, top: f.y }}>{f.text}</div>
      ))}

      <div className={`anti-clicker-overlay${locked ? ' show' : ''}`}>
        <div className="anti-clicker-text">{t('autoclicker_warning', 'КЛИКЕР ИСПОЛЬЗОВАТЬ ЗАПРЕЩЕНО!')}</div>
      </div>

      <div className={`countdown-overlay${countdown !== null ? ' show' : ''}`}>
        <div className="countdown-text" key={countdown ?? -1} style={{ animation: countdown ? 'brain__popIn 0.4s ease-out forwards' : undefined, opacity: countdown ? undefined : 0 }}>
          {countdown || ''}
        </div>
      </div>

      <div className={`boss-overlay${boss ? ' show' : ''}`}>
        <div className="boss-title">{t('boss_title', 'БИТВА С БОССОМ')}</div>
        <div className="boss-word">{boss?.word.target ?? ''}</div>
        <div className="boss-timer">
          <div className="boss-timer-fill" style={{ width: bossTimer ? '0%' : '100%', transition: bossTimer ? 'width 3s linear' : 'none' }} />
        </div>
        <div className="boss-options">
          {boss?.options.map((o) => {
            const a = boss.answered;
            const cls = a && a.id === o.item_id ? (a.ok ? ' correct' : ' wrong') : '';
            return <button key={o.item_id} className={`boss-btn${cls}`} disabled={!!a} onClick={() => answer(o)}>{o.native}</button>;
          })}
        </div>
      </div>

    </Page>
  );
}
