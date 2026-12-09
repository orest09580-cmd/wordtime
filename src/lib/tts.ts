// Pronunciation through the browser's speech synthesis, per language locale.
import { toast } from './toast';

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
 * On an iPhone the speech voice obeys the silent switch: in silent mode nothing is heard (other sounds still play).
 * A page cannot change that, so iPhone players get a short hint on the first spoken word of a launch,
 * at most three launches.
 */
const HINT_KEY = 'wt_mute_hint';
let hinted = false;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function muteHint() {
  if (hinted || !isApple()) return;
  hinted = true;
  try {
    const n = Number(localStorage.getItem(HINT_KEY) ?? 0);
    if (n >= 3) return;
    localStorage.setItem(HINT_KEY, String(n + 1));
  } catch { /* private mode: show it anyway */ }
  const uk = document.documentElement.lang === 'uk';
  toast(uk ? '🔕 Не чути? Вимкни беззвучний режим' : '🔕 Не слышно? Выключи беззвучный режим');
}

/**
 * Speaks at once, straight from the tap: iOS drops a phrase started later. The voice is picked if the list is already
 * loaded, otherwise the system uses `lang`. cancel() runs only when something is playing (in Safari it can swallow
 * the next phrase).
 */
export function speak(text: string, locale: string, rate = 0.9) {
  if (!('speechSynthesis' in window) || !text) return;
  muteHint();
  void loadVoices(); // warms the list for the next phrase
  const voices = speechSynthesis.getVoices();
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  u.rate = rate;
  const lang = locale.slice(0, 2);
  // Norwegian voices are reported as nb-NO, no-NO or nn-NO depending on the platform.
  const alt = lang === 'nb' ? ['nb', 'no', 'nn'] : [lang];
  const voice =
    voices.find((v) => v.lang.replace('_', '-') === locale) ??
    voices.find((v) => alt.includes(v.lang.slice(0, 2))) ??
    null;
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
