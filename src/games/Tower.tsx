import { useEffect, useRef, useState } from 'react';
import { Page } from '../components/Page';
import { useI18n } from '../lib/i18n';
import { isBoostActive, useAction, usePlayer, type WordItem } from '../lib/game';
import { haptic } from '../lib/telegram';
import { useKnownWords } from './useWordSample';
import { cssVar } from './common';

const PALETTE = ['--blue', '--primary', '--green', '--yellow', '--red', '--pink', '--orange', '--teal'];
const BLOCK_H = 40;

interface Block { x: number; y: number; w: number; color: string; perfect?: boolean }
interface Moving extends Block { speed: number; dir: number; text: WordItem | null }
interface Debris { x: number; y: number; w: number; color: string; vx: number; vy: number; alpha: number }

export default function Tower() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const words = useKnownWords();
  const { run } = useAction();
  const boosted = isBoostActive(p?.boost_exp_until);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wordsRef = useRef<WordItem[]>([]);
  useEffect(() => {
    wordsRef.current = words.data ?? [];
  });
  const game = useRef({ started: false, over: false, score: 0, startedAt: 0 });
  const startRef = useRef<() => void>(() => {});
  const resetRef = useRef<() => void>(() => {});

  const [score, setScore] = useState(0);
  const [showStart, setShowStart] = useState(true);
  const [startFade, setStartFade] = useState(false);
  const [result, setResult] = useState<number | null>(null);
  const [popup, setPopup] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let w = 0, h = 0, raf = 0, last = 0;
    let blocks: Block[] = [], debris: Debris[] = [], current: Moving | null = null;
    let cameraY = 0, targetCameraY = 0, startW = 200;
    const g = game.current;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      w = rect.width; h = rect.height;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function setupBase() {
      g.score = 0; g.over = false; g.started = false;
      blocks = []; debris = []; cameraY = 0; targetCameraY = 0; current = null;
      setScore(0);
      startW = Math.min(w * 0.65, 260);
      blocks.push({ x: w / 2 - startW / 2, y: h - 220, w: startW, color: '--line-strong' });
    }
    function spawn() {
      const lastB = blocks[blocks.length - 1];
      const base = w / 110;
      const list = wordsRef.current;
      current = {
        x: Math.random() > 0.5 ? 0 : w - lastB.w, y: lastB.y - BLOCK_H, w: lastB.w,
        speed: Math.min(base + g.score * 0.15, base * 2.5), dir: Math.random() > 0.5 ? 1 : -1,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        text: list.length ? list[Math.floor(Math.random() * list.length)] : null,
      };
      targetCameraY = g.score > 4 ? (g.score - 4) * BLOCK_H : 0;
    }
    function place() {
      if (!current) return;
      const prev = blocks[blocks.length - 1];
      const diff = current.x - prev.x, abs = Math.abs(diff);
      if (abs < w * 0.04) { current.x = prev.x; current.perfect = true; haptic.success(); }
      else if (abs < current.w) {
        debris.push({ x: diff > 0 ? current.x + current.w - abs : current.x, y: current.y, w: abs, color: current.color, vx: diff > 0 ? 2 : -2, vy: 0, alpha: 1 });
        current.w -= abs;
        current.x = diff > 0 ? prev.x + diff : prev.x;
        haptic.tap();
      } else {
        debris.push({ x: current.x, y: current.y, w: current.w, color: current.color, vx: current.dir * 3, vy: 0, alpha: 1 });
        g.over = true;
        haptic.error();
        setTimeout(end, 1200);
        return;
      }
      blocks.push({ ...current });
      g.score++;
      setScore(g.score);
      spawn();
    }
    async function end() {
      setPopup(true);
      setResult(null);
      const duration = Math.round((Date.now() - g.startedAt) / 1000);
      try {
        const r = await run<{ exp: number }>('finish_tower', { p_score: g.score, p_duration_sec: duration });
        setResult(r.exp);
      } catch { setResult(0); }
    }
    function updateDebris() {
      debris = debris.filter((d) => { d.x += d.vx; d.vy += 0.8; d.y += d.vy; d.alpha -= 0.015; return d.alpha > 0 && d.y < h + 100; });
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      if (g.started && !g.over && current?.text) {
        ctx.fillStyle = cssVar('--muted'); ctx.font = '900 22px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${current.text.target.toUpperCase()} - ${current.text.native.toUpperCase()}`, w / 2, h * 0.4, w - 30);
      }
      for (const b of blocks) {
        const y = b.y + cameraY;
        if (y > h + 50) continue;
        ctx.shadowBlur = 0; ctx.fillStyle = cssVar(b.color);
        ctx.fillRect(b.x, y, b.w, BLOCK_H); ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 3; ctx.strokeRect(b.x, y, b.w, BLOCK_H);
      }
      if (!g.over && current) { ctx.fillStyle = cssVar(current.color); ctx.fillRect(current.x, current.y + cameraY, current.w, BLOCK_H); }
      for (const d of debris) {
        ctx.globalAlpha = Math.max(0, d.alpha); ctx.fillStyle = cssVar(d.color);
        ctx.fillRect(d.x, d.y + cameraY, d.w, BLOCK_H); ctx.globalAlpha = 1;
      }
    }
    function loop(ts: number) {
      let dt = ts - last; last = ts;
      if (dt > 100 || dt < 0) dt = 16;
      if (g.started && !g.over && current) {
        current.x += current.speed * current.dir * (dt / 16.6);
        if (current.x <= 0) { current.x = 0; current.dir = 1; }
        if (current.x + current.w >= w) { current.x = w - current.w; current.dir = -1; }
        cameraY += (targetCameraY - cameraY) * 0.1;
      }
      updateDebris();
      draw();
      raf = requestAnimationFrame(loop);
    }
    function onDown(e: PointerEvent) {
      const el = e.target as HTMLElement;
      if (el.closest('.start-screen, .tab-bar-container, .popup, .header')) return;
      if (g.over || !g.started || !current) return;
      e.preventDefault();
      place();
    }

    resize();
    setupBase();
    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', onDown, { passive: false });
    raf = requestAnimationFrame(loop);
    startRef.current = () => { g.started = true; g.startedAt = Date.now(); spawn(); };
    resetRef.current = setupBase;
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [run]);

  function start() {
    haptic.tap();
    setStartFade(true);
    setTimeout(() => { setShowStart(false); startRef.current(); }, 300);
  }

  function restart() {
    haptic.tap();
    setPopup(false);
    resetRef.current();
    setShowStart(true);
    setStartFade(false);
  }

  return (
    <Page name="tower" back="/play">
      <div className="bg-pattern" />
      <div className="bg-glow" />
      <div className="header">
        <div className="stats-left">
          <div className="stat-pill">{boosted ? <>🔥 x2 {t('reward_exp', 'ОПЫТ')}</> : <>x1 <span>{t('reward_exp', 'ОПЫТ')}</span></>}</div>
        </div>
        <div className="score-board">
          <div className="score-title">{t('tower_height', 'ВЫСОТА БАШНИ')}</div>
          <div className="score-val">{score}</div>
        </div>
        <div style={{ width: 60 }} />
      </div>

      <canvas id="gameCanvas" ref={canvasRef} />

      {showStart && (
        <div className="start-screen" style={{ opacity: startFade ? 0 : 1 }}>
          <button className="play-btn" onClick={start}>{t('btn_play', 'ИГРАТЬ')}</button>
        </div>
      )}

      <div className={`overlay${popup ? ' show' : ''}`}>
        <div className="popup">
          <div className="p-title">{t('tower_fell', 'БАШНЯ УПАЛА')}</div>
          <div className="p-subtitle">{t('tower_nice_try', 'Отличная попытка!')}</div>
          <div className="p-rewards">
            <div className="r-item">
              <div className="r-val c-exp">+<span>{result ?? '...'}</span></div>
              <div className="r-lbl">{t('reward_exp', 'ОПЫТА')}</div>
            </div>
          </div>
          <button className="p-btn" disabled={result === null} onClick={restart}>{t('btn_restart', 'ПОСТРОИТЬ ЗАНОВО')}</button>
        </div>
      </div>
    </Page>
  );
}
