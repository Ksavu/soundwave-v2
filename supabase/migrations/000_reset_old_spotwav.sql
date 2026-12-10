-- ⚠️ DESTRUCTIVE — run ONLY if the public schema holds old SpotWav/demo tables and no real data.
-- Deletes every table, view and function in the public schema (auth users and Storage files are kept).
-- Afterwards run, in order: schema.sql → 002 → 003 → 004 → 005.

do $$
declare r record;
begin
  -- old signup trigger on auth.users (from any previous setup)
  execute 'drop trigger if exists on_auth_user_created on auth.users';
  for r in select viewname from pg_views where schemaname = 'public' loop
    execute format('drop view if exists public.%I cascade', r.viewname);
  end loop;
  for r in select tablename from pg_tables t where schemaname = 'public'
           and not exists (select 1 from pg_depend d join pg_class c on c.oid = d.objid where c.relname = t.tablename and d.deptype = 'e') loop
    execute format('drop table if exists public.%I cascade', r.tablename);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('drop function if exists %s cascade', r.sig);
  end loop;
end $$;

-- storage policies created by schema.sql (so it can be re-run cleanly)
drop policy if exists "image read" on storage.objects;
drop policy if exists "image upload own folder" on storage.objects;
drop policy if exists "image delete own" on storage.objects;
