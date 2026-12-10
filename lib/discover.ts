import type { SupabaseClient } from '@supabase/supabase-js'
import type { Track } from './types'

export type DTrack = Track & { artist: { handle: string; name: string } }
export const TRACK_SELECT = '*, artist:profiles!tracks_artist_id_fkey(handle,name)'

/** Shared data for Discover: weekly top 5, new releases, ratings. */
export async function discoverData(sb: SupabaseClient) {
  const [{ data: chart }, { data: fresh }, { data: stats }] = await Promise.all([
    sb.rpc('weekly_chart', { p_genre: null }),
    sb.from('tracks').select(TRACK_SELECT).eq('status', 'live').order('created_at', { ascending: false }).limit(10),
    sb.from('track_stats').select('track_id,rating'),
  ])
  const ratings = new Map(((stats ?? []) as { track_id: string; rating: number | null }[]).map(s => [s.track_id, s.rating]))
  let top = ((chart ?? []) as { track_id: string; votes: number }[]).slice(0, 5)
  // early days: no votes yet → show the highest-rated / newest so the chart isn't empty
  if (!top.length) top = ((fresh ?? []) as DTrack[]).slice().sort((a, b) => (Number(ratings.get(b.id) ?? 0) - Number(ratings.get(a.id) ?? 0))).slice(0, 5).map(t => ({ track_id: t.id, votes: 0 }))
  const { data: topRows } = top.length ? await sb.from('tracks').select(TRACK_SELECT).in('id', top.map(r => r.track_id)) : { data: [] }
  const byId = new Map(((topRows ?? []) as DTrack[]).map(t => [t.id, t]))
  return {
    trending: top.map(r => ({ track: byId.get(r.track_id), votes: r.votes })).filter(x => x.track) as { track: DTrack; votes: number }[],
    fresh: (fresh ?? []) as DTrack[],
    ratings,
  }
}
