import { useEffect, useRef, useState } from 'react';
import { Ico } from '../components/Ico';
import { useI18n } from '../lib/i18n';
import { useNavigate } from 'react-router-dom';
import { GameLoader, GameOver, GamePage, GameResult, KIT_TEXT, LIVES, Lives, useL } from './kit';
import { useAction, usePlayer, type WordItem } from '../lib/game';
import { haptic } from '../lib/telegram';
import { useKnownWords } from './useWordSample';
import { cssVar, shuffle } from './common';
import { MODES, modeOpen } from '../pages/Mode';

const GRAVITY = 0.045;
/** Right words to cut: losing all lives before them pays nothing (Orest, 2026-12-10). Past the goal the round goes on for records
 *  and combo quests (x20/40/60); then running out of lives ends it with the reward. */
const NINJA_GOAL = 15;
const TX = {
  score: { ru: 'Счёт', uk: 'Рахунок' },
  quest: { ru: 'Переведи и разрежь', uk: 'Переклади й розріж' },
  miss: { ru: 'Пропуск! −1 жизнь', uk: 'Пропуск! −1 життя' },
  won: { ru: 'Раунд пройден!', uk: 'Раунд пройдено!' },
  cut: { ru: 'Разрезано', uk: 'Розрізано' },
  again: { ru: 'Играть снова', uk: 'Грати знову' },
  saving: { ru: 'Сохраняем…', uk: 'Зберігаємо…' },
  back: { ru: 'К урокам', uk: 'До уроків' },
};
// Fill and outline come from the theme tokens at draw time.
const COLORS = {
  neutral: { line: '--blue', fill: '--card', glow: '--blue-soft' },
  green: { line: '--green', fill: '--green-soft', glow: '--green-soft' },
  red: { line: '--red', fill: '--red-soft', glow: '--red-soft' },
  blade: { line: '--primary', glow: '--primary-soft' },
};
type Color = (typeof COLORS)['neutral'];

interface Part { x: number; y: number; vx: number; vy: number; rotation: number; rotSpeed: number; isLeft: boolean }
interface Fruit {
  text: string; isCorrect: boolean; color: Color; x: number; y: number; vx: number; vy: number;
  fontSize: number; boxW: number; boxH: number; rotation: number; rotSpeed: number;
  state: 'alive' | 'sliced'; parts: Part[]; opacity: number;
}
interface Particle { x: number; y: number; vx: number; vy: number; size: number; color: string; life: number; decay: number }

