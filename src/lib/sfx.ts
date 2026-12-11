// Vibration for the whole app; sounds only in the story episodes and the big pop-ups (Orest, 2026-12-09: buttons and pages
// stay silent with a light vibration, «пиликанье бесит»). Sounds are synthesized (no files) and quiet.
// Both are on by default; Settings can switch each off (localStorage wt_sfx / wt_vibro = '0').

const SFX_KEY = 'wt_sfx';
const VIBRO_KEY = 'wt_vibro';

const read = (k: string) => { try { return localStorage.getItem(k) !== '0'; } catch { return true; } };
let soundOn = read(SFX_KEY);
let vibroOn = read(VIBRO_KEY);

export const feedbackPrefs = {
  get sound() { return soundOn; },
  get vibro() { return vibroOn; },
  setSound(on: boolean) { soundOn = on; try { localStorage.setItem(SFX_KEY, on ? '1' : '0'); } catch { /* ignore */ } if (on) play('right'); },
  setVibro(on: boolean) { vibroOn = on; try { localStorage.setItem(VIBRO_KEY, on ? '1' : '0'); } catch { /* ignore */ } if (on) buzz('press'); },
};

type Kind = 'tap' | 'press' | 'success' | 'error' | 'fire' | 'gift' | 'right' | 'wrong' | 'win' | 'tick' | 'tock' | 'ring';
/** Kinds that make a sound; everything else only vibrates. */
const LOUD: Kind[] = ['fire', 'gift', 'right', 'wrong', 'win', 'tick', 'tock', 'ring'];

let ctx: AudioContext | null = null;
/** The shared Web Audio context (resumed on taps); also used by recorded voice-over in tts.ts. */
export function audioContext(): AudioContext | null { return audio(); }
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Overall loudness of the interface sounds (Orest, 2026-12-09: «прикольные, но чуть тише»). */
const LOUDNESS = 0.5;

/** One soft tone: frequency glide, short attack, exponential fade. */
function tone(a: AudioContext, at: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  o.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * LOUDNESS), at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A short filtered noise burst (the "whoosh" of the fire). */
function whoosh(a: AudioContext, at: number, dur: number, vol: number) {
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(300, at);
  f.frequency.exponentialRampToValueAtTime(2200, at + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(vol * LOUDNESS, at);
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

/** A dry click: a very short noise burst through a filter (high = bright «tick», low = dull «tock»). */
function click(a: AudioContext, at: number, freq: number, vol: number, q = 4) {
  const len = Math.floor(a.sampleRate * 0.03);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = vol * LOUDNESS;
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

export function play(kind: Kind) {
  if (!soundOn || !LOUD.includes(kind)) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  switch (kind) {
    case 'tap': tone(a, t, 900, 620, 0.06, 0.05, 'triangle'); break;
    case 'success': tone(a, t, 660, 660, 0.12, 0.06); tone(a, t + 0.09, 990, 990, 0.18, 0.06); break;
    case 'error': tone(a, t, 220, 150, 0.18, 0.07, 'triangle'); break;
    case 'fire':
      whoosh(a, t, 0.7, 0.18);
      [523, 659, 784, 1047].forEach((f, i) => tone(a, t + 0.35 + i * 0.09, f, f, 0.35, 0.06));
      break;
    // Right answer in an episode: two bright clicks going up. Wrong: one dull low knock.
    case 'right': click(a, t, 2600, 0.9); click(a, t + 0.06, 3600, 0.7); break;
    case 'wrong': click(a, t, 380, 1.4, 2); tone(a, t, 140, 90, 0.09, 0.05, 'triangle'); break;
    // Customer timer at Ash's: a car turn-signal relay, «тик… так…».
    case 'tick': click(a, t, 1900, 0.55, 6); click(a, t + 0.012, 900, 0.35, 3); break;
    case 'tock': click(a, t, 1300, 0.5, 6); click(a, t + 0.012, 650, 0.35, 3); break;
    case 'win': [659, 784, 1047].forEach((f, i) => tone(a, t + i * 0.08, f, f, 0.22, 0.05)); break;
    case 'gift': [784, 988, 1175, 1568].forEach((f, i) => tone(a, t + i * 0.07, f, f, 0.25, 0.055)); break;
    // Incoming call from Baba Zina: an old phone bell, «дзз-дзз» (two short trills).
    case 'ring':
      for (const start of [0, 0.55]) for (let i = 0; i < 9; i++) tone(a, t + start + i * 0.045, i % 2 ? 1420 : 1180, i % 2 ? 1420 : 1180, 0.05, 0.035, 'triangle');
      break;
  }
}

function buzz(kind: Kind) {
  if (!vibroOn) return;
  const h = window.Telegram?.WebApp?.HapticFeedback;
  if (h) {
    if (kind === 'tap') return;
    if (kind === 'press') h.impactOccurred('light');
    else if (kind === 'error' || kind === 'wrong') h.notificationOccurred('error');
    else if (kind === 'right') h.impactOccurred('light');
    else if (kind === 'fire') { h.impactOccurred('heavy'); setTimeout(() => h.notificationOccurred('success'), 350); }
    else if (kind === 'ring') { h.impactOccurred('heavy'); setTimeout(() => h.impactOccurred('heavy'), 550); }
    else h.notificationOccurred('success');
    return;
  }
  if (kind === 'tap') return;
  navigator.vibrate?.(kind === 'press' || kind === 'right' ? 10 : kind === 'error' || kind === 'wrong' ? 80 : kind === 'fire' ? [60, 60, 120] : kind === 'ring' ? [380, 170, 380] : [20, 40, 20]);
}

let lastTap = 0;
/** Sound + vibration together. A tap right after another (the global listener and a page's own call) counts once. */
export function feedback(kind: Kind) {
  if (kind === 'tap') return; // plain taps (cards, tabs, links) stay silent and still
  if (kind === 'press') {
    const now = Date.now();
    if (now - lastTap < 120) return;
    lastTap = now;
  }
  play(kind);
  buzz(kind);
}

/**
 * Action buttons (Купить, Забрать, Начать, Отлично…) give a light vibration when pressed. Cards, tiles, tabs, links and
 * scrolling do not vibrate (Orest, 2026-12-09: «вибрация только когда нажимаю на кнопку, типа купить»). Results
 * (bought, claimed, right/wrong answer) vibrate on their own through haptic.success/error/right/wrong.
 * It listens to `click`, which the browser sends only when the finger lifts without moving.
 * A new kind of action button: add its class here (or put data-vibe on it).
 */
const ACTION_BUTTONS = [
  '.wt-btn', '.wt-btn-gold', '.sx-sheet-btn', '.r-btn', '.pc-btn', '.s-btn', '.qx-claim', '.buy-vip-btn', '.tx-starter',
  '.tx-pack', '.save-btn', '.start-btn', '.play-btn', '.end-btn', '.p-btn', '[data-vibe]',
].join(', ');
export function initTapFeedback() {
  if (typeof document === 'undefined') return;
  document.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest?.(ACTION_BUTTONS);
    if (el && !(el as HTMLButtonElement).disabled) feedback('press');
  }, { capture: true, passive: true });
}

/** The customer timer at Ash's stall: one relay click, high or low. Sound only, no vibration. */
export function relayClick(high: boolean) { play(high ? 'tick' : 'tock'); }
