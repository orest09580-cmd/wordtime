-- WordTime 2.0 — copy reference data from the legacy tables (read-only on legacy).
-- Players are NOT copied here: each one is imported on first login by the auth-telegram function.

-- Interface texts: legacy columns rus/ukr → rows (key, 'ru'|'uk', text).
insert into public.ui_strings (key, lang, text)
select key, 'ru', rus from public.interface_text where coalesce(rus, '') <> ''
on conflict (key, lang) do update set text = excluded.text;

insert into public.ui_strings (key, lang, text)
select key, 'uk', ukr from public.interface_text where coalesce(ukr, '') <> ''
on conflict (key, lang) do update set text = excluded.text;

-- Promo codes (reward 'time' is now called 'coins').
insert into public.promos (code, reward_type, reward_amount, max_uses, uses)
select upper(code),
       case reward_type when 'time' then 'coins' else reward_type end,
       reward_amount, coalesce(max_uses, 100), coalesce(current_uses, 0)
from public.promo_codes
on conflict (code) do nothing;
