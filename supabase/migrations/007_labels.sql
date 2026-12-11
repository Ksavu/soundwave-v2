-- 007: Label / production-house accounts that manage several artist profiles.
-- Safe to re-run.

alter table public.profiles
  add column if not exists is_label boolean not null default false,          -- approved by an admin
  add column if not exists label_requested boolean not null default false,   -- asked to become a label
  add column if not exists label_id uuid references public.profiles(id) on delete set null, -- artist's label
  add column if not exists managed boolean not null default false;           -- label runs this profile (no own login yet)
create index if not exists profiles_label_id_idx on public.profiles(label_id);

-- users can't grant themselves label powers or attach themselves to a label
create or replace function public.protect_profile_flags() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and coalesce(current_setting('votune.trusted', true), '') <> 'on'
     and not exists(select 1 from profiles where id = auth.uid() and is_admin) then
    new.is_admin := old.is_admin;   new.verified := old.verified;
    new.plan := old.plan;           new.badge := old.badge;
    new.early_access := old.early_access; new.live_enabled := old.live_enabled;
    new.is_label := old.is_label;   new.label_requested := old.label_requested;
    new.label_id := old.label_id;   new.managed := old.managed;
  end if;
  return new;
end $$;

-- fair charts: no voting/rating your own tracks, and a label can't boost its own roster
create or replace function public.block_self_boost() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid; a_label uuid; v_label uuid;
begin
  select t.artist_id, p.label_id into a, a_label
    from tracks t join profiles p on p.id = t.artist_id where t.id = new.track_id;
  select label_id into v_label from profiles where id = new.user_id;
  if new.user_id = a then raise exception 'You can''t vote for or rate your own track'; end if;
  if a_label is not null and (new.user_id = a_label or v_label = a_label) then
    raise exception 'Labels can''t vote for or rate their own artists';
  end if;
  return new;
end $$;
drop trigger if exists block_self_boost on public.votes;
create trigger block_self_boost before insert on public.votes for each row execute function public.block_self_boost();
drop trigger if exists block_self_boost on public.ratings;
create trigger block_self_boost before insert or update on public.ratings for each row execute function public.block_self_boost();
