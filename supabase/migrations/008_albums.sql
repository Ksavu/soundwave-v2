-- 008: Albums / EPs. Tracks can belong to an album with a track number. Safe to re-run.
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references public.profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  kind text not null default 'Album' check (kind in ('Album', 'EP')),
  cover_url text,
  year int check (year between 1900 and 2100),
  created_at timestamptz not null default now()
);
create index if not exists albums_artist_idx on public.albums(artist_id);
alter table public.albums enable row level security;
drop policy if exists "albums readable" on public.albums;
create policy "albums readable" on public.albums for select using (true);
-- creating/editing albums goes through the app's server (checks artist/label ownership)

alter table public.tracks
  add column if not exists album_id uuid references public.albums on delete set null,
  add column if not exists track_no smallint check (track_no between 1 and 99);
create index if not exists tracks_album_idx on public.tracks(album_id, track_no);
