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

/*
 * Voice choice. iPhones list old robotic voices (Eddy, Flo, Grandpa…, the novelty ones like Zarvox) next to the
 * natural ones, and the first English voice in the list was often a robotic one. Now every voice gets a score and the
 * most natural one wins. The player can also pick a voice in Settings (localStorage wt_voice = voiceURI).
 */
const VOICE_KEY = 'wt_voice';
const ROBOTIC = /(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|organ|ralph|superstar|trinoids|whisper|wobble|zarvox|kathy|espeak|pico)/i;
const NATURAL = /(premium|enhanced|neural|natural|online|siri)/i;
const GOOD = /(daniel|kate|serena|arthur|martha|stephanie|oliver|samantha|alex|ava|evan|nathan|zoe|allison|susan|tom|karen|moira|tessa|libby|sonia|ryan|aria|jenny|guy)/i;

function voiceScore(v: SpeechSynthesisVoice, locale: string): number {
  const lang = v.lang.replace('_', '-');
  if (lang.slice(0, 2) !== locale.slice(0, 2)) return -1000;
  let s = 0;
  if (ROBOTIC.test(v.name)) s -= 100;
  if (NATURAL.test(v.name)) s += 30;
  if (GOOD.test(v.name)) s += 20;
  if (/google/i.test(v.name)) s += 15;
  if (lang === locale) s += 10; else if (lang === 'en-US') s += 6;
  if (v.default) s += 2;
  return s;
}

/** English (or other) voices of this device, best first. */
export function voicesFor(locale: string): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices()
    .filter((v) => voiceScore(v, locale) > -1000)
    .sort((a, b) => voiceScore(b, locale) - voiceScore(a, locale));
}

export function chosenVoice(): string | null { try { return localStorage.getItem(VOICE_KEY); } catch { return null; } }
export function chooseVoice(uri: string | null) {
  try { if (uri) localStorage.setItem(VOICE_KEY, uri); else localStorage.removeItem(VOICE_KEY); } catch { /* ignore */ }
}
export { loadVoices };

function pickVoice(locale: string): SpeechSynthesisVoice | null {
  const list = voicesFor(locale);
  const mine = chosenVoice();
  return (mine && list.find((v) => v.voiceURI === mine)) || list[0] || null;
}

/** Words in CAPITALS («HARD SHELL», «GOLD WATCH») were read letter by letter: read them as words. Codes with digits stay. */
const speakable = (text: string) => text.replace(/[A-Z][A-Z']{2,}/g, (w) => w.toLowerCase());

/**
 * Speaks at once, straight from the tap: iOS drops a phrase started later. The voice is picked if the list is already
 * loaded, otherwise the system uses `lang`. cancel() runs only when something is playing (in Safari it can swallow
 * the next phrase). Speech runs near normal speed: slowed down, the voices sounded choppy.
 */
export function speak(text: string, locale: string, rate = 1) {
  if (!('speechSynthesis' in window) || !text) return;
  muteHint();
  void loadVoices(); // warms the list for the next phrase
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(speakable(text));
  u.lang = locale;
  u.rate = Math.max(0.92, Math.min(1.05, rate));
  const lang = locale.slice(0, 2);
  // Norwegian voices are reported as nb-NO, no-NO or nn-NO depending on the platform.
  const voice = lang === 'nb'
    ? speechSynthesis.getVoices().find((v) => ['nb', 'no', 'nn'].includes(v.lang.slice(0, 2))) ?? null
    : pickVoice(locale);
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
