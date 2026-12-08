-- «Ба, я доехал!» everywhere: the cyber farm, the Second Pulse event, Brain Clicker and the x2 EXP boost are gone.
-- Power (Сила) for the story now comes from the server too: the shop, the calendar (gifts), cases (parcels),
-- quests and WordPass hand out story power, an x2 regen boost or the big tank. The client claims it.

-- 1. Story columns
alter table public.players
  add column if not exists story_power_credit integer not null default 0,
  add column if not exists story_boost_until timestamptz,
  add column if not exists story_tank integer not null default 100;

alter table public.ledger drop constraint if exists ledger_currency_check;
alter table public.ledger add constraint ledger_currency_check check (currency in
  ('coins','sparks','exp','wp_exp','case_normal','case_stylish','case_premium','farm_v1','farm_v2','farm_v3','farm_v4',
   'power','boost_min'));

create or replace function wt_private.save(p public.players) returns public.players
language plpgsql set search_path = '' as $$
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
    last_seen_at = now()
  where id = p.id;
  return p;
end $$;

-- 2. Farms are closed: every farm is paid back at its price, plus what it had collected.
do $$
declare r public.players; refund bigint;
begin
  for r in select * from public.players
            where coalesce((farms->>'v1')::int, 0) + coalesce((farms->>'v2')::int, 0)
                + coalesce((farms->>'v3')::int, 0) + coalesce((farms->>'v4')::int, 0) > 0 loop
    refund := coalesce((r.farms->>'v1')::int, 0) * 750 + coalesce((r.farms->>'v2')::int, 0) * 3750
            + coalesce((r.farms->>'v3')::int, 0) * 11250 + coalesce((r.farms->>'v4')::int, 0) * 37500
            + wt_private.farm_pending(r);
    update public.players set coins = coins + refund, farms = '{}'::jsonb, last_farm_claim = now() where id = r.id;
    perform wt_private.log(r.id, 'coins', refund, 'farm_refund');
  end loop;
end $$;

-- 3. Rewards. New kinds: power (% of Сила), boost_min (minutes of x2 regen).
--    Old kinds still handed out by old data become story rewards: a farm is power, the EXP boost is the regen boost.
create or replace function wt_private.give(p public.players, p_type text, p_amount integer, p_reason text)
returns public.players language plpgsql set search_path = '' as $$
declare k text;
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

-- The story page takes the power the server handed out and adds it to the player's Сила.
create or replace function public.story_claim_power() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); n int;
begin
  n := p.story_power_credit;
  p.story_power_credit := 0;
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('power', n));
end $$;

-- 4. WordPass: EXP, farms and the EXP boost are now power and the regen boost (same table as src/lib/rewards.ts).
create or replace function wt_private.wp_reward(p_level integer, p_track text)
returns table(kind text, amount integer) language plpgsql immutable set search_path = '' as $$
declare
  t text[][] := array[
    ['coins','50','case_normal','1'],   ['case_normal','1','coins','100'],  ['coins','50','case_stylish','1'],
    ['power','25','case_normal','2'],   ['case_stylish','1','coins','200'], ['coins','75','case_normal','2'],
    ['case_normal','1','power','75'],   ['power','40','case_stylish','2'],  ['coins','100','coins','250'],
    ['case_stylish','1','power','100'], ['coins','100','case_normal','3'],  ['case_normal','1','case_stylish','2'],
    ['power','50','coins','300'],       ['case_normal','2','boost_min','120'], ['case_premium','1','case_premium','1'],
    ['coins','150','case_stylish','2'], ['case_normal','1','coins','400'],  ['power','75','case_premium','1'],
    ['coins','150','case_stylish','3'], ['power','100','power','200'],      ['case_stylish','1','coins','500'],
    ['coins','200','case_premium','1'], ['case_normal','2','power','150'],  ['power','100','case_premium','2'],
    ['case_stylish','2','coins','600'], ['coins','250','case_premium','2'], ['case_normal','3','case_stylish','3'],
    ['power','125','boost_min','360'],  ['case_stylish','2','case_premium','2'], ['case_premium','2','power','300']];
  l int := least(greatest(p_level, 1), 30);
