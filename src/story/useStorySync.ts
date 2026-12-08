import { useEffect, useRef } from 'react';
import { useAction, usePlayer } from '../lib/game';
import { useI18n } from '../lib/i18n';
import { toast } from '../lib/toast';
import { CHAPTER_1 } from './content';
import { story, useStory } from './state';

/**
 * Keeps the server and the story save in this browser in step:
 * - the episode count (leaderboard, games that open): the server takes one episode per call;
 * - Сила the server handed out (shop, Zina's gifts and parcels, quests, WordPass) is claimed and added here;
 * - the x2 boost and the big tank bought on the server.
 * Mounted once for the whole app (see AppRoutes).
 */
export function useStorySync() {
  const { data: me } = usePlayer();
  const s = useStory();
  const { t } = useI18n();
  const { run } = useAction();
  const busy = useRef(false);
  const claiming = useRef(false);
  const local = CHAPTER_1.episodes.filter((e) => s.done.includes(e.id)).length;
  const server = me?.story_eps;
  const credit = me?.story_power_credit ?? 0;
  const boostUntil = me?.story_boost_until ? Date.parse(me.story_boost_until) : 0;
  const tank = me?.story_tank ?? 0;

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

  useEffect(() => { story.fromServer(boostUntil, tank); }, [boostUntil, tank]);

  useEffect(() => {
    if (credit <= 0 || claiming.current) return;
    claiming.current = true;
    run<{ power?: number }>('story_claim_power', {}, { silent: true })
      .then((r) => {
        const n = Number(r?.power ?? 0);
        if (n > 0) { story.addPower(n); toast(t('story_power_claimed', '+{n}% силы от бабы Зины', { n })); }
      })
      .catch(() => { /* the credit stays on the server: the next visit retries */ })
      .finally(() => { claiming.current = false; });
  }, [credit, run, t]);
}

/** Renders nothing: runs the sync above everywhere in the app. */
export function StorySync() {
  useStorySync();
  return null;
}
