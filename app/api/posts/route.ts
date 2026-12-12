import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage, ownImagePath } from '@/lib/label'

/** New Community post on an artist page — by the artist, or the label that runs them. */
export async function POST(req: Request) {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const b = await req.json().catch(() => null)
  const admin = supabaseAdmin()
  const artistId = typeof b?.artist_id === 'string' ? b.artist_id : user.id
  if (!(profile.is_admin || await canManage(admin, user.id, artistId))) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const body = String(b?.body ?? '').trim().slice(0, 1000)
  if (!body) return NextResponse.json({ error: 'Write something first' }, { status: 400 })
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count } = await admin.from('posts').select('id', { count: 'exact', head: true }).eq('artist_id', artistId).gte('created_at', since)
  if ((count ?? 0) >= 10) return NextResponse.json({ error: 'Max 10 posts a day' }, { status: 429 })
  const { data, error } = await admin.from('posts').insert({
    artist_id: artistId, author_id: user.id, body,
    image_url: ownImagePath(b?.image_url, [user.id]) ? b.image_url : null,
    subscribers_only: !!b?.subscribers_only,
  }).select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true, id: data.id })
}
