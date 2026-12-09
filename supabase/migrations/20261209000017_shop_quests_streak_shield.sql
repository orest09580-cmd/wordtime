-- Shop and quests update:
--   * «Щит огонька»: the streak survives missed days while the shield lasts (streak_shield_until).
--   * «Ключи x2»: lessons give two 🔑 while it lasts (keys_boost_until; keys live in the app, it reads this).
--   * New shop items: streak shields (3 and 7 days), long power boost (3 h), keys x2 (1 h).
--   * New quests about the story and daily life: chapters, best streak, parcels opened, gifts claimed.
begin;

alter table public.players
  add column if not exists streak_shield_until date,
  add column if not exists keys_boost_until timestamptz;

-- save(): the fixed column list, now with the two new columns.
create or replace function wt_private.save(p public.players)
returns public.players language plpgsql set search_path to '' as $$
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
    story_eps = p.story_eps, story_power_credit = p.story_power_credit,
    story_boost_until = p.story_boost_until, story_tank = p.story_tank,
    streak_shield_until = p.streak_shield_until, keys_boost_until = p.keys_boost_until,
    last_seen_at = now()
  where id = p.id;
  return p;
end $$;

-- touch_day(): a shield that covers yesterday keeps the streak going; remember the best streak for quests.
create or replace function wt_private.touch_day(p public.players)
returns public.players language plpgsql set search_path to '' as $$
declare today date := (now() at time zone 'utc')::date; gap int;
begin
  if p.last_played_date = today then return p; end if;
  gap := case when p.last_played_date is null then null else today - p.last_played_date end;
  if gap = 1 then
    p.streak := p.streak + 1;
  elsif gap > 1 and p.streak > 0 and p.streak_shield_until is not null and p.streak_shield_until >= today - 1 then
    p.streak := p.streak + 1;
  elsif gap = 2 and p.streak_freeze > 0 then
    p.streak_freeze := p.streak_freeze - 1;
    p.streak := p.streak + 1;
  else
    p.streak := 1;
  end if;
  p.last_played_date := today;
  p.stats := jsonb_set(p.stats, '{days_online}', to_jsonb(coalesce((p.stats->>'days_online')::int, 0) + 1));
  p := wt_private.stat_max(p, 'max_streak', p.streak);
  return p;
end $$;

-- give(): two new reward types.
create or replace function wt_private.give(p public.players, p_type text, p_amount integer, p_reason text)
returns public.players language plpgsql set search_path to '' as $$
declare k text; today date := (now() at time zone 'utc')::date;
begin
  if p_amount <= 0 then return p; end if;
  if p_type in ('coins', 'time') then
    p.coins := p.coins + p_amount; perform wt_private.log(p.id, 'coins', p_amount, p_reason);
  elsif p_type = 'exp' then
    p := wt_private.add_exp(p, p_amount, p_reason);
  elsif p_type = 'power' then
    p.story_power_credit := p.story_power_credit + p_amount;
    perform wt_private.log(p.id, 'power', p_amount, p_reason);
  elsif p_type = 'boost_min' then
    p.story_boost_until := greatest(coalesce(p.story_boost_until, now()), now()) + make_interval(mins => p_amount);
    perform wt_private.log(p.id, 'boost_min', p_amount, p_reason);
  elsif p_type = 'keys_boost_min' then
    p.keys_boost_until := greatest(coalesce(p.keys_boost_until, now()), now()) + make_interval(mins => p_amount);
    perform wt_private.log(p.id, 'keys_boost_min', p_amount, p_reason);
  elsif p_type = 'shield_days' then
    p.streak_shield_until := greatest(coalesce(p.streak_shield_until, today), today) + p_amount;
    perform wt_private.log(p.id, 'shield_days', p_amount, p_reason);
  elsif p_type like 'case\_%' then
    k := substr(p_type, 6);
    if k not in ('normal', 'stylish', 'premium') then raise exception 'BAD_REWARD'; end if;
    p.cases := jsonb_set(p.cases, array[k], to_jsonb(coalesce((p.cases->>k)::int, 0) + p_amount));
    perform wt_private.log(p.id, p_type, p_amount, p_reason);
  elsif p_type in ('farm_v1', 'farm_v2', 'farm_v3', 'farm_v4') then
    p := wt_private.give(p, 'power', p_amount * case p_type when 'farm_v1' then 100 when 'farm_v2' then 200
                                                            when 'farm_v3' then 300 else 500 end, p_reason);
  elsif p_type = 'boost_exp_hours' then
    p := wt_private.give(p, 'boost_min', p_amount * 60, p_reason);
  else
    raise exception 'BAD_REWARD';
  end if;
  return p;
end $$;

