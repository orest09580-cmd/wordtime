import type { Who } from './types';

/*
 * Every character has an own recorded voice (Orest, 2026-12-09: Rusty is read by a man, the tourist by a girl, and so on).
 * The voice recipes (which Kokoro voices are mixed, accent) live in tools/voice/voices.json.
 * 'f' is the main voice «B» (Isabella + Heart): narrator, signs, words to learn, announcements, the AI.
 */
const VOICE_OF: Partial<Record<Who, string>> = {
  zina: 'zina', me: 'me', ash: 'ash', ashHurt: 'ash', rusty: 'rusty', albert: 'albert', stewardess: 'stewardess', captain: 'captain',
  clerk: 'clerk', gary: 'gary', jogger: 'jogger', police: 'police', inspector: 'inspector', angela: 'angela',
  penny: 'penny', doris: 'doris', consul: 'consul', master: 'master', tourist: 'tourist', customer: 'customer',
  journalist: 'journalist', student: 'student', fisher: 'fisher', auctioneer: 'auctioneer', manager: 'manager',
  birch: 'birch', doctor: 'doctor', radio: 'customer', seller: 'customer',
};

export const voiceOf = (who?: Who): string => (who && VOICE_OF[who]) || 'f';

/** Kiosk customers (emoji faces in the job game): men get the male customer voice, women the female one. */
const MALE_FACES = new Set(['🧔🏻', '👨🏾', '👮🏻‍♂️', '🧑🏽‍🎤', '👷🏻']);
export const voiceOfFace = (face: string): string => (MALE_FACES.has(face) ? 'customer' : 'customer_f');
