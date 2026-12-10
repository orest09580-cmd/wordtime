-- 2026-12-10 (Orest): a player who dropped the story half-way gets Zina's «ты куда пропал?» (kind 'midstory').
-- Half-way = in the middle of a chapter, or left / lost an episode in the last 3 days (public.story_events, migration 026).
-- A burning streak still comes first; everything else stays as before.
create or replace function public.internal_notify_candidates(p_limit integer default 500)
 returns table(player_id uuid, tg_id bigint, lang text, kind text, streak integer, name text)
 language sql
 stable security definer
 set search_path to ''
as $function$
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
           when b.story_eps < wt_private.story_released() and b.last_seen >= b.today - 7
                and (b.story_eps % 10 <> 0
                     or exists (select 1 from public.story_events e
                                 where e.player_id = b.id and e.kind in ('leave', 'lost') and e.created_at > now() - interval '3 days')) then 'midstory'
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
$function$;
