-- Soundwave schema v1 — run in Supabase SQL editor (or `supabase db push`)
create extension if not exists pgcrypto;

-- ───────── profiles ─────────
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  name text not null default '',
  avatar_url text,
  banner_url text,
  bio text default '' check (char_length(bio) <= 300),
  role text not null default 'listener' check (role in ('listener','artist')),
  verified boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- auto-create a profile on signup
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; h text; n int := 0;
begin
  base := lower(regexp_replace(split_part(new.email,'@',1),'[^a-z0-9_]','','g'));
  if char_length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 18);
  h := base;
  while exists(select 1 from profiles where handle = h) loop
    n := n + 1; h := base || n;
  end loop;
  insert into profiles(id, handle, name) values (new.id, h, h); -- replaced by migrations/002
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- users may not grant themselves admin/verified
create or replace function public.protect_profile_flags() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not exists(select 1 from profiles where id = auth.uid() and is_admin) then
    new.is_admin := old.is_admin;
    new.verified := old.verified;
  end if;
  return new;
end $$;
create trigger protect_profile_flags before update on public.profiles
  for each row execute function public.protect_profile_flags();

-- ───────── tracks ─────────
create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  genre text not null default 'Other',
  caption text default '' check (char_length(caption) <= 350),
  cover_url text,
  mux_upload_id text unique,
  mux_asset_id text,
  playback_id text,
  is_audio boolean not null default false,
  duration real,
  status text not null default 'processing' check (status in ('processing','live','removed','errored')),
  created_at timestamptz not null default now()
);
create index on public.tracks (status, created_at desc);
-- only the Mux webhook (service role) or admins may change processing/moderation fields
create or replace function public.protect_track_fields() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not exists(select 1 from profiles where id = auth.uid() and is_admin) then
    new.status := old.status; new.playback_id := old.playback_id; new.mux_asset_id := old.mux_asset_id;
    new.mux_upload_id := old.mux_upload_id; new.duration := old.duration; new.is_audio := old.is_audio;
    new.artist_id := old.artist_id;
  end if;
  return new;
end $$;
create trigger protect_track_fields before update on public.tracks
  for each row execute function public.protect_track_fields();
create index on public.tracks (artist_id);

-- ───────── social ─────────
create table public.follows (
  follower_id uuid references public.profiles on delete cascade,
  artist_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, artist_id),
  check (follower_id <> artist_id)
);
create index on public.follows (artist_id);

create table public.likes (
  user_id uuid references public.profiles on delete cascade,
  track_id uuid references public.tracks on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);
