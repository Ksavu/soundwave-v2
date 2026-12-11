import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage, ownImagePath, removeTrack } from '@/lib/label'
import { GENRES } from '@/lib/types'

type Ctx = { params: Promise<{ id: string }> }

async function mine(id: string) {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile?.is_label) return { error: NextResponse.json({ error: 'Label accounts only' }, { status: 403 }) }
  const admin = supabaseAdmin()
  if (!/^[0-9a-f-]{36}$/i.test(id) || id === user.id || !(await canManage(admin, user.id, id)))
    return { error: NextResponse.json({ error: 'Artist not found' }, { status: 404 }) }
  return { admin, user }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params
  const r = await mine(id)
  if ('error' in r) return r.error
  const b = await req.json().catch(() => null)
  const patch: Record<string, unknown> = {}
  if (b?.name !== undefined) { const n = String(b.name).trim().slice(0, 60); if (!n) return NextResponse.json({ error: 'Name is required' }, { status: 400 }); patch.name = n }
  if (b?.handle !== undefined) {
    const h = String(b.handle).trim().toLowerCase()
    if (!/^[a-z0-9_]{3,24}$/.test(h)) return NextResponse.json({ error: 'Handle: 3–24 letters, numbers or _' }, { status: 400 })
    patch.handle = h
  }
  if (b?.bio !== undefined) patch.bio = String(b.bio).slice(0, 300)
  if (b?.genre !== undefined && GENRES.includes(b.genre)) { patch.primary_genre = b.genre; patch.genres = [b.genre] }
  if (ownImagePath(b?.avatar_url, [r.user.id])) patch.avatar_url = b.avatar_url
  if (ownImagePath(b?.banner_url, [r.user.id])) patch.banner_url = b.banner_url
  const { error } = await r.admin.from('profiles').update(patch).eq('id', id)
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'That handle is taken' : error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}

/** Removes the artist profile and all its tracks (files deleted from Mux/R2 first). */
export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params
  const r = await mine(id)
  if ('error' in r) return r.error
  const { data: tracks } = await r.admin.from('tracks').select('*').eq('artist_id', id).neq('status', 'removed')
  for (const t of tracks ?? []) await removeTrack(r.admin, t, r.user.id)
  const { error } = await r.admin.auth.admin.deleteUser(id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