begin
  if p_track = 'vip' then return query select t[l][3], t[l][4]::int;
  else return query select t[l][1], t[l][2]::int; end if;
end $$;

-- 5. Gifts from Baba Zina (the calendar): odd days Сила, even days TIME, parcels on 7/14/21/28+.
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
    when d % 2 = 1 then 'power'
    else 'coins' end;
  amount := case kind
    when 'power' then 10 * floor(1 + 4 * power(random(), 2))     -- 10..40 %
    when 'coins' then floor(20 + (151 - 20) * power(random(), 2))
    else 1 end;
  p.calendar_claimed := p.calendar_claimed || d;
  p := wt_private.give(p, kind, amount, 'calendar');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('day', d, 'rewardType', kind, 'amount', amount));
end $$;

-- 6. Parcels from Baba Zina (cases): half Сила, half TIME.
create or replace function public.open_case(p_type text) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', kind, 'amount', amount));
end $$;

-- 7. Shop: no x2 EXP. Story items now really give Сила.
create or replace function public.shop_buy(p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
    when 'story_power' then p := wt_private.spend_coins(p, 50,  'shop'); p := wt_private.give(p, 'power', 100, 'shop');
    when 'story_boost' then p := wt_private.spend_coins(p, 150, 'shop'); p := wt_private.give(p, 'boost_min', 30, 'shop');
    when 'story_tank' then
      if p.story_tank >= 200 then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 1000, 'shop'); p.story_tank := 200;
    else raise exception 'BAD_ITEM';
  end case;
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

-- 8. Quests: story progress instead of the global level; no farm quests. Rewards: TIME and Сила (p, in %).
create or replace function wt_private.quest_values(p public.players) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'days_online',    coalesce((p.stats->>'days_online')::int, 1),
    'story_eps',      p.story_eps,
    'wp_level',       wt_private.wp_level(p.wp_exp),
    'pair_level',     coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'pairs'), 1),
    'tf_level',       coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'tf'), 1),
    'rush_rounds',    coalesce((select max(level) from public.player_progress where player_id = p.id and mode = 'rush'), 1),
    'tower_height',   coalesce((p.stats->>'max_tower')::int, 0),
    'ninja_combo',    coalesce((p.stats->>'max_ninja_combo')::int, 0),
    'invite_friends', p.referrals_count
  )
$$;

create or replace function wt_private.quest_stages(p_quest text) returns jsonb
language sql immutable set search_path = '' as $$
  select (jsonb_build_object(
    'days_online',    '[{"goal":7,"c":50,"p":50},{"goal":14,"c":150,"p":100},{"goal":30,"c":500,"p":200}]'::jsonb,
    'story_eps',      '[{"goal":3,"c":50,"p":50},{"goal":10,"c":150,"p":100},{"goal":20,"c":300,"p":150},{"goal":30,"c":500,"p":200},{"goal":50,"c":1000,"p":300}]'::jsonb,
    'wp_level',       '[{"goal":10,"c":100,"p":50},{"goal":20,"c":250,"p":100},{"goal":30,"c":500,"p":200}]'::jsonb,
    'pair_level',     '[{"goal":50,"c":75,"p":50},{"goal":100,"c":200,"p":100},{"goal":150,"c":450,"p":150},{"goal":200,"c":1000,"p":200}]'::jsonb,
    'tf_level',       '[{"goal":25,"c":50,"p":50},{"goal":75,"c":175,"p":100},{"goal":150,"c":400,"p":150},{"goal":250,"c":1000,"p":200}]'::jsonb,
    'rush_rounds',    '[{"goal":10,"c":75,"p":50},{"goal":20,"c":200,"p":100},{"goal":30,"c":500,"p":200}]'::jsonb,
    'tower_height',   '[{"goal":10,"c":50,"p":50},{"goal":25,"c":125,"p":100},{"goal":50,"c":300,"p":150},{"goal":75,"c":600,"p":200}]'::jsonb,
    'ninja_combo',    '[{"goal":20,"c":50,"p":50},{"goal":40,"c":150,"p":100},{"goal":60,"c":400,"p":200}]'::jsonb,
    'invite_friends', '[{"goal":1,"c":100,"p":100},{"goal":5,"c":250,"p":150},{"goal":10,"c":500,"p":200},{"goal":25,"c":1250,"p":300}]'::jsonb
  ))->p_quest