-- shop_buy(): new boosts.
create or replace function public.shop_buy(p_item text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare p public.players := wt_private.me();
begin
  case p_item
    when 'case_normal'  then p := wt_private.spend_coins(p, 200,  'shop'); p := wt_private.give(p, 'case_normal', 1, 'shop');
    when 'case_stylish' then p := wt_private.spend_coins(p, 600,  'shop'); p := wt_private.give(p, 'case_stylish', 1, 'shop');
    when 'case_premium' then p := wt_private.spend_coins(p, 1500, 'shop'); p := wt_private.give(p, 'case_premium', 1, 'shop');
    when 'role_vip' then
      if p.title in ('VIP', 'LEGEND') then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 3000, 'shop'); p.title := 'VIP';
    when 'role_legend' then
      if p.title = 'LEGEND' then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 7500, 'shop'); p.title := 'LEGEND';
    when 'story_power'    then p := wt_private.spend_coins(p, 50,  'shop'); p := wt_private.give(p, 'power', 100, 'shop');
    when 'story_boost'    then p := wt_private.spend_coins(p, 150, 'shop'); p := wt_private.give(p, 'boost_min', 30, 'shop');
    when 'story_boost_3h' then p := wt_private.spend_coins(p, 600, 'shop'); p := wt_private.give(p, 'boost_min', 180, 'shop');
    when 'keys_boost'     then p := wt_private.spend_coins(p, 300, 'shop'); p := wt_private.give(p, 'keys_boost_min', 60, 'shop');
    when 'streak_shield_3' then p := wt_private.spend_coins(p, 250, 'shop'); p := wt_private.give(p, 'shield_days', 3, 'shop');
    when 'streak_shield_7' then p := wt_private.spend_coins(p, 500, 'shop'); p := wt_private.give(p, 'shield_days', 7, 'shop');
    when 'story_tank' then
      if p.story_tank >= 200 then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 1000, 'shop'); p.story_tank := 200;
    else raise exception 'BAD_ITEM';
  end case;
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

-- open_case(): count opened parcels for the quest.
create or replace function public.open_case(p_type text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  p public.players := wt_private.me();
  have int := coalesce((p.cases->>p_type)::int, 0);
  kind text := case when random() < 0.5 then 'power' else 'coins' end;
  lo int; hi int; amount int;
begin
  if p_type not in ('normal', 'stylish', 'premium') then raise exception 'BAD_CASE'; end if;
  if have <= 0 then raise exception 'NO_CASES'; end if;
  p.cases := jsonb_set(p.cases, array[p_type], to_jsonb(have - 1));
  perform wt_private.log(p.id, 'case_' || p_type, -1, 'open_case');
  select x.lo, x.hi into lo, hi from (values
    ('normal',  'power', 20, 61),    ('normal',  'coins', 60, 401),
    ('stylish', 'power', 50, 151),   ('stylish', 'coins', 200, 1201),
    ('premium', 'power', 100, 301),  ('premium', 'coins', 500, 3001)
  ) as x(c, k, lo, hi) where x.c = p_type and x.k = kind;
  amount := floor(lo + (hi - lo) * power(random(), 2.5));
  if kind = 'power' then amount := greatest(10, (amount / 10) * 10); end if;
  p := wt_private.give(p, kind, amount, 'open_case');
  p := wt_private.stat_add(p, 'cases_opened', 1);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', kind, 'amount', amount));
end $$;

-- claim_calendar(): count claimed gifts for the quest.
create or replace function public.claim_calendar()
returns jsonb language plpgsql security definer set search_path to '' as $$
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
    when d % 2 = 1 then 'power'
    else 'coins' end;
  amount := case kind
    when 'power' then 10 * floor(1 + 4 * power(random(), 2))
    when 'coins' then floor(20 + (151 - 20) * power(random(), 2))
    else 1 end;
  p.calendar_claimed := p.calendar_claimed || d;
  p := wt_private.give(p, kind, amount, 'calendar');
  p := wt_private.stat_add(p, 'gifts_claimed', 1);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('day', d, 'rewardType', kind, 'amount', amount));
end $$;

