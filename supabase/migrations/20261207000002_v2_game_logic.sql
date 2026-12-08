-- WordTime 2.0 — game logic.
-- Every change to currencies, inventory or progress happens here, inside one transaction,
-- with the player's row locked (FOR UPDATE), so double taps cannot double rewards.
-- Functions raise short UPPER_CASE codes that the client translates.

create schema if not exists wt_private;
revoke all on schema wt_private from public, anon, authenticated;

-- ─────────────────────────── Economy constants ───────────────────────────

create or replace function wt_private.exp_to_next(p_level int) returns int
language sql immutable as $$ select greatest(p_level, 1) * 10 $$;

-- Word Pass: 100 exp per level below 10, 200 below 20, 300 after; 30 levels.
create or replace function wt_private.wp_level(p_wp_exp int) returns int
language plpgsql immutable as $$
declare lvl int := 1; rest int := coalesce(p_wp_exp, 0); req int;
begin
  while lvl < 30 loop
    req := case when lvl < 10 then 100 when lvl < 20 then 200 else 300 end;
    exit when rest < req;
    rest := rest - req; lvl := lvl + 1;
  end loop;
  return lvl;
end $$;

-- ─────────────────────────── Helpers ───────────────────────────

create or replace function wt_private.me() returns public.players
language plpgsql as $$
declare p public.players;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into p from public.players where id = auth.uid() for update;
  if not found then raise exception 'NO_PLAYER'; end if;
  return p;
end $$;

create or replace function wt_private.save(p public.players) returns public.players
language plpgsql as $$
begin
  update public.players set
    coins = p.coins, sparks = p.sparks, exp = p.exp, level = p.level,
    wp_exp = p.wp_exp, wp_vip = p.wp_vip, wp_claimed_free = p.wp_claimed_free, wp_claimed_vip = p.wp_claimed_vip,
    streak = p.streak, streak_freeze = p.streak_freeze, last_played_date = p.last_played_date,
    boost_exp_until = p.boost_exp_until, boost_sparks_until = p.boost_sparks_until,
    cases = p.cases, farms = p.farms, last_farm_claim = p.last_farm_claim, sparks_farmed = p.sparks_farmed,
    calendar_month = p.calendar_month, calendar_claimed = p.calendar_claimed, claimed_quests = p.claimed_quests,
    stats = p.stats, event_state = p.event_state, starter_bought = p.starter_bought,
    title = p.title, username = p.username, username_changed_at = p.username_changed_at,
    ui_lang = p.ui_lang, native_lang = p.native_lang, target_lang = p.target_lang,
    last_seen_at = now()
  where id = p.id;
  return p;
end $$;

create or replace function wt_private.log(p_player uuid, p_currency text, p_delta bigint, p_reason text, p_ref text default null)
returns void language sql as $$
  insert into public.ledger (player_id, currency, delta, reason, ref)
  select p_player, p_currency, p_delta, p_reason, p_ref where p_delta <> 0
$$;

create or replace function wt_private.feed(p public.players, p_type text, p_val text)
returns void language sql as $$
  insert into public.feed_events (player_id, username, event_type, event_val) values (p.id, p.username, p_type, p_val)
$$;

create or replace function wt_private.exp_boosted(p public.players) returns boolean
language sql stable as $$ select coalesce(p.boost_exp_until > now(), false) $$;

create or replace function wt_private.sparks_boosted(p public.players) returns boolean
language sql stable as $$ select coalesce(p.boost_sparks_until > now(), false) $$;

-- Adds exp to the global level and the Word Pass at once (as every game did before).
create or replace function wt_private.add_exp(p public.players, p_amount int, p_reason text, p_wp boolean default true)
returns public.players language plpgsql as $$
declare old_wp int := wt_private.wp_level(p.wp_exp); new_wp int;
begin
  if p_amount <= 0 then return p; end if;
  p.exp := p.exp + p_amount;
  while p.exp >= wt_private.exp_to_next(p.level) loop
    p.exp := p.exp - wt_private.exp_to_next(p.level);
    p.level := p.level + 1;
  end loop;
  if p_wp then
    p.wp_exp := p.wp_exp + p_amount;
    new_wp := wt_private.wp_level(p.wp_exp);
    if new_wp > old_wp and new_wp % 5 = 0 then
      perform wt_private.feed(p, 'wp_lvl', new_wp::text);
    end if;
  end if;
  perform wt_private.log(p.id, 'exp', p_amount, p_reason);
  return p;
end $$;

-- Daily streak and "days online" (counts real days with activity).
create or replace function wt_private.touch_day(p public.players) returns public.players
language plpgsql as $$
declare today date := (now() at time zone 'utc')::date; gap int;
begin
  if p.last_played_date = today then return p; end if;
  gap := case when p.last_played_date is null then null else today - p.last_played_date end;
  if gap = 1 then
    p.streak := p.streak + 1;
  elsif gap = 2 and p.streak_freeze > 0 then
    p.streak_freeze := p.streak_freeze - 1;
    p.streak := p.streak + 1;
  else
    p.streak := 1;
  end if;
  p.last_played_date := today;
  p.stats := jsonb_set(p.stats, '{days_online}', to_jsonb(coalesce((p.stats->>'days_online')::int, 0) + 1));
  return p;
end $$;

