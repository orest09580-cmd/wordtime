import type { Effects, Episode, ExamQ, L, Step, Who } from './types';

/**
 * Short helpers for writing chapters: every line is Russian then Ukrainian.
 * An option given as one string is English (the same in both languages, spoken aloud);
 * one given as [ru, uk] is Russian/Ukrainian.
 */
export const r = (ru: string, uk: string): L => ({ ru, uk });
const E = (en: string): L => ({ ru: en, uk: en });
type Opt = string | [string, string];
const lab = (o: Opt): L => (typeof o === 'string' ? E(o) : r(o[0], o[1]));

type Bg = Extract<Step, { k: 'scene' }>['bg'];
type Mood = 'happy' | 'angry' | 'shock';

export const scene = (ru: string, uk: string, bg: Bg): Step => ({ k: 'scene', place: r(ru, uk), bg });
export const say = (who: Who, ru: string, uk: string, mood?: Mood): Step => ({ k: 'say', who, text: r(ru, uk), mood });
export const nar = (ru: string, uk: string): Step => say('narrator', ru, uk);
export const me = (ru: string, uk: string, mood?: Mood): Step => say('me', ru, uk, mood);
export const zina = (ru: string, uk: string, mood?: Mood): Step => say('zina', ru, uk, mood);
export const en = (who: Who, text: string, ru: string, uk: string): Step => ({ k: 'en', who, en: text, tr: r(ru, uk) });
export const sign = (tru: string, tuk: string, text: string, ru: string, uk: string): Step => ({ k: 'sign', title: r(tru, tuk), en: text, tr: r(ru, uk) });
/** A poster or a note with a picture (`img` from public/story/, e.g. 'gary'). */
export const poster = (tru: string, tuk: string, img: string, text: string, ru: string, uk: string): Step => ({ k: 'sign', title: r(tru, tuk), en: text, tr: r(ru, uk), img });
/** The English level test. See the `exam` step in types.ts. */
export const exam = (tru: string, tuk: string, pass: number, questions: ExamQ[], more: { count?: number; fixed?: 'fail' } = {}): Step => ({
  k: 'exam', title: r(tru, tuk), questions, pass, ...more,
});
export const learn = (tru: string, tuk: string, words: [string, string, string][]): Step => ({
  k: 'learn', title: r(tru, tuk), words: words.map(([w, ru, uk]) => ({ en: w, tr: r(ru, uk) })),
});
export const fx = (f: Effects, ru: string, uk: string): Step => ({ k: 'fx', fx: f, text: r(ru, uk) });
export const iff = (flag: string, then: Step[], otherwise?: Step[]): Step => ({ k: 'if', flag, then, else: otherwise });

/** A question with one right option (index `answer`). A wrong pick costs a life from chapter 2. */
export const pick = (qru: string, quk: string, opts: Opt[], answer: number, hru: string, huk: string): Extract<Step, { k: 'pick' }> => ({
  k: 'pick', q: r(qru, quk), options: opts.map(lab), answer, hint: r(hru, huk),
});

/** Listening: the phrase is played, not shown; pick what it means. */
export const listen = (who: Who, audio: string, qru: string, quk: string, opts: [string, string][], answer: number, hru: string, huk: string): Extract<Step, { k: 'pick' }> => ({
  k: 'pick', q: r(qru, quk), options: opts.map(lab), answer, hint: r(hru, huk), audio, who,
});

/** Build a sentence from tiles. `answer` and `extra` are words split by spaces. The hint is the sentence itself. */
export const build = (qru: string, quk: string, answer: string, extra: string): Extract<Step, { k: 'build' }> => ({
  k: 'build', q: r(qru, quk), answer: answer.split(' '), extra: extra.split(' ').filter(Boolean), hint: E(answer),
});

/** Type it in English: any of the answers (split by «|») counts. */
export const write = (qru: string, quk: string, answers: string, hru: string, huk: string): Extract<Step, { k: 'write' }> => ({
  k: 'write', q: r(qru, quk), answer: answers.split('|'), hint: r(hru, huk),
});

export interface O { label: L; en?: boolean; fx?: Effects; miss?: boolean; then: Step[] }
/** A choice option. `miss` marks a wrong answer: it costs a life but the story goes on. */
export const opt = (label: Opt, then: Step[], extra: { fx?: Effects; miss?: boolean } = {}): O => ({
  label: lab(label), en: typeof label === 'string', then, ...extra,
});
export const choice = (qru: string, quk: string, ...options: O[]): Step => ({ k: 'choice', q: r(qru, quk), options });

export const ep = (
  id: string, title: [string, string], teaser: [string, string], keys: number, zinaAfter: [string, string], steps: Step[],
  more: Partial<Episode> = {},
): Episode => ({
  id, title: r(...title), teaser: r(...teaser), cost: 25, needKeys: keys, zinaAfter: r(...zinaAfter), steps, ...more,
});
