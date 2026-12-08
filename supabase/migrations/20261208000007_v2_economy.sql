-- Economy rebalance:
--  * playing now also earns TIME: 4 TIME for every 10 EXP from games (a 5-word level gives 2 TIME);
--  * cases pay out much more, so a case is worth roughly what it costs, with rare jackpots;
--  * daily calendar rewards are no longer halved;
--  * referral bonuses are set in auth-telegram (inviter 300, new player 100).

create or replace function wt_private.add_exp(p public.players, p_amount int, p_reason text, p_wp boolean default true)
returns public.players language plpgsql set search_path = '' as $$
declare old_wp int := wt_private.wp_level(p.wp_exp); new_wp int; earned int;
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
  -- TIME for playing (not for EXP that came from cases, quests, calendar or the spark exchange).
  if p_reason like 'level\_%' or p_reason in ('rush', 'tower', 'ninja', 'review') then
    earned := ceil(p_amount * 0.4)::int;
    p.coins := p.coins + earned;
    perform wt_private.log(p.id, 'coins', earned, 'play:' || p_reason);
  end if;
  return p;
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
    ('normal',  'exp', 30, 121),   ('normal',  'coins', 60, 401),   ('normal',  'sparks', 1000, 6001),
    ('stylish', 'exp', 100, 351),  ('stylish', 'coins', 200, 1201), ('stylish', 'sparks', 4000, 18001),
    ('premium', 'exp', 250, 901),  ('premium', 'coins', 500, 3001), ('premium', 'sparks', 10000, 45001)
  ) as x(c, k, lo, hi) where x.c = p_type and x.k = kind;
  -- Mostly modest prizes, sometimes a jackpot near the top of the range.
  amount := floor(lo + (hi - lo) * power(random(), 2.5));

  p := wt_private.give(p, kind, amount, 'open_case');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', kind, 'amount', amount));
end $$;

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
  amount := case kind
    when 'exp'    then floor(10  + (41 - 10)    * power(random(), 2))
    when 'coins'  then floor(20  + (151 - 20)   * power(random(), 2))
    when 'sparks' then floor(300 + (3001 - 300) * power(random(), 2))
    else 1 end;

  p.calendar_claimed := p.calendar_claimed || d;
  p := wt_private.give(p, kind, amount, 'calendar');
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('day', d, 'rewardType', kind, 'amount', amount));
end $$;
