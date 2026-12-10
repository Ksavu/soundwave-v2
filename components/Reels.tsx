'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ReelVideo from './ReelVideo'
import CommentsSheet from './CommentsSheet'
import ReportSheet from './ReportSheet'
import GenrePicker from './GenrePicker'
import { GENRES, POINTS, posterUrl, type FeedTrack, type Track } from '@/lib/types'
import { supabaseBrowser } from '@/lib/supabase/client'
import { awardedSince, hydrate } from '@/lib/feed'

type Mode = 'foryou' | 'subscribed'
type Props = {
  initial: FeedTrack[]; userId: string | null; feedOffset?: number
  mode?: Mode; genres?: string[] | null      // genres = explicit filter (from URL) or null = profile default
  myGenres?: string[]                        // what the genre picker starts with
  showTabs?: boolean
  embedded?: boolean                         // inside the desktop home instead of full screen
}
type Sheet = { kind: 'comments' | 'more' | 'rate' | 'genres'; track?: FeedTrack } | null

const fmt = (n: number) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K' : String(Math.round(n))

export default function Reels({ initial, userId, feedOffset = initial.length, mode = 'foryou', genres = null, myGenres = [], showTabs = true, embedded = false }: Props) {
  const [tracks, setTracks] = useState(initial)
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [toast, setToast] = useState('')
  const [pickGenres, setPickGenres] = useState<string[]>(myGenres.length ? myGenres : [...GENRES])
  const box = useRef<HTMLDivElement>(null)
  const offset = useRef(feedOffset)
  const loading = useRef(false)
  const done = useRef(false)
  const router = useRouter()
  const sb = supabaseBrowser()

  useEffect(() => { setTracks(initial); offset.current = feedOffset; done.current = false; setActive(0); box.current?.scrollTo(0, 0) }, [initial, feedOffset])

  const flash = (s: string) => { setToast(s); setTimeout(() => setToast(''), 2000) }
  const requireAuth = () => {
    if (userId) return true
    router.push('/login?mode=signup&next=' + encodeURIComponent(location.pathname + location.search))
    return false
  }
  const showPoints = async (since: string, fallback: string) => {
    if (!userId) return
    const pts = await awardedSince(sb, userId, since)
    flash(pts > 0 ? `+${pts} ${POINTS} · ${fallback}` : fallback)
  }
  const sinceIso = () => new Date(Date.now() - 1500).toISOString()

  useEffect(() => {
    const root = box.current
    if (!root) return
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) {
        setActive(Number((e.target as HTMLElement).dataset.i)); setPaused(false); setProgress(0)
      }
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet || (e.target as HTMLElement).closest('input,textarea,select')) return
      const go = (d: number) => box.current?.children[active + d]?.scrollIntoView({ behavior: 'smooth' })
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1) }
      if (e.key === 'm') setMuted(m => !m)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [active, sheet])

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
    if (error) { patch(t.id, { liked: t.liked, likes: t.likes, saved: t.saved, voted: t.voted, week_votes: t.week_votes }); return flash('Something went wrong') }
    if (on) { if (kind === 'save') flash('Removed from your library'); return }
    if (kind === 'save') showPoints(since, 'Saved to your library')
    if (kind === 'vote') showPoints(since, 'Vote counted for this week’s chart')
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
    if (error) { setTracks(ts => ts.map(x => x.artist_id === t.artist_id ? { ...x, following: on } : x)); return flash('Something went wrong') }
    if (on) {
      // lose access to VIP drops again
      setTracks(ts => ts.map(x => x.artist_id === t.artist_id && x.vip ? { ...x, locked: true, playback_id: null } : x))
      return flash(`Unsubscribed from @${t.artist.handle}`)
    }
    // unlock this artist's VIP drops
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
    if (error) return flash('Something went wrong')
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
      else { await navigator.clipboard.writeText(url) }
    } catch { return }
    if (userId) {
      const { data } = await sb.rpc('log_share', { p_track: t.id })
      flash(data ? `+${data} ${POINTS} · Link shared` : 'Link shared')
    } else flash('Link copied')
  }

  async function saveGenres() {
    if (!pickGenres.length) return flash('Pick at least one genre')
    setSheet(null)
    if (userId) {
      await sb.from('profiles').update({ genres: pickGenres }).eq('id', userId)
      const q = new URLSearchParams(location.search); q.delete('g')
      router.replace('/?' + q.toString(), { scroll: false }); router.refresh()
    } else {
      const q = new URLSearchParams(location.search)
      if (pickGenres.length === GENRES.length) q.delete('g'); else q.set('g', pickGenres.join(','))
      router.replace('/?' + q.toString(), { scroll: false })
    }
  }

  function tap() {
    if (muted) { setMuted(false); return }
    const v = box.current?.querySelector<HTMLVideoElement>(`[data-i="${active}"] video`)
    if (!v) return
    if (v.paused) { v.play(); setPaused(false) } else { v.pause(); setPaused(true) }
  }

  const tabs = showTabs && (
    <div className="feed-tabs">
      <Link scroll={false} href={`/?feed=subscribed${genres ? '&g=' + encodeURIComponent(genres.join(',')) : ''}`} className={mode === 'subscribed' ? 'on' : ''} onClick={e => { if (!userId) { e.preventDefault(); requireAuth() } }}>Subscribed</Link>
      <Link scroll={false} href={`/${genres ? '?g=' + encodeURIComponent(genres.join(',')) : ''}`} className={mode === 'foryou' ? 'on' : ''}>For You</Link>
      <button className="genre-btn" onClick={() => setSheet({ kind: 'genres' })} aria-label="Choose genres">☷</button>
    </div>
  )

  const wrap = (children: React.ReactNode) => <div className={`reels-wrap ${embedded ? 'embedded' : ''}`}>{children}</div>

  if (!tracks.length) return wrap(
    <div className="empty-feed">
      {tabs}
      <h2>{mode === 'subscribed' ? 'Nothing from your subscriptions yet' : 'No reels in these genres yet'}</h2>
      <p className="muted">{mode === 'subscribed' ? 'Subscribe to artists in For You and their drops land here.' : 'Try more genres, or be the first artist here.'}</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
        {mode === 'subscribed' ? <Link className="btn primary" href="/">Go to For You</Link> : <button className="btn ghost" onClick={() => setSheet({ kind: 'genres' })}>Change genres</button>}
        <Link className="btn primary" href="/upload">Upload a track</Link>
      </div>
      {sheet?.kind === 'genres' && genresSheet()}
    </div>
  )

  function genresSheet() {
    return (
      <div className="sheet-layer" onClick={() => setSheet(null)}>
        <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Choose genres">
          <div className="sheet-head"><b>Choose genres to hear</b><button onClick={() => setSheet(null)} aria-label="Close">✕</button></div>
          <div className="sheet-body"><GenrePicker value={pickGenres} onChange={setPickGenres} /></div>
          <div className="sheet-foot"><button className="btn primary" onClick={saveGenres}>Save genres</button></div>
        </div>
      </div>
    )
  }

  return wrap(
    <>
      {tabs}
      <div className="reels" ref={box}>
        {tracks.map((t, i) => {
          const near = Math.abs(i - active) <= 1
          const poster = posterUrl(t)
          return (
            <section className="reel" data-i={i} key={t.id}>
              {near
                ? <ReelVideo track={t} active={i === active} muted={muted} userId={userId} onTap={tap} onProgress={i === active ? setProgress : undefined} />
                : <div className="reel-media">{poster && <img className="reel-backdrop" src={poster} alt="" />}</div>}
              <div className="reel-shade" />

              {t.locked && (
                <div className="vip-lock">
                  <span className="vip-tag">★ SUBSCRIBERS ONLY</span>
                  <p>Subscribe to @{t.artist.handle} to unlock this VIP drop.</p>
                  <button className="btn primary" onClick={() => follow(t)}>🔒 Subscribe to unlock</button>
                </div>
              )}
              {i === active && muted && !t.locked && <button className="unmute" onClick={() => setMuted(false)}>🔇 Tap for sound</button>}
              {i === active && paused && <div className="paused-icon" aria-hidden>▶</div>}

              <div className="reel-info">
                <div className="artist-row">
                  <Link href={`/@${t.artist.handle}`} className="artist-link">
                    {t.artist.avatar_url ? <img src={t.artist.avatar_url} alt="" className="av" /> : <span className="av">{t.artist.name.slice(0, 1).toUpperCase()}</span>}
                    @{t.artist.handle}{t.artist.verified && <span className="tick" title="Verified">✓</span>}
                  </Link>
                  {t.artist_id !== userId && (
                    <button className={`follow ${t.following ? 'on' : ''}`} onClick={() => follow(t)}>{t.following ? 'Subscribed' : 'Subscribe'}</button>
                  )}
                </div>
                <h2>{t.title}</h2>
                <div className="tags">
                  {t.vip && <span className="vip-tag">VIP</span>}
                  {t.format !== 'Single' && <span className="tag">{t.format}</span>}
                  {t.is_demo && <span className="tag demo" title="Demo content with placeholder audio">DEMO</span>}
                  {t.rating != null && <span className="tag">★ {t.rating.toFixed(1)} ({t.rating_count})</span>}
                </div>
                {t.caption && <p className="caption">{t.caption}</p>}
                <span className="genre">#{t.genre.replace(/\W/g, '')}</span>
              </div>

              <div className="reel-actions">
                <button onClick={() => toggle(t, 'like')} className={t.liked ? 'on' : ''} aria-label="Like"><span>{t.liked ? '♥' : '♡'}</span>{fmt(t.likes)}</button>
                <button onClick={() => setSheet({ kind: 'comments', track: t })} aria-label="Comments"><span>💬</span>{fmt(t.comments)}</button>
                <button onClick={() => toggle(t, 'vote')} className={t.voted ? 'on vote' : 'vote'} aria-label="Vote for chart"><span>{t.voted ? '▲' : '△'}</span>{fmt(t.week_votes)}</button>
                <button onClick={() => requireAuth() && setSheet({ kind: 'rate', track: t })} className={t.my_rating ? 'on rate' : 'rate'} aria-label="Rate"><span>{t.my_rating ? '★' : '☆'}</span>{t.rating != null ? t.rating.toFixed(1) : 'Rate'}</button>
                <button onClick={() => toggle(t, 'save')} className={t.saved ? 'on' : ''} aria-label="Save"><span>{t.saved ? '✚' : '＋'}</span>{t.saved ? 'Saved' : 'Save'}</button>
                <button onClick={() => share(t)} aria-label="Share"><span>↗</span>Share</button>
                <button onClick={() => requireAuth() && setSheet({ kind: 'more', track: t })} aria-label="Safety options"><span>⚑</span></button>
              </div>

              {i === active && <div className="reel-progress"><i style={{ width: `${progress}%` }} /></div>}
            </section>
          )
        })}
      </div>

      {sheet?.kind === 'genres' && genresSheet()}
      {sheet?.kind === 'comments' && sheet.track && (
        <CommentsSheet track={sheet.track} userId={userId} onClose={() => setSheet(null)}
          onPosted={() => patch(sheet.track!.id, { comments: sheet.track!.comments + 1 })} requireAuth={requireAuth} />
      )}
      {sheet?.kind === 'rate' && sheet.track && (
        <div className="sheet-layer" onClick={() => setSheet(null)}>
          <div className="sheet small" onClick={e => e.stopPropagation()} role="dialog" aria-label="Rate">
            <div className="sheet-head"><b>Rate “{sheet.track.title}”</b><button onClick={() => setSheet(null)} aria-label="Close">✕</button></div>
            <div className="stars">{[1, 2, 3, 4, 5].map(n => (
              <button key={n} className={(sheet.track!.my_rating ?? 0) >= n ? 'on' : ''} onClick={() => rate(sheet.track!, n)} aria-label={`${n} stars`}>★</button>
            ))}</div>
          </div>
        </div>
      )}
      {sheet?.kind === 'more' && sheet.track && userId && (
        <ReportSheet targetType="track" targetId={sheet.track.id} userId={userId}
          hideLabel={`Hide @${sheet.track.artist.handle} from my feed`} onHide={() => hide(sheet.track!)}
          onClose={() => setSheet(null)} onDone={() => { setSheet(null); flash('Thanks — our team will review it') }} />
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
