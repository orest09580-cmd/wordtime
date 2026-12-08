import { useEffect, useRef } from 'react';
import { useAction, usePlayer } from '../lib/game';
import { CHAPTER_1 } from './content';
import { story, useStory } from './state';

/**
 * Keeps the server's episode count (leaderboard, pets, games that open) in step with the story save in this browser.
 * The server takes one episode per call, so a longer gap closes over a few renders.
 */
export function useStorySync() {
  const { data: me } = usePlayer();
  const s = useStory();
  const { run } = useAction();
  const busy = useRef(false);
  const local = CHAPTER_1.episodes.filter((e) => s.done.includes(e.id)).length;
  const server = me?.story_eps;

  useEffect(() => {
    if (server === undefined || busy.current) return;
    if (server > local) {
      // Played on another device: open the same episodes here.
      CHAPTER_1.episodes.slice(0, server).forEach((e) => story.finish(e.id));
      return;
    }
    if (local > server) {
      busy.current = true;
      run('story_progress', { p_eps: local }, { silent: true })
        .catch(() => { /* offline or not deployed yet: the next visit retries */ })
        .finally(() => { busy.current = false; });
    }
  }, [server, local, run]);
}
