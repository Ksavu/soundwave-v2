-- 010: Artist Community tab — artist (or their label) posts; fans like and reply. Safe to re-run.

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.profiles on delete cascade,  -- whose page it's on
  author_id uuid not null references public.profiles on delete cascade,  -- artist or their label
  body text not null check (char_length(body) between 1 and 1000),
  image_url text,
  subscribers_only boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists posts_artist_idx on public.posts(artist_id, created_at desc);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists post_replies_post_idx on public.post_replies(post_id, created_at);

-- who may manage an artist's page: the artist, or the label that runs them
create or replace function public.manages_artist(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() = a or exists(select 1 from profiles where id = a and managed and label_id = auth.uid())
$$;

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_replies enable row level security;

drop policy if exists "posts visible" on public.posts;
create policy "posts visible" on public.posts for select using (
  is_admin() or manages_artist(artist_id) or (not hidden and (not subscribers_only
    or exists(select 1 from follows f where f.follower_id = auth.uid() and f.artist_id = posts.artist_id))));
-- posts are created/deleted through the app server (checks artist/label)

drop policy if exists "post likes readable" on public.post_likes;
create policy "post likes readable" on public.post_likes for select using (true);
drop policy if exists "like posts" on public.post_likes;
create policy "like posts" on public.post_likes for insert with check (user_id = auth.uid() and exists(select 1 from posts p where p.id = post_id));
drop policy if exists "unlike posts" on public.post_likes;
create policy "unlike posts" on public.post_likes for delete using (user_id = auth.uid());

drop policy if exists "replies readable" on public.post_replies;
create policy "replies readable" on public.post_replies for select using (
  (not hidden or user_id = auth.uid() or is_admin()) and exists(select 1 from posts p where p.id = post_id));
drop policy if exists "reply" on public.post_replies;
create policy "reply" on public.post_replies for insert with check (user_id = auth.uid() and exists(select 1 from posts p where p.id = post_id));
drop policy if exists "delete reply" on public.post_replies;
create policy "delete reply" on public.post_replies for delete using (
  user_id = auth.uid() or is_admin() or exists(select 1 from posts p where p.id = post_id and manages_artist(p.artist_id)));

-- anti-spam: max 20 replies per hour per user
create or replace function public.reply_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from post_replies where user_id = new.user_id and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Slow down — too many replies, try again later';
  end if;
  return new;
end $$;
drop trigger if exists reply_rate_limit on public.post_replies;
create trigger reply_rate_limit before insert on public.post_replies for each row execute function public.reply_rate_limit();

-- notifications: subscribers hear about new posts; the artist hears about replies
create or replace function public.notify_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, type, actor_id, target_id)
    select f.follower_id, 'post', new.artist_id, new.id from follows f where f.artist_id = new.artist_id;
  return new;
end $$;
drop trigger if exists notify_post on public.posts;
create trigger notify_post after insert on public.posts for each row execute function public.notify_post();

create or replace function public.notify_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid; lbl uuid;
begin
  select p.artist_id, case when pr.managed then pr.label_id end into a, lbl
    from posts p join profiles pr on pr.id = p.artist_id where p.id = new.post_id;
  -- a label-run artist has no login of their own, so the label gets the notification
  if coalesce(lbl, a) is not null and coalesce(lbl, a) <> new.user_id then
    insert into notifications(user_id, type, actor_id, target_id) values (coalesce(lbl, a), 'reply', new.user_id, new.post_id);
  end if;
  return new;
end $$;
drop trigger if exists notify_reply on public.post_replies;
create trigger notify_reply after insert on public.post_replies for each row execute function public.notify_reply();
