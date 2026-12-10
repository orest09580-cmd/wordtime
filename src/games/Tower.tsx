import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAction, type WordItem } from '../lib/game';
import { haptic } from '../lib/telegram';
import { Ico } from '../components/Ico';
import { useKnownWords } from './useWordSample';
import { cssVar } from './common';
import { GameLoader, GameOver, GamePage, GameResult, LIVES, Lives, useL } from './kit';

const PALETTE = ['--blue', '--primary', '--green', '--yellow', '--red', '--pink', '--orange', '--teal'];
const BLOCK_H = 40;
/** Floors to build: losing all lives before them pays nothing (Orest, 2026-12-10). Past the goal the tower keeps growing for records
 *  and quests (25/50/75 blocks); then running out of lives ends the round with the reward. */
export const TOWER_GOAL = 15;
const TX = {
  height: { ru: 'Высота', uk: 'Висота' },
  built: { ru: 'Башня построена!', uk: 'Вежу збудовано!' },
  goal: { ru: 'Цель есть! Награда твоя — строй рекорд', uk: 'Ціль є! Нагорода твоя — будуй рекорд' },
  again: { ru: 'Построить заново', uk: 'Збудувати знову' },
  back: { ru: 'К урокам', uk: 'До уроків' },
  tap: { ru: 'Жми, когда блок над башней', uk: 'Тисни, коли блок над вежею' },
  perfect: { ru: 'Идеально!', uk: 'Ідеально!' },
};

