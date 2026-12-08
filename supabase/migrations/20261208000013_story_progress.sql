-- Story mode «Ба, я доехал!» replaces levels as the measure of progress.
-- story_eps: episodes the player has finished, across chapters. Games open, pets and the leaderboard follow it.

alter table public.players add column if not exists story_eps int not null default 0 check (story_eps >= 0);
create index if not exists players_story_rank on public.players (story_eps desc, created_at);

-- Episodes released so far (chapter 1 has 10). Raise it when a chapter ships.
create or replace function wt_private.story_released() returns int language sql immutable as $$ select 10 $$;

-- The client reports how many episodes are done; progress only moves forward and never past what is released.
create or replace function public.story_progress(p_eps int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  target int := least(greatest(p_eps, 0), wt_private.story_released());
begin
  if target > p.story_eps then
    -- One step at a time: an episode takes minutes, so a big jump in one call is not a real playthrough.
    target := least(target, p.story_eps + 1);
    p.story_eps := target;
    perform wt_private.feed(p, 'story_ep', target::text);
    p := wt_private.touch_day(p);
    p := wt_private.save(p);
    -- wt_private.save writes a fixed list of columns, so the new one is written here.
    update public.players set story_eps = target where id = p.id;
  end if;
  return wt_private.result(p);
end $$;
grant execute on function public.story_progress(int) to authenticated;

-- Leaderboard by story progress. `level` stays in the result for older clients.
drop function if exists public.leaderboard(int);
create function public.leaderboard(p_limit int default 50)
returns table (username text, display_name text, title text, role text, level int, story_eps int, photo_url text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.username::text, p.display_name, p.title, p.role, p.level, p.story_eps, p.photo_url, p.created_at
  from public.players p order by p.story_eps desc, p.level desc, p.created_at limit least(greatest(p_limit, 1), 100)
$$;
grant execute on function public.leaderboard(int) to authenticated;

-- Neon Ninja opened at level 25; now it opens after episode 6.
create or replace function public.finish_ninja(p_hits integer, p_max_combo integer, p_duration_sec integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  hits int := least(greatest(p_hits, 0), greatest(p_duration_sec, 0) / 3 + 1, 400);
  combo int := least(greatest(p_max_combo, 0), hits);
  gained int;
begin
  -- Players who reached level 25 before the switch keep it.
  if p.story_eps < 6 and p.level < 25 then raise exception 'LEVEL_REQUIRED'; end if;
  p := wt_private.throttle(p, 'ninja', 3);
  gained := hits * case when wt_private.exp_boosted(p) then 4 else 2 end;
  p := wt_private.add_exp(p, gained, 'ninja');
  p := wt_private.touch_day(p);
  p := wt_private.stat_max(p, 'max_ninja_combo', combo);
  if combo >= 10 then perform wt_private.feed(p, 'ninja_combo', (combo / 10 * 10)::text); end if;
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('exp', gained));
end $$;

-- Texts for the screens that now count episodes instead of levels.
insert into public.ui_strings (key, lang, text) values
  ('story_power_gain', 'ru', '+{n}% силы для истории 💪'), ('story_power_gain', 'uk', '+{n}% сили для історії 💪'),
  ('mode_from_ep', 'ru', 'Откроется после эпизода {n}'), ('mode_from_ep', 'uk', 'Відкриється після епізоду {n}'),
  ('ninja_req_ep', 'ru', 'ОТКРОЕТСЯ ПОСЛЕ ЭПИЗОДА 6'), ('ninja_req_ep', 'uk', 'ВІДКРИЄТЬСЯ ПІСЛЯ ЕПІЗОДУ 6'),
  ('lb_eps', 'ru', 'эп.'), ('lb_eps', 'uk', 'еп.'),
  ('pf_story_prog', 'ru', 'Глава {c} · {n} из {m} эпизодов'), ('pf_story_prog', 'uk', 'Розділ {c} · {n} з {m} епізодів'),
  ('pf_next_pet_ep', 'ru', 'Новый питомец через {n} эп.'), ('pf_next_pet_ep', 'uk', 'Новий улюбленець через {n} еп.'),
  ('pf_ach_ep', 'ru', 'Эпизод {n}'), ('pf_ach_ep', 'uk', 'Епізод {n}'),
  ('feed_story_ep', 'ru', 'Прошёл <span class="feed-val">{val}</span> эпизод истории!'), ('feed_story_ep', 'uk', 'Пройшов <span class="feed-val">{val}</span> епізод історії!'),
  ('err_level_required', 'ru', 'Пройди больше эпизодов истории'), ('err_level_required', 'uk', 'Пройди більше епізодів історії')
on conflict (key, lang) do update set text = excluded.text;
