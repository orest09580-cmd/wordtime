import { useEffect, useRef } from 'react';
import { useNewYear } from '../lib/season';

const COLORS = ['#FF4D6D', '#FFC93C', '#4ADE80', '#43A3FF', '#C084FC'];

/** The New Year garland on top of every screen (instead of the colour stripe). Bulbs blink one after another. */
export function Garland() {
  const n = 12;
  const w = 420;
  const step = w / n;
  return (
    <div className="wt-garland" aria-hidden>
      <svg viewBox={`0 0 ${w} 34`} preserveAspectRatio="xMidYMin slice">
        <path d={`M0 4 Q ${w / 4} 16 ${w / 2} 4 Q ${(3 * w) / 4} 16 ${w} 4`} stroke="#3B3560" strokeWidth="2" fill="none" />
        {Array.from({ length: n }, (_, i) => {
          const x = step / 2 + i * step;
          // the wire's height at this point: two equal dips, the same curve as the path above
          const u = ((x / w) * 2) % 1;
          const y = 4 + 24 * u * (1 - u);
          const c = COLORS[i % COLORS.length];
          return (
            <g key={i}>
              <rect x={x - 2.5} y={y} width="5" height="5" rx="1" fill="#55507A" />
              <ellipse className="bulb" cx={x} cy={y + 12} rx="5.5" ry="8" fill={c} color={c} style={{ animationDelay: `${(i % 6) * 0.4}s` }} />
              <ellipse cx={x - 1.8} cy={y + 9} rx="1.4" ry="2.6" fill="rgba(255,255,255,.55)" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface Flake { x: number; y: number; r: number; vy: number; sway: number; phase: number; star: boolean; a: number }

/**
 * Falling snow over the whole app (New Year look). Soft round flakes plus a few bigger six-armed snowflakes,
 * near ones larger and faster. Stops when the app is hidden; few and still flakes if the phone asks for less motion.
 */
export function Snow() {
  const on = useNewYear();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!on || !cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, raf = 0, last = performance.now();
    let flakes: Flake[] = [];
    // One soft dot drawn once and stamped for every round flake (cheaper than a gradient per flake per frame).
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dctx = dot.getContext('2d')!;
    const grad = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,.65)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, 32, 32);
    const make = (top: boolean): Flake => {
      const depth = Math.random();
      const star = depth > 0.86;
      return {
        x: Math.random() * w, y: top ? -10 - Math.random() * 40 : Math.random() * h,
        r: star ? 3.5 + depth * 3.5 : 0.9 + depth * 2.4, vy: 14 + depth * 38, sway: 6 + depth * 18,
        phase: Math.random() * Math.PI * 2, star, a: 0.35 + depth * 0.55,
      };
    };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(90, (w * h) / 9000) * (still ? 0.4 : 1));
      flakes = Array.from({ length: count }, () => make(false));
    };
    const drawStar = (f: Flake, x: number) => {
      ctx.save();
      ctx.translate(x, f.y);
      ctx.rotate(f.phase + f.y / 160);
      ctx.strokeStyle = `rgba(255,255,255,${f.a})`;
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -f.r * 1.6);
        ctx.moveTo(0, -f.r * 0.9); ctx.lineTo(f.r * 0.45, -f.r * 1.25);
        ctx.moveTo(0, -f.r * 0.9); ctx.lineTo(-f.r * 0.45, -f.r * 1.25);
        ctx.stroke();
      }
      ctx.restore();
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.phase += dt * 0.9;
        const x = f.x + Math.sin(f.phase) * f.sway;
        if (f.y > h + 12) { flakes[i] = make(true); continue; }
        if (f.star) { drawStar(f, x); continue; }
        ctx.globalAlpha = f.a;
        ctx.drawImage(dot, x - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4);
        ctx.globalAlpha = 1;
      }
      if (!still) raf = requestAnimationFrame(frame);
    };
    const vis = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === 'visible') { last = performance.now(); raf = requestAnimationFrame(frame); }
    };
    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis); };
  }, [on]);

  return on ? <canvas ref={ref} className="wt-snow" aria-hidden /> : null;
}