interface Hud { score: number; exp: number; lives: number; combo: number; showCombo: boolean; miss: number; showMiss: boolean; quest: string; questKey: number }
const EMPTY_HUD: Hud = { score: 0, exp: 0, lives: LIVES, combo: 0, showCombo: false, miss: 0, showMiss: false, quest: '...', questKey: 0 };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (w < 2 * r) r = w / 2;
  if (h < 2 * r) r = h / 2;
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export default function Ninja() {
  const { t } = useI18n();
  const tx = useL();
  const navigate = useNavigate();
  const { data: p } = usePlayer();
  const words = useKnownWords();
  const { run } = useAction();
  const mode = MODES.find((m) => m.id === 'ninja')!;
  const allowed = modeOpen(mode, p);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wordsRef = useRef<WordItem[]>([]);
  useEffect(() => {
    wordsRef.current = words.data ?? [];
  });
  const startRef = useRef<() => void>(() => {});

  const [phase, setPhase] = useState<'start' | 'playing' | 'over' | 'dead'>('start');
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [flash, setFlash] = useState(false);
  const [saved, setSaved] = useState<{ exp: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let width = 0, height = 0, raf = 0, waveTimer = 0;
    let state: 'start' | 'playing' | 'over' = 'start';
    let fruits: Fruit[] = [], particles: Particle[] = [], blade: { x: number; y: number; t: number }[] = [];
    let mouseDown = false;
    let used = new Set<string>();
    let current: WordItem | null = null;
    let h: Hud = { ...EMPTY_HUD };
    let hits = 0, maxCombo = 0, startedAt = 0;
    const push = (patch: Partial<Hud>) => { h = { ...h, ...patch }; setHud(h); };

    function resize() { width = canvas.width = window.innerWidth; height = canvas.height = window.innerHeight; }

    function nextRound() {
      const db = wordsRef.current;
      let pool = db.filter((w) => !used.has(w.item_id));
      if (pool.length < 3) { used = new Set(); pool = [...db]; }
      current = shuffle(pool)[0];
      push({ quest: current.native, questKey: h.questKey + 1 });
      return shuffle(db.filter((w) => w.item_id !== current!.item_id && w.target !== current!.target)).slice(0, 2);
    }

    function makeFruit(text: string, isCorrect: boolean, lane: number): Fruit {
      const minX = width * (0.05 + lane * 0.3), maxX = width * (0.35 + lane * 0.3);
      const x = minX + Math.random() * (maxX - minX);
      const targetX = x + (Math.random() - 0.5) * 20;
      const peak = height * (0.55 + Math.random() * 0.15);
      const vy = -Math.sqrt(2 * GRAVITY * peak);
      const vx = (targetX - x) / (-vy / GRAVITY);
      const fontSize = width < 400 ? 16 : 22;
      ctx.font = `900 ${fontSize}px Montserrat`;
      return {
        text, isCorrect, color: COLORS.neutral, x, y: height + 20, vx, vy, fontSize,
        boxW: ctx.measureText(text).width + 40, boxH: fontSize + 24,
        rotation: (Math.random() - 0.5) * 0.4, rotSpeed: (Math.random() - 0.5) * 0.02,
        state: 'alive', parts: [], opacity: 1,
      };
    }

    function spawnWave() {
      if (state !== 'playing' || wordsRef.current.length < 3) return;
      const wrong = nextRound();
      const lanes = shuffle([0, 1, 2]);
      fruits.push(makeFruit(current!.target, true, lanes[0]));
      wrong.forEach((w, i) => fruits.push(makeFruit(w.target, false, lanes[i + 1])));
    }

    function slice(f: Fruit, bladeVx: number) {
      haptic.tap();
      f.state = 'sliced';
      f.color = f.isCorrect ? COLORS.green : COLORS.red;
      f.parts = [
        { x: f.x - 10, y: f.y, vx: bladeVx * 0.1 - 2 + (Math.random() - 0.5), vy: f.vy - 2, rotation: f.rotation - 0.1, rotSpeed: -0.05, isLeft: true },
        { x: f.x + 10, y: f.y, vx: bladeVx * 0.2 + 2 + (Math.random() - 0.5), vy: f.vy - 1, rotation: f.rotation + 0.1, rotSpeed: 0.05, isLeft: false },
      ];
      for (let i = 0; i < 6; i++) {
        particles.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8 - 2, size: Math.random() * 3 + 1.5, color: cssVar(f.color.line), life: 1, decay: Math.random() * 0.04 + 0.02 });
      }
      if (f.isCorrect) correct(); else lostLife();
    }

    function correct() {
      hits++;
      const combo = h.combo + 1;
      maxCombo = Math.max(maxCombo, combo);
      if (current) used.add(current.item_id);
      push({ score: h.score + 10, exp: h.exp + 2, combo, miss: 0, showMiss: false, showCombo: combo > 2 });
      if (hits === NINJA_GOAL) { haptic.success(); push({ showCombo: true }); }
      if (combo > 2) setTimeout(() => push({ showCombo: false }), 1000);
    }

    // Letting the right word fall costs a life too.
    function registerMiss() {
      push({ showMiss: true });
      setTimeout(() => push({ showMiss: false }), 1200);
      lostLife();
    }

    function lostLife() {
      haptic.error();
      const lives = h.lives - 1;
      push({ lives, combo: 0, miss: 0 });
      setFlash(true);
      setTimeout(() => setFlash(false), 450);
      if (lives <= 0) die();
    }

    // Out of lives: the round stops, nothing goes to the server.
    function die() {
      if (state !== 'playing') return;
      if (hits >= NINJA_GOAL) { void end(); return; }
      state = 'over';
      clearInterval(waveTimer);
      blade = []; mouseDown = false;
      setTimeout(() => setPhase('dead'), 500);
    }

    async function end() {
      if (state !== 'playing') return;
      state = 'over';
      clearInterval(waveTimer);
      blade = []; mouseDown = false;
      setPhase('over');
      setSaved(null);
      const duration = Math.round((Date.now() - startedAt) / 1000);
      try {
        const r = await run<{ exp: number }>('finish_ninja', { p_hits: hits, p_max_combo: maxCombo, p_duration_sec: duration });
        setSaved({ exp: r.exp });
      } catch { setSaved({ exp: 0 }); }
    }

    function pos(e: MouseEvent | TouchEvent) {
      const rect = canvas.getBoundingClientRect();
      const pt = 'touches' in e ? e.touches[0] : e;
      return { x: pt.clientX - rect.left, y: pt.clientY - rect.top, t: Date.now() };
    }
    function startSwipe(e: MouseEvent | TouchEvent) {
      if (state !== 'playing') return;
      if ('touches' in e) e.preventDefault();
      mouseDown = true; blade = [pos(e)];
    }
    function moveSwipe(e: MouseEvent | TouchEvent) {
      if (!mouseDown || state !== 'playing') return;
      if ('touches' in e) e.preventDefault();
      blade.push(pos(e));
      if (blade.length > 15) blade.shift();
      if (blade.length > 2) {
        const p1 = blade[blade.length - 2], p2 = blade[blade.length - 1];
        for (const f of fruits) {
          if (f.state !== 'alive') continue;
          if (p2.x > f.x - f.boxW / 2 && p2.x < f.x + f.boxW / 2 && p2.y > f.y - f.boxH / 2 && p2.y < f.y + f.boxH / 2) slice(f, p2.x - p1.x);
        }
      }
    }
    function endSwipe() { mouseDown = false; setTimeout(() => { if (!mouseDown) blade = []; }, 100); }

    function updateFruit(f: Fruit) {
      if (f.state === 'alive') {
        f.vy += GRAVITY; f.x += f.vx; f.y += f.vy; f.rotation += f.rotSpeed;
        if (f.y > height - 50 && f.vy > 0) { if (f.isCorrect && state === 'playing') registerMiss(); return false; }
      } else {
        for (const pt of f.parts) { pt.vy += GRAVITY * 1.5; pt.x += pt.vx; pt.y += pt.vy; pt.rotation += pt.rotSpeed; }
        f.opacity -= 0.04;
        if (f.opacity <= 0) return false;
      }
      return true;
    }
    function drawFruit(f: Fruit) {
      ctx.save(); ctx.globalAlpha = f.opacity;
      if (f.state === 'alive') {
        ctx.translate(f.x, f.y); ctx.rotate(f.rotation);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = cssVar(f.color.line); ctx.fillStyle = cssVar(f.color.fill); ctx.lineWidth = 3;
        roundRect(ctx, -f.boxW / 2, -f.boxH / 2, f.boxW, f.boxH, f.boxH / 2); ctx.fill(); ctx.stroke();
        ctx.font = `900 ${f.fontSize}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = cssVar('--text'); ctx.fillText(f.text, 0, 0);
      } else {
        for (const pt of f.parts) {
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rotation); ctx.globalAlpha = f.opacity;
          ctx.shadowBlur = 0; ctx.fillStyle = cssVar(f.color.fill); ctx.strokeStyle = cssVar(f.color.line); ctx.lineWidth = 3;
          if (pt.isLeft) roundRect(ctx, -f.boxW / 2, -f.boxH / 2, f.boxW / 2 + 5, f.boxH, 15);
          else roundRect(ctx, 0, -f.boxH / 2, f.boxW / 2, f.boxH, 15);
          ctx.fill(); ctx.stroke(); ctx.restore();
        }
      }
      ctx.restore();
    }
    function draw() {
      ctx.clearRect(0, 0, width, height);
      if (blade.length > 2) {
        ctx.save(); ctx.shadowBlur = 0; ctx.strokeStyle = cssVar(COLORS.blade.line);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(blade[0].x, blade[0].y);
        const now = Date.now();
        for (let i = 1; i < blade.length; i++) { ctx.lineWidth = Math.max(0, 8 * (1 - (now - blade[i].t) / 150)); ctx.lineTo(blade[i].x, blade[i].y); }
        ctx.stroke(); ctx.restore();
      }
      particles = particles.filter((pt) => { pt.x += pt.vx; pt.vy += GRAVITY; pt.y += pt.vy; pt.life -= pt.decay; return pt.life > 0; });
      for (const pt of particles) {
        ctx.save(); ctx.globalAlpha = pt.life; ctx.fillStyle = pt.color; ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      fruits = fruits.filter(updateFruit);
      fruits.forEach(drawFruit);
      raf = requestAnimationFrame(draw);
    }

    startRef.current = () => {
      h = { ...EMPTY_HUD }; setHud(h);
      used = new Set(); fruits = []; particles = []; blade = [];
      hits = 0; maxCombo = 0; startedAt = Date.now();
      state = 'playing';
      setPhase('playing');
      nextRound();
      clearInterval(waveTimer);
      waveTimer = window.setInterval(spawnWave, 3500);
    };

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousedown', startSwipe);
    canvas.addEventListener('mousemove', moveSwipe);
    window.addEventListener('mouseup', endSwipe);
    canvas.addEventListener('touchstart', startSwipe, { passive: false });
    canvas.addEventListener('touchmove', moveSwipe, { passive: false });
    window.addEventListener('touchend', endSwipe);
    raf = requestAnimationFrame(draw);
    return () => {
      state = 'over';
      cancelAnimationFrame(raf);
      clearInterval(waveTimer);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('mousedown', startSwipe);
      canvas.removeEventListener('mousemove', moveSwipe);
      window.removeEventListener('mouseup', endSwipe);
      canvas.removeEventListener('touchstart', startSwipe);
      canvas.removeEventListener('touchmove', moveSwipe);
      window.removeEventListener('touchend', endSwipe);
    };
  }, [run]);

  const enoughWords = (words.data?.length ?? 0) >= 3;
  const ready = !!p && words.isSuccess && enoughWords && allowed;

  return (
    <GamePage id="ninja" className={flash ? 'gk-arena gk-hurt' : 'gk-arena'} right={<Lives n={hud.lives} />}>
      <div className="nj-grid" />
      <canvas ref={canvasRef} className="gk-canvas" />

      {phase === 'playing' && (
        <div className="nj-hud">
          <div className="nj-score"><small>{tx(TX.cut)}</small><b>{hud.score / 10}{hud.score / 10 < NINJA_GOAL && <em>/{NINJA_GOAL}</em>}</b></div>
          <div className="nj-quest" key={hud.questKey}>
            <small>{tx(TX.quest)}</small>
            <b>{hud.quest}</b>
            <div className={hud.showCombo ? 'nj-combo show' : 'nj-combo'}>x{hud.combo} COMBO!</div>
            <div className={hud.showMiss ? 'nj-miss show' : 'nj-miss'}>{tx(TX.miss)}</div>
          </div>
        </div>
      )}

      {phase === 'start' && (
        <div className="gk-cover">
          <GameLoader id="ninja" ready={ready} onStart={() => startRef.current()}
            error={p && words.isSuccess && (!allowed || !enoughWords)
              ? <div className="gk-tip">{!allowed ? t('mode_from_ch', 'Откроется в главе {n}', { n: mode.ch }) : tx(KIT_TEXT.noWords)}</div>
              : undefined} />
        </div>
      )}

      <GameOver show={phase === 'dead'} onRetry={() => { haptic.tap(); startRef.current(); }} />
      <GameResult show={phase === 'over'} emoji={<Ico name="trophy" />} title={tx(TX.won)}
        actions={<>
          <button className="gk-btn" data-vibe disabled={!saved} onClick={() => { haptic.tap(); startRef.current(); }}>
            {saved ? tx(TX.again) : tx(TX.saving)}
          </button>
          <button className="gk-btn ghost" onClick={() => navigate('/play')}>{tx(TX.back)}</button>
        </>}>
        <div className="gk-stats">
          <div className="gk-stat"><small>{tx(TX.score)}</small><b>{hud.score}</b></div>
          <div className="gk-stat"><small>TIME</small><b>+{Math.ceil((saved?.exp ?? hud.exp) * 0.4)} <Ico name="time" /></b></div>
          <div className="gk-stat"><small>EXP</small><b>+{saved?.exp ?? hud.exp} <Ico name="exp" /></b></div>
        </div>
      </GameResult>
    </GamePage>
  );
}
