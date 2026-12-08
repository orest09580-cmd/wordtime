-- Chapter 2 «Чужое имя» is out: the server accepts story progress up to 20 episodes.
create or replace function wt_private.story_released() returns int language sql immutable as $$ select 20 $$;