-- Rate limit: at most one call of p_key per p_seconds.
create or replace function wt_private.throttle(p public.players, p_key text, p_seconds numeric)
returns public.players language plpgsql as $$
declare last numeric := (p.stats->'t'->>p_key)::numeric; now_s numeric := extract(epoch from clock_timestamp());
begin
  if last is not null and now_s - last < p_seconds then raise exception 'TOO_FAST'; end if;
  p.stats := jsonb_set(p.stats, array['t'], coalesce(p.stats->'t', '{}'::jsonb) || jsonb_build_object(p_key, now_s));
  return p;
end $$;

create or replace function wt_private.stat_max(p public.players, p_key text, p_val int) returns public.players
language plpgsql as $$
begin
  if p_val > coalesce((p.stats->>p_key)::int, 0) then
    p.stats := jsonb_set(p.stats, array[p_key], to_jsonb(p_val));
  end if;
  return p;
end $$;

create or replace function wt_private.stat_add(p public.players, p_key text, p_val bigint) returns public.players
language plpgsql as $$
begin
  p.stats := jsonb_set(p.stats, array[p_key], to_jsonb(coalesce((p.stats->>p_key)::bigint, 0) + p_val));
  return p;
end $$;

-- Grants one reward of a given type. Used by cases, calendar, Word Pass, promos, quests, event, payments.
create or replace function wt_private.give(p public.players, p_type text, p_amount int, p_reason text)
returns public.players language plpgsql as $$
declare k text;
begin
  if p_amount <= 0 then return p; end if;
  if p_type in ('coins', 'time') then
    p.coins := p.coins + p_amount; perform wt_private.log(p.id, 'coins', p_amount, p_reason);
  elsif p_type = 'sparks' then
    p.sparks := p.sparks + p_amount; perform wt_private.log(p.id, 'sparks', p_amount, p_reason);
  elsif p_type = 'exp' then
    p := wt_private.add_exp(p, p_amount, p_reason);
  elsif p_type like 'case\_%' then
    k := substr(p_type, 6);
    if k not in ('normal', 'stylish', 'premium') then raise exception 'BAD_REWARD'; end if;
    p.cases := jsonb_set(p.cases, array[k], to_jsonb(coalesce((p.cases->>k)::int, 0) + p_amount));
    perform wt_private.log(p.id, p_type, p_amount, p_reason);
  elsif p_type like 'farm\_%' then
    k := substr(p_type, 6);
    if k not in ('v1', 'v2', 'v3', 'v4') then raise exception 'BAD_REWARD'; end if;
    p.farms := jsonb_set(p.farms, array[k], to_jsonb(coalesce((p.farms->>k)::int, 0) + p_amount));
    perform wt_private.log(p.id, p_type, p_amount, p_reason);
  elsif p_type = 'boost_exp_hours' then
    p.boost_exp_until := greatest(coalesce(p.boost_exp_until, now()), now()) + make_interval(hours => p_amount);
  elsif p_type = 'boost_sparks_hours' then
    p.boost_sparks_until := greatest(coalesce(p.boost_sparks_until, now()), now()) + make_interval(hours => p_amount);
  else
    raise exception 'BAD_REWARD';
  end if;
  return p;
end $$;

create or replace function wt_private.spend_coins(p public.players, p_amount int, p_reason text)
returns public.players language plpgsql as $$
begin
  if p.coins < p_amount then raise exception 'NOT_ENOUGH_COINS'; end if;
  p.coins := p.coins - p_amount;
  perform wt_private.log(p.id, 'coins', -p_amount, p_reason);
  return p;
end $$;

-- Pending farm sparks: income per minute of all farms, capped at 24 h.
create or replace function wt_private.farm_pending(p public.players) returns bigint
language sql stable as $$
  select floor(
    least(extract(epoch from now() - p.last_farm_claim), 86400) / 60.0 *
    ( coalesce((p.farms->>'v1')::int, 0) * 1  + coalesce((p.farms->>'v2')::int, 0) * 6
    + coalesce((p.farms->>'v3')::int, 0) * 20 + coalesce((p.farms->>'v4')::int, 0) * 75 )
  )::bigint
$$;

create or replace function wt_private.result(p public.players, p_extra jsonb default '{}')
returns jsonb language sql stable as $$
  select jsonb_build_object('player', to_jsonb(p) - 'stats' || jsonb_build_object('stats', p.stats - 't')) || p_extra
$$;

-- ─────────────────────────── Levels / games ───────────────────────────

-- Level-based modes (5 words): pairs, echo, tf. p_level must be the player's current level in that mode.
create or replace function public.finish_level(p_mode text, p_level int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  cur int;
  gained int;
  feed_type text := case p_mode when 'pairs' then 'pair_lvl' when 'echo' then 'echo_lvl' when 'tf' then 'tf_lvl' end;
begin
  if p_mode not in ('pairs', 'echo', 'tf') then raise exception 'BAD_MODE'; end if;
  p := wt_private.throttle(p, 'lvl_' || p_mode, 4);

  insert into public.player_progress (player_id, target_lang, mode) values (p.id, p.target_lang, p_mode)
  on conflict do nothing;
  select level into cur from public.player_progress
   where player_id = p.id and target_lang = p.target_lang and mode = p_mode for update;
  if p_level <> cur then raise exception 'LEVEL_MISMATCH'; end if;

  update public.player_progress set level = level + 1, progress = 0, updated_at = now()
   where player_id = p.id and target_lang = p.target_lang and mode = p_mode;

  gained := case when wt_private.exp_boosted(p) then 10 else 5 end;
  p := wt_private.add_exp(p, gained, 'level_' || p_mode);
  p := wt_private.touch_day(p);
  if p_mode = 'pairs' then p := wt_private.stat_add(p, 'total_pairs_found', 5); end if;
  if (cur + 1) % 10 = 0 then perform wt_private.feed(p, feed_type, (cur + 1)::text); end if;

  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained, 'level', cur + 1));
