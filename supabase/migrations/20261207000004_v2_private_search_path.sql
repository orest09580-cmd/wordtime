-- Pin search_path on internal helpers (security advisor 0011). Bodies are fully schema-qualified.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'wt_private'
  loop
    execute format('alter function %s set search_path = %L', f, '');
  end loop;
end $$;
