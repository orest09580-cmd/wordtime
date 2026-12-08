-- Shop items for the story mode's power (Сила): +100%, x2 refill boost, 200% tank.

create or replace function public.shop_buy(p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.players := wt_private.me();
begin
  case p_item
    when 'case_normal'  then p := wt_private.spend_coins(p, 200,  'shop'); p := wt_private.give(p, 'case_normal', 1, 'shop');
    when 'case_stylish' then p := wt_private.spend_coins(p, 600,  'shop'); p := wt_private.give(p, 'case_stylish', 1, 'shop');
    when 'case_premium' then p := wt_private.spend_coins(p, 1500, 'shop'); p := wt_private.give(p, 'case_premium', 1, 'shop');
    when 'boost_exp' then
      p := wt_private.spend_coins(p, 250, 'shop');
      p.boost_exp_until := greatest(coalesce(p.boost_exp_until, now()), now()) + interval '30 minutes';
    when 'role_vip' then
      if p.title in ('VIP', 'LEGEND') then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 3000, 'shop'); p.title := 'VIP';
    when 'role_legend' then
      if p.title = 'LEGEND' then raise exception 'ALREADY_OWNED'; end if;
      p := wt_private.spend_coins(p, 7500, 'shop'); p.title := 'LEGEND';
    -- Story mode «Ба, я доехал!»: power lives in the client's story save for now; the server only charges.
    when 'story_power' then p := wt_private.spend_coins(p, 50,   'shop');
    when 'story_boost' then p := wt_private.spend_coins(p, 150,  'shop');
    when 'story_tank'  then p := wt_private.spend_coins(p, 1000, 'shop');
    else raise exception 'BAD_ITEM';
  end case;
  p := wt_private.save(p);
  return wt_private.result(p);
end $$;

