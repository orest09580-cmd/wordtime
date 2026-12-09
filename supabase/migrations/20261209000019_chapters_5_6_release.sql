-- Chapters 5 «Чемодан» and 6 «Аукцион» are out: the server accepts up to 60 story episodes.
create or replace function wt_private.story_released() returns int language sql immutable as $$ select 60 $$;