end $$;

-- Speed Rush: 60-second round, 400+ points passes the round.
create or replace function public.finish_rush(p_score int, p_max_combo int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  score int := least(greatest(p_score, 0), 6000);
  gained int;
  passed boolean := p_score >= 400;
  cur int;
begin
  p := wt_private.throttle(p, 'rush', 50);
  gained := (score / 50) * case when wt_private.exp_boosted(p) then 2 else 1 end;

  insert into public.player_progress (player_id, target_lang, mode) values (p.id, p.target_lang, 'rush')
  on conflict do nothing;
  select level into cur from public.player_progress
   where player_id = p.id and target_lang = p.target_lang and mode = 'rush' for update;
  update public.player_progress
     set level = level + case when passed then 1 else 0 end,
         best = greatest(best, score), updated_at = now()
   where player_id = p.id and target_lang = p.target_lang and mode = 'rush';

  p := wt_private.add_exp(p, gained, 'rush');
  p := wt_private.touch_day(p);
  p := wt_private.stat_add(p, 'total_pairs_found', score / 10);
  if passed and p_max_combo >= 10 then perform wt_private.feed(p, 'speed_combo', least(p_max_combo, 200)::text); end if;

  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained, 'passed', passed, 'level', cur + case when passed then 1 else 0 end));
end $$;

-- Neon Stacker: exp = height / 2.
create or replace function public.finish_tower(p_score int, p_duration_sec int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  -- A block takes at least ~0.4 s to place.
  score int := least(greatest(p_score, 0), greatest(p_duration_sec, 1) * 3, 500);
  gained int;
begin
  p := wt_private.throttle(p, 'tower', 3);
  gained := (score / 2) * case when wt_private.exp_boosted(p) then 2 else 1 end;
  p := wt_private.add_exp(p, gained, 'tower');
  p := wt_private.touch_day(p);
  p := wt_private.stat_max(p, 'max_tower', score);
  if score >= 3 then perform wt_private.feed(p, 'tower', score::text); end if;
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained, 'score', score));
end $$;

-- Neon Ninja: +10 sparks and +2 exp per correct slice; waves come every 3.5 s.
create or replace function public.finish_ninja(p_hits int, p_max_combo int, p_duration_sec int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  hits int := least(greatest(p_hits, 0), greatest(p_duration_sec, 0) / 3 + 1, 400);
  combo int := least(greatest(p_max_combo, 0), hits);
  gained int;
  sparks int;
begin
  if p.level < 25 then raise exception 'LEVEL_REQUIRED'; end if;
  p := wt_private.throttle(p, 'ninja', 3);
  gained := hits * case when wt_private.exp_boosted(p) then 4 else 2 end;
  sparks := hits * 10;
  p := wt_private.add_exp(p, gained, 'ninja');
  p := wt_private.give(p, 'sparks', sparks, 'ninja');
  p := wt_private.touch_day(p);
  p := wt_private.stat_max(p, 'max_ninja_combo', combo);
  if combo >= 10 then perform wt_private.feed(p, 'ninja_combo', (combo / 10 * 10)::text); end if;
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained, 'sparks', sparks));
end $$;

-- ─────────────────────────── Brain Clicker ───────────────────────────
-- Server keeps click power and taps left to the boss; taps arrive in batches.

create or replace function public.brain_tap(p_taps int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  now_s numeric := extract(epoch from clock_timestamp());
  last numeric := coalesce((p.stats->>'brain_sync')::numeric, now_s - 2);
  max_taps int := ceil(least(now_s - last, 30) * 20)::int + 5;    -- ≤ 20 taps/s
  power int := greatest(coalesce((p.stats->>'click_power')::int, 1), 1);
  left_ int := coalesce((p.stats->>'clicks_to_boss')::int, 50);
  taps int := least(greatest(p_taps, 0), max_taps, greatest(left_, 0));
  earned int;
begin
  earned := taps * power * case when wt_private.sparks_boosted(p) then 2 else 1 end;
  p := wt_private.give(p, 'sparks', earned, 'brain');
  p.stats := p.stats || jsonb_build_object('clicks_to_boss', left_ - taps, 'brain_sync', now_s, 'click_power', power);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('earned', earned, 'accepted', taps));
end $$;

create or replace function public.brain_boss(p_correct boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  power int := greatest(coalesce((p.stats->>'click_power')::int, 1), 1);
  max_power int := least(p.level, 100);
  lost bigint;
begin
  if coalesce((p.stats->>'clicks_to_boss')::int, 50) > 0 then raise exception 'NO_BOSS'; end if;
  if p_correct then
    power := least(power + 1, max_power);
    p.wp_exp := p.wp_exp + 5;
    p := wt_private.touch_day(p);
  else
    lost := p.sparks - floor(p.sparks * 0.7)::bigint;
    p.sparks := p.sparks - lost;
    perform wt_private.log(p.id, 'sparks', -lost, 'brain_boss_fail');
    power := greatest(1, power - 10);
  end if;
  p.stats := p.stats || jsonb_build_object('click_power', power, 'clicks_to_boss', 50);
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

-- 1000 sparks → 10 exp, as many packs as the player has.
create or replace function public.brain_exchange()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); packs int;
begin
  packs := (p.sparks / 1000)::int;
  if packs < 1 then raise exception 'NOT_ENOUGH_SPARKS'; end if;
  p.sparks := p.sparks - packs * 1000;
  perform wt_private.log(p.id, 'sparks', -packs * 1000, 'brain_exchange');
  p := wt_private.add_exp(p, packs * 10, 'brain_exchange');
  perform wt_private.feed(p, 'brain_exchange', (packs * 10)::text);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', packs * 10));
