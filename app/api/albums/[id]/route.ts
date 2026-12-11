import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage, ownImagePath } from '@/lib/label'

type Ctx = { params: Promise<{ id: string }> }

async function ownAlbum(id: string) {
  const { user, profile } = await getSessionProfile()
  if (!user) return { error: NextResponse.json({ error: 'Sign in first' }, { status: 401 }) }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: NextResponse.json({ error: 'Bad request' }, { status: 400 }) }
  const admin = supabaseAdmin()
  const { data: a } = await admin.from('albums').select('*').eq('id', id).single()
  if (!a || !(profile?.is_admin || await canManage(admin, user.id, a.artist_id))) return { error: NextResponse.json({ error: 'Album not found' }, { status: 404 }) }
  return { a, admin, user }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params
  const r = await ownAlbum(id)
  if ('error' in r) return r.error
  const b = await req.json().catch(() => null)
  const patch: Record<string, unknown> = {}
  if (b?.title !== undefined) { const t = String(b.title).trim().slice(0, 90); if (!t) return NextResponse.json({ error: 'Title is required' }, { status: 400 }); patch.title = t }
  if (b?.kind === 'Album' || b?.kind === 'EP') patch.kind = b.kind
  if (b?.year !== undefined) { const y = Number(b.year) || null; patch.year = y && y >= 1900 && y <= 2100 ? y : null }
  if (ownImagePath(b?.cover_url, [r.user.id])) patch.cover_url = b.cover_url
  const { error } = await r.admin.from('albums').update(patch).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  if (patch.kind) await r.admin.from('tracks').update({ format: patch.kind }).eq('album_id', id)
  return NextResponse.json({ ok: true })
}

/** Deletes the album only — its tracks stay up as singles. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params
  const r = await ownAlbum(id)
  if ('error' in r) return r.error
  await r.admin.from('tracks').update({ album_id: null, track_no: null, format: 'Single' }).eq('album_id', id)
  const { error } = await r.admin.from('albums').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