interface Block { x: number; y: number; w: number; color: string; perfect?: boolean }
interface Moving extends Block { speed: number; dir: number }
interface Debris { x: number; y: number; w: number; color: string; vx: number; vy: number; alpha: number }

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export default function Tower() {
  const tx = useL();
  const navigate = useNavigate();
  const words = useKnownWords();
  const { run } = useAction();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wordsRef = useRef<WordItem[]>([]);
  useEffect(() => { wordsRef.current = words.data ?? []; });
  const game = useRef({ started: false, over: false, score: 0, startedAt: 0, lives: LIVES });
  const startRef = useRef<() => void>(() => {});
  const resetRef = useRef<() => void>(() => {});

  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [word, setWord] = useState<WordItem | null>(null);
  const [perfect, setPerfect] = useState(0);
  const [phase, setPhase] = useState<'load' | 'play'>('load');
  const [loaderKey, setLoaderKey] = useState(0);
  const [result, setResult] = useState<number | null>(null);
  const [popup, setPopup] = useState(false);
  const [hurt, setHurt] = useState(false);
  const [dead, setDead] = useState(false);
  const [goal, setGoal] = useState(false);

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
      g.score = 0; g.over = false; g.started = false; g.lives = LIVES;
      blocks = []; debris = []; cameraY = 0; targetCameraY = 0; current = null;
      setScore(0); setLives(LIVES); setWord(null);
      startW = Math.min(w * 0.62, 250);
      blocks.push({ x: w / 2 - startW / 2, y: h - 170, w: startW, color: '--line-strong' });
    }
    function spawn() {
      const lastB = blocks[blocks.length - 1];
      const base = w / 110;
      const list = wordsRef.current;
      current = {
        x: Math.random() > 0.5 ? 0 : w - lastB.w, y: lastB.y - BLOCK_H, w: lastB.w,
        speed: Math.min(base + g.score * 0.15, base * 2.5), dir: Math.random() > 0.5 ? 1 : -1,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      };
      setWord(list.length ? list[Math.floor(Math.random() * list.length)] : null);
      targetCameraY = g.score > 5 ? (g.score - 5) * BLOCK_H : 0;
    }
    function place() {
      if (!current) return;
      const prev = blocks[blocks.length - 1];
      const diff = current.x - prev.x, abs = Math.abs(diff);
      if (abs < w * 0.04) { current.x = prev.x; current.perfect = true; haptic.success(); setPerfect((p) => p + 1); }
      else if (abs < current.w) {
        debris.push({ x: diff > 0 ? current.x + current.w - abs : current.x, y: current.y, w: abs, color: current.color, vx: diff > 0 ? 2 : -2, vy: 0, alpha: 1 });
        current.w -= abs;
        current.x = diff > 0 ? prev.x + diff : prev.x;
      } else {
        // A complete miss costs a life; the last one brings the tower down.
        debris.push({ x: current.x, y: current.y, w: current.w, color: current.color, vx: current.dir * 3, vy: 0, alpha: 1 });
        haptic.error();
        g.lives -= 1;
        setLives(g.lives);
        setHurt(true); setTimeout(() => setHurt(false), 450);
        if (g.lives <= 0) {
          g.over = true; current = null;
          setTimeout(() => { if (g.score >= TOWER_GOAL) void end(); else setDead(true); }, 1100);
          return;
        }
        spawn();
        return;
      }
      blocks.push({ ...current });
      g.score++;
      setScore(g.score);
      if (g.score === TOWER_GOAL) { haptic.success(); setGoal(true); }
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
    function drawBlock(x: number, y: number, bw: number, color: string, alpha = 1, glow = false) {
      ctx.globalAlpha = alpha;
      const c = cssVar(color);
      if (glow) { ctx.shadowColor = c; ctx.shadowBlur = 18; }
      ctx.fillStyle = c;
      roundRect(ctx, x, y, bw, BLOCK_H - 3, 9); ctx.fill();
      ctx.shadowBlur = 0;
      // Soft top light and a darker bottom edge give the block some volume.
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRect(ctx, x + 4, y + 4, Math.max(0, bw - 8), 8, 4); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      roundRect(ctx, x, y + BLOCK_H - 11, bw, 8, 6); ctx.fill();
      ctx.globalAlpha = 1;
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      // Ground.
      const groundY = h - 170 + BLOCK_H + cameraY;
      if (groundY < h + 10) {
        ctx.fillStyle = cssVar('--fill');
        roundRect(ctx, w * 0.08, groundY, w * 0.84, 14, 7); ctx.fill();
      }
      for (const b of blocks) {
        const y = b.y + cameraY;
        if (y > h + 50) continue;
        drawBlock(b.x, y, b.w, b.color, 1, !!b.perfect);
      }
      if (!g.over && current) drawBlock(current.x, current.y + cameraY, current.w, current.color);
      for (const d of debris) drawBlock(d.x, d.y + cameraY, d.w, d.color, Math.max(0, d.alpha));
    }
    function loop(ts: number) {
      let dt = ts - last; last = ts;
      if (dt > 100 || dt < 0) dt = 16;
      if (g.started && !g.over && current) {
        current.x += current.speed * current.dir * (dt / 16.6);
        if (current.x <= 0) { current.x = 0; current.dir = 1; }
        if (current.x + current.w >= w) { current.x = w - current.w; current.dir = -1; }
      }
      cameraY += (targetCameraY - cameraY) * 0.1;
      updateDebris();
      draw();
      raf = requestAnimationFrame(loop);
    }
    function onDown(e: PointerEvent) {
      const el = e.target as HTMLElement;
      if (el.closest('.gk-top, .gk-overlay, .gk-cover')) return;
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
    setPhase('play');
    startRef.current();
  }

  function restart() {
    haptic.tap();
    setPopup(false);
    setDead(false);
    setGoal(false);
    resetRef.current();
    setPerfect(0);
    setLoaderKey((k) => k + 1);
    setPhase('load');
  }

  return (
    <GamePage id="tower" className={`gk-arena${hurt ? ' gk-hurt' : ''}`}
      right={<Lives n={lives} />}>
      <canvas ref={canvasRef} className="gk-canvas" />
      {phase === 'play' && (
        <div className="tw-hud">
          <div className="tw-score"><small>{tx(TX.height)}</small><b key={score}>{score}{!goal && <em>/{TOWER_GOAL}</em>}</b></div>
          {goal && <div className="tw-goal" key="goal">{tx(TX.goal)}</div>}
          {word ? (
            <div className="tw-word" key={word.item_id + score}>
              {word.emoji && <span>{word.emoji}</span>}<b>{word.target}</b><i>{word.native}</i>
            </div>
          ) : <div className="tw-word"><i>{tx(TX.tap)}</i></div>}
          {perfect > 0 && <div className="tw-perfect" key={perfect}>{tx(TX.perfect)}</div>}
        </div>
      )}
      {phase === 'load' && (
        <div className="gk-cover">
          <GameLoader key={loaderKey} id="tower" ready={words.isSuccess || words.isError} onStart={start} />
        </div>
      )}
      <GameOver show={dead} onRetry={restart} />
      <GameResult show={popup} emoji={<Ico name="trophy" />} title={tx(TX.built)}
        actions={<>
          <button className="gk-btn" data-vibe disabled={result === null} onClick={restart}>{tx(TX.again)}</button>
          <button className="gk-btn ghost" onClick={() => navigate('/play')}>{tx(TX.back)}</button>
        </>}>
        <div className="gk-stats">
          <div className="gk-stat"><small>{tx(TX.height)}</small><b>{score}</b></div>
          <div className="gk-stat"><small>EXP</small><b>+{result ?? '…'} <Ico name="exp" /></b></div>
        </div>
      </GameResult>
    </GamePage>
  );
}
