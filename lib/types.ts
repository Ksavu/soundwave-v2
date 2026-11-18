export type Profile = {
  id: string; handle: string; name: string; avatar_url: string | null; banner_url: string | null
  bio: string | null; role: 'listener' | 'artist'; verified: boolean; is_admin: boolean
}
export type Track = {
  id: string; artist_id: string; title: string; genre: string; caption: string | null
  cover_url: string | null; playback_id: string | null; is_audio: boolean; duration: number | null
  status: 'processing' | 'live' | 'removed' | 'errored'; created_at: string
}
export type FeedTrack = Track & {
  artist: Pick<Profile, 'id' | 'handle' | 'name' | 'avatar_url' | 'verified'>
  liked: boolean; saved: boolean; voted: boolean; following: boolean
  likes: number; comments: number; week_votes: number
}
export const GENRES = ['Hip-Hop', 'R&B', 'Dancehall', 'Afrobeats', 'Electronic', 'Pop', 'Rock', 'Other'] as const
export const hlsUrl = (id: string) => `https://stream.mux.com/${id}.m3u8`
export const posterUrl = (t: Pick<Track, 'cover_url' | 'playback_id' | 'is_audio'>) =>
  t.cover_url ?? (t.playback_id && !t.is_audio ? `https://image.mux.com/${t.playback_id}/thumbnail.webp?time=1` : null)
