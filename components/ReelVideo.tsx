'use client'
import { useEffect, useRef, useState } from 'react'
import type Hls from 'hls.js'
import { mediaSrc, posterUrl, type FeedTrack } from '@/lib/types'
import { supabaseBrowser } from '@/lib/supabase/client'
import Visualizer from './Visualizer'

type Props = { track: FeedTrack; active: boolean; muted: boolean; userId: string | null; onTap: () => void; onProgress?: (pct: number) => void }

/**
 * One reel's media. Only mounted for the active reel and its neighbours (max 3 media elements alive).
 * Plays Mux HLS, or a direct audio file for demo tracks. Audio-only releases show cover art + visualizer.
 */
export default function ReelVideo({ track, active, muted, userId, onTap, onProgress }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const watched = useRef({ ms: 0, last: 0, completed: false })
  const [playing, setPlaying] = useState(false)
  const poster = posterUrl(track)
  const src = track.locked ? null : mediaSrc(track)
  const audioOnly = track.is_audio || !src || src.kind === 'file'

  useEffect(() => {
    const v = ref.current
    if (!v || !src) return
    let hls: Hls | undefined, cancelled = false
    if (src.kind === 'file' || v.canPlayType('application/vnd.apple.mpegurl')) v.src = src.url
    else import('hls.js').then(({ default: H }) => {
      if (cancelled || !H.isSupported()) return
      hls = new H({ capLevelToPlayerSize: true, maxBufferLength: 10 }); hls.loadSource(src.url); hls.attachMedia(v)
    })
    return () => { cancelled = true; hls?.destroy(); v.removeAttribute('src'); v.load() }
  }, [src?.url, src?.kind])

  useEffect(() => { if (ref.current) ref.current.muted = muted }, [muted])

  useEffect(() => {
    const v = ref.current
    if (!v || !src) return
    if (active) {
      watched.current = { ms: 0, last: performance.now(), completed: false }
      v.currentTime = 0
      v.play().catch(() => { v.muted = true; v.play().catch(() => {}) })
      return () => {
        v.pause()
        const w = watched.current
        if (w.last) w.ms += performance.now() - w.last
        if (w.ms > 1500) supabaseBrowser().from('views').insert({
          track_id: track.id, user_id: userId, watched_ms: Math.min(Math.round(w.ms), 3_600_000), completed: w.completed,
        }).then(() => {})
      }
    } else v.pause()
  }, [active, track.id, userId, !!src])

  return (
    <div className="reel-media" onClick={onTap}>
      {audioOnly && poster && <>
        <img className="reel-backdrop" src={poster} alt="" aria-hidden />
        <img className="reel-cover" src={poster} alt={`${track.title} artwork`} />
      </>}
      {audioOnly && !track.locked && active && <Visualizer className="reel-viz" style={track.visual_style ?? 'bars'} color={track.visual_color ?? '#a27cff'} playing={playing} />}
      {src && (
        <video ref={ref} className={audioOnly ? 'audio-only' : ''} poster={audioOnly ? undefined : poster ?? undefined}
          playsInline loop muted={muted} preload={active ? 'auto' : 'metadata'}
          onPause={() => { setPlaying(false); const w = watched.current; if (w.last) { w.ms += performance.now() - w.last; w.last = 0 } }}
          onPlay={() => { setPlaying(true); watched.current.last = performance.now() }}
          onTimeUpdate={e => {
            const v = e.currentTarget
            if (!v.duration) return
            if (v.currentTime / v.duration > 0.9) watched.current.completed = true
            onProgress?.(v.currentTime / v.duration * 100)
          }} />
      )}
    </div>
  )
}
