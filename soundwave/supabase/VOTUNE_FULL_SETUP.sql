-- Votune full database setup (reset old SpotWav tables + schema + all migrations + demo seed).
-- ⚠️ Deletes everything in the public schema first. Auth accounts and Storage files are kept.
-- Paste all of this into Supabase → SQL Editor → Run.


-- ════════ 000_reset_old_spotwav.sql ════════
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


-- ════════ schema.sql ════════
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


-- ════════ 002_auth_profiles.sql ════════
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


-- ════════ 003_features.sql ════════
-- Votune v1.3 — everything from the soundwaves.space demo, made real.
-- Run once in the Supabase SQL editor after schema.sql and 002_auth_profiles.sql.

-- ───────── profiles: role onboarding, genres, plan, badge, live ─────────
alter table public.profiles
  add column if not exists onboarded boolean not null default false,
  add column if not exists genres text[] not null default '{}',
  add column if not exists primary_genre text,
  add column if not exists plan text not null default 'Free' check (plan in ('Free','Creator Pro','Creator Plus')),
  add column if not exists badge text,
  add column if not exists early_access boolean not null default false,
  add column if not exists live_enabled boolean not null default false;

-- users can't grant themselves plan / badge / early access / live
create or replace function public.protect_profile_flags() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and coalesce(current_setting('votune.trusted', true), '') <> 'on'
     and not exists(select 1 from profiles where id = auth.uid() and is_admin) then
    new.is_admin := old.is_admin;   new.verified := old.verified;
    new.plan := old.plan;           new.badge := old.badge;
    new.early_access := old.early_access; new.live_enabled := old.live_enabled;
  end if;
  return new;
end $$;

-- ───────── tracks: format, VIP, visual studio ─────────
alter table public.tracks
  add column if not exists format text not null default 'Single' check (format in ('Single','EP','Album')),
  add column if not exists vip boolean not null default false,
  add column if not exists visual_style text not null default 'bars' check (visual_style in ('bars','wave','ring')),
  add column if not exists visual_color text not null default '#a27cff' check (visual_color ~ '^#[0-9a-fA-F]{6}$');

create or replace function public.protect_track_fields() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not exists(select 1 from profiles where id = auth.uid() and is_admin) then
    new.status := old.status; new.playback_id := old.playback_id; new.mux_asset_id := old.mux_asset_id;
    new.mux_upload_id := old.mux_upload_id; new.duration := old.duration; new.is_audio := old.is_audio;
    new.artist_id := old.artist_id; new.vip := old.vip;
  end if;
  return new;
end $$;

-- VIP (subscribers-only) playback lives in its own table so non-subscribers never receive it.
create table if not exists public.vip_media (
  track_id uuid primary key references public.tracks on delete cascade,
  playback_id text not null
);
alter table public.vip_media enable row level security;
drop policy if exists "vip media for owner or subscribers" on public.vip_media;
create policy "vip media for owner or subscribers" on public.vip_media for select using (
  exists (select 1 from tracks t where t.id = track_id and (
    t.artist_id = auth.uid()
    or exists (select 1 from follows f where f.follower_id = auth.uid() and f.artist_id = t.artist_id)
    or is_admin())));

-- ───────── ratings (1–5 stars) ─────────
create table if not exists public.ratings (
  user_id uuid references public.profiles on delete cascade,
  track_id uuid references public.tracks on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);
alter table public.ratings enable row level security;
drop policy if exists "ratings readable" on public.ratings;
drop policy if exists "rate self" on public.ratings;
create policy "ratings readable" on public.ratings for select using (true);
create policy "rate self" on public.ratings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────── hidden artists (Trust & Safety) ─────────
create table if not exists public.hidden_artists (
  user_id uuid references public.profiles on delete cascade,
  artist_id uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, artist_id)
);
alter table public.hidden_artists enable row level security;
drop policy if exists "own hidden" on public.hidden_artists;
create policy "own hidden" on public.hidden_artists for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────── TunePoints ledger (server-enforced, no cash value) ─────────
create table if not exists public.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  points int not null,
  reason text not null,
  ref text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref)          -- each action pays once per target
);
create index if not exists points_ledger_user on public.points_ledger (user_id, created_at desc);
alter table public.points_ledger enable row level security;
drop policy if exists "own points" on public.points_ledger;
create policy "own points" on public.points_ledger for select using (user_id = auth.uid() or is_admin());

