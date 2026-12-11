-- Parcels with everything inside (Orest, 2026-12-11: «чтобы всё могло выпадать, а не только TIME и энергетики»).
-- One prize per parcel, drawn by weight from the parcel's table. Kinds (rewardType returned to the app):
--   coins (TIME) · power (energy drinks, in %: 10 = 1 drink) · keys (story keys) · food (+ food, max 100) ·
--   money (£ in the story) · sus (Zina's suspicion goes DOWN by amount) · boost_min (Сила x2) · keys_boost_min (Ключи x2) ·
--   shield_days (Щит огонька) · crate (Ящик энергетиков = 10 drinks each) · case_normal / case_stylish / case_premium (another parcel).
-- Weights and ranges below; the app shows the same list (src/pages/Cases.tsx, LOOT). Bigger parcels: bigger amounts, rarer extras.
begin;

create or replace function public.open_case(p_type text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  p public.players := wt_private.me();
  have int := coalesce((p.cases->>p_type)::int, 0);
  s public.story_saves;
  pick text; amount int; lo int; hi int; rnd float8 := random();
begin
  if p_type not in ('normal', 'stylish', 'premium') then raise exception 'BAD_CASE'; end if;
  if have <= 0 then raise exception 'NO_CASES'; end if;
  p.cases := jsonb_set(p.cases, array[p_type], to_jsonb(have - 1));
  perform wt_private.log(p.id, 'case_' || p_type, -1, 'open_case');

  -- Weighted draw: running sum of weights, first row past rnd * total wins.
  select t.k, t.lo, t.hi into pick, lo, hi from (
    select x.k, x.lo, x.hi, sum(x.w) over (order by x.w desc, x.k) as acc, sum(x.w) over () as tot from (values
    -- parcel     kind              weight  from  to
    ('normal',  'coins',            28,     60,   400),
    ('normal',  'power',            20,     20,   60),
    ('normal',  'keys',             14,     2,    5),
    ('normal',  'food',             8,      30,   60),
    ('normal',  'money',            8,      5,    20),
    ('normal',  'sus',              6,      10,   20),
    ('normal',  'boost_min',        5,      30,   30),
    ('normal',  'keys_boost_min',   4,      30,   30),
    ('normal',  'shield_days',      3,      1,    1),
    ('normal',  'crate',            2,      1,    1),
    ('normal',  'case_normal',      2,      1,    1),

    ('stylish', 'coins',            26,     200,  1200),
    ('stylish', 'power',            18,     50,   150),
    ('stylish', 'keys',             14,     4,    10),
    ('stylish', 'food',             7,      50,   100),
    ('stylish', 'money',            8,      10,   40),
    ('stylish', 'sus',              6,      20,   35),
    ('stylish', 'boost_min',        5,      60,   60),
    ('stylish', 'keys_boost_min',   5,      60,   60),
    ('stylish', 'shield_days',      4,      2,    2),
    ('stylish', 'crate',            3,      1,    1),
    ('stylish', 'case_normal',      3,      1,    2),
    ('stylish', 'case_stylish',     1,      1,    1),

    ('premium', 'coins',            24,     500,  3000),
    ('premium', 'power',            16,     100,  300),
    ('premium', 'keys',             14,     8,    20),
    ('premium', 'food',             5,      100,  100),
    ('premium', 'money',            8,      25,   80),
    ('premium', 'sus',              6,      30,   50),
    ('premium', 'boost_min',        6,      180,  180),
    ('premium', 'keys_boost_min',   6,      120,  120),
    ('premium', 'shield_days',      5,      3,    3),
    ('premium', 'crate',            4,      2,    2),
    ('premium', 'case_stylish',     4,      1,    2),
    ('premium', 'case_premium',     2,      1,    1)
    ) as x(c, k, w, lo, hi) where x.c = p_type
  ) t where t.acc > rnd * t.tot order by t.acc limit 1;
  -- Small amounts are common, big ones rare.
  amount := floor(lo + (hi + 1 - lo) * power(random(), 2.5))::int;
  if amount > hi then amount := hi; end if;

  if pick = 'power' then
    amount := greatest(10, (amount / 10) * 10);
    p := wt_private.give(p, 'power', amount, 'open_case');
  elsif pick = 'crate' then
    p := wt_private.give(p, 'power', amount * 100, 'open_case');
  elsif pick in ('keys', 'food', 'money', 'sus') then
    s := wt_private.story_row(p);
    if pick = 'keys' then
      s.keys := s.keys + amount;
    else
      s.meters := wt_private.story_meters(s.meters || jsonb_build_object(
        'food',  case when pick = 'food'  then least(100, coalesce((s.meters->>'food')::int, 100) + amount) else coalesce((s.meters->>'food')::int, 100) end,
        'money', case when pick = 'money' then coalesce((s.meters->>'money')::int, 0) + amount else coalesce((s.meters->>'money')::int, 0) end,
        'sus',   case when pick = 'sus'   then greatest(0, coalesce((s.meters->>'sus')::int, 0) - amount) else coalesce((s.meters->>'sus')::int, 0) end));
    end if;
    perform wt_private.story_put(s);
  else
    p := wt_private.give(p, pick, amount, 'open_case');
  end if;

  p := wt_private.stat_add(p, 'cases_opened', 1);
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('rewardType', pick, 'amount', amount));
end $$;

insert into public.ui_strings (key, lang, text) values
  ('r_keys', 'ru', 'Ключи ×{n}'),            ('r_keys', 'uk', 'Ключі ×{n}'),
  ('r_food', 'ru', 'Еда +{n}'),              ('r_food', 'uk', 'Їжа +{n}'),
  ('r_money', 'ru', '£{n} внуку'),           ('r_money', 'uk', '£{n} онукові'),
  ('r_sus', 'ru', 'Подозрение −{n}'),        ('r_sus', 'uk', 'Підозра −{n}'),
  ('r_crate', 'ru', 'Ящик энергетиков ×{n}'), ('r_crate', 'uk', 'Ящик енергетиків ×{n}')
on conflict (key, lang) do update set text = excluded.text;

commit;