create table public.saves (
  user_id uuid references public.profiles on delete cascade,
  track_id uuid references public.tracks on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

-- weekly votes: one per user per track per ISO week
create table public.votes (
  user_id uuid references public.profiles on delete cascade,
  track_id uuid references public.tracks on delete cascade,
  week date not null default date_trunc('week', now())::date,
  weight real not null default 1,
  created_at timestamptz not null default now(),
  primary key (user_id, track_id, week)
);
-- new accounts (<3 days) vote at reduced weight; clients cannot set weight
create or replace function public.set_vote_weight() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.week := date_trunc('week', now())::date;
  select case when now() - created_at < interval '3 days' then 0.25 else 1 end
    into new.weight from profiles where id = new.user_id;
  return new;
end $$;
create trigger set_vote_weight before insert on public.votes
  for each row execute function public.set_vote_weight();

create table public.views (
  id bigint generated always as identity primary key,
  track_id uuid not null references public.tracks on delete cascade,
  user_id uuid references public.profiles on delete set null,
  watched_ms int not null check (watched_ms between 0 and 3600000),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.views (track_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  parent_id uuid references public.comments on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.comments (track_id, created_at);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles on delete cascade,
  target_type text not null check (target_type in ('track','comment','profile')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  type text not null,          -- follow | like | comment | chart
  actor_id uuid references public.profiles on delete cascade,
  target_id uuid,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

-- paid placements live in their own table and never touch votes/charts
create table public.placements (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.tracks on delete cascade,
  slot text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null
);

-- ───────── notifications triggers ─────────
create or replace function public.notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id,type,actor_id,target_id) values (new.artist_id,'follow',new.follower_id,new.follower_id);
  return new;
end $$;
create trigger notify_follow after insert on public.follows for each row execute function public.notify_follow();

create or replace function public.notify_on_track() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select artist_id into owner from tracks where id = new.track_id;
  if owner is not null and owner <> new.user_id then
    insert into notifications(user_id,type,actor_id,target_id) values (owner, tg_argv[0], new.user_id, new.track_id);
  end if;
  return new;
end $$;
create trigger notify_like after insert on public.likes for each row execute function public.notify_on_track('like');
create trigger notify_comment after insert on public.comments for each row execute function public.notify_on_track('comment');

-- ───────── read models ─────────
create or replace view public.track_stats with (security_invoker = on) as
select t.id as track_id,
  (select count(*) from likes l where l.track_id = t.id) as likes,
  (select count(*) from comments c where c.track_id = t.id and not c.hidden) as comments,
  (select coalesce(sum(weight),0) from votes v where v.track_id = t.id and v.week = date_trunc('week', now())::date) as week_votes,
  (select count(*) from views w where w.track_id = t.id) as plays
from tracks t;

create or replace view public.artist_stats with (security_invoker = on) as
select p.id as artist_id,
  (select count(*) from follows f where f.artist_id = p.id) as subscribers,
  (select count(*) from tracks t where t.artist_id = p.id and t.status = 'live') as releases
from profiles p;

-- feed v1: following boost + freshness + completion rate + this week's votes
create or replace function public.get_feed(p_limit int default 10, p_offset int default 0)
returns setof public.tracks language sql stable security invoker as $$
  with c as (
    select track_id,
           avg(case when completed then 1 else 0 end)::real as completion,
           count(*) as n
    from views where created_at > now() - interval '14 days' group by track_id
  ), v as (
    select track_id, sum(weight) as w from votes
    where week = date_trunc('week', now())::date group by track_id
  )
  select t.* from tracks t
  left join c on c.track_id = t.id
  left join v on v.track_id = t.id
  where t.status = 'live'
  order by
    (case when exists(select 1 from follows f where f.follower_id = auth.uid() and f.artist_id = t.artist_id) then 3 else 0 end)
    + greatest(0, 7 - extract(epoch from now() - t.created_at) / 86400) * 0.5
    + coalesce(c.completion, 0.5) * least(coalesce(c.n,0), 50) / 10.0
    + ln(1 + coalesce(v.w, 0))
    desc, t.created_at desc
  limit p_limit offset p_offset
$$;

-- weekly chart: votes (weighted) + completion-weighted plays this week
create or replace function public.weekly_chart(p_genre text default null, p_week date default date_trunc('week', now())::date)
returns table (track_id uuid, score real, votes real, plays bigint)
language sql stable security invoker as $$
  select t.id,
    (coalesce(v.w,0) + coalesce(p.completed,0) * 0.1)::real as score,
    coalesce(v.w,0)::real, coalesce(p.n,0)
  from tracks t
  left join (select track_id, sum(weight) w from votes where week = p_week group by track_id) v on v.track_id = t.id
  left join (select track_id, count(*) n, count(*) filter (where completed) completed
             from views where created_at >= p_week and created_at < p_week + 7 group by track_id) p on p.track_id = t.id
  where t.status = 'live' and (p_genre is null or t.genre = p_genre)
  order by 2 desc, t.created_at desc
  limit 100
$$;

-- ───────── RLS ─────────
alter table profiles enable row level security;
alter table tracks enable row level security;
alter table follows enable row level security;
alter table likes enable row level security;
alter table saves enable row level security;
alter table votes enable row level security;
alter table views enable row level security;
alter table comments enable row level security;
alter table reports enable row level security;
alter table notifications enable row level security;
alter table placements enable row level security;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select is_admin from profiles where id = auth.uid()), false) $$;

create policy "profiles readable" on profiles for select using (true);
create policy "own profile update" on profiles for update using (id = auth.uid());

create policy "live tracks readable" on tracks for select
  using (status = 'live' or artist_id = auth.uid() or is_admin());
create policy "artists insert own" on tracks for insert
  with check (artist_id = auth.uid() and status = 'processing');
create policy "own track update" on tracks for update using (artist_id = auth.uid() or is_admin());
create policy "own track delete" on tracks for delete using (artist_id = auth.uid() or is_admin());

create policy "follows readable" on follows for select using (true);
create policy "follow self" on follows for insert with check (follower_id = auth.uid());
create policy "unfollow self" on follows for delete using (follower_id = auth.uid());

create policy "likes readable" on likes for select using (true);
create policy "like self" on likes for insert with check (user_id = auth.uid());
create policy "unlike self" on likes for delete using (user_id = auth.uid());

create policy "own saves" on saves for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "votes readable" on votes for select using (true);
create policy "vote self" on votes for insert with check (user_id = auth.uid());
create policy "unvote this week" on votes for delete using (user_id = auth.uid() and week = date_trunc('week', now())::date);

create policy "views insert" on views for insert with check (user_id is null or user_id = auth.uid());
create policy "views admin read" on views for select using (is_admin());

create policy "comments readable" on comments for select using (not hidden or user_id = auth.uid() or is_admin());
create policy "comment self" on comments for insert with check (user_id = auth.uid());
create policy "delete own comment" on comments for delete using (user_id = auth.uid() or is_admin());
create policy "admin hide comment" on comments for update using (is_admin());

create policy "report self" on reports for insert with check (reporter_id = auth.uid());
create policy "admin reports" on reports for select using (is_admin());
create policy "admin update reports" on reports for update using (is_admin());

create policy "own notifications" on notifications for select using (user_id = auth.uid());
create policy "mark read" on notifications for update using (user_id = auth.uid());

create policy "placements readable" on placements for select using (true);

-- ───────── storage: covers + avatars ─────────
insert into storage.buckets (id, name, public) values ('images','images', true) on conflict do nothing;
create policy "image read" on storage.objects for select using (bucket_id = 'images');
create policy "image upload own folder" on storage.objects for insert
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "image delete own" on storage.objects for delete
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

-- Make yourself admin after first login:
-- update profiles set is_admin = true, role = 'artist' where handle = 'yourhandle';
