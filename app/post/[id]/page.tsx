import { notFound, redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase/server'

/** Short link for a Community post (used by notifications): /post/<id> → the artist's Community tab. */
export default async function PostLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const sb = await supabaseServer()
  const { data: p } = await sb.from('posts').select('artist:profiles!posts_artist_id_fkey(handle)').eq('id', id).single()
  const handle = (p?.artist as unknown as { handle: string } | null)?.handle
  if (!handle) notFound()
  redirect(`/a/${handle}?tab=community#post-${id}`)
}
