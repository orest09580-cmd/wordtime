-- 2026-12-10 (Orest): where do players drop the story? One row per episode opened, left half-way, lost or finished.
-- Read it with:  select ep, kind, count(*), round(avg(step)) from public.story_events group by 1, 2 order by 1, 2;

create table if not exists public.story_events (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  ep text not null,
  kind text not null check (kind in ('open', 'leave', 'lost', 'finish')),
  step int not null default 0,
  total int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists story_events_ep_idx on public.story_events (ep, kind);
create index if not exists story_events_player_idx on public.story_events (player_id, created_at);
alter table public.story_events enable row level security;
-- No policies: players write only through story_track below, and nobody reads it from the app.

create or replace function public.story_track(p_ep text, p_kind text, p_step int default 0, p_total int default 0)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare me uuid := auth.uid();
begin
  if me is null or p_kind not in ('open', 'leave', 'lost', 'finish') or length(p_ep) > 20 then return; end if;
  if not exists (select 1 from wt_private.story_episodes where id = p_ep) then return; end if;
  if not exists (select 1 from public.players where id = me) then return; end if;
  -- At most 60 events a player per hour: enough for real play, useless for spam.
  if (select count(*) from public.story_events where player_id = me and created_at > now() - interval '1 hour') >= 60 then return; end if;
  insert into public.story_events (player_id, ep, kind, step, total)
  values (me, p_ep, p_kind, greatest(0, least(coalesce(p_step, 0), 500)), greatest(0, least(coalesce(p_total, 0), 500)));
end $function$;
revoke all on function public.story_track(text, text, int, int) from public, anon;
grant execute on function public.story_track(text, text, int, int) to authenticated;