-- award points once per (reason, ref), with an optional daily cap for that reason
create or replace function public.award_points(p_user uuid, p_points int, p_reason text, p_ref text, p_daily_cap int default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare today_total int;
begin
  if p_user is null then return false; end if;
  if p_daily_cap is not null then
    select coalesce(sum(points),0) into today_total from points_ledger
      where user_id = p_user and reason = p_reason and created_at >= date_trunc('day', now());
    if today_total + p_points > p_daily_cap then return false; end if;
  end if;
  insert into points_ledger(user_id, points, reason, ref) values (p_user, p_points, p_reason, p_ref)
    on conflict do nothing;
  return found;
end $$;
revoke execute on function public.award_points(uuid,int,text,text,int) from public, anon, authenticated;

create or replace view public.user_points with (security_invoker = on) as
select user_id,
  coalesce(sum(points),0)::int as available,
  coalesce(sum(points) filter (where points > 0),0)::int as lifetime,
  coalesce(sum(points) filter (where points > 0 and created_at >= date_trunc('week', now())),0)::int as weekly
from points_ledger group by user_id;

-- earning rules (mirrors the demo)
create or replace function public.points_on_action() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'saves' then
    perform award_points(new.user_id, 5, 'save', new.track_id::text, 100);
  elsif tg_table_name = 'votes' then
    perform award_points(new.user_id, 5, 'vote', new.track_id::text || ':' || new.week, 100);
  elsif tg_table_name = 'follows' then
    perform award_points(new.follower_id, 5, 'subscribe', new.artist_id::text, 100);
  elsif tg_table_name = 'views' then
    if new.completed and new.user_id is not null then
      perform award_points(new.user_id, 2, 'listen', new.track_id::text || ':' || current_date, 40);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists points_save on public.saves;
drop trigger if exists points_vote on public.votes;
drop trigger if exists points_follow on public.follows;
drop trigger if exists points_listen on public.views;
create trigger points_save after insert on public.saves for each row execute function public.points_on_action();
create trigger points_vote after insert on public.votes for each row execute function public.points_on_action();
create trigger points_follow after insert on public.follows for each row execute function public.points_on_action();
create trigger points_listen after insert on public.views for each row execute function public.points_on_action();

-- +25 when an upload goes live, +50 when onboarding is completed
create or replace function public.points_on_publish() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'live' and old.status is distinct from 'live' then
    perform award_points(new.artist_id, 25, 'publish', new.id::text, 100);
  end if;
  return new;
end $$;
create or replace function public.points_on_welcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.onboarded and not old.onboarded then
    perform award_points(new.id, 50, 'welcome', '');
  end if;
  return new;
end $$;
drop trigger if exists points_publish on public.tracks;
drop trigger if exists points_welcome on public.profiles;
create trigger points_publish after update on public.tracks for each row execute function public.points_on_publish();
create trigger points_welcome after update on public.profiles for each row execute function public.points_on_welcome();

-- shares: +10, max 3 per day, once per track per day
create or replace function public.log_share(p_track uuid) returns int
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 0; end if;
  if award_points(auth.uid(), 10, 'share', p_track::text || ':' || current_date, 30) then return 10; end if;
  return 0;
end $$;

-- ───────── daily challenges (verified server-side) ─────────
create or replace function public.challenge_status() returns table (id text, title text, points int, done boolean, claimed boolean)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() u), d as (select date_trunc('day', now()) t)
  select 'vote', 'Vote for a track in this week''s chart', 15,
    exists(select 1 from votes, me, d where user_id = me.u and created_at >= d.t),
    exists(select 1 from points_ledger, me where user_id = me.u and reason = 'challenge' and ref = 'vote:' || current_date)
  union all
  select 'save2', 'Save 2 tracks to your library', 20,
    (select count(*) >= 2 from saves, me, d where user_id = me.u and created_at >= d.t),
    exists(select 1 from points_ledger, me where user_id = me.u and reason = 'challenge' and ref = 'save2:' || current_date)
  union all
  select 'share', 'Share a release link', 15,
    exists(select 1 from points_ledger, me where user_id = me.u and reason = 'share' and ref like '%:' || current_date),
    exists(select 1 from points_ledger, me where user_id = me.u and reason = 'challenge' and ref = 'share:' || current_date)
$$;

create or replace function public.claim_challenge(p_id text) returns int
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from challenge_status() where id = p_id;
  if c is null or not c.done or c.claimed then return 0; end if;
  if award_points(auth.uid(), c.points, 'challenge', p_id || ':' || current_date) then return c.points; end if;
  return 0;
