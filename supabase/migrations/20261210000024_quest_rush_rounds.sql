-- 2026-12-10: «Раундов в Speed Rush» counted the current round (the level starts at 1), so a player with 9 rounds won saw 10/10.
-- Now it counts rounds actually won: level - 1. Everything else in quest_values stays as it was.
create or replace function wt_private.quest_values(p public.players)
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
  select jsonb_build_object(
    'chapters_done',  p.story_eps / 10,
    'story_eps',      p.story_eps,
    'streak_best',    greatest(coalesce((p.stats->>'max_streak')::int, 0), p.streak),
    'days_online',    coalesce((p.stats->>'days_online')::int, 1),
    'gifts_claimed',  coalesce((p.stats->>'gifts_claimed')::int, 0),
    'cases_opened',   coalesce((p.stats->>'cases_opened')::int, 0),
    'wp_level',       wt_private.wp_level(p.wp_exp),
    'pair_level',     coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'pairs'), 1),
    'tf_level',       coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'tf'), 1),
    'rush_rounds',    greatest(coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'rush'), 1) - 1, 0),
    'tower_height',   coalesce((p.stats->>'max_tower')::int, 0),
    'ninja_combo',    coalesce((p.stats->>'max_ninja_combo')::int, 0),
    'invite_friends', p.referrals_count
  )
$function$;
