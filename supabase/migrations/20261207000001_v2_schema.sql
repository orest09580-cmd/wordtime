-- WordTime 2.0 — schema.
-- Note: legacy tables public.promo_codes / used_promocodes / live_feed / words / interface_text / user_progress
-- keep their names; the new tables use different names (promos, promo_redemptions, feed_events, ...).
-- Built next to the legacy tables (user_progress, words, interface_text, ...),
-- which stay untouched until the switch-over.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

-- ─────────────────────────── Languages & i18n ───────────────────────────

create table public.languages (
  code        text primary key check (code ~ '^[a-z]{2,3}$'),  -- ISO 639-1: en, nb, ru, uk ...
  name        text not null,          -- English name
  native_name text not null,          -- name in the language itself
  flag        text,                   -- emoji flag for the UI
  tts_locale  text not null,          -- speechSynthesis locale, e.g. en-US, nb-NO
  is_ui       boolean not null default false,   -- can be used as interface / native language
  is_target   boolean not null default false,   -- can be learned
  sort        int not null default 100
);

insert into public.languages (code, name, native_name, flag, tts_locale, is_ui, is_target, sort) values
  ('en', 'English',    'English',    '🇬🇧', 'en-US', true,  true,  1),
  ('nb', 'Norwegian',  'Norsk (bokmål)', '🇳🇴', 'nb-NO', false, true,  2),
  ('ru', 'Russian',    'Русский',    '🇷🇺', 'ru-RU', true,  false, 10),
  ('uk', 'Ukrainian',  'Українська', '🇺🇦', 'uk-UA', true,  false, 11);

-- Interface texts: one row per (key, language). New language = new rows, no ALTER TABLE.
create table public.ui_strings (
  key  text not null,
  lang text not null references public.languages(code) on update cascade,
  text text not null,
  primary key (key, lang)
);

-- ─────────────────────────── Vocabulary ───────────────────────────
-- Content is concept-based and shared by all target languages:
-- unit → lesson (ord = the "level" number in games, exactly 5 items) → item → item_texts per language.

create table public.units (
  id    int primary key,
  ord   int not null unique,
  slug  text not null unique,
  cefr  text,
  emoji text,
  title jsonb not null default '{}'          -- {"ru": "...", "uk": "..."}
);

create table public.lessons (
  id      int primary key,
  unit_id int not null references public.units(id) on delete cascade,
  ord     int not null unique,               -- global lesson number = game level
  kind    text not null default 'words' check (kind in ('words','phrases','mixed'))
);
create index lessons_unit_idx on public.lessons (unit_id);

create table public.items (
  id        text primary key,                -- e.g. 'u01-001'
  lesson_id int  not null references public.lessons(id) on delete cascade,
  ord       int  not null,
  kind      text not null default 'word' check (kind in ('word','phrase')),
  pos       text,
  emoji     text,
  unique (lesson_id, ord)
);

create table public.item_texts (
  item_id text not null references public.items(id) on delete cascade,
  lang    text not null references public.languages(code) on update cascade,
  text    text not null,
  alt     text[] not null default '{}',      -- accepted variants
  note    text,
  primary key (item_id, lang)
);
create index item_texts_lang_idx on public.item_texts (lang);

-- ─────────────────────────── Players ───────────────────────────

create table public.players (
  id                uuid primary key references auth.users(id) on delete cascade,
  tg_id             bigint unique,
  username          extensions.citext not null unique
                      check (char_length(username) between 2 and 32
                             and username::text = btrim(username::text)
                             and username::text !~ '[[:cntrl:]\u200B-\u200D\uFEFF]'),
  display_name      text check (char_length(display_name) <= 32),
  photo_url         text,
  role              text not null default 'player' check (role in ('player', 'admin')),
  title             text check (title in ('VIP', 'LEGEND')),   -- cosmetic status bought in the shop

  ui_lang           text not null default 'ru' references public.languages(code),
  native_lang       text not null default 'ru' references public.languages(code),
  target_lang       text not null default 'en' references public.languages(code),

  coins             bigint not null default 0 check (coins >= 0),   -- TIME coins
  sparks            bigint not null default 0 check (sparks >= 0),
  exp               int    not null default 0 check (exp >= 0),     -- exp inside current level
  level             int    not null default 1 check (level >= 1),

  wp_exp            int    not null default 0,
  wp_vip            boolean not null default false,
  wp_claimed_free   int[]  not null default '{}',
  wp_claimed_vip    int[]  not null default '{}',

  streak            int    not null default 0,
  streak_freeze     int    not null default 0,
  last_played_date  date,
  boost_exp_until   timestamptz,
  boost_sparks_until timestamptz,

  cases             jsonb  not null default '{"normal":0,"stylish":0,"premium":0}',
  farms             jsonb  not null default '{"v1":0,"v2":0,"v3":0,"v4":0}',
  last_farm_claim   timestamptz not null default now(),
  sparks_farmed     bigint not null default 0,

  calendar_month    text   not null default '',
  calendar_claimed  int[]  not null default '{}',
  claimed_quests    jsonb  not null default '{}',
  stats             jsonb  not null default '{}',  -- records: max_tower, max_ninja_combo, click_power ...
  event_state       jsonb  not null default '{}',  -- Second Pulse event
  starter_bought    boolean not null default false,

  referred_by       uuid references public.players(id) on delete set null,
  referrals_count   int    not null default 0,

  legacy_username   text unique,           -- username in legacy user_progress
  username_changed_at timestamptz,
  created_at        timestamptz not null default now(),
  last_seen_at      timestamptz not null default now()
);
create index players_referred_by_idx on public.players (referred_by);

