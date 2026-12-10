-- Run once in the Supabase SQL editor (after schema.sql).
-- Google sign-ups get their real name + photo on the profile, and nicer handles.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; h text; n int := 0; meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  base := lower(regexp_replace(
            coalesce(nullif(meta->>'full_name',''), split_part(new.email,'@',1)),
            '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 18);
  h := base;
  while exists(select 1 from profiles where handle = h) loop
    n := n + 1; h := base || n;
  end loop;
  insert into profiles(id, handle, name, avatar_url)
  values (new.id, h,
          coalesce(nullif(meta->>'full_name',''), nullif(meta->>'name',''), h),
          nullif(coalesce(meta->>'avatar_url', meta->>'picture'), ''));
  return new;
end $$;
