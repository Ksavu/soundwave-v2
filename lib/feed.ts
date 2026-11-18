import type { SupabaseClient } from '@supabase/supabase-js'
import type { FeedTrack, Track } from './types'

/** Hydrate raw tracks with artist info, counts, and the viewer's like/save/vote/follow state. */
export async function hydrate(sb: SupabaseClient, tracks: Track[], userId: string | null): Promise<FeedTrack[]> {
  if (!tracks.length) return []
  const ids = tracks.map(t => t.id)
  const artistIds = [...new Set(tracks.map(t => t.artist_id))]
  const [artists, stats, liked, saved, voted, following] = await Promise.all([
    sb.from('profiles').select('id,handle,name,avatar_url,verified').in('id', artistIds),
    sb.from('track_stats').select('*').in('track_id', ids),
    userId ? sb.from('likes').select('track_id').eq('user_id', userId).in('track_id', ids) : null,
    userId ? sb.from('saves').select('track_id').eq('user_id', userId).in('track_id', ids) : null,
    userId ? sb.from('votes').select('track_id').eq('user_id', userId).eq('week', weekStart()).in('track_id', ids) : null,
    userId ? sb.from('follows').select('artist_id').eq('follower_id', userId).in('artist_id', artistIds) : null,
  ])
  const set = (r: { data: Record<string, string>[] | null } | null, k: string) => new Set((r?.data ?? []).map(x => x[k]))
  const L = set(liked, 'track_id'), S = set(saved, 'track_id'), V = set(voted, 'track_id'), F = set(following, 'artist_id')
  const A = new Map((artists.data ?? []).map(a => [a.id, a]))
  const ST = new Map((stats.data ?? []).map(s => [s.track_id, s]))
  return tracks.filter(t => A.has(t.artist_id)).map(t => {
    const s = ST.get(t.id)
    return {
      ...t, artist: A.get(t.artist_id)!,
      liked: L.has(t.id), saved: S.has(t.id), voted: V.has(t.id), following: F.has(t.artist_id),
      likes: Number(s?.likes ?? 0), comments: Number(s?.comments ?? 0), week_votes: Number(s?.week_votes ?? 0),
    }
  })
}

/** Monday of the current week (UTC) as YYYY-MM-DD, matching Postgres date_trunc('week'). */
export function weekStart(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7))
  return x.toISOString().slice(0, 10)
}
