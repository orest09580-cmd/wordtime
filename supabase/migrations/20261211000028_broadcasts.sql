-- 2026-12-11 (Orest): one-off messages from the bot to every player's private chat (first one: «ВНУЧЕК!!! СНЕГ ВЫПАЛ!!!»).
-- A row = one message (Russian and Ukrainian text, picture, button). Sent by the edge function `broadcast`:
-- mode=test goes only to Orest, mode=all to everyone who has the bot and notifications on, once per row.
create table if not exists public.broadcasts (
  id bigint generated always as identity primary key,
  text_ru text not null,
  text_uk text not null,
  photo_url text,
  button_ru text not null default '▶ Открыть игру',
  button_uk text not null default '▶ Відкрити гру',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  sent int not null default 0,
  blocked int not null default 0
);
alter table public.broadcasts enable row level security;
-- No policies: only the edge function (service role) reads it.
