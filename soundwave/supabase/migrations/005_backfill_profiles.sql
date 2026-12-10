-- Gives every existing sign-in account (e.g. from the old SpotWav demo) a Votune profile.
-- Safe to run any time; it only adds missing profiles. They'll be asked Listener/Creator on next login.
do $$
declare u record; base text; h text; n int;
begin
  for u in select id, email, raw_user_meta_data m from auth.users
           where id not in (select id from public.profiles) loop
    base := lower(regexp_replace(coalesce(nullif(u.m->>'full_name',''), split_part(u.email,'@',1), 'user'), '[^a-zA-Z0-9_]', '', 'g'));
    if char_length(base) < 3 then base := 'user' || base; end if;
    base := left(base, 18); h := base; n := 0;
    while exists(select 1 from public.profiles where handle = h) loop n := n + 1; h := base || n; end loop;
    insert into public.profiles(id, handle, name) values (u.id, h, coalesce(nullif(u.m->>'full_name',''), h));
  end loop;
end $$;
