-- Energy drinks (Orest, 2026-12-11). Power (Сила) stays 0–100%, but rewards no longer pour straight into it:
-- they used to burn above 100% («800% силы» from a day of gifts went nowhere). Now every reward that was «N% силы»
-- becomes energy drinks (N/10, rounded up) that the player keeps and drinks later: one drink = +10% power,
-- only while power is below 100%. A finished lesson gives 1 drink instead of +10%.
-- Rewards on the server still say 'power' in % (wt_private.give, quests, parcels, gifts, WordPass, shop):
-- they collect in players.story_power_credit as before and turn into drinks when the save is loaded.
begin;

alter table public.story_saves add column if not exists drinks int not null default 0 check (drinks >= 0);

create or replace function wt_private.story_put(s public.story_saves) returns public.story_saves
language plpgsql set search_path = '' as $$
begin
  update public.story_saves set power = s.power, seen_at = s.seen_at, regen_carry_ms = s.regen_carry_ms, keys = s.keys,
    drinks = s.drinks, done = s.done, meters = s.meters, current_ep = s.current_ep, ep_started_at = s.ep_started_at,
    ep_snapshot = s.ep_snapshot, updated_at = now()
  where player_id = s.player_id;
  return s;
end $$;

-- Power from the shop, gifts, parcels, quests and WordPass (in %) becomes drinks: 10% = 1 drink, rounded up.
create or replace function wt_private.story_take_credit(p public.players, s public.story_saves) returns public.story_saves
language plpgsql set search_path = '' as $$
begin
  if coalesce(p.story_power_credit, 0) > 0 then
    s.drinks := s.drinks + ceil(p.story_power_credit / 10.0)::int;
    update public.players set story_power_credit = 0 where id = p.id;
  end if;
  return s;
end $$;

create or replace function wt_private.story_json(s public.story_saves, p_extra jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('story', jsonb_build_object(
    'power', s.power, 'keys', s.keys, 'drinks', s.drinks, 'done', to_jsonb(s.done), 'meters', s.meters, 'current', s.current_ep,
    'regenCarry', s.regen_carry_ms, 'seenAt', (extract(epoch from s.seen_at) * 1000)::bigint,
    'serverNow', (extract(epoch from clock_timestamp()) * 1000)::bigint)) || p_extra
$$;

-- A finished lesson: +1 key (2 under «Ключи x2») and +1 energy drink.
create or replace function wt_private.story_lesson(p public.players) returns jsonb
language plpgsql set search_path = '' as $$
declare s public.story_saves := wt_private.story_row(p); k int;
begin
  s := wt_private.story_settle(s, p.story_boost_until);
  k := case when p.keys_boost_until > now() then 2 else 1 end;
  s.keys := s.keys + k;
  s.drinks := s.drinks + 1;
  perform wt_private.story_put(s);
  return jsonb_build_object('story_keys', k, 'story_drinks', 1, 'story_power', 0);
end $$;

-- story_sync reports how many drinks just arrived from rewards ('credited', in drinks now).
create or replace function public.story_sync(p_import jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); s public.story_saves; fresh boolean; before int;
begin
  fresh := not exists (select 1 from public.story_saves where player_id = p.id);
  s := wt_private.story_row(p);
  if fresh and p_import is not null and jsonb_typeof(p_import) = 'object' then
    s.meters := wt_private.story_meters(p_import);
    s.keys := least(greatest(coalesce((p_import->>'keys')::numeric, 0), 0), 30)::int;
  end if;
  s := wt_private.story_settle(s, p.story_boost_until);
  before := s.drinks;
  s := wt_private.story_take_credit(p, s);
  perform wt_private.story_put(s);
  return wt_private.story_json(s, jsonb_build_object('credited', s.drinks - before));
end $$;

-- Drinks one energy drink: +10% power, only while power is below 100%.
create or replace function public.story_drink() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); s public.story_saves;
begin
  s := wt_private.story_row(p);
  s := wt_private.story_settle(s, p.story_boost_until);
  s := wt_private.story_take_credit(p, s);
  if s.drinks <= 0 then perform wt_private.story_put(s); raise exception 'NO_DRINKS'; end if;
  if s.power >= 100 then perform wt_private.story_put(s); raise exception 'POWER_FULL'; end if;
  s.drinks := s.drinks - 1;
  s.power := least(100, s.power + 10);
  if s.power >= 100 then s.regen_carry_ms := 0; end if;
  perform wt_private.story_put(s);
  return wt_private.story_json(s);
end $$;
revoke all on function public.story_drink() from public, anon;
grant execute on function public.story_drink() to authenticated;

-- Owner's test button: +50 keys, +10 drinks and full power.
create or replace function public.story_dev_refill() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); s public.story_saves;
begin
  if p.tg_id is distinct from 603628462 then raise exception 'FORBIDDEN'; end if;
  s := wt_private.story_row(p);
  s.power := 100; s.regen_carry_ms := 0; s.keys := s.keys + 50; s.drinks := s.drinks + 10; s.seen_at := clock_timestamp();
  perform wt_private.story_put(s);
  return wt_private.story_json(s);
end $$;

insert into public.ui_strings (key, lang, text) values
  ('r_drinks', 'ru', 'Энергетики ×{n}'),
  ('r_drinks', 'uk', 'Енергетики ×{n}'),
  ('reward_drinks', 'ru', 'ЭНЕРГЕТИКИ'),
  ('reward_drinks', 'uk', 'ЕНЕРГЕТИКИ'),
  ('story_drinks_claimed', 'ru', '+{n} ⚡ энергетиков от бабы Зины'),
  ('story_drinks_claimed', 'uk', '+{n} ⚡ енергетиків від баби Зіни'),
  ('err_no_drinks', 'ru', 'Энергетиков нет. Пройди урок!'),
  ('err_no_drinks', 'uk', 'Енергетиків немає. Пройди урок!'),
  ('err_power_full', 'ru', 'Сила уже полная'),
  ('err_power_full', 'uk', 'Сила вже повна')
on conflict (key, lang) do update set text = excluded.text;

commit;
