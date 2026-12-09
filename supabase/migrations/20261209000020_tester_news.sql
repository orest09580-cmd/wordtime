-- Update news for the testers' Telegram chat.
-- bot_settings: small key/value store for the bot (testers_chat = chat id of the testers' group).
-- tester_news: release notes queued for that chat; the tester-news function posts the unsent ones.
-- Only the service role (Edge Functions) touches them: RLS on, no policies, no grants to app users.
begin;
create table if not exists public.bot_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.tester_news (
  id bigserial primary key,
  text text not null check (length(text) between 1 and 3500),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.bot_settings enable row level security;
alter table public.tester_news enable row level security;
revoke all on public.bot_settings, public.tester_news from anon, authenticated;
revoke all on sequence public.tester_news_id_seq from anon, authenticated;
commit;
