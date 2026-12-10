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
