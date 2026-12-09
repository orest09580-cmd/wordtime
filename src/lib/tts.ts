// Pronunciation through the browser's speech synthesis, per language locale.
import { toast } from './toast';
import { RECORDED } from './voiceManifest';
import { speakable, voiceKey } from './voiceKey';
import { audioContext } from './sfx';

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

/*
 * Novelty and robotic voices are never offered. On an iPhone with a Russian interface their names are translated
 * («Колокольчики», «Пузырьки», «Орган», «Шутник»…), so names alone are not enough: Apple's novelty voices have ids
 * `com.apple.speech.synthesis.voice.*` and the robotic Eddy/Flo/Grandpa family `com.apple.eloquence.*`.
 */
const JUNK_ID = /(speech\.synthesis\.voice\.|eloquence)/i;
const JUNK_RU = /(колокол|пузыр|виолончел|орган|шутник|джуниор|кэти|прыг|вобл|новост|шёпот|шепот|супер|трин|зарвокс|ральф|фред|альберт|бах|дедуш|бабуш)/i;
const isJunk = (v: SpeechSynthesisVoice) => ROBOTIC.test(v.name) || JUNK_RU.test(v.name) || JUNK_ID.test(v.voiceURI);

/** English (or other) voices of this device, best first: only normal human voices, one per name, at most 8. */
export function voicesFor(locale: string): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  const seen = new Set<string>();
  return speechSynthesis.getVoices()
    .filter((v) => voiceScore(v, locale) > -1000 && !isJunk(v))
    .sort((a, b) => voiceScore(b, locale) - voiceScore(a, locale))
    .filter((v) => { const k = v.name.replace(/\s*\(.*\)$/, ''); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 8);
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

/*
 * Recorded voice-over (Kokoro, tools/voice). English phrases that have a file in public/voice/ are played from it:
 * the same lively voice on every phone, and a sound file also plays with the iPhone silent switch on.
 * One shared <audio> element is unlocked by the first tap (iOS lets a page play later only through an element
 * that has already played from a tap), so phrases that appear on their own in the chat still play.
 */
const recorded = new Set(RECORDED.split(' '));
let player: HTMLAudioElement | null = null;

function silentWav(): string {
  const b = new DataView(new ArrayBuffer(44 + 800));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); b.setUint32(4, 36 + 800, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true);
  b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true);
  b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, 800, true);
  let s = ''; new Uint8Array(b.buffer).forEach((c) => { s += String.fromCharCode(c); });
  return `data:audio/wav;base64,${btoa(s)}`;
}

function getPlayer(): HTMLAudioElement {
  if (!player) { player = new Audio(); player.preload = 'auto'; }
  return player;
}

if (typeof document !== 'undefined') {
  const unlock = () => {
    const a = getPlayer();
    if (!a.src) { a.src = silentWav(); void a.play().catch(() => { /* not allowed yet: next tap */ }); }
    document.removeEventListener('pointerdown', unlock, true);
  };
  document.addEventListener('pointerdown', unlock, true);
}

/** A phrase that could not start through the <audio> element (not unlocked yet) plays through Web Audio instead. */
let ctxSource: AudioBufferSourceNode | null = null;
function stopCtx() { try { ctxSource?.stop(); } catch { /* already stopped */ } ctxSource = null; }
async function playViaContext(url: string) {
  const c = audioContext();
  if (!c) return;
  try {
    const buf = await c.decodeAudioData(await (await fetch(url)).arrayBuffer());
    stopCtx();
    const src = c.createBufferSource();
    src.buffer = buf; src.connect(c.destination); src.start();
    ctxSource = src;
  } catch { /* no sound this time; never fall back to the robotic phone voice for a recorded phrase */ }
}

/**
 * Plays the recording of this phrase in this character's voice (falls back to the main voice's recording).
 * A phrase cut off by the next one (AbortError) is simply dropped: before, it went to the phone's voice, so the
 * chat sounded «recorded girl, robot, recorded girl».
 */
function playRecorded(text: string, locale: string, voice: string): boolean {
  if (!locale.startsWith('en')) return false;
  let key = voiceKey(text, voice);
  if (!recorded.has(key)) key = voiceKey(text);
  if (!recorded.has(key)) return false;
  if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
  stopCtx();
  const url = `${import.meta.env.BASE_URL}voice/${key}.mp3`;
  const a = getPlayer();
  a.pause();
  a.src = url;
  void a.play().catch((e: unknown) => {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    void playViaContext(url);
  });
  return true;
}

/** Speaks an English phrase: the recording if there is one (in `voice`, see src/story/voices.ts), otherwise the phone's own voice. */
export function speak(text: string, locale: string, rate = 1, voice = 'f') {
  if (!text) return;
  if (playRecorded(text, locale, voice)) return;
  speakLive(text, locale, rate);
}

/**
 * The phone's own voice. Speaks at once, straight from the tap: iOS drops a phrase started later. The voice is picked
 * if the list is already loaded, otherwise the system uses `lang`. cancel() runs only when something is playing
 * (in Safari it can swallow the next phrase). Speech runs near normal speed: slowed down, the voices sounded choppy.
 */
export function speakLive(text: string, locale: string, rate = 1) {
  if (!('speechSynthesis' in window) || !text) return;
  player?.pause();
  stopCtx();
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
