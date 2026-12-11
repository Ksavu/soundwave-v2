import { notFound } from 'next/navigation'
import Reels from '@/components/Reels'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import type { Track } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Play album' }

/** Plays an album/EP in order, Reels-style, auto-advancing to the next track. */
export default async function PlayAlbum({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params
  const { from } = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { sb, user } = await getSessionProfile()
  const { data: tracks } = await sb.from('tracks').select('*').eq('album_id', id).eq('status', 'live')
    .order('track_no', { ascending: true, nullsFirst: false }).order('created_at')
  if (!tracks?.length) notFound()
  const start = Math.max(0, tracks.findIndex(t => t.id === from))
  const list = await hydrate(sb, [...tracks.slice(start), ...tracks.slice(0, start)] as Track[], user?.id ?? null)
  return <div className="reels-mode"><Reels initial={list} userId={user?.id ?? null} showTabs={false} playlist /></div>
}
