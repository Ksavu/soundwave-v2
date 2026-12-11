import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { deleteAsset, verifyMuxSignature } from '@/lib/mux'

type MuxAsset = {
  id: string; passthrough?: string; duration?: number
  playback_ids?: { id: string; policy: string }[]
  tracks?: { type: 'video' | 'audio' | 'text' }[]
}

export async function POST(req: Request) {
  const raw = await req.text()
  if (!verifyMuxSignature(raw, req.headers.get('mux-signature'), process.env.MUX_WEBHOOK_SECRET!))
    return NextResponse.json({ error: 'bad signature' }, { status: 401 })

  const event = JSON.parse(raw) as { type: string; data: MuxAsset }
  const a = event.data
  const trackId = a.passthrough
  if (!trackId) return NextResponse.json({ ok: true })
  const db = supabaseAdmin()

  if (event.type === 'video.asset.ready') {
    const playback = a.playback_ids?.find(p => p.policy === 'public')?.id ?? null
    const isAudio = !(a.tracks ?? []).some(t => t.type === 'video')
    const { data: t } = await db.from('tracks').select('vip,status').eq('id', trackId).single()
    // deleted by the artist while still processing → don't keep (or pay for) the file
    if (t?.status === 'removed') { await deleteAsset(a.id); return NextResponse.json({ ok: true }) }
    // VIP drops: the playback id goes to the subscribers-only table, never the public track row
    if (t?.vip && playback) await db.from('vip_media').upsert({ track_id: trackId, playback_id: playback })
    await db.from('tracks').update({
      mux_asset_id: a.id, playback_id: t?.vip ? null : playback, duration: a.duration ?? null, is_audio: isAudio,
      status: playback ? 'live' : 'errored',
    }).eq('id', trackId).neq('status', 'removed')
  } else if (event.type === 'video.asset.errored') {
    await db.from('tracks').update({ status: 'errored', mux_asset_id: a.id }).eq('id', trackId)
  }
  return NextResponse.json({ ok: true })
}
