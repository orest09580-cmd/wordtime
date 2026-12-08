import { PET_LEVELS } from '../lib/format';

/** Episodes per chapter, in order. Chapter 2 and later are placeholders until they ship. */
export const CHAPTER_SIZES = [10, 10, 10, 10, 10];

/** Episodes finished before chapter `ch` starts (chapter 1 starts at 0). */
export const chapterStart = (ch: number) => CHAPTER_SIZES.slice(0, Math.max(0, ch - 1)).reduce((a, b) => a + b, 0)
  // Chapters past the planned list are 10 episodes each.
  + Math.max(0, ch - 1 - CHAPTER_SIZES.length) * 10;

/** Where a player is in the story from the number of finished episodes. */
export function chapterOf(eps: number) {
  let left = eps;
  for (let i = 0; i < CHAPTER_SIZES.length; i++) {
    if (left < CHAPTER_SIZES[i]) return { chapter: i + 1, inChapter: left, size: CHAPTER_SIZES[i] };
    left -= CHAPTER_SIZES[i];
  }
  const size = CHAPTER_SIZES[CHAPTER_SIZES.length - 1];
  return { chapter: CHAPTER_SIZES.length, inChapter: size, size };
}

/**
 * Levels are gone; pets, avatar names and medals now open one per episode.
 * This maps finished episodes onto the old milestone levels those tables are keyed by.
 */
export const storyLevel = (eps: number) => PET_LEVELS[Math.min(Math.max(eps, 0), PET_LEVELS.length - 1)];

/** Episode that opens a milestone level (inverse of storyLevel). */
export const episodeFor = (milestone: number) => Math.max(0, PET_LEVELS.indexOf(milestone));
