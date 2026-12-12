'use client'
import { useEffect, useRef } from 'react'
import type Hls from 'hls.js'
import { mediaSrc, posterUrl, type FeedTrack } from '@/lib/types'
import { supabaseBrowser } from '@/lib/supabase/client'
import Visualizer from './Visualizer'

type Props = {
  track: FeedTrack; active: boolean; muted: boolean; userId: string | null; playing: boolean
  onProgress?: (pct: number) => void; onPlayingChange?: (p: boolean) => void; showViz?: boolean
  onEnded?: () => void
}

/**
 * One reel's media, full-bleed like the demo: the artwork or video fills the whole card (no square crop).
 * Only mounted for the active reel and its neighbours (max 3 media elements alive).
 * Plays Mux HLS, or a direct audio file for demo tracks.
 */
export default function ReelVideo({ track, active, muted, userId, playing, onProgress, onPlayingChange, showViz = true, onEnded }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const watched = useRef({ ms: 0, last: 0, completed: false })
  const poster = posterUrl(track)
  const src = track.locked ? null : mediaSrc(track)
  const audioOnly = track.is_audio || !src || src.kind === 'file'

  const activeRef = useRef(active)
  activeRef.current = active

  useEffect(() => {
    const v = ref.current
    if (!v || !src) return
    let hls: Hls | undefined, cancelled = false
    const startIfActive = () => { if (activeRef.current && v.paused) v.play().catch(() => { v.muted = true; v.play().catch(() => onPlayingChange?.(false)) }) }
    if (src.kind === 'file') { v.src = src.url; return () => { v.removeAttribute('src'); v.load() } }
    // HLS: use hls.js wherever it works (Chrome/Android/desktop). Native HLS only where hls.js can't run (iPhone Safari).
    import('hls.js').then(({ default: H }) => {
      if (cancelled) return
      if (!H.isSupported()) { v.src = src.url; v.addEventListener('loadedmetadata', startIfActive, { once: true }); return }
      hls = new H({ maxBufferLength: 10, capLevelToPlayerSize: !audioOnly })
      hls.on(H.Events.MANIFEST_PARSED, startIfActive)
      hls.on(H.Events.ERROR, (_e, d) => {
        if (!d.fatal || !hls) return
        if (d.type === H.ErrorTypes.NETWORK_ERROR) hls.startLoad()
        else if (d.type === H.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()
      })
      hls.loadSource(src.url); hls.attachMedia(v)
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
      v.play().catch(() => { v.muted = true; v.play().catch(() => onPlayingChange?.(false)) })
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
    <div className="reel-media">
      {poster && <img className="tt-bg tt-blur" src={poster} alt="" aria-hidden />}
      {audioOnly && poster && <img className={`tt-art ${playing ? 'zoom' : ''}`} src={poster} alt={`${track.title} artwork`} />}
      {audioOnly && !poster && <div className="tt-bg tt-ph">♪</div>}
      {showViz && audioOnly && !track.locked && active && <Visualizer className="reel-viz" style={track.visual_style ?? 'bars'} color={track.visual_color ?? '#a27cff'} playing={playing} />}
      {src && (
        <video ref={ref} className={audioOnly ? 'audio-only' : 'tt-video'} poster={audioOnly ? undefined : poster ?? undefined}
          playsInline loop={!onEnded} muted={muted} onEnded={onEnded} preload={active ? 'auto' : 'metadata'}
          onPause={() => { onPlayingChange?.(false); const w = watched.current; if (w.last) { w.ms += performance.now() - w.last; w.last = 0 } }}
          onPlay={() => { onPlayingChange?.(true); watched.current.last = performance.now() }}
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
