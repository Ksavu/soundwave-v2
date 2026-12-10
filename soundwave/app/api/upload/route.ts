import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { createDirectUpload } from '@/lib/mux'
import { GENRES } from '@/lib/types'

// Step 1 of upload: create the track row + a Mux direct-upload URL.
// The browser then PUTs the media file straight to Mux; the webhook marks it live.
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
  if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })
  if (vip && !cover_url) return NextResponse.json({ error: 'VIP drops need cover art' }, { status: 400 })

  // simple abuse limit: max 10 uploads per 24h
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count } = await sb.from('tracks').select('id', { count: 'exact', head: true }).eq('artist_id', user.id).gte('created_at', since)
  if ((count ?? 0) >= 10) return NextResponse.json({ error: 'Upload limit reached for today' }, { status: 429 })

  const { data: track, error } = await sb.from('tracks')
    .insert({ artist_id: user.id, title, genre, caption, cover_url, format, vip, visual_style, visual_color, status: 'processing' })
    .select('id').single()
  if (error || !track) return NextResponse.json({ error: error?.message ?? 'Insert failed' }, { status: 400 })

  try {
    const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin
    const { uploadId, url } = await createDirectUpload(track.id, origin)
    const admin = supabaseAdmin()
    await admin.from('tracks').update({ mux_upload_id: uploadId }).eq('id', track.id)
    if (profile.role !== 'artist') await admin.from('profiles').update({ role: 'artist' }).eq('id', user.id)
    return NextResponse.json({ trackId: track.id, uploadUrl: url })
  } catch (e) {
    await supabaseAdmin().from('tracks').delete().eq('id', track.id)
    return NextResponse.json({ error: (e as Error).message }, { status: 502 })
  }
}
