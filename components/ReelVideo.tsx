'use client'
import { useEffect, useRef } from 'react'
import type Hls from 'hls.js'
import { hlsUrl, posterUrl, type FeedTrack } from '@/lib/types'
import { supabaseBrowser } from '@/lib/supabase/client'

type Props = {
  track: FeedTrack
  active: boolean
  muted: boolean
  userId: string | null
  onTap: () => void
  onProgress?: (pct: number) => void
}

/**
 * One reel's media. Only mounted for the active reel and its neighbours
 * (max 3 <video> elements alive), so memory stays flat on phones.
 */
export default function ReelVideo({ track, active, muted, userId, onTap, onProgress }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const watched = useRef({ ms: 0, last: 0, completed: false })
  const poster = posterUrl(track)

  // attach HLS (native on Safari/iOS, hls.js elsewhere)
  useEffect(() => {
    const v = ref.current
    if (!v || !track.playback_id) return
    const src = hlsUrl(track.playback_id)
    let hls: Hls | undefined
    let cancelled = false
    if (v.canPlayType('application/vnd.apple.mpegurl')) v.src = src
    else import('hls.js').then(({ default: H }) => {
      if (cancelled || !H.isSupported()) return
      hls = new H({ capLevelToPlayerSize: true, maxBufferLength: 10 })
      hls.loadSource(src)
      hls.attachMedia(v)
    })
    return () => { cancelled = true; hls?.destroy() }
  }, [track.playback_id])

  useEffect(() => { if (ref.current) ref.current.muted = muted }, [muted])

  // play/pause with visibility; log a view when the reel stops being active
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (active) {
      watched.current = { ms: 0, last: performance.now(), completed: false }
      v.currentTime = 0
      v.play().catch(() => { v.muted = true; v.play().catch(() => {}) })
      return () => {
        v.pause()
        const w = watched.current
        if (w.last) w.ms += performance.now() - w.last
        if (w.ms > 1500) {
          supabaseBrowser().from('views').insert({
            track_id: track.id, user_id: userId, watched_ms: Math.min(Math.round(w.ms), 3_600_000), completed: w.completed,
          }).then(() => {})
        }
      }
    } else v.pause()
  }, [active, track.id, userId])

  return (
    <div className="reel-media" onClick={onTap}>
      {(track.is_audio || !track.playback_id) && poster && (
        <>
          <img className="reel-backdrop" src={poster} alt="" aria-hidden />
          <img className="reel-cover" src={poster} alt={`${track.title} artwork`} />
        </>
      )}
      <video
        ref={ref}
        className={track.is_audio ? 'audio-only' : ''}
        poster={track.is_audio ? undefined : poster ?? undefined}
        playsInline
        loop
        muted={muted}
        preload={active ? 'auto' : 'metadata'}
        onPause={() => { const w = watched.current; if (w.last) { w.ms += performance.now() - w.last; w.last = 0 } }}
        onPlay={() => { watched.current.last = performance.now() }}
        onTimeUpdate={e => {
          const v = e.currentTarget
          if (!v.duration) return
          if (v.currentTime / v.duration > 0.9) watched.current.completed = true
          onProgress?.(v.currentTime / v.duration * 100)
        }}
      />
    </div>
  )
}
