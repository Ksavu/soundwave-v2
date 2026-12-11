import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { createDirectUpload } from '@/lib/mux'
import { AUDIO_TYPES, MAX_AUDIO_BYTES, isWav, presignUpload, r2Enabled } from '@/lib/r2'
import { GENRES } from '@/lib/types'
import { LABEL_DAILY_UPLOADS, canManage, roster } from '@/lib/label'

// Step 1 of upload: create the track row and a place to upload the file to.
//  • MP3 / M4A / AAC with R2 configured → R2 presigned PUT; /api/upload/complete marks it live right away.
//  • Video, WAV (converted by Mux into a small stream), or any audio when R2 isn't set up → Mux direct upload;
//    the Mux webhook marks it live.
export async function POST(req: Request) {
  const { sb, user, profile } = await getSessionProfile()
  if (!user || !profile) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const title = String(body?.title ?? '').trim().slice(0, 90)
  const genre = GENRES.includes(body?.genre) ? body.genre : 'Other'
  const caption = String(body?.caption ?? '').trim().slice(0, 350)
  const cover_url = typeof body?.cover_url === 'string' && body.cover_url.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!) ? body.cover_url : null
  const format = ['Single', 'EP', 'Album'].includes(body?.format) ? body.format : 'Single'
  const vip = body?.vip === true
  const visual_style = ['bars', 'wave', 'ring'].includes(body?.visual_style) ? body.visual_style : 'bars'
  const visual_color = /^#[0-9a-fA-F]{6}$/.test(body?.visual_color ?? '') ? body.visual_color : '#a27cff'
  const fileType = String(body?.file_type ?? '')
  const fileSize = Number(body?.file_size ?? 0)
  const fileName = String(body?.file_name ?? '')
  const isAudio = fileType.startsWith('audio/') || isWav(fileType, fileName)
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })
  if ((vip || isAudio) && !cover_url) return NextResponse.json({ error: 'Cover art is required for audio and VIP releases' }, { status: 400 })

  // Labels can upload as one of their managed artists
  const admin = supabaseAdmin()
  const artistId = typeof body?.artist_id === 'string' && body.artist_id ? body.artist_id : user.id
  if (artistId !== user.id && !(profile.is_label && await canManage(admin, user.id, artistId)))
    return NextResponse.json({ error: 'You can only upload as yourself or your label’s artists' }, { status: 403 })

  // Daily limit: 10 per account; a label shares 30 across itself and its roster
  const ids = profile.is_label ? [user.id, ...(await roster(admin, user.id)).map(a => a.id)] : [user.id]
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count } = await admin.from('tracks').select('id', { count: 'exact', head: true }).in('artist_id', ids).gte('created_at', since).neq('status', 'errored')
  if (!profile.is_admin && (count ?? 0) >= (profile.is_label ? LABEL_DAILY_UPLOADS : 10)) return NextResponse.json({ error: 'Upload limit reached for today' }, { status: 429 })

  // Optional album: must belong to the artist we're uploading as
  let album_id: string | null = null, track_no: number | null = null, albumKind: string | null = null
  if (typeof body?.album_id === 'string' && body.album_id) {
    const { data: al } = await admin.from('albums').select('id,artist_id,kind').eq('id', body.album_id).single()
    if (!al || al.artist_id !== artistId) return NextResponse.json({ error: 'Pick an album by the same artist' }, { status: 400 })
    album_id = al.id; albumKind = al.kind
    const n = Number(body?.track_no)
    if (Number.isInteger(n) && n >= 1 && n <= 99) track_no = n
    else {
      const { data: last } = await admin.from('tracks').select('track_no').eq('album_id', al.id).neq('status', 'removed').order('track_no', { ascending: false, nullsFirst: false }).limit(1).maybeSingle()
      track_no = Math.min((last?.track_no ?? 0) + 1, 99)
    }
  }

  const useR2 = isAudio && !isWav(fileType, fileName) && !!AUDIO_TYPES[fileType] && r2Enabled()
  if (useR2) {
    if (!fileSize || fileSize > MAX_AUDIO_BYTES) return NextResponse.json({ error: 'Audio max 60 MB' }, { status: 400 })
  }

  const { data: track, error } = await (artistId === user.id ? sb : admin).from('tracks')
    .insert({ artist_id: artistId, title, genre, caption, cover_url, format: albumKind ?? format, album_id, track_no, vip, visual_style, visual_color, status: 'processing' })
    .select('id').single()
  if (error || !track) return NextResponse.json({ error: error?.message ?? 'Insert failed' }, { status: 400 })

  try {
    if (artistId === user.id && profile.role !== 'artist') await admin.from('profiles').update({ role: 'artist' }).eq('id', user.id)
    if (useR2) {
      const key = `audio/${user.id}/${track.id}.${AUDIO_TYPES[fileType]}`
      const uploadUrl = await presignUpload(key, fileType)
      return NextResponse.json({ trackId: track.id, uploadUrl, storage: 'r2', contentType: fileType })
    }
    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin
    const { uploadId, url } = await createDirectUpload(track.id, origin)
    await admin.from('tracks').update({ mux_upload_id: uploadId }).eq('id', track.id)
    return NextResponse.json({ trackId: track.id, uploadUrl: url, storage: 'mux' })
  } catch (e) {
    await admin.from('tracks').delete().eq('id', track.id)
    return NextResponse.json({ error: (e as Error).message }, { status: 502 })
  }
}
