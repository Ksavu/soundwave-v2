export type Profile = {
  id: string; handle: string; name: string; avatar_url: string | null; banner_url: string | null
  bio: string | null; role: 'listener' | 'artist'; verified: boolean; is_admin: boolean
  onboarded: boolean; genres: string[]; primary_genre: string | null; plan: 'Free' | 'Creator Pro' | 'Creator Plus'
  badge: string | null; early_access: boolean; live_enabled: boolean; is_demo?: boolean
  is_label?: boolean; label_requested?: boolean; label_id?: string | null; managed?: boolean
}
export type Track = {
  id: string; artist_id: string; title: string; genre: string; caption: string | null
  cover_url: string | null; playback_id: string | null; is_audio: boolean; duration: number | null
  status: 'processing' | 'live' | 'removed' | 'errored'; created_at: string
  format: 'Single' | 'EP' | 'Album'; vip: boolean; visual_style: 'bars' | 'wave' | 'ring'; visual_color: string
  is_demo?: boolean; audio_url?: string | null; album_id?: string | null; track_no?: number | null
}
export type FeedTrack = Track & {
  artist: Pick<Profile, 'id' | 'handle' | 'name' | 'avatar_url' | 'verified'>
  liked: boolean; saved: boolean; voted: boolean; following: boolean; my_rating: number | null
  likes: number; comments: number; week_votes: number; rating: number | null; rating_count: number
  locked: boolean
  album?: { id: string; title: string; kind: 'Album' | 'EP' } | null
}
export const GENRES = ['Hip-Hop', 'R&B', 'Dancehall', 'Afrobeats', 'Electronic', 'Pop', 'Trap', 'Amapiano', 'Reggaeton',
  'Alternative / Indie', 'Lo-Fi', 'Rock', 'Latin', 'House', 'Drill', 'Soul', 'Jazz', 'Country', 'Ambient', 'Other'] as const
export const POINTS = 'TunePoints'
export const hlsUrl = (id: string) => `https://stream.mux.com/${id}.m3u8`
/** Where the media comes from: Mux HLS, or a direct audio file (demo tracks). */
export const mediaSrc = (t: Pick<Track, 'playback_id' | 'audio_url'>): { kind: 'hls' | 'file'; url: string } | null => {
  if (t.playback_id?.startsWith('audio:')) return { kind: 'file', url: t.playback_id.slice(6) }
  if (t.playback_id) return { kind: 'hls', url: hlsUrl(t.playback_id) }
  if (t.audio_url) return { kind: 'file', url: t.audio_url }
  return null
}
export const posterUrl = (t: Pick<Track, 'cover_url' | 'playback_id' | 'is_audio'>) =>
  t.cover_url ?? (t.playback_id && !t.is_audio && !t.playback_id.startsWith('audio:') ? `https://image.mux.com/${t.playback_id}/thumbnail.webp?time=1` : null)

export function level(lifetime: number) {
  const tiers = [['Listener', 0], ['Supporter', 500], ['Insider', 2000], ['Elite', 5000], ['Legend', 15000]] as const
  let i = 0
  while (i < tiers.length - 1 && lifetime >= tiers[i + 1][1]) i++
  const [name, min] = tiers[i]
  const next = tiers[i + 1]?.[1] ?? null
  return { name, next, pct: next ? Math.round((lifetime - min) / (next - min) * 100) : 100 }
}

export type Album = { id: string; artist_id: string; title: string; kind: 'Album' | 'EP'; cover_url: string | null; year: number | null; created_at: string }
