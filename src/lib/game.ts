// Player state, typed RPC calls and shared game helpers.
import { MOCK, MOCK_PLAYER, MOCK_WORDS } from './devMock';
import { useCallback, useState } from 'react';
import { quietCredits, story } from '../story/state';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, rpc, GameError } from './supabase';
import { useI18n } from './i18n';
import { toast } from './toast';
import { emitReward } from './fx';

export interface Player {
  id: string;
  tg_id: number | null;
  username: string;
  display_name: string | null;
  photo_url: string | null;
  role: 'player' | 'admin';
  title: 'VIP' | 'LEGEND' | null;
  ui_lang: string;
  native_lang: string;
  target_lang: string;
  coins: number;
  sparks: number;
  exp: number;
  level: number;
  /** Finished story episodes: the measure of progress now that levels are gone. */
  story_eps: number;
  story_power_credit?: number;
  story_boost_until?: string | null;
  story_tank?: number;
  wp_exp: number;
  wp_vip: boolean;
  wp_claimed_free: number[];
  wp_claimed_vip: number[];
  streak: number;
  streak_freeze: number;
  /** The streak survives missed days up to this date (shop: «Щит огонька»). */
  streak_shield_until?: string | null;
  /** Lessons give two keys until then (shop: «Ключи x2»). */
  keys_boost_until?: string | null;
  last_played_date: string | null;
  boost_exp_until: string | null;
  boost_sparks_until: string | null;
  cases: { normal: number; stylish: number; premium: number };
  farms: { v1: number; v2: number; v3: number; v4: number };
  last_farm_claim: string;
  sparks_farmed: number;
  calendar_month: string;
  calendar_claimed: number[];
  claimed_quests: Record<string, number>;
  stats: Record<string, number | boolean | undefined>;
  event_state: Record<string, number>;
  starter_bought: boolean;
  referrals_count: number;
  notify_enabled?: boolean;
  bot_blocked?: boolean;
  legacy_username: string | null;
  username_changed_at: string | null;
  created_at: string;
}

export type Mode = 'pairs' | 'rush' | 'echo' | 'tf' | 'ninja' | 'tower';

export interface Progress { mode: Mode; target_lang: string; level: number; best: number; progress: number }

export interface WordItem {
  item_id: string;
  lesson: number;
  kind: 'word' | 'phrase';
  emoji: string | null;
  target: string;
  native: string;
  alt: string[];
  note: string | null;
}

export const expToNext = (level: number) => Math.max(level, 1) * 10;

/** XP needed to go from Word Pass level l to l+1: 30, 50, 70 … (+20 a level, 8 990 in total). Kept in step with wt_private.wp_need. */
export const wpNeed = (l: number) => Math.min(10 + 20 * Math.max(l, 1), 600);
export const WP_MAX = 30;
/** WordPass 2027 (winter season) ends at the end of 2 January 2027, Berlin time. Same as wt_private.wp_season_end. */
export const WP_SEASON_END = Date.parse('2027-01-02T23:00:00Z');

export function wpLevelInfo(wpExp: number) {
  let lvl = 1;
  let rest = wpExp;
  while (lvl < WP_MAX && rest >= wpNeed(lvl)) { rest -= wpNeed(lvl); lvl++; }
  return { level: lvl, inLevel: lvl >= WP_MAX ? wpNeed(WP_MAX) : rest, need: wpNeed(lvl) };
}

/** How many Word Pass rewards are reached but not yet taken (VIP track counts only with VIP). */
export function wpClaimable(p: Pick<Player, 'wp_exp' | 'wp_vip' | 'wp_claimed_free' | 'wp_claimed_vip'> | undefined) {
  if (!p || Date.now() >= WP_SEASON_END) return 0;
  const lvl = wpLevelInfo(p.wp_exp ?? 0).level;
  const free = new Set(p.wp_claimed_free ?? []);
  const vip = new Set(p.wp_claimed_vip ?? []);
  let n = 0;
  for (let l = 1; l <= lvl; l++) {
    if (!free.has(l)) n++;
    if (p.wp_vip && !vip.has(l)) n++;
  }
  return n;
}

export function usePlayer() {
  return useQuery({
    queryKey: ['player'],
    queryFn: async () => {
      if (MOCK) return MOCK_PLAYER;
      const { data, error } = await supabase.from('players').select('*').single();
      if (error) throw error;
      return data as unknown as Player;
    },
  });
}

export function useProgress() {
  const { data: player } = usePlayer();
  return useQuery({
    queryKey: ['progress', player?.target_lang],
    enabled: !!player,
    queryFn: async () => {
      if (MOCK) return [] as Progress[];
      const { data, error } = await supabase.from('player_progress').select('*').eq('target_lang', player!.target_lang);
      if (error) throw error;
      return (data ?? []) as unknown as Progress[];
    },
  });
}

export function useModeLevel(mode: Mode) {
  const { data } = useProgress();
  return data?.find((p) => p.mode === mode)?.level ?? 1;
}

export function useLanguageLocale() {
  const { data: player } = usePlayer();
  const { languages } = useI18n();
  const target = languages.find((l) => l.code === player?.target_lang);
  return target?.tts_locale ?? 'en-US';
}

export async function fetchWords(from: number, to?: number): Promise<WordItem[]> {
  if (MOCK) return MOCK_WORDS().slice(Math.max(0, (from - 1) * 5) % 15, Math.max(0, (from - 1) * 5) % 15 + Math.max(5, ((to ?? from) - from + 1) * 5));
  const { data, error } = await supabase.rpc('lesson_words' as never, { p_from: from, p_to: to ?? from } as never);
  if (error) throw new GameError(error.message);
  return (data ?? []) as unknown as WordItem[];
}

