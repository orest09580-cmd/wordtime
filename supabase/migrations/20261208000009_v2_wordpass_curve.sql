-- Word Pass: every finished game round gives +10 WP XP on top of its EXP, and the first levels come fast.
-- XP per level: 30, 40, 50 … +10 each level, capped at 300 (was 100 ×9, 200 ×10, 300 ×10).

create or replace function wt_private.wp_need(p_level int) returns int
language sql immutable set search_path = '' as $$ select least(20 + 10 * greatest(p_level, 1), 300) $$;

create or replace function wt_private.wp_level(p_wp_exp integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare lvl int := 1; rest int := coalesce(p_wp_exp, 0); req int;
begin
  while lvl < 30 loop
    req := wt_private.wp_need(lvl);
    exit when rest < req;
    rest := rest - req; lvl := lvl + 1;
  end loop;
  return lvl;
end $$;

create or replace function wt_private.add_exp(p public.players, p_amount integer, p_reason text, p_wp boolean default true)
returns public.players language plpgsql set search_path = '' as $$
declare old_wp int := wt_private.wp_level(p.wp_exp); new_wp int; earned int;
  is_round boolean := p_reason like 'level\_%' or p_reason in ('rush', 'tower', 'ninja');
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

insert into public.ui_strings (key, lang, text) values
  ('wp_ready', 'ru', 'Награды ждут: {n}'), ('wp_ready', 'uk', 'Нагороди чекають: {n}')
on conflict (key, lang) do update set text = excluded.text;