end $$;

-- ───────── rewards store ─────────
create table if not exists public.reward_items (
  id text primary key,
  title text not null,
  tag text not null,
  description text not null,
  cost int not null check (cost > 0),
  kind text not null check (kind in ('badge','early_access','fulfil')),
  active boolean not null default true,
  sort int not null default 0
);
alter table public.reward_items enable row level security;
drop policy if exists "rewards readable" on public.reward_items;
create policy "rewards readable" on public.reward_items for select using (active or is_admin());
insert into public.reward_items (id, title, tag, description, cost, kind, sort) values
  ('download',  'Lossless Single Download',      'LICENSED AUDIO', 'High-quality download of any track whose artist allows it.', 500,  'fulfil', 1),
  ('early',     'Early Access Listening Pass',   'INSIDER PERK',   'Hear new creator drops before the public release.',          750,  'early_access', 2),
  ('badge',     'Verified Supporter Badge',      'PROFILE BADGE',  'A glowing supporter badge next to your name.',                1000, 'badge', 3),
  ('album',     'Full Digital Album Bundle',     'FULL ALBUM',     'An artist-approved full digital album with booklet.',         2500, 'fulfil', 4)
on conflict (id) do nothing;

create table if not exists public.redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  item_id text not null references public.reward_items,
  cost int not null,
  status text not null default 'pending' check (status in ('pending','fulfilled','cancelled')),
  note text,
  created_at timestamptz not null default now()
);
alter table public.redemptions enable row level security;
drop policy if exists "own redemptions" on public.redemptions;
drop policy if exists "admin redemptions" on public.redemptions;
create policy "own redemptions" on public.redemptions for select using (user_id = auth.uid() or is_admin());
create policy "admin redemptions" on public.redemptions for update using (is_admin());

create or replace function public.redeem_reward(p_item text) returns text
language plpgsql security definer set search_path = public as $$
declare it reward_items; bal int; rid uuid;
begin
  if auth.uid() is null then return 'Sign in first'; end if;
  select * into it from reward_items where id = p_item and active;
  if it is null then return 'Reward not found'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));       -- no double-spend
  select coalesce(sum(points),0) into bal from points_ledger where user_id = auth.uid();
  if bal < it.cost then return 'Not enough TunePoints'; end if;
  if it.kind in ('badge','early_access') and exists(select 1 from redemptions where user_id = auth.uid() and item_id = it.id and status <> 'cancelled')
    then return 'You already have this reward'; end if;
  insert into redemptions(user_id, item_id, cost, status)
    values (auth.uid(), it.id, it.cost, case when it.kind = 'fulfil' then 'pending' else 'fulfilled' end)
    returning id into rid;
  insert into points_ledger(user_id, points, reason, ref) values (auth.uid(), -it.cost, 'redeem', rid::text);
  perform set_config('votune.trusted', 'on', true);   -- let this function set the reward flag
  if it.kind = 'badge' then update profiles set badge = 'supporter' where id = auth.uid(); end if;
  if it.kind = 'early_access' then update profiles set early_access = true where id = auth.uid(); end if;
  perform set_config('votune.trusted', '', true);
  return 'ok';
end $$;

-- ───────── LIVE eligibility + requests ─────────
create table if not exists public.live_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  route text not null check (route in ('milestone','plan')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create unique index if not exists live_requests_one_pending on public.live_requests (user_id) where status = 'pending';
alter table public.live_requests enable row level security;
drop policy if exists "own live requests" on public.live_requests;
drop policy if exists "admin live requests" on public.live_requests;
create policy "own live requests" on public.live_requests for select using (user_id = auth.uid() or is_admin());
create policy "admin live requests" on public.live_requests for update using (is_admin());

create or replace function public.live_eligibility(p_user uuid default auth.uid())
returns table (followers bigint, listener_hours numeric, plan text, milestone_ok boolean, plan_ok boolean)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from follows where artist_id = p_user),
    round(coalesce((select sum(v.watched_ms) from views v join tracks t on t.id = v.track_id
                    where t.artist_id = p_user and v.created_at > now() - interval '90 days'),0) / 3600000.0, 1),
    (select plan from profiles where id = p_user),
    (select count(*) from follows where artist_id = p_user) >= 500
      and coalesce((select sum(v.watched_ms) from views v join tracks t on t.id = v.track_id
                    where t.artist_id = p_user and v.created_at > now() - interval '90 days'),0) >= 100 * 3600000,
    (select plan in ('Creator Pro','Creator Plus') from profiles where id = p_user)
