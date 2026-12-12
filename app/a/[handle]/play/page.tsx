import { notFound } from 'next/navigation'
import Reels from '@/components/Reels'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import type { Track } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Play' }

/** Plays an artist's tracks Reels-style, auto-advancing: popular order (default), newest, or shuffled. */
export default async function PlayArtist({ params, searchParams }: {
  params: Promise<{ handle: string }>; searchParams: Promise<{ from?: string; shuffle?: string; sort?: string }>
}) {
  const { handle } = await params
  const sp = await searchParams
  const { sb, user } = await getSessionProfile()
  const { data: p } = await sb.from('profiles').select('id').eq('handle', handle.toLowerCase()).single()
  if (!p) notFound()
  const { data: rows } = await sb.from('tracks').select('*').eq('artist_id', p.id).eq('status', 'live').order('created_at', { ascending: false })
  let tracks = (rows ?? []) as Track[]
  if (!tracks.length) notFound()
  if (sp.shuffle) tracks = tracks.map(t => [Math.random(), t] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])
  else if (sp.sort !== 'new') {
    const { data: ts } = await sb.from('track_stats').select('track_id,plays').in('track_id', tracks.map(t => t.id))
    const plays = new Map((ts ?? []).map(s => [s.track_id as string, Number(s.plays ?? 0)]))
    tracks = [...tracks].sort((a, b) => (plays.get(b.id) ?? 0) - (plays.get(a.id) ?? 0))
  }
  const start = Math.max(0, tracks.findIndex(t => t.id === sp.from))
  const list = await hydrate(sb, [...tracks.slice(start), ...tracks.slice(0, start)], user?.id ?? null)
  return <div className="reels-mode"><Reels initial={list} userId={user?.id ?? null} showTabs={false} playlist /></div>
}
