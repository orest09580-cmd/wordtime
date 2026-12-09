/*
 * Recorded voice-over: every English phrase of the story is pre-recorded (Kokoro, see tools/voice) into
 * public/voice/<key>.mp3. The key is a short hash of the phrase as it is spoken, shared by the recorder and the game.
 */

/** Words in CAPITALS («HARD SHELL», «GOLD WATCH») were read letter by letter: read them as words. Codes with digits stay. */
export const speakable = (text: string) => text.replace(/[A-Z][A-Z']{2,}/g, (w) => w.toLowerCase());

/** The phrase as it is recorded: spoken form, single spaces, no line breaks. */
export const voiceText = (text: string) => speakable(text).replace(/\s*\n\s*/g, '. ').replace(/\s+/g, ' ').trim();

/**
 * FNV-1a 32-bit hash of the case-insensitive phrase, 8 hex characters. The main voice 'f' keeps the plain key,
 * every other voice (a character, see src/story/voices.ts) hashes `<voice>|<phrase>`.
 */
export function voiceKey(text: string, voice = 'f'): string {
  const s = (voice === 'f' ? '' : `${voice}|`) + voiceText(text).toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
