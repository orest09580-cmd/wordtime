// Pronunciation through the browser's speech synthesis, per language locale.
let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!('speechSynthesis' in window)) return Promise.resolve([]);
  voicesReady ??= new Promise((resolve) => {
    const v = speechSynthesis.getVoices();
    if (v.length) return resolve(v);
    speechSynthesis.onvoiceschanged = () => resolve(speechSynthesis.getVoices());
    setTimeout(() => resolve(speechSynthesis.getVoices()), 1500);
  });
  return voicesReady;
}

/*
 * iPhone, inside Telegram, speech can come out of the quiet earpiece. The first fix (play silence before every word
 * and switch the audio session to "playback") made speech silent altogether on some iPhones, so the plain way is
 * the default again. The other ways are kept as options in Settings → «Проверка звука», to find what works on a real
 * iPhone: the choice is kept in localStorage `wt_tts_mode`.
 */
export type TtsMode = 'plain' | 'session' | 'clip' | 'both';
export const TTS_MODES: TtsMode[] = ['plain', 'session', 'clip', 'both'];
const MODE_KEY = 'wt_tts_mode';
export function getTtsMode(): TtsMode {
  try { const m = localStorage.getItem(MODE_KEY) as TtsMode | null; return m && TTS_MODES.includes(m) ? m : 'plain'; } catch { return 'plain'; }
}
export function setTtsMode(m: TtsMode) { try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ } }

const SILENCE = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='; // 0.1 s of silence
let clipDone = false;

/**
 * Plays the silent clip once, on the first tap anywhere, well before any word: it never overlaps speech
 * and never delays speak(), which iOS only allows straight from a tap.
 */
function playClipOnce() {
  if (clipDone) return;
  clipDone = true;
  try {
    const a = new Audio(SILENCE);
    a.setAttribute('playsinline', '');
    void a.play().catch(() => { clipDone = false; });
  } catch { /* no media element support */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => {
    const m = getTtsMode();
    if (m === 'clip' || m === 'both') playClipOnce();
  }, true);
}

function setPlaybackSession() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') session.type = 'playback';
  } catch { /* not supported */ }
}

export async function speak(text: string, locale: string, rate = 0.9) {
  if (!('speechSynthesis' in window) || !text) return;
  const mode = getTtsMode();
  if (mode === 'session' || mode === 'both') setPlaybackSession();
  const voices = await loadVoices();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  u.rate = rate;
  const lang = locale.slice(0, 2);
  // Norwegian voices are reported as nb-NO, no-NO or nn-NO depending on the platform.
  const alt = lang === 'nb' ? ['nb', 'no', 'nn'] : [lang];
  u.voice =
    voices.find((v) => v.lang.replace('_', '-') === locale) ??
    voices.find((v) => alt.includes(v.lang.slice(0, 2))) ??
    null;
  speechSynthesis.speak(u);
}