end $$;

-- ─────────────────────────── Calendar / cases / farm ───────────────────────────

create or replace function public.claim_calendar()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  t timestamptz := now() at time zone 'utc';
  month_key text := to_char(t, 'YYYY-FMMM');
  d int := extract(day from t)::int;
  kind text; amount int := 1;
begin
  if p.calendar_month <> month_key then p.calendar_month := month_key; p.calendar_claimed := '{}'; end if;
  if d = any(p.calendar_claimed) then raise exception 'ALREADY_CLAIMED'; end if;

  kind := case
    when d = 7 then 'case_normal'
    when d in (14, 21) then 'case_stylish'
    when d in (28, 30, 31) then 'case_premium'
    when d % 3 = 1 then 'exp'
    when d % 3 = 2 then 'coins'
    else 'sparks' end;
  -- Weighted random (more small rewards), halved like before.
  amount := case kind
    when 'exp'    then floor((10  + (31 - 10)    * power(random(), 2)) / 2)
    when 'coins'  then floor((5   + (151 - 5)    * power(random(), 2)) / 2)
    when 'sparks' then floor((100 + (3001 - 100) * power(random(), 2)) / 2)
    else 1 end;

  p.calendar_claimed := p.calendar_claimed || d;
  p := wt_private.give(p, kind, amount, 'calendar');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('day', d, 'rewardType', kind, 'amount', amount));
end $$;

create or replace function public.open_case(p_type text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  have int := coalesce((p.cases->>p_type)::int, 0);
  r float8 := random();
  kind text := case when r < 0.4 then 'exp' when r < 0.7 then 'coins' else 'sparks' end;
  lo int; hi int; amount int;
begin
  if p_type not in ('normal', 'stylish', 'premium') then raise exception 'BAD_CASE'; end if;
  if have <= 0 then raise exception 'NO_CASES'; end if;
  p.cases := jsonb_set(p.cases, array[p_type], to_jsonb(have - 1));
  perform wt_private.log(p.id, 'case_' || p_type, -1, 'open_case');

  select x.lo, x.hi into lo, hi from (values
    ('normal',  'exp', 10, 31),   ('normal',  'coins', 5, 16),   ('normal',  'sparks', 100, 401),
    ('stylish', 'exp', 50, 101),  ('stylish', 'coins', 20, 51),  ('stylish', 'sparks', 500, 1501),
    ('premium', 'exp', 100, 301), ('premium', 'coins', 60, 151), ('premium', 'sparks', 2000, 3001)
  ) as x(c, k, lo, hi) where x.c = p_type and x.k = kind;
  amount := floor(lo + (hi - lo) * power(random(), 2.5));

  p := wt_private.give(p, kind, amount, 'open_case');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', kind, 'amount', amount));
end $$;

create or replace function public.farm_claim()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); pending bigint := wt_private.farm_pending(p);
begin
  if pending <= 0 then raise exception 'NOTHING_TO_CLAIM'; end if;
  p.last_farm_claim := now();
  p.sparks_farmed := p.sparks_farmed + pending;
  p := wt_private.give(p, 'sparks', pending::int, 'farm');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('claimedSparks', pending));
end $$;

create or replace function public.farm_buy(p_farm text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  price int := case p_farm when 'v1' then 750 when 'v2' then 3750 when 'v3' then 11250 when 'v4' then 37500 end;
  pending bigint := wt_private.farm_pending(p);
begin
  if price is null then raise exception 'BAD_FARM'; end if;
  p := wt_private.spend_coins(p, price, 'farm_buy');
  -- Buying collects what has accumulated so far.
  if pending > 0 then
    p.sparks_farmed := p.sparks_farmed + pending;
    p := wt_private.give(p, 'sparks', pending::int, 'farm');
  end if;
  p.last_farm_claim := now();
  p := wt_private.give(p, 'farm_' || p_farm, 1, 'farm_buy');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('claimedSparks', pending));
end $$;

-- ─────────────────────────── Quests ───────────────────────────

