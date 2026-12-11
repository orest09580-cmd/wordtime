/** Episodes per chapter, in order: one entry per released chapter (add one with every new chapter). */
export const CHAPTER_SIZES = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10];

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

/** Episodes in chapter `ch` (chapters past the planned list are 10 each). */
export const chapterSize = (ch: number) => CHAPTER_SIZES[ch - 1] ?? 10;

/** Fully finished chapters: achievements open one per chapter, not per episode. */
export function chaptersDone(eps: number) {
  let n = 0;
  let left = eps;
  while (left >= chapterSize(n + 1)) { left -= chapterSize(n + 1); n++; }
  return n;
}
