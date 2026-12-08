-- One currency: sparks are gone. Brain Clicker and the farm pay TIME (and EXP) directly.
-- Old balances: 100 sparks = 1 TIME. The sparks columns stay (always 0) so old clients don't break.

-- 1. Balances
update public.players set coins = coins + sparks / 100, sparks = 0, sparks_farmed = sparks_farmed / 100,
  boost_sparks_until = null
 where sparks > 0 or sparks_farmed > 0 or boost_sparks_until is not null;

-- 2. Rewards: 'sparks' is no longer a reward type.
create or replace function wt_private.give(p public.players, p_type text, p_amount integer, p_reason text)
returns public.players language plpgsql set search_path = '' as $$
declare k text;
begin
  if p_amount <= 0 then return p; end if;
  if p_type in ('coins', 'time') then
    p.coins := p.coins + p_amount; perform wt_private.log(p.id, 'coins', p_amount, p_reason);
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
  else
    raise exception 'BAD_REWARD';
  end if;
  return p;
end $$;

-- 3. Game rounds: Brain boss counts as a round (+40% TIME, +10 WP XP).
create or replace function wt_private.add_exp(p public.players, p_amount integer, p_reason text, p_wp boolean default true)
returns public.players language plpgsql set search_path = '' as $$
declare old_wp int := wt_private.wp_level(p.wp_exp); new_wp int; earned int;
  is_round boolean := p_reason like 'level\_%' or p_reason in ('rush', 'tower', 'ninja', 'brain');
begin
  if p_amount <= 0 then return p; end if;
  p.exp := p.exp + p_amount;
  while p.exp >= wt_private.exp_to_next(p.level) loop
    p.exp := p.exp - wt_private.exp_to_next(p.level);
    p.level := p.level + 1;
  end loop;
  if p_wp then
    p.wp_exp := p.wp_exp + p_amount + case when is_round then 10 else 0 end;
    new_wp := wt_private.wp_level(p.wp_exp);
    if new_wp > old_wp and new_wp % 5 = 0 then
      perform wt_private.feed(p, 'wp_lvl', new_wp::text);
    end if;
  end if;
  perform wt_private.log(p.id, 'exp', p_amount, p_reason);
  if is_round or p_reason = 'review' then
    earned := ceil(p_amount * 0.4)::int;
    p.coins := p.coins + earned;
    perform wt_private.log(p.id, 'coins', earned, 'play:' || p_reason);
  end if;
  return p;
end $$;

-- 4. Brain Clicker: taps only fill the bar (100 taps). A beaten boss pays EXP (+TIME, +WP XP via add_exp):
--    4 + power/5, at most 150 EXP a day. A miss costs power only.
create or replace function public.brain_tap(p_taps integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  now_s numeric := extract(epoch from clock_timestamp());
  last numeric := coalesce((p.stats->>'brain_sync')::numeric, now_s - 2);
  max_taps int := ceil(least(now_s - last, 30) * 20)::int + 5;
  left_ int := coalesce((p.stats->>'clicks_to_boss')::int, 100);
  taps int := least(greatest(p_taps, 0), max_taps, greatest(left_, 0));
begin
  p.stats := p.stats || jsonb_build_object('clicks_to_boss', left_ - taps, 'brain_sync', now_s,
    'click_power', greatest(coalesce((p.stats->>'click_power')::int, 1), 1));
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('accepted', taps));
end $$;

create or replace function public.brain_boss(p_correct boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  power int := greatest(coalesce((p.stats->>'click_power')::int, 1), 1);
  max_power int := least(p.level, 100);
  day_key bigint := to_char(now() at time zone 'utc', 'YYYYMMDD')::bigint;
  got int := 0;
  gained int := 0;
begin
  if coalesce((p.stats->>'clicks_to_boss')::int, 100) > 0 then raise exception 'NO_BOSS'; end if;
  if p_correct then
    if coalesce((p.stats->>'brain_day')::bigint, 0) = day_key then got := coalesce((p.stats->>'brain_exp')::int, 0); end if;
    gained := least(4 + power / 5, greatest(0, 150 - got));
    if wt_private.exp_boosted(p) then gained := gained * 2; end if;
    power := least(power + 1, max_power);
    p.stats := p.stats || jsonb_build_object('brain_day', day_key, 'brain_exp', got + gained);
    p := wt_private.add_exp(p, gained, 'brain');
    p := wt_private.touch_day(p);
  else
    power := greatest(1, power - 10);
  end if;
  p.stats := p.stats || jsonb_build_object('click_power', power, 'clicks_to_boss', 100);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained, 'time', case when gained > 0 then ceil(gained * 0.4)::int else 0 end));
