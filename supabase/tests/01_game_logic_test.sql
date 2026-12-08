-- Smoke test of the game RPCs as a signed-in player. Run on a scratch DB after the migrations.
\set ON_ERROR_STOP 1
begin;
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'tg1@telegram.wordtime.app'),
                                          ('22222222-2222-2222-2222-222222222222', 'tg2@telegram.wordtime.app');
insert into public.players (id, tg_id, username, coins, level) values
  ('11111111-1111-1111-1111-111111111111', 1, 'alice', 20000, 30),
  ('22222222-2222-2222-2222-222222222222', 2, 'bob', 0, 1);
insert into public.promos (code, reward_type, reward_amount, max_uses) values ('HELLO', 'case_premium', 1, 1);

set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

-- RLS: own row only, cannot write directly.
select count(*) = 1 as sees_only_self from public.players;
do $$ begin
  update public.players set coins = 999999;
  raise exception 'direct update should fail';
exception when insufficient_privilege then null; end $$;

select (public.finish_level('pairs', 1))->>'level' = '2' as pairs_level_up;
do $$ begin perform public.finish_level('pairs', 1); raise exception 'expected TOO_FAST or LEVEL_MISMATCH';
exception when others then if sqlerrm not in ('TOO_FAST','LEVEL_MISMATCH') then raise; end if; end $$;

select (public.finish_rush(450, 12))->>'passed' = 'true' as rush_passed;
select (public.finish_tower(10, 30))->>'exp' = '5' as tower_exp;
select (public.finish_ninja(10, 10, 40))->>'sparks' = '100' as ninja_sparks;
select (public.claim_calendar())->>'rewardType' is not null as calendar_ok;
do $$ begin perform public.claim_calendar(); raise exception 'double claim allowed';
exception when others then if sqlerrm <> 'ALREADY_CLAIMED' then raise; end if; end $$;

select ((public.shop_buy('case_normal'))->'player'->'cases'->>'normal')::int >= 1 as shop_case;
select (public.open_case('normal'))->>'amount' is not null as case_opened;
do $$ begin perform public.farm_buy('v1'); raise exception 'farm still open';
exception when insufficient_privilege then null; end $$;
select ((public.shop_buy('story_power'))->'player'->>'story_power_credit')::int >= 100 as power_credit;
select (public.shop_buy('story_boost'))->'player'->>'story_boost_until' is not null as power_boost;
select ((public.shop_buy('story_tank'))->'player'->>'story_tank')::int = 200 as power_tank;
do $$ begin perform public.shop_buy('story_tank'); raise exception 'tank bought twice';
exception when others then if sqlerrm <> 'ALREADY_OWNED' then raise; end if; end $$;
do $$ begin perform public.shop_buy('boost_exp'); raise exception 'exp boost still sold';
exception when others then if sqlerrm <> 'BAD_ITEM' then raise; end if; end $$;
select ((public.story_claim_power())->>'power')::int >= 100 as power_claimed;
select ((public.story_claim_power())->>'power')::int = 0 as power_claimed_once;
select (public.redeem_promo('hello'))->>'rewardType' = 'case_premium' as promo_ok;
do $$ begin perform public.redeem_promo('HELLO'); raise exception 'promo reused';
exception when others then if sqlerrm not in ('USED','LIMIT') then raise; end if; end $$;

select (public.quest_progress())->'values'->>'days_online' is not null as quest_values;
select (public.quest_progress())->'values'->'farm_buy' is null as no_farm_quest;
select (public.set_username('Alice_2'))->'player'->>'username' = 'Alice_2' as renamed;
select (public.set_languages(null, null, 'nb'))->'player'->>'target_lang' = 'nb' as target_nb;
do $$ begin perform public.brain_tap(10); raise exception 'brain still open';
exception when insufficient_privilege then null; end $$;
do $$ begin perform public.event_state(); raise exception 'event still open';
exception when insufficient_privilege then null; end $$;
select (public.wp_buy_vip())->'player'->>'wp_vip' = 'true' as vip;
select count(*) >= 1 as feed_written from public.feed_events;

-- Other player cannot see alice.
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select count(*) = 1 and bool_and(username = 'bob') as bob_sees_self from public.players;
do $$ begin perform public.finish_ninja(5, 5, 30); raise exception 'ninja below level 25';
exception when others then if sqlerrm <> 'LEVEL_REQUIRED' then raise; end if; end $$;

-- Story progress: one episode per call, never back, never past what is released; opens Ninja at episode 6.
select (public.story_progress(3))->'player'->>'story_eps' = '1' as story_one_step;
select (public.story_progress(0))->'player'->>'story_eps' = '1' as story_never_back;
do $$ begin for i in 1..20 loop perform public.story_progress(99); end loop; end $$;
select (public.story_progress(99))->'player'->>'story_eps' = '10' as story_capped;
select (public.finish_ninja(10, 10, 40))->>'exp' is not null as ninja_after_story;
select (select username from public.leaderboard(5) limit 1) = 'bob' as leaderboard_by_story;
do $$ begin perform public.shop_buy('story_power'); raise exception 'power without coins';
exception when others then if sqlerrm <> 'NOT_ENOUGH_COINS' then raise; end if; end $$;
select (public.complete_quest('story_eps', 0))->>'power' = '50' as story_quest;

-- Anonymous: no data, no RPCs.
set local role anon;
select count(*) = 0 as anon_no_players from public.players;
do $$ begin perform public.claim_calendar(); raise exception 'anon could call rpc';
exception when insufficient_privilege then null; end $$;
reset role;

select public.internal_grant_payment('ch_1', '22222222-2222-2222-2222-222222222222', 'starter', 99) as paid_once,
       not public.internal_grant_payment('ch_1', '22222222-2222-2222-2222-222222222222', 'starter', 99) as idempotent;
select coins = 8000 and starter_bought and (cases->>'stylish')::int = 2 as starter_granted from public.players where username = 'bob';
rollback;