create or replace function wt_private.quest_stages(p_quest text) returns jsonb
language sql immutable as $$
  select (jsonb_build_object(
    'days_online',    '[{"goal":7,"c":50,"x":100},{"goal":14,"c":150,"x":250},{"goal":30,"c":500,"x":750}]'::jsonb,
    'global_level',   '[{"goal":25,"c":100,"x":0},{"goal":50,"c":250,"x":0},{"goal":100,"c":600,"x":0},{"goal":150,"c":1250,"x":0},{"goal":200,"c":2500,"x":0}]'::jsonb,
    'wp_level',       '[{"goal":10,"c":100,"x":200},{"goal":20,"c":250,"x":500},{"goal":30,"c":500,"x":1000}]'::jsonb,
    'farm_buy',       '[{"goal":1,"c":50,"x":100},{"goal":2,"c":150,"x":300},{"goal":3,"c":300,"x":600},{"goal":4,"c":750,"x":1500}]'::jsonb,
    'pair_level',     '[{"goal":50,"c":75,"x":150},{"goal":100,"c":200,"x":400},{"goal":150,"c":450,"x":750},{"goal":200,"c":1000,"x":1500}]'::jsonb,
    'tf_level',       '[{"goal":25,"c":50,"x":100},{"goal":75,"c":175,"x":350},{"goal":150,"c":400,"x":800},{"goal":250,"c":1000,"x":2000}]'::jsonb,
    'rush_rounds',    '[{"goal":10,"c":75,"x":150},{"goal":20,"c":200,"x":400},{"goal":30,"c":500,"x":1000}]'::jsonb,
    'tower_height',   '[{"goal":10,"c":50,"x":100},{"goal":25,"c":125,"x":250},{"goal":50,"c":300,"x":600},{"goal":75,"c":600,"x":1200}]'::jsonb,
    'ninja_combo',    '[{"goal":20,"c":50,"x":100},{"goal":40,"c":150,"x":300},{"goal":60,"c":400,"x":800}]'::jsonb,
    'sparks_farm',    '[{"goal":10000,"c":50,"x":100},{"goal":50000,"c":250,"x":500},{"goal":100000,"c":750,"x":1500}]'::jsonb,
    'invite_friends', '[{"goal":1,"c":100,"x":200},{"goal":5,"c":250,"x":500},{"goal":10,"c":500,"x":1000},{"goal":25,"c":1250,"x":2500}]'::jsonb
  ))->p_quest
$$;

-- Current value of every quest metric, computed on the server.
create or replace function wt_private.quest_values(p public.players) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'days_online',    coalesce((p.stats->>'days_online')::int, 1),
    'global_level',   p.level,
    'wp_level',       wt_private.wp_level(p.wp_exp),
    'farm_buy',       (select coalesce(sum(value::int), 0) from jsonb_each_text(p.farms)),
    'pair_level',     coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'pairs'), 1),
    'tf_level',       coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'tf'), 1),
    'rush_rounds',    coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'rush'), 1),
    'tower_height',   coalesce((p.stats->>'max_tower')::int, 0),
    'ninja_combo',    coalesce((p.stats->>'max_ninja_combo')::int, 0),
    'sparks_farm',    p.sparks_farmed,
    'invite_friends', p.referrals_count
  )
$$;

create or replace function public.quest_progress()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players;
begin
  select * into p from public.players where id = auth.uid();
  if not found then raise exception 'NO_PLAYER'; end if;
  return jsonb_build_object('values', wt_private.quest_values(p), 'claimed', p.claimed_quests);
end $$;

create or replace function public.complete_quest(p_quest text, p_stage int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  stages jsonb := wt_private.quest_stages(p_quest);
  stage jsonb;
  done int;
  val bigint;
begin
  if stages is null or p_stage < 0 or p_stage >= jsonb_array_length(stages) then raise exception 'BAD_QUEST'; end if;
  stage := stages->p_stage;
  done := coalesce((p.claimed_quests->>p_quest)::int, 0);
  if done > p_stage then raise exception 'ALREADY_CLAIMED'; end if;
  if done < p_stage then raise exception 'PREVIOUS_STAGE'; end if;
  val := (wt_private.quest_values(p)->>p_quest)::bigint;
  if val < (stage->>'goal')::bigint then raise exception 'NOT_DONE'; end if;

  p.claimed_quests := jsonb_set(p.claimed_quests, array[p_quest], to_jsonb(p_stage + 1));
  p := wt_private.give(p, 'coins', (stage->>'c')::int, 'quest:' || p_quest);
  p := wt_private.add_exp(p, (stage->>'x')::int, 'quest:' || p_quest);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('coins', (stage->>'c')::int, 'exp', (stage->>'x')::int));
end $$;

-- ─────────────────────────── Word Pass ───────────────────────────

create or replace function wt_private.wp_reward(p_level int, p_track text)
returns table (kind text, amount int) language plpgsql immutable as $$
declare fk text := 'sparks'; fa int := 100; vk text := 'sparks'; va int := 300;
begin
  if p_level % 2 = 0 then fk := 'coins'; fa := 50; vk := 'coins'; va := 150; end if;
  if p_level % 3 = 0 then fk := 'case_normal'; fa := 1; end if;
  if p_level % 4 = 0 then
    if p_level % 8 = 0 then vk := 'case_premium'; va := 2; else vk := 'case_stylish'; va := 3; end if;
  end if;
  if p_level = 10 then fk := 'case_stylish'; fa := 1; vk := 'farm_v1'; va := 1; end if;
  if p_level = 15 then fk := 'case_normal';  fa := 3; vk := 'case_premium'; va := 1; end if;
  if p_level = 20 then fk := 'farm_v1';      fa := 1; vk := 'farm_v2'; va := 1; end if;
  if p_level = 25 then fk := 'case_stylish'; fa := 2; vk := 'case_premium'; va := 2; end if;
  if p_level = 30 then fk := 'case_premium'; fa := 1; vk := 'farm_v3'; va := 1; end if;
  if p_track = 'vip' then return query select vk, va; else return query select fk, fa; end if;
end $$;

