-- Chapters 3 «Интервью» and 4 «Курсы» are out (chapter 2 rewritten as «Сел телефон»):
-- the server accepts story progress up to 40 episodes.
create or replace function wt_private.story_released() returns int language sql immutable as $$ select 40 $$;
