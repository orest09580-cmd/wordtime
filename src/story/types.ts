/** A line in both interface languages. `{name}` is replaced with the grandson's name. */
export interface L { ru: string; uk: string }

export type Who =
  | 'zina' | 'me' | 'ash' | 'rusty' | 'albert' | 'stewardess' | 'captain' | 'clerk' | 'gary' | 'narrator' | 'speaker' | 'ai'
  | 'jogger' | 'police' | 'inspector' | 'angela' | 'penny' | 'doris' | 'consul';

/** Changes to the hero's scales. Numbers are added; `flag` is remembered for later branches. */
export interface Effects { money?: number; health?: number; food?: number; energy?: number; sus?: number; bank?: number; flag?: string }

export interface Word { en: string; tr: L }

export type Step =
  /** A new place: the header changes. `bg` is a CSS gradient key from story.css. */
  | { k: 'scene'; place: L; bg: 'airport' | 'plane' | 'street' | 'bench' | 'stall' | 'night' | 'police' | 'lighthouse' | 'roof' | 'class' | 'office' }
  | { k: 'say'; who: Who; text: L; mood?: 'happy' | 'angry' | 'shock' }
  /** Someone speaks English: shown with a translation and a play button. */
  | { k: 'en'; who: Who; en: string; tr: L }
  /** Something written in English: a board, a ticket, an email. */
  | { k: 'sign'; title: L; en: string; tr: L }
  | { k: 'learn'; title: L; words: Word[] }
  | { k: 'pick'; q: L; options: L[]; answer: number; hint: L }
  | { k: 'build'; q: L; answer: string[]; extra: string[]; hint: L }
  | { k: 'name' }
  | { k: 'choice'; q: L; options: { label: L; en?: boolean; fx?: Effects; then: Step[] }[] }
  | { k: 'fx'; fx: Effects; text: L }
  | { k: 'if'; flag: string; then: Step[]; else?: Step[] };

export interface Episode {
  id: string;
  title: L;
  teaser: L;
  /** Energy it costs to play. */
  cost: number;
  /** Money the hero must have before the episode opens. */
  needMoney?: number;
  /** 🔑 Keys it costs: earned in the games (one per finished lesson), spent like power. */
  needKeys?: number;
  /** What the episode opens on the hub when finished. */
  unlocks?: ('job' | 'upgrades')[];
  /** Zina's message shown after the episode. */
  zinaAfter: L;
  steps: Step[];
}

export interface Chapter {
  n: number; title: L; goal: L; goalMoney: number; episodes: Episode[];
  /** Zina's line on the chapter screen before the first episode is done. */
  intro?: L;
  /** Zina's line when the chapter is finished (chapter 1 picks one by the Rusty ending instead). */
  zinaEnd?: L;
}

/** A chapter that is announced but not written yet. */
export interface Teaser { n: number; title: L; goal: L; zina: L }
