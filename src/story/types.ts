/** A line in both interface languages. `{name}` is replaced with the grandson's name. */
export interface L { ru: string; uk: string }

export type Who =
  | 'zina' | 'me' | 'ash' | 'rusty' | 'albert' | 'stewardess' | 'captain' | 'clerk' | 'gary' | 'narrator' | 'speaker' | 'ai'
  | 'jogger' | 'police' | 'inspector' | 'angela' | 'penny' | 'doris' | 'consul'
  | 'master' | 'tourist' | 'customer' | 'journalist' | 'student' | 'fisher' | 'auctioneer' | 'manager' | 'birch' | 'doctor' | 'ashHurt' | 'examiner' | 'radio' | 'seller';

/** Changes to the hero's scales. Numbers are added; `flag` is remembered for later branches. */
export interface Effects { money?: number; health?: number; food?: number; energy?: number; sus?: number; bank?: number; flag?: string }

export interface Word { en: string; tr: L }

export type Step =
  /** A new place: the header changes. `bg` is a CSS gradient key from story.css. */
  | { k: 'scene'; place: L; bg: 'airport' | 'plane' | 'street' | 'bench' | 'stall' | 'night' | 'police' | 'lighthouse' | 'roof' | 'class' | 'office' | 'shop' | 'library' | 'rain' | 'hall' | 'village' | 'hospital' | 'market' | 'pier' | 'house' }
  /** `big`: a short punch line of the narrator, shown larger (the prologue's «Он перепутал.»). */
  | { k: 'say'; who: Who; text: L; mood?: 'happy' | 'angry' | 'shock'; big?: boolean }
  /** Someone speaks English: shown with a translation and a play button. */
  | { k: 'en'; who: Who; en: string; tr: L }
  /** Something written in English: a board, a ticket, an email. `img`: a picture on it (a poster), from public/story/. */
  | { k: 'sign'; title: L; en: string; tr: L; img?: string }
  | { k: 'learn'; title: L; words: Word[] }
  /**
   * `audio`: an English phrase played (not shown) before the options: a listening question.
   * `speak`: after the right answer the grandson says this English phrase aloud (the prologue's «Okay!»).
   */
  | { k: 'pick'; q: L; options: L[]; answer: number; hint: L; audio?: string; who?: Who; speak?: string }
  | { k: 'build'; q: L; answer: string[]; extra: string[]; hint: L }
  /** Type it in English. Any of `answer` counts; case, spaces and punctuation do not matter. */
  | { k: 'write'; q: L; answer: string[]; hint: L }
  | { k: 'name' }
  /** `miss`: a wrong answer: from chapter 2 on it costs one of the three lives (the story still goes on). */
  | { k: 'choice'; q: L; options: { label: L; en?: boolean; fx?: Effects; miss?: boolean; then: Step[] }[] }
  | { k: 'fx'; fx: Effects; text: L }
  | { k: 'if'; flag: string; then: Step[]; else?: Step[] }
  /**
   * The English level test (chapters 8 and 12): a blank form, no lives, no right/wrong shown until «Submit».
   * `questions`: pick (with `audio` = listening), write or build steps; `count` of them are drawn at random for each try
   * (all by default). `pass`: right answers needed. Not passed: the mistakes and «try again» (new order) until passed.
   * `fixed: 'fail'`: the result is always NOT PASSED with 4 points short (chapter 8, Rusty's earpiece).
   */
  | { k: 'exam'; title: L; questions: ExamQ[]; pass: number; count?: number; fixed?: 'fail' };

export type ExamQ = Extract<Step, { k: 'pick' | 'write' | 'build' }>;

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