create or replace function public.wp_claim(p_level int, p_track text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); r record;
begin
  if p_level < 1 or p_level > 30 or p_track not in ('free', 'vip') then raise exception 'BAD_LEVEL'; end if;
  if wt_private.wp_level(p.wp_exp) < p_level then raise exception 'NOT_ENOUGH_EXP'; end if;
  if p_track = 'vip' and not p.wp_vip then raise exception 'NO_VIP'; end if;
  if p_track = 'vip' then
    if p_level = any(p.wp_claimed_vip) then raise exception 'ALREADY_CLAIMED'; end if;
    p.wp_claimed_vip := p.wp_claimed_vip || p_level;
  else
    if p_level = any(p.wp_claimed_free) then raise exception 'ALREADY_CLAIMED'; end if;
    p.wp_claimed_free := p.wp_claimed_free || p_level;
  end if;
  select * into r from wt_private.wp_reward(p_level, p_track);
  p := wt_private.give(p, r.kind, r.amount, 'wordpass');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', r.kind, 'amount', r.amount));
end $$;

create or replace function public.wp_buy_vip()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  if p.wp_vip then raise exception 'ALREADY_VIP'; end if;
  p := wt_private.spend_coins(p, 9999, 'wp_vip');
  p.wp_vip := true;
  perform wt_private.feed(p, 'wp_vip', null);
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

-- ─────────────────────────── Shop / promo / profile ───────────────────────────

create or replace function public.shop_buy(p_item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  case p_item
    when 'case_normal'  then p := wt_private.spend_coins(p, 200,  'shop'); p := wt_private.give(p, 'case_normal', 1, 'shop');
    when 'case_stylish' then p := wt_private.spend_coins(p, 600,  'shop'); p := wt_private.give(p, 'case_stylish', 1, 'shop');
    when 'case_premium' then p := wt_private.spend_coins(p, 1500, 'shop'); p := wt_private.give(p, 'case_premium', 1, 'shop');
    when 'boost_exp' then
      p := wt_private.spend_coins(p, 250, 'shop');
      p.boost_exp_until := greatest(coalesce(p.boost_exp_until, now()), now()) + interval '30 minutes';
    when 'boost_sparks' then
      p := wt_private.spend_coins(p, 150, 'shop');
      p.boost_sparks_until := greatest(coalesce(p.boost_sparks_until, now()), now()) + interval '15 minutes';
    when 'role_vip' then
      if p.title in ('VIP', 'LEGEND') then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 3000, 'shop'); p.title := 'VIP';
    when 'role_legend' then
      if p.title = 'LEGEND' then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 7500, 'shop'); p.title := 'LEGEND';
    else raise exception 'BAD_ITEM';
  end case;
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

create or replace function public.redeem_promo(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); pr public.promos;
begin
  select * into pr from public.promos where code = upper(btrim(p_code))::extensions.citext for update;
  if not found or not pr.active or (pr.expires_at is not null and pr.expires_at < now()) then raise exception 'NOT_FOUND'; end if;
  if pr.uses >= pr.max_uses then raise exception 'LIMIT'; end if;
  begin
    insert into public.promo_redemptions (code, player_id) values (pr.code, p.id);
  exception when unique_violation then raise exception 'USED';
  end;
  update public.promos set uses = uses + 1 where code = pr.code;
  p := wt_private.give(p, pr.reward_type, pr.reward_amount, 'promo:' || pr.code);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', pr.reward_type, 'amount', pr.reward_amount));
end $$;

-- Nickname: Latin letters and digits, 4–16 chars, costs 50 TIME, once per 24 h.
create or replace function public.set_username(p_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); n text := btrim(p_name);
begin
  if n !~ '^[A-Za-z0-9_]{4,16}$' then raise exception 'BAD_NAME'; end if;
  if lower(n) = lower(p.username::text) then return wt_private.result(p); end if;
  if p.username_changed_at > now() - interval '24 hours' then raise exception 'COOLDOWN'; end if;
  if exists (select 1 from public.players where username = n::extensions.citext and id <> p.id) then raise exception 'NAME_TAKEN'; end if;
  p := wt_private.spend_coins(p, 50, 'rename');
  p.username := n; p.username_changed_at := now();
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

