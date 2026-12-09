-- WordPass «Ключи x2» and «Щит огонька» failed with a network error (Orest, 2026-12-09): the reward log (public.ledger)
-- did not allow these two kinds, so the whole claim was rolled back. Allow them.
begin;
alter table public.ledger drop constraint if exists ledger_currency_check;
alter table public.ledger add constraint ledger_currency_check check (currency = any (array[
  'coins', 'sparks', 'exp', 'wp_exp', 'case_normal', 'case_stylish', 'case_premium', 'farm_v1', 'farm_v2', 'farm_v3', 'farm_v4',
  'power', 'boost_min', 'keys_boost_min', 'shield_days']));
commit;
