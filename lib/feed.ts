import type { SupabaseClient } from '@supabase/supabase-js'
import type { FeedTrack, Track } from './types'

/** Hydrate raw tracks with artist info, counts, ratings, VIP access and the viewer's own state. */
export async function hydrate(sb: SupabaseClient, tracks: Track[], userId: string | null): Promise<FeedTrack[]> {
  if (!tracks.length) return []
  const ids = tracks.map(t => t.id)
  const vipIds = tracks.filter(t => t.vip).map(t => t.id)
  const artistIds = [...new Set(tracks.map(t => t.artist_id))]
  const albumIds = [...new Set(tracks.map(t => t.album_id).filter(Boolean))] as string[]
  const [albums, artists, stats, liked, saved, voted, following, rated, vip] = await Promise.all([
    albumIds.length ? sb.from('albums').select('id,title,kind').in('id', albumIds) : null,
    sb.from('profiles').select('id,handle,name,avatar_url,verified').in('id', artistIds),
    sb.from('track_stats').select('*').in('track_id', ids),
    userId ? sb.from('likes').select('track_id').eq('user_id', userId).in('track_id', ids) : null,
    userId ? sb.from('saves').select('track_id').eq('user_id', userId).in('track_id', ids) : null,
    userId ? sb.from('votes').select('track_id').eq('user_id', userId).eq('week', weekStart()).in('track_id', ids) : null,
    userId ? sb.from('follows').select('artist_id').eq('follower_id', userId).in('artist_id', artistIds) : null,
    userId ? sb.from('ratings').select('track_id,stars').eq('user_id', userId).in('track_id', ids) : null,
    vipIds.length && userId ? sb.from('vip_media').select('track_id,playback_id').in('track_id', vipIds) : null,
  ])
  const set = (r: { data: Record<string, string>[] | null } | null, k: string) => new Set((r?.data ?? []).map(x => x[k]))
  const L = set(liked, 'track_id'), S = set(saved, 'track_id'), V = set(voted, 'track_id'), F = set(following, 'artist_id')
  const R = new Map((rated?.data ?? []).map((r: { track_id: string; stars: number }) => [r.track_id, r.stars]))
  const VIP = new Map((vip?.data ?? []).map((r: { track_id: string; playback_id: string }) => [r.track_id, r.playback_id]))
  const AL = new Map((albums?.data ?? []).map((a: { id: string; title: string; kind: 'Album' | 'EP' }) => [a.id, a]))
  const A = new Map((artists.data ?? []).map(a => [a.id, a]))
  const ST = new Map((stats.data ?? []).map(s => [s.track_id, s]))
  return tracks.filter(t => A.has(t.artist_id)).map(t => {
    const s = ST.get(t.id)
    const unlocked = !t.vip || VIP.has(t.id)
    return {
      ...t, playback_id: t.vip ? VIP.get(t.id) ?? null : t.playback_id,
      artist: A.get(t.artist_id)!, locked: !unlocked, album: t.album_id ? AL.get(t.album_id) ?? null : null,
      liked: L.has(t.id), saved: S.has(t.id), voted: V.has(t.id), following: F.has(t.artist_id), my_rating: R.get(t.id) ?? null,
      likes: Number(s?.likes ?? 0), comments: Number(s?.comments ?? 0), week_votes: Number(s?.week_votes ?? 0),
      rating: s?.rating != null ? Number(s.rating) : null, rating_count: Number(s?.rating_count ?? 0),
    }
  })
}

/** Monday of the current week (UTC) as YYYY-MM-DD, matching Postgres date_trunc('week'). */
export function weekStart(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7))
  return x.toISOString().slice(0, 10)
}

/** After an action, show the points the server actually awarded (it enforces caps and once-per-target). */
export async function awardedSince(sb: SupabaseClient, userId: string, sinceIso: string) {
  const { data } = await sb.from('points_ledger').select('points').eq('user_id', userId).gt('created_at', sinceIso).gt('points', 0)
  return (data ?? []).reduce((a: number, r: { points: number }) => a + r.points, 0)
}
