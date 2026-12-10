-- Audio uploads on Cloudflare R2: only the server may set a track's audio address.
create or replace function public.protect_track_fields() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not exists(select 1 from profiles where id = auth.uid() and is_admin) then
    new.status := old.status; new.playback_id := old.playback_id; new.mux_asset_id := old.mux_asset_id;
    new.mux_upload_id := old.mux_upload_id; new.duration := old.duration; new.is_audio := old.is_audio;
    new.artist_id := old.artist_id; new.vip := old.vip; new.audio_url := old.audio_url;
  end if;
  return new;
end $$;
