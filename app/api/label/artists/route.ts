import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { MAX_LABEL_ARTISTS, ownImagePath, roster } from '@/lib/label'
import { GENRES } from '@/lib/types'

/** Label creates a managed artist profile. Behind the scenes it's a login-less account the label controls. */
export async function POST(req: Request) {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile?.is_label) return NextResponse.json({ error: 'Label accounts only' }, { status: 403 })
  const admin = supabaseAdmin()
  if ((await roster(admin, user.id)).length >= MAX_LABEL_ARTISTS)
    return NextResponse.json({ error: `A label can have up to ${MAX_LABEL_ARTISTS} artists for now` }, { status: 400 })

  const b = await req.json().catch(() => null)
  const name = String(b?.name ?? '').trim().slice(0, 60)
  const handle = String(b?.handle ?? '').trim().toLowerCase()
  const genre = GENRES.includes(b?.genre) ? b.genre : null
  if (!name) return NextResponse.json({ error: 'Artist name is required' }, { status: 400 })
  if (!/^[a-z0-9_]{3,24}$/.test(handle)) return NextResponse.json({ error: 'Handle: 3–24 letters, numbers or _' }, { status: 400 })
  const { data: taken } = await admin.from('profiles').select('id').eq('handle', handle).maybeSingle()
  if (taken) return NextResponse.json({ error: 'That handle is taken' }, { status: 400 })

  const { data: created, error } = await admin.auth.admin.createUser({
    email: `artist-${crypto.randomUUID()}@managed.votune.space`, email_confirm: true, user_metadata: { full_name: name },
  })
  if (error || !created.user) return NextResponse.json({ error: error?.message ?? 'Could not create artist' }, { status: 500 })
  const id = created.user.id
  const { error: upErr } = await admin.from('profiles').update({
    handle, name, bio: String(b?.bio ?? '').slice(0, 300),
    avatar_url: ownImagePath(b?.avatar_url, [user.id]) ? b.avatar_url : null,
    role: 'artist', onboarded: true, primary_genre: genre, genres: genre ? [genre] : [],
    label_id: user.id, managed: true,
  }).eq('id', id)
  if (upErr) { await admin.auth.admin.deleteUser(id); return NextResponse.json({ error: upErr.message }, { status: 400 }) }
  await admin.from('points_ledger').delete().eq('user_id', id) // no sign-up bonus for managed profiles
  return NextResponse.json({ ok: true, id, handle })
}
