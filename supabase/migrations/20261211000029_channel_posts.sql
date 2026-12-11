-- 2026-12-11 (Orest): queue of posts for the Telegram channel «Баба Зина | WordTime».
-- A row = one post: picture + HTML caption, optionally a quiz right after it. The bot (admin of the channel) posts it at post_at.
-- Channel address: public.bot_settings key 'channel' (e.g. '@babazina_wordtime' or the numeric id).
create table if not exists public.channel_posts (
  id bigint generated always as identity primary key,
  post_at timestamptz not null,
  title text not null,                 -- for us only: what the post is
  photo_url text,
  caption text not null default '',    -- Telegram HTML, up to 1024 visible chars with a photo
  poll jsonb,                          -- {"question":…, "options":[…], "correct":1, "explanation":…} -> quiz after the post
  sent_at timestamptz,
  message_id bigint,
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists channel_posts_due on public.channel_posts (post_at) where sent_at is null;
alter table public.channel_posts enable row level security;
-- No policies: only the edge function (service role) reads it.

-- Every 5 minutes: if something is due, wake the function `channel-post` (nothing is called when the queue is empty).
select cron.schedule('channel-post', '*/5 * * * *', $cron$
  select net.http_post(
    url := 'https://byyscovhwjmjbjooqolc.supabase.co/functions/v1/channel-post',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
  where exists (select 1 from public.channel_posts where sent_at is null and attempts < 3 and post_at <= now());
$cron$);