create or replace function public.set_languages(p_ui text default null, p_native text default null, p_target text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  if p_ui is not null then
    if not exists (select 1 from public.languages where code = p_ui and is_ui) then raise exception 'BAD_LANG'; end if;
    p.ui_lang := p_ui;
  end if;
  if p_native is not null then
    if not exists (select 1 from public.languages where code = p_native and is_ui) then raise exception 'BAD_LANG'; end if;
    p.native_lang := p_native;
  end if;
  if p_target is not null then
    if not exists (select 1 from public.languages where code = p_target and is_target) then raise exception 'BAD_LANG'; end if;
    p.target_lang := p_target;
  end if;
  if p.native_lang = p.target_lang then raise exception 'SAME_LANG'; end if;
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

-- One-time import of what the old site kept in localStorage (sparks, records). Capped.
create or replace function public.import_local_progress(p_sparks bigint, p_stats jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); s bigint := least(greatest(coalesce(p_sparks, 0), 0), 2000000);
begin
  if p.legacy_username is null or coalesce((p.stats->>'local_imported')::boolean, false) then
    raise exception 'NOT_ALLOWED';
  end if;
  p := wt_private.give(p, 'sparks', s::int, 'local_import');
  p := wt_private.stat_max(p, 'max_tower',       least(coalesce((p_stats->>'max_tower')::int, 0), 500));
  p := wt_private.stat_max(p, 'max_ninja_combo', least(coalesce((p_stats->>'max_ninja_combo')::int, 0), 400));
  p.stats := p.stats || jsonb_build_object(
    'click_power', least(greatest(coalesce((p_stats->>'click_power')::int, 1), 1), least(p.level, 100)),
    'local_imported', true);
  if coalesce((p_stats->>'tf_level')::int, 1) > 1 then
    insert into public.player_progress (player_id, target_lang, mode, level)
    values (p.id, 'en', 'tf', least((p_stats->>'tf_level')::int, 1000))
    on conflict (player_id, target_lang, mode) do update set level = greatest(public.player_progress.level, excluded.level);
  end if;
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

-- Public profile card / leaderboard (no private fields).
create or replace function public.leaderboard(p_limit int default 50)
returns table (username text, display_name text, title text, role text, level int, photo_url text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.username::text, p.display_name, p.title, p.role, p.level, p.photo_url, p.created_at
  from public.players p order by p.level desc, p.exp desc limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.hub_stats()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('players', (select count(*) from public.players))
$$;

-- ─────────────────────────── Second Pulse event ───────────────────────────
-- state: pulse, energy, energy_at (epoch), clickLvl, energyLvl, autoLvl, lastCollect (epoch), rewardLvl

create or replace function wt_private.ev(p public.players) returns jsonb
language plpgsql stable as $$
declare
  s jsonb := coalesce(p.event_state, '{}');
  now_s numeric := extract(epoch from clock_timestamp());
  e_lvl int := greatest(coalesce((s->>'energyLvl')::int, 1), 1);
  energy numeric := coalesce((s->>'energy')::numeric, e_lvl * 100);
  at numeric := coalesce((s->>'energy_at')::numeric, now_s);
begin
  -- +1 energy per second up to energyLvl * 100.
  energy := least(energy + floor(now_s - at), e_lvl * 100);
  return jsonb_build_object(
    'pulse',       coalesce((s->>'pulse')::bigint, 0),
    'energy',      energy::int,
    'energy_at',   now_s,
    'clickLvl',    greatest(coalesce((s->>'clickLvl')::int, 1), 1),
    'energyLvl',   e_lvl,
    'autoLvl',     coalesce((s->>'autoLvl')::int, 0),
    'lastCollect', coalesce((s->>'lastCollect')::numeric, now_s),
    'rewardLvl',   coalesce((s->>'rewardLvl')::int, 0)
  );
end $$;

create or replace function public.event_state()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  p.event_state := wt_private.ev(p);
  p := wt_private.save(p);
  return p.event_state;
end $$;

create or replace function public.event_tap(p_taps int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  s jsonb := wt_private.ev(p);
  power int := (s->>'clickLvl')::int;
  taps int := least(greatest(p_taps, 0), (s->>'energy')::int / power);
begin
  s := s || jsonb_build_object('pulse', (s->>'pulse')::bigint + taps * power, 'energy', (s->>'energy')::int - taps * power);
  p.event_state := s;
  p := wt_private.save(p);
  return s || jsonb_build_object('accepted', taps);
end $$;

create or replace function public.event_collect()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  s jsonb := wt_private.ev(p);
  rates int[] := array[0, 1, 2, 4, 7, 10, 15, 20, 30, 40, 50];
  rate int := rates[(s->>'autoLvl')::int + 1];
  now_s numeric := extract(epoch from clock_timestamp());
  got int := least(floor((now_s - (s->>'lastCollect')::numeric) / 60 * rate), rate * 60)::int;
begin
  if got <= 0 then raise exception 'NOTHING_TO_CLAIM'; end if;
  s := s || jsonb_build_object('pulse', (s->>'pulse')::bigint + got, 'lastCollect', now_s);
  p.event_state := s;
  p := wt_private.save(p);
  return s || jsonb_build_object('collected', got);
end $$;

create or replace function public.event_upgrade(p_kind text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  s jsonb := wt_private.ev(p);
  click_prices  int[] := array[0, 100, 300, 600, 1000, 1500, 2500, 4000, 6000, 9000];
  energy_prices int[] := array[0, 500, 1000, 2000, 4000];
  auto_prices   int[] := array[200, 500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 20000];
  lvl int; price int;
begin
  if p_kind = 'click' then
    lvl := (s->>'clickLvl')::int; if lvl >= 10 then raise exception 'MAX_LEVEL'; end if;
    price := click_prices[lvl + 1];
    s := s || jsonb_build_object('clickLvl', lvl + 1);
  elsif p_kind = 'energy' then
    lvl := (s->>'energyLvl')::int; if lvl >= 5 then raise exception 'MAX_LEVEL'; end if;
    price := energy_prices[lvl + 1];
    s := s || jsonb_build_object('energyLvl', lvl + 1, 'energy', (s->>'energy')::int + 100);
  elsif p_kind = 'auto' then
    lvl := (s->>'autoLvl')::int; if lvl >= 10 then raise exception 'MAX_LEVEL'; end if;
    price := auto_prices[lvl + 1];
    s := s || jsonb_build_object('autoLvl', lvl + 1, 'lastCollect', extract(epoch from clock_timestamp()));
  else raise exception 'BAD_KIND';
  end if;
  if (s->>'pulse')::bigint < price then raise exception 'NOT_ENOUGH_PULSE'; end if;
  s := s || jsonb_build_object('pulse', (s->>'pulse')::bigint - price);
  p.event_state := s;
  p := wt_private.save(p);
  return s;
end $$;

create or replace function public.event_claim(p_index int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  s jsonb := wt_private.ev(p);
  prices int[]  := array[500, 1500, 3000, 5000, 8000, 12000, 18000, 25000, 35000, 50000];
  kinds text[]  := array['coins','case_normal','coins','case_stylish','coins','boost_exp_hours','coins','case_premium','coins','farm_v2'];
  vals int[]    := array[100, 1, 250, 1, 500, 24, 750, 1, 1000, 1];
begin
  if p_index <> (s->>'rewardLvl')::int or p_index < 0 or p_index > 9 then raise exception 'BAD_INDEX'; end if;
  if (s->>'pulse')::bigint < prices[p_index + 1] then raise exception 'NOT_ENOUGH_PULSE'; end if;
  s := s || jsonb_build_object('pulse', (s->>'pulse')::bigint - prices[p_index + 1], 'rewardLvl', p_index + 1);
  p.event_state := s;
  p := wt_private.give(p, kinds[p_index + 1], vals[p_index + 1], 'event');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('event', s));
end $$;


-- ─────────────────────────── Words for games ───────────────────────────
-- Words of lessons p_from..p_to in the player's target + native language.
-- Levels beyond the last lesson wrap around, so long-time players always get words.
create or replace function public.lesson_words(p_from int, p_to int default null)
returns table (item_id text, lesson int, kind text, emoji text, target text, native text, alt text[], note text)
language sql stable security definer set search_path = '' as $$
  with me as (select target_lang, native_lang from public.players where id = auth.uid()),
       total as (select greatest(count(*), 1)::int n from public.lessons),
       wanted as (
         select distinct ((g - 1) % (select n from total)) + 1 as ord
         from generate_series(greatest(p_from, 1), greatest(coalesce(p_to, p_from), p_from, 1)) g
         where coalesce(p_to, p_from) - p_from < 50
       )
  select i.id, l.ord, i.kind, i.emoji, tt.text, nt.text, tt.alt, tt.note
  from wanted w
  join public.lessons l on l.ord = w.ord
  join public.items i on i.lesson_id = l.id
  cross join me
  join public.item_texts tt on tt.item_id = i.id and tt.lang = me.target_lang
  join public.item_texts nt on nt.item_id = i.id and nt.lang = me.native_lang
  order by l.ord, i.ord
$$;

-- ─────────────────────────── Server-only (Edge Functions) ───────────────────────────

create or replace function public.internal_auth_user_id(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = lower(p_email) limit 1
$$;

create or replace function public.internal_reward_referral(p_inviter uuid, p_amount int, p_new_player uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.players;
begin
  select * into p from public.players where id = p_inviter for update;
  if not found or p_inviter = p_new_player then return; end if;
  p.referrals_count := p.referrals_count + 1;
  update public.players set referrals_count = p.referrals_count where id = p.id;
  p := wt_private.give(p, 'coins', p_amount, 'referral');
  perform wt_private.save(p);
end $$;

-- Grants a Stars pack once per Telegram charge id. Returns false if already processed.
create or replace function public.internal_grant_payment(p_charge_id text, p_player uuid, p_pack text, p_stars int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.players; coins int;
begin
  coins := case p_pack when 'pack_1' then 2000 when 'pack_2' then 6300 when 'pack_3' then 11000
                       when 'pack_4' then 24000 when 'pack_5' then 65000 when 'starter' then 8000 end;
  if coins is null then raise exception 'BAD_PACK'; end if;
  begin
    insert into public.payments (telegram_charge_id, player_id, pack, stars, coins) values (p_charge_id, p_player, p_pack, p_stars, coins);
  exception when unique_violation then return false;
  end;
  select * into p from public.players where id = p_player for update;
  if not found then return true; end if;
  p := wt_private.give(p, 'coins', coins, 'stars:' || p_pack);
  if p_pack = 'starter' then
    p.starter_bought := true;
    p := wt_private.give(p, 'case_stylish', 2, 'stars:starter');
    p := wt_private.give(p, 'boost_exp_hours', 24, 'stars:starter');
  end if;
  perform wt_private.save(p);
  return true;
end $$;


-- Marks promo codes already used on the old site as used by the imported player.
create or replace function public.internal_import_legacy_promos(p_player uuid, p_legacy_username text)
returns void language sql security definer set search_path = '' as $$
  insert into public.promo_redemptions (code, player_id)
  select distinct pr.code, p_player
  from public.used_promocodes u join public.promos pr on pr.code = upper(u.code)::extensions.citext
  where u.username = p_legacy_username
  on conflict do nothing
$$;

-- ─────────────────────────── Grants ───────────────────────────

revoke all on all functions in schema wt_private from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'finish_level(text,int)', 'finish_rush(int,int)', 'finish_tower(int,int)', 'finish_ninja(int,int,int)',
    'brain_tap(int)', 'brain_boss(boolean)', 'brain_exchange()',
    'claim_calendar()', 'open_case(text)', 'farm_claim()', 'farm_buy(text)',
    'quest_progress()', 'complete_quest(text,int)', 'wp_claim(int,text)', 'wp_buy_vip()',
    'shop_buy(text)', 'redeem_promo(text)', 'set_username(text)', 'set_languages(text,text,text)',
    'import_local_progress(bigint,jsonb)', 'leaderboard(int)', 'hub_stats()', 'lesson_words(int,int)',
    'event_state()', 'event_tap(int)', 'event_collect()', 'event_upgrade(text)', 'event_claim(int)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array[
    'internal_auth_user_id(text)', 'internal_reward_referral(uuid,int,uuid)', 'internal_grant_payment(text,uuid,text,int)',
    'internal_import_legacy_promos(uuid,text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
