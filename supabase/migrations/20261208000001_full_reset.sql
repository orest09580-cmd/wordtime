-- WordTime: полный сброс всех аккаунтов (с резервной копией). Вставить в Supabase → SQL Editor → Run.
create schema if not exists wt_backup;
revoke all on schema wt_backup from public, anon, authenticated;
create table if not exists wt_backup.players_20261208 as table public.players;
create table if not exists wt_backup.player_progress_20261208 as table public.player_progress;
create table if not exists wt_backup.feed_events_20261208 as table public.feed_events;
create table if not exists wt_backup.ledger_20261208 as table public.ledger;

delete from public.player_progress;
delete from public.feed_events;
update public.players set
  coins = default, sparks = default, exp = default, level = default,
  wp_exp = default, wp_vip = default, wp_claimed_free = default, wp_claimed_vip = default,
  streak = default, streak_freeze = default, last_played_date = null,
  boost_exp_until = null, boost_sparks_until = null,
  cases = default, farms = default, last_farm_claim = now(), sparks_farmed = default,
  calendar_month = default, calendar_claimed = default, claimed_quests = default,
  stats = default, event_state = default, starter_bought = default,
  referrals_count = default, legacy_username = null, title = null,
  created_at = now(), last_seen_at = now();
