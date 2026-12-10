import type { SupabaseClient } from '@supabase/supabase-js'
import type { Track } from './types'

export type DTrack = Track & { artist: { handle: string; name: string } }

/** Shared data for the Discover page and the desktop home: weekly top 5, new releases, ratings. */
export async function discoverData(sb: SupabaseClient) {
  const sel = '*, artist:profiles!tracks_artist_id_fkey(handle,name)'
  const [{ data: chart }, { data: fresh }, { data: stats }] = await Promise.all([
    sb.rpc('weekly_chart', { p_genre: null }),
    sb.from('tracks').select(sel).eq('status', 'live').order('created_at', { ascending: false }).limit(10),
    sb.from('track_stats').select('track_id,rating'),
  ])
  const top = ((chart ?? []) as { track_id: string; votes: number }[]).slice(0, 5)
  const { data: topRows } = top.length ? await sb.from('tracks').select(sel).in('id', top.map(r => r.track_id)) : { data: [] }
  const byId = new Map(((topRows ?? []) as DTrack[]).map(t => [t.id, t]))
  const ratings = new Map(((stats ?? []) as { track_id: string; rating: number | null }[]).map(s => [s.track_id, s.rating]))
  return {
    trending: top.map(r => ({ track: byId.get(r.track_id), votes: r.votes })).filter(x => x.track) as { track: DTrack; votes: number }[],
    fresh: (fresh ?? []) as DTrack[],
    ratings,
  }
}
