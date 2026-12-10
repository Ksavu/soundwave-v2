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