$$;

create or replace function public.request_live() returns text
language plpgsql security definer set search_path = public as $$
declare e record;
begin
  if auth.uid() is null then return 'Sign in first'; end if;
  select * into e from live_eligibility(auth.uid());
  if not (e.milestone_ok or e.plan_ok) then return 'Not eligible yet'; end if;
  insert into live_requests(user_id, route) values (auth.uid(), case when e.milestone_ok then 'milestone' else 'plan' end)
    on conflict do nothing;
  return 'ok';
end $$;

-- ───────── stats + feed v2 ─────────
drop view if exists public.track_stats;
create view public.track_stats with (security_invoker = on) as
select t.id as track_id,
  (select count(*) from likes l where l.track_id = t.id) as likes,
  (select count(*) from comments c where c.track_id = t.id and not c.hidden) as comments,
  (select coalesce(sum(weight),0) from votes v where v.track_id = t.id and v.week = date_trunc('week', now())::date) as week_votes,
  (select count(*) from views w where w.track_id = t.id) as plays,
  (select round(avg(stars)::numeric, 1) from ratings r where r.track_id = t.id) as rating,
  (select count(*) from ratings r where r.track_id = t.id) as rating_count
from tracks t;

drop function if exists public.get_feed(int, int);
create or replace function public.get_feed(p_limit int default 10, p_offset int default 0,
  p_mode text default 'foryou', p_genres text[] default null)
returns setof public.tracks language sql stable security invoker as $$
  with me as (select auth.uid() u),
  pref as (select coalesce(p_genres, nullif((select genres from profiles where id = (select u from me)), '{}')) g),
  c as (select track_id, avg(case when completed then 1 else 0 end)::real as completion, count(*) as n
        from views where created_at > now() - interval '14 days' group by track_id),
  v as (select track_id, sum(weight) as w from votes where week = date_trunc('week', now())::date group by track_id),
  r as (select track_id, avg(stars) as s, count(*) as n from ratings group by track_id)
  select t.* from tracks t
  cross join pref
  left join c on c.track_id = t.id left join v on v.track_id = t.id left join r on r.track_id = t.id
  where t.status = 'live'
    and (pref.g is null or t.genre = any(pref.g))
    and not exists (select 1 from hidden_artists h where h.user_id = (select u from me) and h.artist_id = t.artist_id)
    and (p_mode <> 'subscribed' or exists (select 1 from follows f where f.follower_id = (select u from me) and f.artist_id = t.artist_id))
  order by
    (case when exists(select 1 from follows f where f.follower_id = (select u from me) and f.artist_id = t.artist_id) then 3 else 0 end)
    + greatest(0, 7 - extract(epoch from now() - t.created_at) / 86400) * 0.5
    + coalesce(c.completion, 0.5) * least(coalesce(c.n,0), 50) / 10.0
    + ln(1 + coalesce(v.w, 0))
    + coalesce((r.s - 3) * least(r.n, 20) / 20.0, 0)
    desc, t.created_at desc
  limit p_limit offset p_offset
$$;


-- ════════ 004_demo_seed.sql ════════
-- Votune demo content, so the app isn't empty at launch.
-- Every demo account uses an @demo.votune.space email, and every demo track shows a DEMO label.
-- The audio is royalty-free placeholder music (Pixabay), NOT the artists' real recordings.
--
-- REMOVE ALL DEMO CONTENT LATER WITH ONE LINE:
--   delete from auth.users where email like '%@demo.votune.space';
-- (profiles, tracks, votes, ratings and points cascade away with it)

alter table public.profiles add column if not exists is_demo boolean not null default false;
alter table public.tracks   add column if not exists is_demo boolean not null default false,
                            add column if not exists audio_url text;   -- direct audio file, used only by demo tracks

