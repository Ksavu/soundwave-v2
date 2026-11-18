'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ReelVideo from './ReelVideo'
import CommentsSheet from './CommentsSheet'
import ReportSheet from './ReportSheet'
import { posterUrl, type FeedTrack, type Track } from '@/lib/types'
import { supabaseBrowser } from '@/lib/supabase/client'
import { hydrate } from '@/lib/feed'

type Props = { initial: FeedTrack[]; userId: string | null; feedOffset?: number }
type Sheet = { kind: 'comments' | 'report'; track: FeedTrack } | null

const fmt = (n: number) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'K' : String(Math.round(n))

export default function Reels({ initial, userId, feedOffset = initial.length }: Props) {
  const [tracks, setTracks] = useState(initial)
  const [active, setActive] = useState(0)
  const [muted, setMuted] = useState(true)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [toast, setToast] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const offset = useRef(feedOffset)
  const loading = useRef(false)
  const done = useRef(false)
  const router = useRouter()
  const sb = supabaseBrowser()

  const flash = (s: string) => { setToast(s); setTimeout(() => setToast(''), 1800) }
  const requireAuth = () => {
    if (userId) return true
    router.push('/login?next=' + encodeURIComponent(location.pathname))
    return false
  }

  // which reel is on screen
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

  // infinite scroll
  const loadMore = useCallback(async () => {
    if (loading.current || done.current) return
    loading.current = true
    const { data } = await sb.rpc('get_feed', { p_limit: 8, p_offset: offset.current })
    const raw = (data ?? []) as Track[]
    offset.current += raw.length
    if (raw.length < 8) done.current = true
    const more = await hydrate(sb, raw, userId)
    setTracks(prev => [...prev, ...more.filter(m => !prev.some(p => p.id === m.id))])
    loading.current = false
  }, [sb, userId])
  useEffect(() => { if (active >= tracks.length - 3) loadMore() }, [active, tracks.length, loadMore])

  // desktop keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet || (e.target as HTMLElement).closest('input,textarea')) return
      const go = (d: number) => box.current?.children[active + d]?.scrollIntoView({ behavior: 'smooth' })
      if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); go(-1) }
      if (e.key === 'm') setMuted(m => !m)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [active, sheet])

  const patch = (id: string, p: Partial<FeedTrack>) => setTracks(ts => ts.map(t => t.id === id ? { ...t, ...p } : t))
  const patchArtist = (artistId: string, following: boolean) => setTracks(ts => ts.map(t => t.artist_id === artistId ? { ...t, following } : t))

  async function toggle(t: FeedTrack, kind: 'like' | 'save' | 'vote') {
    if (!requireAuth()) return
    const table = kind === 'like' ? 'likes' : kind === 'save' ? 'saves' : 'votes'
    const on = kind === 'like' ? t.liked : kind === 'save' ? t.saved : t.voted
    const optimistic: Partial<FeedTrack> =
      kind === 'like' ? { liked: !on, likes: t.likes + (on ? -1 : 1) }
      : kind === 'save' ? { saved: !on }
      : { voted: !on, week_votes: t.week_votes + (on ? -1 : 1) }
    patch(t.id, optimistic)
    // for votes, RLS only allows deleting this week's vote, so past weeks' charts stay intact
    const { error } = on
      ? await sb.from(table).delete().eq('user_id', userId!).eq('track_id', t.id)
      : await sb.from(table).insert({ user_id: userId, track_id: t.id })
    if (error) { patch(t.id, { liked: t.liked, likes: t.likes, saved: t.saved, voted: t.voted, week_votes: t.week_votes }); flash('Something went wrong') }
    else if (kind === 'save') flash(on ? 'Removed from saved' : 'Saved')
    else if (kind === 'vote' && !on) flash('Vote counted for this week’s chart')
  }

  async function follow(t: FeedTrack) {
    if (!requireAuth()) return
    if (t.artist_id === userId) return flash('That’s you 🙂')
    const on = t.following
    patchArtist(t.artist_id, !on)
    const { error } = on
      ? await sb.from('follows').delete().eq('follower_id', userId!).eq('artist_id', t.artist_id)
      : await sb.from('follows').insert({ follower_id: userId, artist_id: t.artist_id })
    if (error) { patchArtist(t.artist_id, on); flash('Something went wrong') }
  }

  async function share(t: FeedTrack) {
    const url = `${location.origin}/t/${t.id}`
    try {
      if (navigator.share) await navigator.share({ title: `${t.artist.name} — ${t.title}`, url })
      else { await navigator.clipboard.writeText(url); flash('Link copied') }
    } catch { /* user cancelled */ }
  }

  function tap() {
    if (muted) { setMuted(false); return }
    const v = box.current?.querySelector<HTMLVideoElement>(`[data-i="${active}"] video`)
    if (!v) return
    if (v.paused) { v.play(); setPaused(false) } else { v.pause(); setPaused(true) }
  }

  if (!tracks.length) return (
    <div className="empty-feed">
      <h2>No music yet</h2>
      <p>Be the first artist on Soundwave.</p>
      <Link className="btn primary" href="/upload">Upload a track</Link>
    </div>
  )

  return (
    <>
      <div className="reels" ref={box}>
        {tracks.map((t, i) => {
          const near = Math.abs(i - active) <= 1
          const poster = posterUrl(t)
          return (
            <section className="reel" data-i={i} key={t.id}>
              {near
                ? <ReelVideo track={t} active={i === active} muted={muted} userId={userId} onTap={tap}
                    onProgress={i === active ? setProgress : undefined} />
                : <div className="reel-media">{poster && <img className="reel-backdrop" src={poster} alt="" />}</div>}
              <div className="reel-shade" />

              {i === active && muted && <button className="unmute" onClick={() => setMuted(false)}>🔇 Tap for sound</button>}
              {i === active && paused && <div className="paused-icon" aria-hidden>▶</div>}

              <div className="reel-info">
                <div className="artist-row">
                  <Link href={`/a/${t.artist.handle}`} className="artist-link">
                    {t.artist.avatar_url ? <img src={t.artist.avatar_url} alt="" className="av" /> : <span className="av">{t.artist.name.slice(0, 1).toUpperCase()}</span>}
                    @{t.artist.handle}{t.artist.verified && <span className="tick" title="Verified">✓</span>}
                  </Link>
                  {t.artist_id !== userId && (
                    <button className={`follow ${t.following ? 'on' : ''}`} onClick={() => follow(t)}>
                      {t.following ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>
                <h2>{t.title}</h2>
                {t.caption && <p className="caption">{t.caption}</p>}
                <span className="genre">#{t.genre.replace(/\W/g, '')}</span>
              </div>

              <div className="reel-actions">
                <button onClick={() => toggle(t, 'like')} className={t.liked ? 'on' : ''} aria-label="Like">
                  <span>{t.liked ? '♥' : '♡'}</span>{fmt(t.likes)}
                </button>
                <button onClick={() => setSheet({ kind: 'comments', track: t })} aria-label="Comments">
                  <span>💬</span>{fmt(t.comments)}
                </button>
                <button onClick={() => toggle(t, 'vote')} className={t.voted ? 'on vote' : 'vote'} aria-label="Vote for chart">
                  <span>{t.voted ? '▲' : '△'}</span>{fmt(t.week_votes)}
                </button>
                <button onClick={() => toggle(t, 'save')} className={t.saved ? 'on' : ''} aria-label="Save">
                  <span>{t.saved ? '★' : '☆'}</span>Save
                </button>
                <button onClick={() => share(t)} aria-label="Share"><span>↗</span>Share</button>
                <button onClick={() => requireAuth() && setSheet({ kind: 'report', track: t })} aria-label="More"><span>⋯</span></button>
              </div>

              {i === active && <div className="reel-progress"><i style={{ width: `${progress}%` }} /></div>}
            </section>
          )
        })}
      </div>

      {sheet?.kind === 'comments' && (
        <CommentsSheet track={sheet.track} userId={userId} onClose={() => setSheet(null)}
          onPosted={() => patch(sheet.track.id, { comments: sheet.track.comments + 1 })}
          requireAuth={requireAuth} />
      )}
      {sheet?.kind === 'report' && userId && (
        <ReportSheet targetType="track" targetId={sheet.track.id} userId={userId}
          onClose={() => setSheet(null)} onDone={() => { setSheet(null); flash('Thanks — our team will review it') }} />
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
