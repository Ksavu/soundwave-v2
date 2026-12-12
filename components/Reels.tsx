'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ReelVideo from './ReelVideo'
import CommentsSheet from './CommentsSheet'
import ReportSheet from './ReportSheet'
import GenreSheet from './GenreSheet'
import { GENRES, POINTS, posterUrl, type FeedTrack, type Track } from '@/lib/types'
import { supabaseBrowser } from '@/lib/supabase/client'
import { awardedSince, hydrate } from '@/lib/feed'

type Mode = 'foryou' | 'subscribed'
type Props = {
  initial: FeedTrack[]; userId: string | null; feedOffset?: number
  mode?: Mode; genres?: string[] | null   // explicit filter used for loading more (null = profile/cookie default)
  myGenres?: string[]                     // what "Genres (N)" shows and the genre sheet starts with
  variant?: 'page' | 'card'               // page = TikTok Reels page; card = featured player on Discover
  showTabs?: boolean
  playlist?: boolean                       // album play-through: no extra feed tracks, auto-advance at the end
}
type Sheet = { kind: 'comments' | 'more' | 'rate'; track: FeedTrack } | { kind: 'genres' } | null

const fmt = (n: number) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K' : String(Math.round(n))

export default function Reels({ initial, userId, feedOffset = initial.length, mode = 'foryou', genres = null, myGenres = [], variant = 'page', showTabs = true, playlist = false }: Props) {
  const [tracks, setTracks] = useState(initial)
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [toast, setToast] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const offset = useRef(feedOffset)
  const loading = useRef(false)
  const done = useRef(playlist)
  const router = useRouter()
  const sb = supabaseBrowser()
  const pickGenres = myGenres.length ? myGenres : [...GENRES]

  useEffect(() => { setTracks(initial); offset.current = feedOffset; done.current = playlist; setActive(0); box.current?.scrollTo(0, 0) }, [initial, feedOffset])

  const flash = (s: string) => { setToast(s); setTimeout(() => setToast(''), 2200) }
  const requireAuth = () => {
    if (userId) return true
    router.push('/login?mode=signup&next=' + encodeURIComponent(location.pathname + location.search))
    return false
  }
  const showPoints = async (since: string, label: string) => {
    if (!userId) return
    const pts = await awardedSince(sb, userId, since)
    flash(pts > 0 ? `+${pts} ${POINTS} · ${label}` : label)
  }
  const sinceIso = () => new Date(Date.now() - 1500).toISOString()

  useEffect(() => {
    const root = box.current
    if (!root) return
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { setActive(Number((e.target as HTMLElement).dataset.i)); setProgress(0) }
    }, { root, threshold: 0.6 })
    root.querySelectorAll('[data-i]').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [tracks.length])

  const loadMore = useCallback(async () => {
    if (loading.current || done.current) return
    loading.current = true
    const { data } = await sb.rpc('get_feed', { p_limit: 8, p_offset: offset.current, p_mode: mode, p_genres: genres })
    const raw = (data ?? []) as Track[]
    offset.current += raw.length
    if (raw.length < 8) done.current = true
    const more = await hydrate(sb, raw, userId)
    setTracks(prev => [...prev, ...more.filter(m => !prev.some(p => p.id === m.id))])
    loading.current = false
  }, [sb, userId, mode, genres])
  useEffect(() => { if (active >= tracks.length - 3) loadMore() }, [active, tracks.length, loadMore])

  // scroll only the reel stage (never the whole page — matters for the Discover card when auto-advancing)
  const go = useCallback((d: number) => {
    const el = box.current?.children[active + d] as HTMLElement | undefined
    if (el && box.current) box.current.scrollTo({ top: el.offsetTop, behavior: 'smooth' })
  }, [active])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet || (e.target as HTMLElement).closest('input,textarea,select')) return
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1) }
      if (e.key === 'm') setMuted(m => !m)
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {   // seek ±5 s in the active track
        const v = document.querySelector<HTMLVideoElement>(".tt-slide.is-playing video")
        if (v?.duration) { e.preventDefault(); v.currentTime = Math.max(0, Math.min(v.duration - 0.5, v.currentTime + (e.key === 'ArrowRight' ? 5 : -5))) }
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [go, sheet])

  const patch = (id: string, p: Partial<FeedTrack>) => setTracks(ts => ts.map(t => t.id === id ? { ...t, ...p } : t))

  async function toggle(t: FeedTrack, kind: 'like' | 'save' | 'vote') {
    if (!requireAuth()) return
    const table = kind === 'like' ? 'likes' : kind === 'save' ? 'saves' : 'votes'
    const on = kind === 'like' ? t.liked : kind === 'save' ? t.saved : t.voted
    patch(t.id, kind === 'like' ? { liked: !on, likes: t.likes + (on ? -1 : 1) }
      : kind === 'save' ? { saved: !on } : { voted: !on, week_votes: t.week_votes + (on ? -1 : 1) })
    const since = sinceIso()
    const { error } = on
      ? await sb.from(table).delete().eq('user_id', userId!).eq('track_id', t.id)
      : await sb.from(table).insert({ user_id: userId, track_id: t.id })
    if (error) { patch(t.id, { liked: t.liked, likes: t.likes, saved: t.saved, voted: t.voted, week_votes: t.week_votes }); return flash(/own (track|artists)/.test(error.message) ? error.message : 'Something went wrong') }
    if (on) { flash(kind === 'save' ? 'Removed from My Music' : kind === 'vote' ? 'Vote removed' : 'Like removed'); return }
    if (kind === 'save') showPoints(since, 'Added to My Music')
    if (kind === 'vote') showPoints(since, 'Voted in the community chart')
  }

  async function follow(t: FeedTrack) {
    if (!requireAuth()) return
    if (t.artist_id === userId) return flash('That’s you 🙂')
    const on = t.following
    setTracks(ts => ts.map(x => x.artist_id === t.artist_id ? { ...x, following: !on } : x))
    const since = sinceIso()
    const { error } = on
      ? await sb.from('follows').delete().eq('follower_id', userId!).eq('artist_id', t.artist_id)
      : await sb.from('follows').insert({ follower_id: userId, artist_id: t.artist_id })
    if (error) { setTracks(ts => ts.map(x => x.artist_id === t.artist_id ? { ...x, following: on } : x)); return flash(/own (track|artists)/.test(error.message) ? error.message : 'Something went wrong') }
    if (on) {
      setTracks(ts => ts.map(x => x.artist_id === t.artist_id && x.vip ? { ...x, locked: true, playback_id: null } : x))
      return flash(`Unsubscribed from @${t.artist.handle}`)
    }
    const vipIds = tracks.filter(x => x.artist_id === t.artist_id && x.vip).map(x => x.id)
    if (vipIds.length) {
      const { data } = await sb.from('vip_media').select('track_id,playback_id').in('track_id', vipIds)
      const M = new Map<string, string>((data ?? []).map((r: { track_id: string; playback_id: string }) => [r.track_id, r.playback_id]))
      setTracks(ts => ts.map(x => M.has(x.id) ? { ...x, locked: false, playback_id: M.get(x.id)! } : x))
    }
    showPoints(since, `Subscribed to @${t.artist.handle}`)
  }

  async function rate(t: FeedTrack, stars: number) {
    if (!requireAuth()) return
    const { error } = await sb.from('ratings').upsert({ user_id: userId, track_id: t.id, stars })
    if (error) return flash(/own (track|artists)/.test(error.message) ? error.message : 'Something went wrong')
    const count = t.my_rating ? t.rating_count : t.rating_count + 1
    const total = (t.rating ?? 0) * t.rating_count - (t.my_rating ?? 0) + stars
    patch(t.id, { my_rating: stars, rating: Math.round(total / count * 10) / 10, rating_count: count })
    setSheet(null); flash(`Rated ${stars}★`)
  }

  async function hide(t: FeedTrack) {
    if (!requireAuth()) return
    await sb.from('hidden_artists').upsert({ user_id: userId, artist_id: t.artist_id })
    setTracks(ts => ts.filter(x => x.artist_id !== t.artist_id))
    setSheet(null); flash(`Hidden @${t.artist.handle} from your feed`)
  }

  async function share(t: FeedTrack) {
    const url = `${location.origin}/t/${t.id}`
    try {
      if (navigator.share) await navigator.share({ title: `${t.artist.name} — ${t.title}`, url })
      else await navigator.clipboard.writeText(url)
    } catch { return }
    if (userId) {
      const { data } = await sb.rpc('log_share', { p_track: t.id })
      flash(data ? `+${data} ${POINTS} · Link shared` : 'Link shared')
    } else flash('Link copied')
  }

  function tap() {
    const v = box.current?.querySelector<HTMLVideoElement>(`[data-i="${active}"] video`)
    if (!v) return
    if (muted) { setMuted(false); if (v.paused) v.play().catch(() => {}); return }
    if (v.paused) v.play().catch(() => {}); else v.pause()
  }

  const genreLabel = pickGenres.length === GENRES.length ? 'All genres' : `${pickGenres.length} Genres`
  const tabs = showTabs && (
    <div className="tt-floating-header">
      <Link scroll={false} href="/reels?feed=subscribed" className={mode === 'subscribed' ? 'active' : ''} onClick={e => { if (!userId) { e.preventDefault(); requireAuth() } }}>Subscribed</Link>
      <Link scroll={false} href="/reels" className={mode === 'foryou' ? 'active' : ''}>For You</Link>
      <button onClick={() => setSheet({ kind: 'genres' })}>☷ {genreLabel}</button>
    </div>
  )
  const sheets = <>
    {sheet?.kind === 'genres' && <GenreSheet initial={pickGenres} userId={userId} onClose={() => setSheet(null)} />}
    {sheet?.kind === 'comments' && (
      <CommentsSheet track={sheet.track} userId={userId} onClose={() => setSheet(null)}
        onPosted={() => patch(sheet.track.id, { comments: sheet.track.comments + 1 })} requireAuth={requireAuth} />
    )}
    {sheet?.kind === 'rate' && (
      <div className="sheet-layer" onClick={() => setSheet(null)}>
        <div className="sheet small" onClick={e => e.stopPropagation()} role="dialog" aria-label="Rate">
          <div className="sheet-head"><b>Rate “{sheet.track.title}”</b><button onClick={() => setSheet(null)} aria-label="Close">✕</button></div>
          <div className="stars">{[1, 2, 3, 4, 5].map(n => (
            <button key={n} className={(sheet.track.my_rating ?? 0) >= n ? 'on' : ''} onClick={() => rate(sheet.track, n)} aria-label={`${n} stars`}>★</button>
          ))}</div>
        </div>
      </div>
    )}
    {sheet?.kind === 'more' && userId && (
      <ReportSheet targetType="track" targetId={sheet.track.id} userId={userId}
        hideLabel={`Hide @${sheet.track.artist.handle} from my feed`} onHide={() => hide(sheet.track)}
        onClose={() => setSheet(null)} onDone={() => { setSheet(null); flash('Thanks — our team will review it') }} />
    )}
    {toast && <div className="toast">{toast}</div>}
  </>

  if (!tracks.length) return (
    <div className={variant === 'card' ? 'reel-card' : 'tt-wrapper'}>
      {variant === 'page' && tabs}
      <div className="empty-feed">
        <h3>{mode === 'subscribed' ? 'Nothing from your subscriptions yet' : 'No reels match your genres yet'}</h3>
        <p className="muted">{mode === 'subscribed' ? 'Subscribe to artists in For You and their drops land here.' : 'Pick more genres, or be the first artist here.'}</p>
        <div className="row-gap">
          {mode === 'subscribed' ? <Link className="btn" href="/reels">Go to For You</Link> : <button className="btn" onClick={() => setSheet({ kind: 'genres' })}>☷ Change genres</button>}
          <Link className="btn primary" href="/upload">＋ Upload a track</Link>
        </div>
      </div>
      {sheets}
    </div>
  )

  return (
    <div className={variant === 'card' ? 'reel-card' : 'tt-wrapper'}>
      {variant === 'page' && tabs}
      <div className="tt-arrows">
        <button className="arrow-circle" onClick={() => go(-1)} aria-label="Previous reel" disabled={active === 0}>⌃</button>
        <button className="arrow-circle" onClick={() => go(1)} aria-label="Next reel">⌄</button>
      </div>
      <div className="tt-stage" ref={box}>
        {tracks.map((t, i) => {
          const near = Math.abs(i - active) <= 1, isActive = i === active
          const poster = posterUrl(t)
          const isPlaying = isActive && playing
          return (
            <section className={`tt-slide ${isPlaying ? 'is-playing' : 'is-paused'}`} data-i={i} key={t.id}>
              {near
                ? <ReelVideo track={t} active={isActive} muted={muted} userId={userId} playing={isPlaying}
                    onProgress={isActive ? setProgress : undefined} onPlayingChange={isActive ? setPlaying : undefined} showViz={variant === 'page'}
                    onEnded={() => { if (isActive) go(1) }} />
                : <div className="reel-media">{poster && <><img className="tt-bg tt-blur" src={poster} alt="" /><img className="tt-art" src={poster} alt="" /></>}</div>}
              <div className="tt-vignette" />
              <div className="tt-tap-zone" onClick={tap} />
              {!t.locked && <div className="tt-center-play" aria-hidden>▶</div>}

              {variant === 'card' && (
                <div className="reel-top-bar">
                  <span className="reel-pill">✦ FEATURED · {t.genre}</span>
                  <span className="reel-pill">{t.rating != null ? `★ ${t.rating.toFixed(1)} (${t.rating_count}) · ` : ''}{i + 1} / {tracks.length}</span>
                </div>
              )}
              {isActive && muted && !t.locked && <button className="unmute" onClick={tap}>🔇 Tap for sound</button>}

              {t.locked && (
                <div className="vip-lock">
                  <span className="vip-tag">★ SUBSCRIBERS ONLY</span>
                  <p>Subscribe to @{t.artist.handle} to unlock this VIP drop.</p>
                  <button className="btn vip-lock-btn" onClick={() => follow(t)}>🔒 Subscribe to @{t.artist.handle} to Unlock</button>
                </div>
              )}

              <div className="tt-actions">
                <button className={`tt-act-btn ${t.liked ? 'on' : ''}`} onClick={() => toggle(t, 'like')} aria-label="Like"><span className="tt-act-circle">{t.liked ? '♥' : '♡'}</span>{fmt(t.likes)}</button>
                <button className={`tt-act-btn ${t.voted ? 'on' : ''}`} onClick={() => toggle(t, 'vote')} aria-label="Vote"><span className="tt-act-circle">↑</span>{fmt(t.week_votes)}</button>
                <button className={`tt-act-btn ${t.my_rating ? 'on' : ''}`} onClick={() => requireAuth() && setSheet({ kind: 'rate', track: t })} aria-label="Rate"><span className="tt-act-circle">★</span>{t.rating != null ? t.rating.toFixed(1) : 'Rate'}</button>
                {variant === 'page' && <>
                  <button className="tt-act-btn" onClick={() => setSheet({ kind: 'comments', track: t })} aria-label="Comments"><span className="tt-act-circle">💬</span>{fmt(t.comments)}</button>
                  <button className={`tt-act-btn ${t.saved ? 'on' : ''}`} onClick={() => toggle(t, 'save')} aria-label="Save"><span className="tt-act-circle">{t.saved ? '✓' : '＋'}</span>{t.saved ? 'Saved' : 'Save'}</button>
                </>}
                <button className="tt-act-btn" onClick={() => share(t)} aria-label="Share"><span className="tt-act-circle">↗</span>Share</button>
                <button className="tt-act-btn" onClick={() => requireAuth() && setSheet({ kind: 'more', track: t })} aria-label="Safety"><span className="tt-act-circle">⚑</span>Safety</button>
                {variant === 'page' && <Link href={`/@${t.artist.handle}`} className="tt-disc" aria-label={`@${t.artist.handle}`}>{poster ? <img src={poster} alt="" /> : <span>♪</span>}</Link>}
              </div>

              <div className="tt-caption">
                <div className="artist-row">
                  <Link href={`/@${t.artist.handle}`} className="artist-handle">@{t.artist.handle}{t.artist.verified && <span className="tick" title="Verified">✓</span>}</Link>
                  {t.artist_id !== userId && <button className={`sub-pill ${t.following ? 'subscribed' : ''}`} onClick={() => follow(t)}>{t.following ? '✓ Subscribed' : '+ Subscribe'}</button>}
                </div>
                <h2 className="reel-title">{t.title}</h2>
                {t.album && <Link href={`/album/${t.album.id}`} className="reel-album">💿 {t.track_no ? `Track ${t.track_no} · ` : ''}{t.album.title}</Link>}
                <div className="tags">
                  {t.vip && <span className="vip-tag">VIP</span>}
                  {t.format !== 'Single' && !t.album && <span className="tag">{t.format}</span>}
                  {t.is_demo && <span className="tag demo" title="Demo content with placeholder audio">DEMO</span>}
                  {variant === 'page' && t.rating != null && <span className="tag">★ {t.rating.toFixed(1)} ({t.rating_count})</span>}
                </div>
                {t.caption && <p className="reel-desc">{t.caption} <span className="hash">#{t.genre.replace(/\W/g, '')}</span></p>}
                <span className="tt-sound-marquee">♪ Original Audio · {t.artist.name} — {t.title} ({t.genre})</span>
              </div>

              {isActive && <Seekbar progress={progress} />}
            </section>
          )
        })}
      </div>
      {sheets}
    </div>
  )
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Scrubbable progress line: tap or drag to jump forward/back. Shows time while dragging. */
function Seekbar({ progress }: { progress: number }) {
  const [drag, setDrag] = useState<number | null>(null)
  const [dur, setDur] = useState(0)
  const video = (el: HTMLElement) => el.closest('.tt-slide')?.querySelector('video') ?? null
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = (e.currentTarget.querySelector('.tt-seek-track') ?? e.currentTarget).getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  }
  const pct = drag != null ? drag * 100 : progress
  return (
    <div className={`tt-seek ${drag != null ? 'dragging' : ''}`} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
      onClick={e => e.stopPropagation()}
      onPointerDown={e => {
        e.stopPropagation()
        const v = video(e.currentTarget)
        if (!v?.duration || !isFinite(v.duration)) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setDur(v.duration); setDrag(at(e))
      }}
      onPointerMove={e => { if (drag != null) setDrag(at(e)) }}
      onPointerUp={e => {
        if (drag == null) return
        const v = video(e.currentTarget)
        if (v?.duration) v.currentTime = Math.min(at(e) * v.duration, v.duration - 0.5)
        setDrag(null)
      }}
      onPointerCancel={() => setDrag(null)}>
      {drag != null && <span className="tt-seek-time">{clock(drag * dur)} / {clock(dur)}</span>}
      <div className="tt-seek-track"><i style={{ width: `${pct}%` }} /><b style={{ left: `${pct}%` }} /></div>
    </div>
  )
}
