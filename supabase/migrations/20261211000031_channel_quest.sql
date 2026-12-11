-- Special quest «Вступи в канал бабы Зины» (Orest, 2026-12-11): 200 TIME + an ordinary parcel + 5 energy drinks, once.
-- The check is automatic: the edge function `channel-quest` asks Telegram (getChatMember, the bot is an admin of the
-- channel from bot_settings 'channel') whether the player is a member, and only then calls this function.
-- It is not callable from the app: only the service role (the edge function) may run it.
-- The claim is stored in players.claimed_quests under 'channel' (the app shows the card as done from it).
begin;

create or replace function public.internal_channel_reward(p_player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players;
begin
  select * into p from public.players where id = p_player for update;
  if not found then raise exception 'NO_PLAYER'; end if;
  if coalesce((p.claimed_quests->>'channel')::int, 0) > 0 then raise exception 'ALREADY_CLAIMED'; end if;
  p.claimed_quests := jsonb_set(coalesce(p.claimed_quests, '{}'), array['channel'], '1'::jsonb);
  p := wt_private.give(p, 'coins', 200, 'quest:channel');
  p := wt_private.give(p, 'case_normal', 1, 'quest:channel');
  p := wt_private.give(p, 'power', 50, 'quest:channel'); -- 50% = 5 energy drinks
  p := wt_private.save(p);
  return wt_private.result(p, jsonb_build_object('coins', 200, 'case', 'normal', 'drinks', 5));
end $$;
revoke all on function public.internal_channel_reward(uuid) from public, anon, authenticated;
grant execute on function public.internal_channel_reward(uuid) to service_role;

insert into public.ui_strings (key, lang, text) values
  ('err_not_member', 'ru', 'Ты ещё не в канале. Вступи и нажми «Проверить»'),
  ('err_not_member', 'uk', 'Ти ще не в каналі. Вступи й натисни «Перевірити»')
on conflict (key, lang) do update set text = excluded.text;

commit;
