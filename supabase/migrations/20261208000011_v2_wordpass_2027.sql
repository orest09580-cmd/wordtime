-- WordPass 2027 (winter season, ends 2 Jan 2027 at midnight Berlin time).
--     XP per level 30, 50, 70 … (+20), 8 990 in total. Only game rounds and review give WP XP.
create or replace function wt_private.wp_season_end() returns timestamptz
language sql immutable set search_path = '' as $$ select timestamptz '2027-01-02 23:00:00+00' $$;

create or replace function wt_private.wp_need(p_level int) returns int
language sql immutable set search_path = '' as $$ select least(10 + 20 * greatest(p_level, 1), 600) $$;

create or replace function wt_private.wp_reward(p_level integer, p_track text)
returns table(kind text, amount integer) language plpgsql immutable set search_path = '' as $$
declare
  t text[][] := array[
    ['coins','50','case_normal','1'],   ['case_normal','1','coins','100'],  ['coins','50','case_stylish','1'],
    ['exp','50','case_normal','2'],     ['case_stylish','1','coins','200'], ['coins','75','case_normal','2'],
    ['case_normal','1','exp','150'],    ['exp','75','case_stylish','2'],    ['coins','100','coins','250'],
    ['case_stylish','1','farm_v1','1'], ['coins','100','case_normal','3'],  ['case_normal','1','case_stylish','2'],
    ['exp','100','coins','300'],        ['case_normal','2','boost_exp_hours','2'], ['case_premium','1','case_premium','1'],
    ['coins','150','case_stylish','2'], ['case_normal','1','coins','400'],  ['exp','150','case_premium','1'],
    ['coins','150','case_stylish','3'], ['farm_v1','1','farm_v2','1'],      ['case_stylish','1','coins','500'],
    ['coins','200','case_premium','1'], ['case_normal','2','exp','300'],    ['exp','200','case_premium','2'],
    ['case_stylish','2','coins','600'], ['coins','250','case_premium','2'], ['case_normal','3','case_stylish','3'],
    ['exp','250','boost_exp_hours','6'],['case_stylish','2','case_premium','2'], ['case_premium','2','farm_v3','1']];
  l int := least(greatest(p_level, 1), 30);
begin
  if p_track = 'vip' then return query select t[l][3], t[l][4]::int;
  else return query select t[l][1], t[l][2]::int; end if;
end $$;

create or replace function public.wp_claim(p_level integer, p_track text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me(); r record;
begin
  if now() >= wt_private.wp_season_end() then raise exception 'SEASON_OVER'; end if;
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

insert into public.ui_strings (key, lang, text) values
  ('wp_winter_desc', 'ru', 'Зимний сезон'), ('wp_winter_desc', 'uk', 'Зимовий сезон'),
  ('wp_season_left', 'ru', 'До конца сезона: {d} д {h} ч'), ('wp_season_left', 'uk', 'До кінця сезону: {d} д {h} год'),
  ('wp_season_over', 'ru', 'Сезон завершён'), ('wp_season_over', 'uk', 'Сезон завершено'),
  ('wp_home_desc', 'ru', 'Зимний сезон до 2 января'), ('wp_home_desc', 'uk', 'Зимовий сезон до 2 січня'),
  ('err_season_over', 'ru', 'Сезон WordPass завершён'), ('err_season_over', 'uk', 'Сезон WordPass завершено')
on conflict (key, lang) do update set text = excluded.text;

-- WP XP comes only from game rounds and review, and stops when the season ends.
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
  if p_wp and (is_round or p_reason = 'review') and now() < wt_private.wp_season_end() then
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