$$;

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
  p := wt_private.give(p, 'power', (stage->>'p')::int, 'quest:' || p_quest);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('coins', (stage->>'c')::int, 'power', (stage->>'p')::int));
end $$;

-- 9. Reminders: no farm; a nudge to the next episode instead.
create or replace function public.internal_notify_candidates(p_limit int default 500)
returns table (player_id uuid, tg_id bigint, lang text, kind text, streak int, name text)
language sql stable security definer set search_path = '' as $$
  with base as (
    select p.*, (now() at time zone 'utc')::date as today,
           to_char(now() at time zone 'utc', 'YYYY-FMMM') as month_key,
           extract(day from now() at time zone 'utc')::int as dom,
           coalesce(p.last_played_date, (p.created_at at time zone 'utc')::date) as last_seen
      from public.players p
     where p.tg_id is not null and p.notify_enabled and not p.bot_blocked
  )
  select b.id, b.tg_id, case when b.ui_lang = 'uk' then 'uk' else 'ru' end,
         case
           when b.streak > 0 and b.last_played_date = b.today - 1 then 'streak'
           when b.story_eps < wt_private.story_released() and b.last_seen >= b.today - 3 then 'story'
           when b.calendar_month <> b.month_key or not (b.dom = any(b.calendar_claimed)) then 'gift'
           else 'comeback'
         end,
         b.streak, coalesce(b.display_name, b.username)
    from base b
   where b.last_played_date is distinct from b.today
     and b.last_seen >= b.today - 30
     and (b.last_notified_at is null
          or b.last_notified_at < now() - case when b.last_seen >= b.today - 7 then interval '20 hours' else interval '68 hours' end)
   order by b.last_seen desc
   limit p_limit
$$;

