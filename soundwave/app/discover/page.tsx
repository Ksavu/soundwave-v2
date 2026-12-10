import Link from 'next/link'
import { getSessionProfile } from '@/lib/supabase/server'
import { GENRES, posterUrl, type Track } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Discover' }

type T = Track & { artist: { handle: string; name: string } }

export default async function DiscoverPage() {
  const { sb, user } = await getSessionProfile()
  const [{ data: chart }, { data: fresh }, { data: stats }] = await Promise.all([
    sb.rpc('weekly_chart', { p_genre: null }),
    sb.from('tracks').select('*, artist:profiles!tracks_artist_id_fkey(handle,name)').eq('status', 'live').order('created_at', { ascending: false }).limit(10),
    sb.from('track_stats').select('track_id,rating,rating_count'),
  ])
  const topIds = (chart ?? []).slice(0, 5).map((r: { track_id: string }) => r.track_id)
  const { data: topTracks } = topIds.length ? await sb.from('tracks').select('*, artist:profiles!tracks_artist_id_fkey(handle,name)').in('id', topIds) : { data: [] }
  const byId = new Map((topTracks ?? []).map((t: T) => [t.id, t]))
  const R = new Map((stats ?? []).map((s: { track_id: string; rating: number | null }) => [s.track_id, s.rating]))
  const featured = (fresh ?? []).find((t: T) => !t.vip && t.cover_url) as T | undefined

  return (
    <div className="page wide">
      <p className="eyebrow"><span className="live-dot" /> Music first · people powered</p>
      <h1>Your next favorite starts here.</h1>
      <p className="muted">Swipe new music, subscribe to rising artists, and vote the weekly charts.</p>

      <div className="chips">{GENRES.slice(0, 12).map(g => <Link key={g} href={`/?g=${encodeURIComponent(g)}`} className="chip">{g}</Link>)}</div>

      <div className="discover-grid">
        {featured && (
          <Link href={`/t/${featured.id}`} className="feature-card">
            <img src={posterUrl(featured)!} alt="" />
            <div><small>FEATURED RELEASE</small><b>{featured.title}</b><span>@{featured.artist.handle} · {featured.genre}</span></div>
            <span className="feature-play">▶ Play reel</span>
          </Link>
        )}
        <section className="card">
          <div className="row-between"><div><p className="eyebrow hot">🔥 Community chart</p><h2 style={{ margin: '4px 0 0' }}>Top trending</h2></div><Link href="/charts" className="link-btn">View all ↗</Link></div>
          <p className="muted small-text">Climbing on listener votes — never paid ads.</p>
          <ol className="chart compact">
            {(chart ?? []).slice(0, 5).map((r: { track_id: string; votes: number }, i: number) => {
              const t = byId.get(r.track_id) as T | undefined
              if (!t) return null
              const img = posterUrl(t)
              return (
                <li key={t.id}>
                  <span className={`rank ${i === 0 ? 'top' : ''}`}>{String(i + 1).padStart(2, '0')}</span>
                  <Link href={`/t/${t.id}`} className="chart-row">
                    {img ? <img src={img} alt="" /> : <div className="tile-ph sm">♪</div>}
                    <div><b>{t.title}</b><span className="muted">@{t.artist.handle} · {t.genre}</span></div>
                  </Link>
                  {R.get(t.id) != null && <span className="rate-pill">★ {Number(R.get(t.id)).toFixed(1)}</span>}
                </li>
              )
            })}
          </ol>
          {!chart?.length && <p className="muted">No votes yet this week.</p>}
        </section>
      </div>

      <h2>New releases</h2>
      <div className="grid five">
        {(fresh ?? []).map((t: T) => { const img = posterUrl(t); return (
          <Link key={t.id} href={`/t/${t.id}`} className="tile">
            {img ? <img src={img} alt="" /> : <div className="tile-ph">♪</div>}
            {t.vip && <span className="badge">🔒 VIP</span>}
            <span className="tile-title">{t.title}<small>@{t.artist.handle}</small></span>
          </Link>) })}
      </div>

      <div className="promo-row">
        <div className="promo-card">
          <p className="eyebrow">For artists</p>
          <h3>Your next release, front and center.</h3>
          <p className="muted small-text">Upload a video or a track with cover art. It goes straight into the reel feed.</p>
          <Link className="btn primary" href={user ? '/upload' : '/login?mode=signup&next=/welcome?role=creator'}>Upload music ↗</Link>
        </div>
        <div className="promo-card live">
          <p className="eyebrow">Votune Live</p>
          <h3>Go live. Earn the stage.</h3>
          <p className="muted small-text">Live listening sessions unlock at 500 subscribers and 100 listener hours.</p>
          <Link className="btn ghost" href="/live">Check eligibility</Link>
        </div>
      </div>
    </div>
  )
}