end $$;

drop function if exists public.brain_exchange();

-- 5. Farm: TIME per day per farm v1 15, v2 80, v3 250, v4 900 (accrues up to 24 h).
create or replace function wt_private.farm_pending(p public.players) returns bigint
language sql stable set search_path = '' as $$
  select floor(
    least(extract(epoch from now() - p.last_farm_claim), 86400) / 86400.0 *
    ( coalesce((p.farms->>'v1')::int, 0) * 15  + coalesce((p.farms->>'v2')::int, 0) * 80
    + coalesce((p.farms->>'v3')::int, 0) * 250 + coalesce((p.farms->>'v4')::int, 0) * 900 )
  )::bigint
$$;

create or replace function public.farm_claim() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); pending bigint := wt_private.farm_pending(p);
begin
  if pending <= 0 then raise exception 'NOTHING_TO_CLAIM'; end if;
  p.last_farm_claim := now();
  p.sparks_farmed := p.sparks_farmed + pending;
  p := wt_private.give(p, 'coins', pending::int, 'farm');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('claimed', pending));
end $$;

create or replace function public.farm_buy(p_farm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  price int := case p_farm when 'v1' then 750 when 'v2' then 3750 when 'v3' then 11250 when 'v4' then 37500 end;
  pending bigint := wt_private.farm_pending(p);
begin
  if price is null then raise exception 'BAD_FARM'; end if;
  p := wt_private.spend_coins(p, price, 'farm_buy');
  if pending > 0 then
    p.sparks_farmed := p.sparks_farmed + pending;
    p := wt_private.give(p, 'coins', pending::int, 'farm');
  end if;
  p.last_farm_claim := now();
  p := wt_private.give(p, 'farm_' || p_farm, 1, 'farm_buy');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('claimed', pending));
end $$;

-- 6. Ninja: no sparks on top of EXP/TIME.
create or replace function public.finish_ninja(p_hits integer, p_max_combo integer, p_duration_sec integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  hits int := least(greatest(p_hits, 0), greatest(p_duration_sec, 0) / 3 + 1, 400);
  combo int := least(greatest(p_max_combo, 0), hits);
  gained int;
begin
  if p.level < 25 then raise exception 'LEVEL_REQUIRED'; end if;
  p := wt_private.throttle(p, 'ninja', 3);
  gained := hits * case when wt_private.exp_boosted(p) then 4 else 2 end;
  p := wt_private.add_exp(p, gained, 'ninja');
  p := wt_private.touch_day(p);
  p := wt_private.stat_max(p, 'max_ninja_combo', combo);
  if combo >= 10 then perform wt_private.feed(p, 'ninja_combo', (combo / 10 * 10)::text); end if;
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained));
end $$;

-- 7. Calendar: odd days EXP, even days TIME (cases on 7/14/21/28+ as before).
create or replace function public.claim_calendar() returns jsonb
language plpgsql security definer set search_path = '' as $$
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
    when d % 2 = 1 then 'exp'
    else 'coins' end;
  amount := case kind
    when 'exp'   then floor(10 + (41 - 10)  * power(random(), 2))
    when 'coins' then floor(20 + (151 - 20) * power(random(), 2))
    else 1 end;
  p.calendar_claimed := p.calendar_claimed || d;
  p := wt_private.give(p, kind, amount, 'calendar');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('day', d, 'rewardType', kind, 'amount', amount));
end $$;

