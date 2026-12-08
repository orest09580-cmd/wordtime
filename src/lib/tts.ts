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

export async function speak(text: string, locale: string, rate = 0.9) {
  if (!('speechSynthesis' in window) || !text) return;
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
