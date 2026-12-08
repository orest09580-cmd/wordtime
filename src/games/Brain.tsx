import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { isBoostActive, useAction, usePlayer, type Player, type WordItem } from '../lib/game';
import { useBoostTimer } from '../components/useBoost';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';
import { useKnownWords } from './useWordSample';
import { shuffle } from './common';

const TAPS_TO_BOSS = 50;
const EXCHANGE_PRICE = 1000;

type Float = { id: number; x: number; y: number; text: string; boosted: boolean };
type Boss = { word: WordItem; options: WordItem[]; answered?: { id: string; ok: boolean } };

export default function Brain() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { data: p } = usePlayer();
  const words = useKnownWords();
  const { run, busy } = useAction();
  const boostLeft = useBoostTimer(p?.boost_sparks_until);
  const boosted = isBoostActive(p?.boost_sparks_until);

  const [pending, setPending] = useState(0);
  const pendingRef = useRef(0);
  const [floats, setFloats] = useState<Float[]>([]);
  const [locked, setLocked] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [boss, setBoss] = useState<Boss | null>(null);
  const [bossTimer, setBossTimer] = useState(false);
  const [shop, setShop] = useState(false);
  const [shopMsg, setShopMsg] = useState<string | null>(null);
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
  const perTap = power * (boosted ? 2 : 1);
  const sparks = (p?.sparks ?? 0) + pending * perTap;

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
      id: Math.random(), text: `+${perTap}`, boosted,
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

  async function exchange() {
    if (busy || sparks < EXCHANGE_PRICE) return;
    await flush();
    try {
      const r = await run<{ exp: number }>('brain_exchange');
      haptic.success();
      setShopMsg(t('shop_success', 'УСПЕШНО (+{expReward} EXP)!', { expReward: r.exp }));
      setTimeout(() => setShopMsg(null), 1500);
    } catch { /* toast shown */ }
  }

  const packs = Math.floor(sparks / EXCHANGE_PRICE);
  const exchangeLabel = shopMsg ?? (busy ? t('shop_processing', 'ОБРАБОТКА...')
    : packs > 0 ? t('shop_exchange_format', 'ОБМЕНЯТЬ {cost} ИСКР НА {expReward} EXP', { cost: packs * EXCHANGE_PRICE, expReward: packs * 10 })
      : t('shop_not_enough', 'НЕ ХВАТАЕТ ({diff} Искр)', { diff: EXCHANGE_PRICE - sparks }));

  return (
    <Page name="brain" back="/play">
      <div className="bg-pattern" />
      <main id="main-content" className="ready">
        <div className="top-header">
          <BackLink to="/play" k="back_to_modes" />
          <button className="shop-btn" onClick={() => { haptic.tap(); setShop(true); }}>
            <span>🏦</span> <span>{t('shop_btn', 'ОБМЕННИК')}</span>
          </button>
        </div>

        <div className="stats-panel">
          <div className="stat-block">
            <div className="stat-label">{t('stat_sparks', 'ИСКРЫ')}</div>
            <div className="stat-val">{fmt(sparks)}</div>
          </div>
          <div className="stat-divider" />
          <div className="stat-block">
            <div className="stat-label">{t('stat_power', 'СИЛА')}</div>
            <div className="stat-val">{power}</div>
          </div>
        </div>

        <div className={`clicker-area${boosted ? ' boosted' : ''}`}>
          <div className={`boost-badge${boostLeft ? '' : ' hidden'}`}>
            ⚡ {t('boost_sparks_badge', 'x2 ИСКРЫ')} (<span className="boost-timer">{boostLeft ?? '00:00'}</span>)
          </div>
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
        <div key={f.id} className={`floating-text${f.boosted ? ' boosted' : ''}`} style={{ left: f.x, top: f.y }}>{f.text}</div>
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

      <div className={`shop-overlay${shop ? ' show' : ''}`}>
        <div className="shop-card">
          <div className="shop-title">{t('shop_title', 'ОБМЕННИК')}</div>
          <div className="shop-desc">{t('shop_desc', 'Обменяй накопленные искры на глобальный опыт для профиля!')}</div>
          <button className="exchange-btn" disabled={busy || packs < 1 || !!shopMsg} onClick={exchange}>{exchangeLabel}</button>
          <button className="close-shop" onClick={() => { haptic.tap(); setShop(false); }}>{t('close_btn', 'ЗАКРЫТЬ')}</button>
        </div>
      </div>
    </Page>
  );
}
