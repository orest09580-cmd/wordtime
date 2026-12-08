import { useModeProgress, useWords } from '../lib/game';

/** Words the player has already met (up to 50 lessons behind their "pairs" level), for the arcade games. */
export function useKnownWords() {
  const { level, ready } = useModeProgress('pairs');
  const to = Math.max(level, 3);
  const from = Math.max(1, to - 49);
  return useWords(ready ? from : undefined, ready ? to : undefined);
}
