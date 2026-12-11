import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage, ownImagePath, removeTrack } from '@/lib/label'
import { GENRES } from '@/lib/types'

type Ctx = { params: Promise<{ id: string }> }

async function ownTrack(id: string) {
  const { user, profile } = await getSessionProfile()
  if (!user) return { error: NextResponse.json({ error: 'Sign in first' }, { status: 401 }) }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: NextResponse.json({ error: 'Bad request' }, { status: 400 }) }
  const admin = supabaseAdmin()
  const { data: t } = await admin.from('tracks').select('*').eq('id', id).single()
  if (!t || t.status === 'removed' || !(profile?.is_admin || await canManage(admin, user.id, t.artist_id)))
    return { error: NextResponse.json({ error: 'Track not found' }, { status: 404 }) }
  return { t, admin, user }
}

// Edit: title, genre, caption, cover, format, visualizer. (VIP and the media file can't change — delete and re-upload.)
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params
  const r = await ownTrack(id)
  if ('error' in r) return r.error
  const b = await req.json().catch(() => null)
  const patch: Record<string, unknown> = {}
  if (b?.title !== undefined) {
    const title = String(b.title).trim().slice(0, 90)
    if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 })
    patch.title = title
  }
  if (b?.genre !== undefined && GENRES.includes(b.genre)) patch.genre = b.genre
  if (b?.caption !== undefined) patch.caption = String(b.caption).trim().slice(0, 350)
  if (b?.visual_style !== undefined && ['bars', 'wave', 'ring'].includes(b.visual_style)) patch.visual_style = b.visual_style
  if (b?.visual_color !== undefined && /^#[0-9a-fA-F]{6}$/.test(b.visual_color)) patch.visual_color = b.visual_color
  if (ownImagePath(b?.cover_url, [r.user.id])) patch.cover_url = b.cover_url
  if (b?.album_id !== undefined) {
    if (!b.album_id) { patch.album_id = null; patch.track_no = null; patch.format = 'Single' }
    else {
      const { data: al } = await r.admin.from('albums').select('id,artist_id,kind').eq('id', String(b.album_id)).single()
      if (!al || al.artist_id !== r.t.artist_id) return NextResponse.json({ error: 'Pick an album by the same artist' }, { status: 400 })
      patch.album_id = al.id; patch.format = al.kind
    }
  }
  if (b?.track_no !== undefined && patch.album_id !== null) {
    const n = Number(b.track_no)
    patch.track_no = Number.isInteger(n) && n >= 1 && n <= 99 ? n : null
  }
  if (!Object.keys(patch).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })
  const { error } = await r.admin.from('tracks').update(patch).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}

// Delete: removes the audio/video from Mux or R2 (so it stops costing storage) and takes the track off Votune.
// The row is kept as 'removed' (no media) so daily upload limits and chart history stay correct.
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params
  const r = await ownTrack(id)
  if ('error' in r) return r.error
  const { error } = await removeTrack(r.admin, r.t, r.user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