-- 8. Cases: half EXP, half TIME.
create or replace function public.open_case(p_type text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  have int := coalesce((p.cases->>p_type)::int, 0);
  kind text := case when random() < 0.5 then 'exp' else 'coins' end;
  lo int; hi int; amount int;
begin
  if p_type not in ('normal', 'stylish', 'premium') then raise exception 'BAD_CASE'; end if;
  if have <= 0 then raise exception 'NO_CASES'; end if;
  p.cases := jsonb_set(p.cases, array[p_type], to_jsonb(have - 1));
  perform wt_private.log(p.id, 'case_' || p_type, -1, 'open_case');
  select x.lo, x.hi into lo, hi from (values
    ('normal',  'exp', 30, 121),   ('normal',  'coins', 60, 401),
    ('stylish', 'exp', 100, 351),  ('stylish', 'coins', 200, 1201),
    ('premium', 'exp', 250, 901),  ('premium', 'coins', 500, 3001)
  ) as x(c, k, lo, hi) where x.c = p_type and x.k = kind;
  amount := floor(lo + (hi - lo) * power(random(), 2.5));
  p := wt_private.give(p, kind, amount, 'open_case');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', kind, 'amount', amount));
end $$;

-- 9. Word Pass: odd levels pay TIME instead of sparks (free 25, VIP 75).
create or replace function wt_private.wp_reward(p_level integer, p_track text)
returns table(kind text, amount integer) language plpgsql immutable set search_path = '' as $$
declare fk text := 'coins'; fa int := 25; vk text := 'coins'; va int := 75;
begin
  if p_level % 2 = 0 then fa := 50; va := 150; end if;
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

-- 10. Shop: the sparks boost is gone.
create or replace function public.shop_buy(p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  case p_item
    when 'case_normal'  then p := wt_private.spend_coins(p, 200,  'shop'); p := wt_private.give(p, 'case_normal', 1, 'shop');
    when 'case_stylish' then p := wt_private.spend_coins(p, 600,  'shop'); p := wt_private.give(p, 'case_stylish', 1, 'shop');
    when 'case_premium' then p := wt_private.spend_coins(p, 1500, 'shop'); p := wt_private.give(p, 'case_premium', 1, 'shop');
    when 'boost_exp' then
      p := wt_private.spend_coins(p, 250, 'shop');
      p.boost_exp_until := greatest(coalesce(p.boost_exp_until, now()), now()) + interval '30 minutes';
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

-- 11. Old local import: sparks become TIME.
create or replace function public.import_local_progress(p_sparks bigint, p_stats jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); s bigint := least(greatest(coalesce(p_sparks, 0), 0), 2000000);
begin
  if p.legacy_username is null or coalesce((p.stats->>'local_imported')::boolean, false) then
    raise exception 'NOT_ALLOWED';
  end if;
  p := wt_private.give(p, 'coins', (s / 100)::int, 'local_import');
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

-- 12. Farm quest now counts TIME collected from the farm.
create or replace function wt_private.quest_stages(p_quest text) returns jsonb
language sql immutable set search_path = '' as $$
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
    'sparks_farm',    '[{"goal":100,"c":50,"x":100},{"goal":500,"c":250,"x":500},{"goal":1000,"c":750,"x":1500}]'::jsonb,
    'invite_friends', '[{"goal":1,"c":100,"x":200},{"goal":5,"c":250,"x":500},{"goal":10,"c":500,"x":1000},{"goal":25,"c":1250,"x":2500}]'::jsonb
  ))->p_quest
$$;

-- 13. Texts
insert into public.ui_strings (key, lang, text) values
  ('mode_brain_desc', 'ru', 'Тапай, побеждай боссов-слова и получай опыт и TIME'),
  ('mode_brain_desc', 'uk', 'Тапай, перемагай босів-слова та отримуй досвід і TIME'),
  ('stat_boss_reward', 'ru', 'ЗА БОССА'), ('stat_boss_reward', 'uk', 'ЗА БОСА'),
  ('farm_desc_v2', 'ru', 'Фермы сами копят TIME, даже когда ты не в игре'),
  ('farm_desc_v2', 'uk', 'Ферми самі накопичують TIME, навіть коли ти не в грі'),
  ('farm_claim_btn_v2', 'ru', 'Собрать TIME'), ('farm_claim_btn_v2', 'uk', 'Зібрати TIME'),
  ('farm_income_v2', 'ru', 'TIME/день'), ('farm_income_v2', 'uk', 'TIME/день'),
  ('farm_claimed_v2', 'ru', '✅ +{n} ⏳'), ('farm_claimed_v2', 'uk', '✅ +{n} ⏳'),
  ('farm_auto_claim_v2', 'ru', 'Собрано {n} TIME'), ('farm_auto_claim_v2', 'uk', 'Зібрано {n} TIME'),
  ('ninja_rule3_v2', 'ru', 'За верный срез: <span>+2 EXP</span>, а за игру ещё TIME.'),
  ('ninja_rule3_v2', 'uk', 'За вірний зріз: <span>+2 EXP</span>, а за гру ще TIME.'),
  ('pf_wp_xp', 'ru', 'опыт Word Pass'), ('pf_wp_xp', 'uk', 'досвід Word Pass'),
  ('q_farm_time_title', 'ru', 'ФЕРМЕР'), ('q_farm_time_title', 'uk', 'ФЕРМЕР'),
  ('q_farm_time_desc', 'ru', 'Собирай TIME с ферм.'), ('q_farm_time_desc', 'uk', 'Збирай TIME з ферм.'),
  ('quest_task_farm_time', 'ru', 'Собрать {goal} TIME с ферм'), ('quest_task_farm_time', 'uk', 'Зібрати {goal} TIME з ферм')
on conflict (key, lang) do update set text = excluded.text;
