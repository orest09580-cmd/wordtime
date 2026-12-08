-- Daily bot reminders: per-player switch, anti-spam bookkeeping, candidate selection for the notify-daily function,
-- and a pg_cron job that calls it every evening.
create extension if not exists pg_net;
create extension if not exists pg_cron;

alter table public.players
  add column if not exists notify_enabled boolean not null default true,
  add column if not exists bot_blocked boolean not null default false,
  add column if not exists last_notified_at timestamptz;

-- The player turns reminders on or off from Settings. Turning them on also clears a previous "blocked" mark,
-- since the app has just asked Telegram for permission to write.
create or replace function public.set_notify(p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  update public.players
     set notify_enabled = p_on, bot_blocked = case when p_on then false else bot_blocked end
   where id = p.id
  returning * into p;
  return wt_private.result(p);
end $$;
revoke all on function public.set_notify(boolean) from public, anon;
grant execute on function public.set_notify(boolean) to authenticated;

-- Who gets a reminder now, and which one. At most one a day; quieter for players who drifted away; none after 30 days.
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
           when b.calendar_month <> b.month_key or not (b.dom = any(b.calendar_claimed)) then 'gift'
           when (coalesce((b.farms->>'v1')::int,0) + coalesce((b.farms->>'v2')::int,0) + coalesce((b.farms->>'v3')::int,0)
                 + coalesce((b.farms->>'v4')::int,0)) > 0 and b.last_farm_claim < now() - interval '12 hours' then 'farm'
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

create or replace function public.internal_mark_notified(p_sent uuid[], p_blocked uuid[])
returns void language sql security definer set search_path = '' as $$
  update public.players set last_notified_at = now() where id = any(p_sent);
  update public.players set bot_blocked = true where id = any(p_blocked);
$$;

revoke all on function public.internal_notify_candidates(int) from public, anon, authenticated;
revoke all on function public.internal_mark_notified(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.internal_notify_candidates(int) to service_role;
grant execute on function public.internal_mark_notified(uuid[], uuid[]) to service_role;

-- The cron job and the function share a secret kept in Vault (created once by hand: vault.create_secret(<random>, 'notify_secret')).
create or replace function public.internal_check_notify_secret(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'notify_secret' and decrypted_secret = p_secret)
$$;
revoke all on function public.internal_check_notify_secret(text) from public, anon, authenticated;
grant execute on function public.internal_check_notify_secret(text) to service_role;

-- Every evening at 17:00 UTC (18:00 Berlin, 19:00 Kyiv).
select cron.schedule('notify-daily', '0 17 * * *', $cron$
  select net.http_post(
    url := 'https://byyscovhwjmjbjooqolc.supabase.co/functions/v1/notify-daily',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$cron$);
