import type { SupabaseClient } from '@supabase/supabase-js'
import { cancelUpload, deleteAsset } from './mux'
import { deleteObject, keyFromPublicUrl, r2Enabled } from './r2'

export const MAX_LABEL_ARTISTS = 10
export const LABEL_DAILY_UPLOADS = 100

/** Can `userId` manage (upload/edit/delete for) the profile `artistId`? Yes for yourself, or your label's managed artists. */
export async function canManage(admin: SupabaseClient, userId: string, artistId: string) {
  if (userId === artistId) return true
  const { data } = await admin.from('profiles').select('label_id,managed').eq('id', artistId).single()
  return !!data && data.managed && data.label_id === userId
}

/** The label's managed artists (id, handle, name, avatar). */
export async function roster(admin: SupabaseClient, labelId: string) {
  const { data } = await admin.from('profiles').select('id,handle,name,avatar_url,bio,primary_genre,managed')
    .eq('label_id', labelId).eq('managed', true).order('created_at')
  return data ?? []
}

const imagesPrefix = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/images/`
/** Is this one of our uploaded images, inside one of the given owners' folders? Returns its storage path. */
export function ownImagePath(url: unknown, owners: (string | null | undefined)[]) {
  if (typeof url !== 'string' || !url.startsWith(imagesPrefix())) return null
  const path = url.slice(imagesPrefix().length)
  return owners.filter(Boolean).includes(path.split('/')[0]) ? path : null
}

/** Deletes a track's audio/video (Mux or R2), cover and VIP media, and marks it removed. */
export async function removeTrack(admin: SupabaseClient, t: {
  id: string; artist_id: string; status: string; cover_url: string | null; audio_url?: string | null
  mux_asset_id: string | null; mux_upload_id: string | null
}, uploaderId?: string) {
  const { data: vip } = await admin.from('vip_media').select('playback_id').eq('track_id', t.id).maybeSingle()
  if (t.mux_asset_id) await deleteAsset(t.mux_asset_id)
  else if (t.mux_upload_id && t.status === 'processing') await cancelUpload(t.mux_upload_id)
  if (r2Enabled()) {
    const urls = [t.audio_url, vip?.playback_id?.startsWith('audio:') ? vip.playback_id.slice(6) : null]
    for (const u of urls) { const key = keyFromPublicUrl(u); if (key) await deleteObject(key) }
  }
  const { data: a } = await admin.from('profiles').select('label_id').eq('id', t.artist_id).single()
  const cover = ownImagePath(t.cover_url, [t.artist_id, a?.label_id, uploaderId])
  if (cover) await admin.storage.from('images').remove([cover])
  await admin.from('vip_media').delete().eq('track_id', t.id)
  return admin.from('tracks').update({ status: 'removed', playback_id: null, audio_url: null, cover_url: null }).eq('id', t.id)
}