-- Progress per learned language and game mode.
create table public.player_progress (
  player_id   uuid not null references public.players(id) on delete cascade,
  target_lang text not null references public.languages(code),
  mode        text not null check (mode in ('pairs','rush','echo','tf','ninja','tower','brain')),
  level       int  not null default 1 check (level >= 1),
  best        int  not null default 0,
  progress    int  not null default 0,     -- position inside the level
  updated_at  timestamptz not null default now(),
  primary key (player_id, target_lang, mode)
);

-- Every currency change, for audit and support.
create table public.ledger (
  id         bigint generated always as identity primary key,
  player_id  uuid not null references public.players(id) on delete cascade,
  currency   text not null check (currency in ('coins','sparks','exp','wp_exp','case_normal','case_stylish','case_premium','farm_v1','farm_v2','farm_v3','farm_v4')),
  delta      bigint not null,
  reason     text not null,
  ref        text,
  created_at timestamptz not null default now()
);
create index ledger_player_idx on public.ledger (player_id, created_at desc);

-- Telegram Stars payments (idempotent by charge id).
create table public.payments (
  telegram_charge_id text primary key,
  player_id  uuid references public.players(id) on delete set null,
  pack       text not null,
  stars      int  not null,
  coins      int  not null,
  created_at timestamptz not null default now()
);
create index payments_player_idx on public.payments (player_id);

create table public.promos (
  code          extensions.citext primary key,
  reward_type   text not null,          -- coins | exp | sparks | case_normal | case_stylish | case_premium
  reward_amount int  not null check (reward_amount > 0),
  max_uses      int  not null default 100,
  uses          int  not null default 0,
  active        boolean not null default true,
  expires_at    timestamptz,
  created_at    timestamptz not null default now()
);

create table public.promo_redemptions (
  code       extensions.citext not null references public.promos(code) on delete cascade,
  player_id  uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (code, player_id)
);
create index promo_redemptions_player_idx on public.promo_redemptions (player_id);

create table public.feed_events (
  id         bigint generated always as identity primary key,
  player_id  uuid references public.players(id) on delete cascade,
  username   text not null,
  event_type text not null,
  event_val  text,
  created_at timestamptz not null default now()
);
create index feed_events_created_idx on public.feed_events (created_at desc);
create index feed_events_player_idx on public.feed_events (player_id);

-- Legacy password accounts waiting to be linked to a Telegram login.
create table public.legacy_accounts (
  username      extensions.citext primary key,
  password_hash text,                     -- bcrypt, never plaintext
  player_id     uuid references public.players(id) on delete set null,
  linked_at     timestamptz
);
create index legacy_accounts_player_idx on public.legacy_accounts (player_id);

-- ─────────────────────────── RLS ───────────────────────────

alter table public.languages         enable row level security;
alter table public.ui_strings        enable row level security;
alter table public.units             enable row level security;
alter table public.lessons           enable row level security;
alter table public.items             enable row level security;
alter table public.item_texts        enable row level security;
alter table public.players           enable row level security;
alter table public.player_progress   enable row level security;
alter table public.ledger            enable row level security;
alter table public.payments          enable row level security;
alter table public.promos       enable row level security;
alter table public.promo_redemptions enable row level security;
alter table public.feed_events       enable row level security;
alter table public.legacy_accounts   enable row level security;

-- Clients never write directly: every change goes through RPC functions below.
revoke insert, update, delete, truncate on
  public.languages, public.ui_strings, public.units, public.lessons, public.items, public.item_texts,
  public.players, public.player_progress, public.ledger, public.payments,
  public.promos, public.promo_redemptions, public.feed_events, public.legacy_accounts
from anon, authenticated;

-- Server-only tables: no read access either.
revoke select on public.ledger, public.payments, public.promos,
                 public.promo_redemptions, public.legacy_accounts
from anon, authenticated;

-- Public reference data.
create policy "read languages"  on public.languages    for select to anon, authenticated using (true);
create policy "read ui strings" on public.ui_strings   for select to anon, authenticated using (true);
create policy "read units"      on public.units      for select to authenticated using (true);
create policy "read lessons"    on public.lessons    for select to authenticated using (true);
create policy "read items"      on public.items      for select to authenticated using (true);
create policy "read item texts" on public.item_texts for select to authenticated using (true);

-- Own data only.
create policy "read own player"   on public.players         for select to authenticated using (id = (select auth.uid()));
create policy "read own progress" on public.player_progress for select to authenticated using (player_id = (select auth.uid()));

-- Feed holds only nickname + event, visible to signed-in players.
create policy "read feed" on public.feed_events for select to authenticated using (true);

-- Realtime for the feed on the main screen.
alter publication supabase_realtime add table public.feed_events;
