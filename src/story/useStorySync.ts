import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Player } from '../lib/game';
import { usePlayer } from '../lib/game';
import { emitReward } from '../lib/fx';
import { startStoryPresence, story } from './state';

/**
 * Keeps the story save in step with the server (the save itself lives there, see state.ts):
 * - loads it when the player is signed in and checks in every 20 s while the app is open (power refills only while away);
 * - power the server handed out (shop, Zina's gifts and parcels, quests, WordPass) is added there and announced here;
 * - the x2 boost end is shown in the power timer.
 * Mounted once for the whole app (see AppRoutes).
 */
export function useStorySync() {
  const { data: me } = usePlayer();
  const qc = useQueryClient();
  const signedIn = !!me?.id;
  const boostUntil = me?.story_boost_until ? Date.parse(me.story_boost_until) : 0;

  useEffect(() => {
    story.setPlayerSink((p) => { const old = qc.getQueryData<Player>(['player']); qc.setQueryData(['player'], { ...(old ?? {}), ...(p as Player) }); });
    return () => story.setPlayerSink(null);
  }, [qc]);

  useEffect(() => {
    if (!signedIn) return;
    // Drinks that came from elsewhere (a gift from a friend, a reward on another device): the same popup as any reward.
    return startStoryPresence((n) => emitReward({ exp: 0, coins: 0, drinks: n }));
  }, [signedIn]);

  useEffect(() => { story.fromServer(boostUntil); }, [boostUntil]);
}

/** Renders nothing: runs the sync above everywhere in the app. */
export function StorySync() {
  useStorySync();
  return null;
}
