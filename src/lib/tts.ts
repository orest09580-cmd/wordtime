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
 * iPhone, inside Telegram: speech synthesis shares the app's audio session, which Telegram keeps in "call" mode
 * (play and record). Sound then goes to the quiet earpiece instead of the loudspeaker. Two things move it back:
 * - the Audio Session API (iOS 16.4+): ask for plain "playback";
 * - a moment of silent media playback started by a tap: WebKit switches the session to media playback,
 *   which always uses the loudspeaker (and ignores the silent switch, like any video).
 */
const SILENCE = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='; // 0.1 s of silence
let silent: HTMLAudioElement | null = null;

function toLoudspeaker() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') session.type = 'playback';
  } catch { /* not supported: the silent clip below still helps */ }
  try {
    silent ??= Object.assign(new Audio(SILENCE), { loop: false, preload: 'auto' });
    silent.setAttribute('playsinline', '');
    void silent.play().catch(() => { /* not from a tap yet: the next speak() tries again */ });
  } catch { /* no media element support */ }
}

// The first tap anywhere sets the session before any word is spoken.
if (typeof window !== 'undefined') {
  const first = () => { toLoudspeaker(); window.removeEventListener('pointerdown', first, true); };
  window.addEventListener('pointerdown', first, true);
}

export async function speak(text: string, locale: string, rate = 0.9) {
  if (!('speechSynthesis' in window) || !text) return;
  toLoudspeaker();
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