-- Quests: the old ones keep their stages (claimed stage numbers stay valid), four new ones are added.
create or replace function wt_private.quest_stages(p_quest text)
returns jsonb language sql immutable set search_path to '' as $$
  select (jsonb_build_object(
    'chapters_done',  '[{"goal":1,"c":100,"p":50},{"goal":2,"c":250,"p":100},{"goal":3,"c":400,"p":150},{"goal":5,"c":800,"p":200},{"goal":10,"c":2000,"p":300}]'::jsonb,
    'story_eps',      '[{"goal":3,"c":50,"p":50},{"goal":10,"c":150,"p":100},{"goal":20,"c":300,"p":150},{"goal":30,"c":500,"p":200},{"goal":50,"c":1000,"p":300}]'::jsonb,
    'streak_best',    '[{"goal":3,"c":50,"p":30},{"goal":7,"c":150,"p":60},{"goal":14,"c":300,"p":100},{"goal":30,"c":700,"p":200},{"goal":60,"c":1500,"p":300}]'::jsonb,
    'days_online',    '[{"goal":7,"c":50,"p":50},{"goal":14,"c":150,"p":100},{"goal":30,"c":500,"p":200}]'::jsonb,
    'gifts_claimed',  '[{"goal":3,"c":50,"p":30},{"goal":10,"c":150,"p":60},{"goal":25,"c":350,"p":100},{"goal":60,"c":900,"p":200}]'::jsonb,
    'cases_opened',   '[{"goal":1,"c":50,"p":30},{"goal":5,"c":150,"p":60},{"goal":15,"c":400,"p":100},{"goal":40,"c":1000,"p":200}]'::jsonb,
    'wp_level',       '[{"goal":10,"c":100,"p":50},{"goal":20,"c":250,"p":100},{"goal":30,"c":500,"p":200}]'::jsonb,
    'pair_level',     '[{"goal":50,"c":75,"p":50},{"goal":100,"c":200,"p":100},{"goal":150,"c":450,"p":150},{"goal":200,"c":1000,"p":200}]'::jsonb,
    'tf_level',       '[{"goal":25,"c":50,"p":50},{"goal":75,"c":175,"p":100},{"goal":150,"c":400,"p":150},{"goal":250,"c":1000,"p":200}]'::jsonb,
    'rush_rounds',    '[{"goal":10,"c":75,"p":50},{"goal":20,"c":200,"p":100},{"goal":30,"c":500,"p":200}]'::jsonb,
    'tower_height',   '[{"goal":10,"c":50,"p":50},{"goal":25,"c":125,"p":100},{"goal":50,"c":300,"p":150},{"goal":75,"c":600,"p":200}]'::jsonb,
    'ninja_combo',    '[{"goal":20,"c":50,"p":50},{"goal":40,"c":150,"p":100},{"goal":60,"c":400,"p":200}]'::jsonb,
    'invite_friends', '[{"goal":1,"c":100,"p":100},{"goal":5,"c":250,"p":150},{"goal":10,"c":500,"p":200},{"goal":25,"c":1250,"p":300}]'::jsonb
  ))->p_quest
$$;

create or replace function wt_private.quest_values(p public.players)
returns jsonb language sql stable set search_path to '' as $$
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
    'rush_rounds',    coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'rush'), 1),
    'tower_height',   coalesce((p.stats->>'max_tower')::int, 0),
    'ninja_combo',    coalesce((p.stats->>'max_ninja_combo')::int, 0),
    'invite_friends', p.referrals_count
  )
$$;


-- WordPass: more boosts instead of power past 100% (it is capped now) and some of the TIME.
-- Claimed levels stay claimed; only rewards of levels not taken yet change.
create or replace function wt_private.wp_reward(p_level integer, p_track text)
returns table(kind text, amount integer) language plpgsql immutable set search_path to '' as $$
declare
  t text[][] := array[
    ['coins','50','case_normal','1'],
    ['case_normal','1','coins','100'],
    ['boost_min','30','case_stylish','1'],
    ['power','25','shield_days','3'],
    ['case_stylish','1','coins','200'],
    ['keys_boost_min','30','case_normal','2'],
    ['case_normal','1','boost_min','120'],
    ['power','40','case_stylish','2'],
    ['coins','100','keys_boost_min','60'],
    ['case_stylish','1','shield_days','3'],
    ['coins','100','case_normal','3'],
    ['shield_days','1','case_stylish','2'],
    ['power','50','coins','300'],
    ['case_normal','2','boost_min','180'],
    ['case_premium','1','case_premium','1'],
    ['keys_boost_min','60','case_stylish','2'],
    ['case_normal','1','coins','400'],
    ['power','75','case_premium','1'],
    ['coins','150','keys_boost_min','120'],
    ['boost_min','60','shield_days','7'],
    ['case_stylish','1','coins','500'],
    ['coins','200','case_premium','1'],
    ['case_normal','2','boost_min','240'],
    ['power','100','case_premium','2'],
    ['shield_days','3','coins','600'],
    ['coins','250','case_premium','2'],
    ['case_normal','3','keys_boost_min','180'],
    ['power','100','boost_min','360'],
    ['case_stylish','2','case_premium','2'],
    ['case_premium','2','shield_days','14']];
  l int := least(greatest(p_level, 1), 30);
begin
  if p_track = 'vip' then return query select t[l][3], t[l][4]::int;
  else return query select t[l][1], t[l][2]::int; end if;
end $$;


-- Labels for the new rewards.
insert into public.ui_strings (key, lang, text) values
  ('r_keys_boost_min', 'ru', 'Ключи x2 {n} мин'), ('r_keys_boost_min', 'uk', 'Ключі x2 {n} хв'),
  ('r_keys_boost_h', 'ru', 'Ключи x2 {n} ч'), ('r_keys_boost_h', 'uk', 'Ключі x2 {n} год'),
  ('r_boost_h', 'ru', 'x2 сила {n} ч'), ('r_boost_h', 'uk', 'x2 сила {n} год'),
  ('r_shield_days', 'ru', 'Щит огонька {n} дн.'), ('r_shield_days', 'uk', 'Щит вогника {n} дн.')
on conflict (key, lang) do update set text = excluded.text;

commit;
