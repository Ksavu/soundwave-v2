import { NextResponse } from 'next/server'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { canManage, ownImagePath } from '@/lib/label'

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { user, profile } = await getSessionProfile()
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  const admin = supabaseAdmin()
  const { data: p } = await admin.from('posts').select('artist_id,author_id,image_url').eq('id', id).single()
  if (!p || !(profile?.is_admin || await canManage(admin, user.id, p.artist_id))) return NextResponse.json({ error: 'Post not found' }, { status: 404 })
  const img = ownImagePath(p.image_url, [p.author_id])
  if (img) await admin.storage.from('images').remove([img])
  await admin.from('notifications').delete().in('type', ['post', 'reply']).eq('target_id', id)
  const { error } = await admin.from('posts').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}
