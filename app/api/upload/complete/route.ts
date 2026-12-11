import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage } from '@/lib/label'
import { AUDIO_TYPES, MAX_AUDIO_BYTES, deleteObject, headObject, publicUrl, r2Enabled } from '@/lib/r2'

// Step 2 for R2 audio uploads: check the file arrived, then publish the track.
export async function POST(req: Request) {
  const { user } = await getSessionProfile()
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  if (!r2Enabled()) return NextResponse.json({ error: 'Audio storage not configured' }, { status: 400 })
  const body = await req.json().catch(() => null)
  const trackId = String(body?.trackId ?? '')
  const ext = AUDIO_TYPES[String(body?.contentType ?? '')]
  if (!/^[0-9a-f-]{36}$/i.test(trackId) || !ext) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  const admin = supabaseAdmin()
  const { data: t } = await admin.from('tracks').select('id,artist_id,vip,status').eq('id', trackId).single()
  if (!t || t.status !== 'processing' || !(await canManage(admin, user.id, t.artist_id))) return NextResponse.json({ error: 'Track not found' }, { status: 404 })

  const key = `audio/${user.id}/${trackId}.${ext}`
  const size = await headObject(key)
  if (!size) return NextResponse.json({ error: 'Upload not found — please try again' }, { status: 400 })
  if (size > MAX_AUDIO_BYTES) {
    await deleteObject(key); await admin.from('tracks').update({ status: 'errored' }).eq('id', trackId)
    return NextResponse.json({ error: 'Audio max 60 MB' }, { status: 400 })
  }
  const url = publicUrl(key)
  // VIP drops: the audio address goes to the subscribers-only table, never the public track row
  if (t.vip) await admin.from('vip_media').upsert({ track_id: trackId, playback_id: 'audio:' + url })
  await admin.from('tracks').update({ audio_url: t.vip ? null : url, is_audio: true, status: 'live' }).eq('id', trackId)
  return NextResponse.json({ ok: true })
}