-- 10. Retired: the farm, Second Pulse and Brain Clicker. Nobody can call them any more.
do $$
declare f text;
begin
  foreach f in array array[
    'farm_claim()', 'farm_buy(text)', 'brain_tap(integer)', 'brain_boss(boolean)', 'brain_exchange()',
    'event_state()', 'event_tap(integer)', 'event_collect()', 'event_upgrade(text)', 'event_claim(integer)'
  ] loop
    if to_regprocedure('public.' || f) is not null then
      execute format('revoke all on function public.%s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;

revoke all on function public.story_claim_power() from public, anon;
grant execute on function public.story_claim_power() to authenticated;
revoke all on all functions in schema wt_private from public, anon, authenticated;

-- 11. Texts
insert into public.ui_strings (key, lang, text) values
  ('r_power', 'ru', '{n}% силы'), ('r_power', 'uk', '{n}% сили'),
  ('r_boost_min', 'ru', 'x2 сила {n} мин'), ('r_boost_min', 'uk', 'x2 сила {n} хв'),
  ('r_case_normal', 'ru', 'ПОСЫЛКА'), ('r_case_normal', 'uk', 'ПОСИЛКА'),
  ('r_case_stylish', 'ru', 'БОЛЬШАЯ ПОСЫЛКА'), ('r_case_stylish', 'uk', 'ВЕЛИКА ПОСИЛКА'),
  ('r_case_premium', 'ru', 'ПОСЫЛКА С ПИРОЖКАМИ'), ('r_case_premium', 'uk', 'ПОСИЛКА З ПИРІЖКАМИ'),
  ('q_story_title', 'ru', 'ВНУК В ДОРОГЕ'), ('q_story_title', 'uk', 'ОНУК У ДОРОЗІ'),
  ('q_story_desc', 'ru', 'Проходи эпизоды истории.'), ('q_story_desc', 'uk', 'Проходь епізоди історії.'),
  ('quest_task_story', 'ru', 'Пройти {goal} эпизодов'), ('quest_task_story', 'uk', 'Пройти {goal} епізодів'),
  ('story_power_claimed', 'ru', '+{n}% силы от бабы Зины'), ('story_power_claimed', 'uk', '+{n}% сили від баби Зіни'),
  ('farm_refund_note', 'ru', 'Ферм больше нет. Мы вернули тебе TIME за них.'),
  ('farm_refund_note', 'uk', 'Ферм більше немає. Ми повернули тобі TIME за них.'),
  ('tab_story', 'ru', 'История'), ('tab_story', 'uk', 'Історія'),
  ('tab_lessons', 'ru', 'Уроки'), ('tab_lessons', 'uk', 'Уроки'),
  ('home_gifts', 'ru', 'Гостинцы'), ('home_gifts', 'uk', 'Гостинці'),
  ('home_quests', 'ru', 'Задания'), ('home_quests', 'uk', 'Завдання'),
  ('home_parcels', 'ru', 'Посылки'), ('home_parcels', 'uk', 'Посилки'),
  ('gifts_title', 'ru', 'Гостинцы от бабы Зины'), ('gifts_title', 'uk', 'Гостинці від баби Зіни'),
  ('gifts_desc', 'ru', 'Каждый день баба Зина что-то передаёт. Не пропускай!'),
  ('gifts_desc', 'uk', 'Щодня баба Зіна щось передає. Не пропускай!'),
  ('gifts_banner_title', 'ru', 'Гостинцы от бабы Зины'), ('gifts_banner_title', 'uk', 'Гостинці від баби Зіни'),
  ('gifts_banner_desc', 'ru', 'Заходи каждый день: баба Зина что-то передала'),
  ('gifts_banner_desc', 'uk', 'Заходь щодня: баба Зіна щось передала'),
  ('gifts_parcel_added', 'ru', '+1 посылка'), ('gifts_parcel_added', 'uk', '+1 посилка'),
  ('reward_power', 'ru', 'СИЛА'), ('reward_power', 'uk', 'СИЛА'),
  ('parcels_title', 'ru', 'Посылки от бабы Зины'), ('parcels_title', 'uk', 'Посилки від баби Зіни'),
  ('parcels_desc', 'ru', 'Внутри сила для истории или TIME'), ('parcels_desc', 'uk', 'Всередині сила для історії або TIME'),
  ('parcel_normal', 'ru', 'Посылка'), ('parcel_normal', 'uk', 'Посилка'),
  ('parcel_stylish', 'ru', 'Большая посылка'), ('parcel_stylish', 'uk', 'Велика посилка'),
  ('parcel_premium', 'ru', 'Посылка с пирожками'), ('parcel_premium', 'uk', 'Посилка з пиріжками'),
  ('shop_desc_parcel_normal', 'ru', 'Сила или TIME внутри'), ('shop_desc_parcel_normal', 'uk', 'Сила або TIME всередині'),
  ('shop_desc_parcel_stylish', 'ru', 'Больше силы или TIME'), ('shop_desc_parcel_stylish', 'uk', 'Більше сили або TIME'),
  ('shop_desc_parcel_premium', 'ru', 'Самая щедрая посылка'), ('shop_desc_parcel_premium', 'uk', 'Найщедріша посилка'),
  ('shop_ok_parcel', 'ru', 'ПОСЫЛКА {icon} ЖДЁТ ТЕБЯ'), ('shop_ok_parcel', 'uk', 'ПОСИЛКА {icon} ЧЕКАЄ НА ТЕБЕ'),
  ('shop_parcels_title', 'ru', 'Посылки и статусы'), ('shop_parcels_title', 'uk', 'Посилки та статуси'),
  ('shop_link_parcels', 'ru', 'Посылки'), ('shop_link_parcels', 'uk', 'Посилки'),
  ('shop_link_gifts', 'ru', 'Гостинцы'), ('shop_link_gifts', 'uk', 'Гостинці'),
  ('profile_link_parcels', 'ru', 'Посылки от бабы Зины'), ('profile_link_parcels', 'uk', 'Посилки від баби Зіни'),
  ('profile_link_gifts', 'ru', 'Гостинцы от бабы Зины'), ('profile_link_gifts', 'uk', 'Гостинці від баби Зіни'),
  ('profile_link_quests', 'ru', 'Задания'), ('profile_link_quests', 'uk', 'Завдання'),
  ('err_no_cases', 'ru', 'Таких посылок пока нет'), ('err_no_cases', 'uk', 'Таких посилок поки немає'),
  ('mode_ninja_title', 'ru', 'Ниндзя слов'), ('mode_ninja_title', 'uk', 'Ніндзя слів'),
  ('mode_tower_title', 'ru', 'Башня слов'), ('mode_tower_title', 'uk', 'Вежа слів'),
  ('mode_echo_title', 'ru', 'Эхо'), ('mode_echo_title', 'uk', 'Луна'),
  ('q_tower2_title', 'ru', 'АРХИТЕКТОР'), ('q_tower2_title', 'uk', 'АРХІТЕКТОР'),
  ('q_tower2_desc', 'ru', 'Строй самую высокую башню в Башне слов.'), ('q_tower2_desc', 'uk', 'Будуй найвищу вежу у Вежі слів.'),
  ('q_ninja2_title', 'ru', 'МАСТЕР КАТАНЫ'), ('q_ninja2_title', 'uk', 'МАЙСТЕР КАТАНИ'),
  ('q_ninja2_desc', 'ru', 'Делай большие комбо в Ниндзя слов.'), ('q_ninja2_desc', 'uk', 'Роби великі комбо в Ніндзя слів.'),
  ('quest_task_ninja2', 'ru', 'Сделать комбо x{goal} в Ниндзя слов'), ('quest_task_ninja2', 'uk', 'Зробити комбо x{goal} у Ніндзя слів'),
  ('feed_ninja_combo_z', 'ru', 'Оформил комбо <span class="feed-val">x{val}</span> в Ниндзя слов!'),
  ('feed_ninja_combo_z', 'uk', 'Оформив комбо <span class="feed-val">x{val}</span> у Ніндзя слів!'),
  ('feed_echo_lvl_z', 'ru', 'Дошёл до <span class="feed-val">{val}</span> уровня в Эхо!'),
  ('feed_echo_lvl_z', 'uk', 'Дійшов до <span class="feed-val">{val}</span> рівня в Луні!'),
  ('ninja_rule3_z', 'ru', 'За игру: <span>TIME</span> и <span>+15% силы</span> для истории.'),
  ('ninja_rule3_z', 'uk', 'За гру: <span>TIME</span> і <span>+15% сили</span> для історії.'),
  ('echo_rule3_z', 'ru', 'Угадай 5 слов и получи <span>силу</span> для истории.'),
  ('echo_rule3_z', 'uk', 'Вгадай 5 слів і отримай <span>силу</span> для історії.'),
  ('settings_notify_hint', 'ru', 'Раз в день: баба Зина напомнит про серию, гостинец и новый эпизод'),
  ('settings_notify_hint', 'uk', 'Раз на день: баба Зіна нагадає про серію, гостинець і новий епізод'),
  ('pack_2_desc', 'ru', 'Хватит на посылки и силу'), ('pack_2_desc', 'uk', 'Вистачить на посилки та силу'),
  ('pack_4_desc', 'ru', 'Для бака 200% и роли'), ('pack_4_desc', 'uk', 'Для бака 200% і ролі'),
  ('topup_starter_desc', 'ru', '8000 ⏳ + 2 большие посылки + x2 сила на сутки. ТОЛЬКО 1 РАЗ!'),
  ('topup_starter_desc', 'uk', '8000 ⏳ + 2 великі посилки + x2 сила на добу. ЛИШЕ 1 РАЗ!')
on conflict (key, lang) do update set text = excluded.text;