export function useWords(from: number | undefined, to?: number) {
  const { data: player } = usePlayer();
  return useQuery({
    queryKey: ['words', player?.target_lang, player?.native_lang, from, to],
    enabled: !!player && !!from,
    queryFn: () => fetchWords(from!, to),
    staleTime: Infinity,
  });
}

// Rewards that may hold power for the story: it arrives as energy drinks with the save, so the save is loaded right away
// (quietly: the action's own screen already showed the reward, no second notice later).
const GIVES_DRINKS = new Set(['claim_calendar', 'open_case', 'complete_quest', 'wp_claim', 'redeem_promo', 'shop_buy']);

// Actions where gains are already shown by their own screen, or that only spend.
const QUIET_FX = new Set(['set_languages', 'set_username', 'shop_buy', 'wp_buy_vip', 'set_notify', 'review_answer', 'claim_calendar', 'open_case']);

export interface ActionResult { player?: Player; [k: string]: unknown }

/** Runs a game RPC, puts the returned player into the cache and shows a translated error on failure. */
export function useAction() {
  const qc = useQueryClient();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async <R extends ActionResult = ActionResult>(fn: string, args: Record<string, unknown> = {}, opts: { silent?: boolean } = {}) => {
      setBusy(true);
      try {
        const res = await rpc<R>(fn, args);
        // A finished lesson: the server gives the story a key (two with «Ключи x2») and an energy drink.
        let keys = 0, drinks = 0;
        if (fn.startsWith('finish_') && res && typeof res === 'object') {
          const r = res as { story_keys?: number; story_drinks?: number };
          keys = Number(r.story_keys ?? 0);
          drinks = Number(r.story_drinks ?? 0);
          void story.sync().catch(() => undefined);
        }
        if (GIVES_DRINKS.has(fn)) { quietCredits(); void story.sync().catch(() => undefined); }
        let coins = 0;
        if (res && typeof res === 'object' && 'player' in res && res.player) {
          const old = qc.getQueryData<Player>(['player']);
          const next = { ...(old ?? {}), ...res.player } as Player;
          qc.setQueryData(['player'], next);
          // Quiet actions show their own feedback. Levels are hidden: story episodes mark progress instead.
          if (old && !QUIET_FX.has(fn)) coins = next.coins - old.coins;
        }
        // One popup in the middle of the screen with everything the action gave.
        emitReward({ exp: 0, coins, keys, drinks });
        if (fn.startsWith('finish_') || fn === 'set_languages' || fn === 'import_local_progress') {
          qc.invalidateQueries({ queryKey: ['progress'] });
        }
        return res;
      } catch (e) {
        const code = e instanceof GameError ? e.code : 'SERVER';
        if (!opts.silent) toast(t(`err_${code.toLowerCase()}`, ERRORS[code] ?? ERRORS.SERVER), 'error');
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [qc, t],
  );
  return { run, busy };
}

/** Russian fallbacks for server error codes (translations live in ui_strings as err_<code>). */
export const ERRORS: Record<string, string> = {
  SERVER: 'Ошибка сети. Попробуй ещё раз',
  NOT_AUTHENTICATED: 'Нужно войти через Telegram',
  NOT_ENOUGH_COINS: 'Не хватает TIME',
  NOT_ENOUGH_EXP: 'Не хватает опыта',
  SEASON_OVER: 'Сезон WordPass завершён',
  NOT_ENOUGH_PULSE: 'Не хватает пульса',
  ALREADY_CLAIMED: 'Награда уже получена',
  ALREADY_OWNED: 'Уже куплено',
  ALREADY_VIP: 'VIP уже активен',
  NO_CASES: 'Нет кейсов этого типа',
  NO_VIP: 'Нужен VIP',
  NOTHING_TO_CLAIM: 'Пока нечего собирать',
  NOT_DONE: 'Условия ещё не выполнены',
  PREVIOUS_STAGE: 'Сначала забери предыдущий этап',
  NOT_FOUND: 'Код не найден',
  LIMIT: 'Лимит исчерпан',
  USED: 'Уже использован',
  BAD_NAME: 'Только A-Z и цифры (4-16)',
  NAME_TAKEN: 'Имя занято',
  COOLDOWN: 'Ник можно менять раз в 24 ч',
  TOO_FAST: 'Слишком быстро',
  LEVEL_MISMATCH: 'Прогресс обновился, перезагружаю',
  LEVEL_REQUIRED: 'Пройди больше эпизодов истории',
  MAX_LEVEL: 'Максимальный уровень',
  SAME_LANG: 'Родной и изучаемый язык должны отличаться',
};

export const isBoostActive = (until: string | null | undefined) => !!until && new Date(until).getTime() > Date.now();

/** Current level in a mode for the player's target language; `ready` is false until progress has loaded. */
export function useModeProgress(mode: Mode) {
  const q = useProgress();
  const row = q.data?.find((p) => p.mode === mode);
  return { level: row?.level ?? 1, best: row?.best ?? 0, ready: q.isSuccess };
}

/** «Ключи x2» from the shop is running. */
export const keysBoostOn = (p?: Pick<Player, 'keys_boost_until'> | null) => !!p?.keys_boost_until && Date.parse(p.keys_boost_until) > Date.now();