do $$
declare
  a record; uid uuid;
  artists jsonb := '[
    {"name":"LONEK","handle":"lonek","genre":"Hip-Hop","bio":"Hip-Hop artist. Produced by Monsta Jam Productions."},
    {"name":"Tyler J","handle":"tylerj","genre":"Hip-Hop","bio":"Hip-Hop artist. Produced by Monsta Jam Productions."},
    {"name":"Marlon Tega","handle":"marlontega","genre":"Dancehall","bio":"Dancehall rhythms to move to."},
    {"name":"NOVA","handle":"nova","genre":"Electronic","bio":"Analog synths for festival nights."},
    {"name":"ELARA","handle":"elara","genre":"R&B","bio":"Silky midnight R&B."}
  ]';
  tracks jsonb := '[
    {"h":"lonek","t":"I Bet on Me","g":"Hip-Hop","f":"Single","vip":false,"c":"Late-night ambition anthem over atmospheric 808s.","cover":"/demo/ibet-cover.webp","a":"https://cdn.pixabay.com/download/audio/2022/05/27/audio_1808fbf07a.mp3","d":2},
    {"h":"tylerj","t":"Oh My Days","g":"Hip-Hop","f":"Single","vip":false,"c":"Melodic street bounce produced for midnight drives.","cover":"/demo/ohmydays-cover.webp","a":"https://cdn.pixabay.com/download/audio/2022/10/25/audio_946b0939c8.mp3","d":3},
    {"h":"marlontega","t":"Pom Pom Whine","g":"Dancehall","f":"Single","vip":false,"c":"An upbeat dancehall rhythm to move to.","cover":"https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=900&q=80","a":"https://cdn.pixabay.com/download/audio/2023/01/01/audio_816821e627.mp3","d":4},
    {"h":"nova","t":"Afterglow","g":"Electronic","f":"Single","vip":false,"c":"Euphoric analog synths built for festival nights.","cover":"https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=900&q=80","a":"https://cdn.pixabay.com/download/audio/2022/03/15/audio_c8c8a73467.mp3","d":5},
    {"h":"lonek","t":"I Got You","g":"Hip-Hop","f":"Single","vip":true,"c":"Subscribers-only VIP drop for the day-one supporters.","cover":"/demo/igotyou-cover.webp","a":"https://cdn.pixabay.com/download/audio/2022/11/22/audio_febc508520.mp3","d":1},
    {"h":"elara","t":"Velvet Skies","g":"R&B","f":"Album","vip":false,"c":"Silky midnight R&B vocals and warm Rhodes chords.","cover":"https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=80","a":"https://cdn.pixabay.com/download/audio/2022/08/02/audio_884fe92c21.mp3","d":6}
  ]';
begin
  for a in select * from jsonb_array_elements(artists) loop
    select id into uid from auth.users where email = (a.value->>'handle') || '@demo.votune.space';
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
      values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
              (a.value->>'handle') || '@demo.votune.space', jsonb_build_object('full_name', a.value->>'name'), now(), now());
    end if;
    -- (re)create the profile if a database reset removed it
    if not exists (select 1 from public.profiles where id = uid) then
      update public.profiles set handle = handle || '_' || left(id::text, 4) where handle = a.value->>'handle';
      insert into public.profiles (id, handle, name) values (uid, a.value->>'handle', a.value->>'name');
    end if;
    update public.profiles set handle = a.value->>'handle', name = a.value->>'name', bio = a.value->>'bio',
      role = 'artist', primary_genre = a.value->>'genre', is_demo = true, onboarded = true
    where id = uid;
  end loop;

  insert into public.tracks (artist_id, title, genre, format, vip, caption, cover_url, audio_url, is_audio, is_demo, status, created_at)
  select p.id, x->>'t', x->>'g', x->>'f', (x->>'vip')::boolean, x->>'c', x->>'cover', x->>'a', true, true, 'live',
         now() - ((x->>'d')::int || ' days')::interval
  from jsonb_array_elements(tracks) x
  join public.profiles p on p.handle = x->>'h' and p.is_demo
  where not exists (select 1 from public.tracks t where t.artist_id = p.id and t.title = x->>'t');

  -- VIP demo track: its audio goes to the subscribers-only table, not the public row
  insert into public.vip_media (track_id, playback_id)
  select id, 'audio:' || audio_url from public.tracks where is_demo and vip and audio_url is not null
  on conflict do nothing;
  update public.tracks set audio_url = null where is_demo and vip;

  -- a few ratings between demo accounts so stars aren't blank
  insert into public.ratings (user_id, track_id, stars)
  select p.id, t.id, 4 + ((abs(hashtext(p.id::text || t.id::text)) % 2))
  from public.profiles p cross join public.tracks t
  where p.is_demo and t.is_demo and p.id <> t.artist_id
  on conflict do nothing;
end $$;


-- ════════ 005_backfill_profiles.sql ════════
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

