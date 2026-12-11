// Dev server only (`/?mock#/game/find`): fake player, words and server answers, so the mini-games can be opened and
// checked in a browser without Telegram. In a real build import.meta.env.DEV is false and none of this runs.
import type { Player, WordItem } from './game';

export const MOCK = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mock');

const PAIRS = (): [string, string, string][] => [
  ['apple', 'яблоко', '🍎'], ['bread', 'хлеб', '🍞'], ['water', 'вода', '💧'], ['cat', 'кот', '🐱'], ['dog', 'собака', '🐶'],
  ['house', 'дом', '🏠'], ['sun', 'солнце', '☀️'], ['book', 'книга', '📖'], ['car', 'машина', '🚗'], ['tea', 'чай', '🍵'],
  ['milk', 'молоко', '🥛'], ['fish', 'рыба', '🐟'], ['tree', 'дерево', '🌳'], ['bird', 'птица', '🐦'], ['phone', 'телефон', '📱'],
  ['money', 'деньги', '💷'], ['friend', 'друг', '🧑'], ['street', 'улица', '🛣️'], ['ticket', 'билет', '🎫'], ['train', 'поезд', '🚆'],
];
export const MOCK_WORDS = (): WordItem[] => PAIRS().map(([target, native, emoji], i) => ({
  item_id: `m${i}`, lesson: Math.floor(i / 5) + 1, kind: 'word', emoji, target, native, alt: [], note: null,
} as WordItem));

export const MOCK_PLAYER = {
  id: 'mock', tg_id: 603628462, username: 'Tester', native_lang: 'ru', target_lang: 'en', coins: 1234, story_eps: 70,
} as unknown as Player;

export async function mockRpc(fn: string): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 300));
  if (fn === 'review_words') return MOCK_WORDS().slice(0, 6).map((w, i) => ({ ...w, misses: 1 + (i % 3) }));
  if (fn === 'lesson_words') return MOCK_WORDS();
  if (fn.startsWith('finish_') || fn === 'review_answer') return { exp: 5, passed: true, left: 0, story_keys: 0, story_drinks: 1 };
  return [];
}
