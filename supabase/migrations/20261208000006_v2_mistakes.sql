-- "Review mistakes" mode: games log words the player got wrong; the review game clears them for a little EXP.
create table if not exists public.player_mistakes (
  player_id      uuid not null references public.players(id) on delete cascade,
  item_id        text not null references public.items(id) on delete cascade,
  target_lang    text not null,
  misses         int  not null default 1,
  last_missed_at timestamptz not null default now(),
  primary key (player_id, target_lang, item_id)
);
alter table public.player_mistakes enable row level security;
create policy "read own mistakes" on public.player_mistakes for select to authenticated using (player_id = (select auth.uid()));
revoke insert, update, delete on public.player_mistakes from anon, authenticated;

-- Called by games in small batches; at most 20 words per call, a word counts at most 5 misses.
create or replace function public.log_mistakes(p_items text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); lang text;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select target_lang into lang from public.players where id = uid;
  insert into public.player_mistakes (player_id, item_id, target_lang)
  select uid, i.id, lang from public.items i where i.id = any(p_items[1:20])
  on conflict (player_id, target_lang, item_id)
  do update set misses = least(public.player_mistakes.misses + 1, 5), last_missed_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Words to review, worst first, with texts in the player's languages.
create or replace function public.review_words(p_limit int default 20)
returns table (item_id text, lesson int, kind text, emoji text, target text, native text, alt text[], note text, misses int)
language sql stable security definer set search_path = '' as $$
  select i.id, l.ord, i.kind, i.emoji, tt.text, nt.text, tt.alt, tt.note, m.misses
  from public.players p
  join public.player_mistakes m on m.player_id = p.id and m.target_lang = p.target_lang
  join public.items i on i.id = m.item_id
  join public.lessons l on l.id = i.lesson_id
  join public.item_texts tt on tt.item_id = i.id and tt.lang = p.target_lang
  join public.item_texts nt on nt.item_id = i.id and nt.lang = p.native_lang
  where p.id = auth.uid()
  order by m.misses desc, m.last_missed_at desc
  limit least(greatest(p_limit, 1), 50)
$$;

-- One answer in review: right lowers the miss count (the word leaves the list at 0) and gives 2 EXP,
-- up to 100 EXP a day from review; wrong raises it again.
create or replace function public.review_answer(p_item text, p_correct boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.players := wt_private.me();
  m int;
  day_key bigint := to_char(now() at time zone 'utc', 'YYYYMMDD')::bigint;
  got int := 0;
  gained int := 0;
  left_n int;
begin
  select misses into m from public.player_mistakes
   where player_id = p.id and target_lang = p.target_lang and item_id = p_item for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if p_correct then
    if m <= 1 then delete from public.player_mistakes where player_id = p.id and target_lang = p.target_lang and item_id = p_item;
    else update public.player_mistakes set misses = m - 1 where player_id = p.id and target_lang = p.target_lang and item_id = p_item; end if;
    if coalesce((p.stats->>'review_day')::bigint, 0) = day_key then got := coalesce((p.stats->>'review_exp')::int, 0); end if;
    gained := least(2, greatest(0, 100 - got));
    if gained > 0 then
      p := wt_private.add_exp(p, gained, 'review');
      p.stats := p.stats || jsonb_build_object('review_day', day_key, 'review_exp', got + gained);
    end if;
    p := wt_private.touch_day(p);
    p := wt_private.save(p);
  else
    update public.player_mistakes set misses = least(m + 1, 5), last_missed_at = now()
     where player_id = p.id and target_lang = p.target_lang and item_id = p_item;
  end if;

  select count(*) into left_n from public.player_mistakes where player_id = p.id and target_lang = p.target_lang;
  return wt_private.result(p, jsonb_build_object('exp', gained, 'left', left_n));
end $$;

revoke all on function public.log_mistakes(text[]) from public, anon;
revoke all on function public.review_words(int) from public, anon;
revoke all on function public.review_answer(text, boolean) from public, anon;
grant execute on function public.log_mistakes(text[]) to authenticated;
grant execute on function public.review_words(int) to authenticated;
grant execute on function public.review_answer(text, boolean) to authenticated;
