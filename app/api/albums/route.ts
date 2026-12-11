import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage, ownImagePath } from '@/lib/label'

/** Create an album/EP for yourself or one of your label's artists. */
export async function POST(req: Request) {
  const { user } = await getSessionProfile()
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const b = await req.json().catch(() => null)
  const admin = supabaseAdmin()
  const artistId = typeof b?.artist_id === 'string' && b.artist_id ? b.artist_id : user.id
  if (!(await canManage(admin, user.id, artistId))) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const title = String(b?.title ?? '').trim().slice(0, 90)
  if (!title) return NextResponse.json({ error: 'Album title is required' }, { status: 400 })
  const year = Number(b?.year) || null
  const { count } = await admin.from('albums').select('id', { count: 'exact', head: true }).eq('artist_id', artistId)
  if ((count ?? 0) >= 50) return NextResponse.json({ error: 'Album limit reached' }, { status: 400 })
  const { data, error } = await admin.from('albums').insert({
    artist_id: artistId, title, kind: b?.kind === 'EP' ? 'EP' : 'Album',
    year: year && year >= 1900 && year <= 2100 ? year : null,
    cover_url: ownImagePath(b?.cover_url, [user.id]) ? b.cover_url : null,
  }).select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true, id: data.id })
}
