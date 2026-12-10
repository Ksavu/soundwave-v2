import Link from 'next/link'
import { GENRES, posterUrl } from '@/lib/types'
import type { DTrack } from '@/lib/discover'

export function Trending({ items, ratings }: { items: { track: DTrack; votes: number }[]; ratings: Map<string, number | null> }) {
  return (
    <section className="card">
      <div className="row-between"><div><p className="eyebrow hot">🔥 Community chart</p><h2 style={{ margin: '4px 0 0' }}>Top trending</h2></div><Link href="/charts" className="link-btn">View all ↗</Link></div>
      <p className="muted small-text">Climbing on listener votes — never paid ads.</p>
      <ol className="chart compact">
        {items.map(({ track: t, votes }, i) => {
          const img = posterUrl(t), r = ratings.get(t.id)
          return (
            <li key={t.id}>
              <span className={`rank ${i === 0 ? 'top' : ''}`}>{String(i + 1).padStart(2, '0')}</span>
              <Link href={`/t/${t.id}`} className="chart-row">
                {img ? <img src={img} alt="" /> : <div className="tile-ph sm">♪</div>}
                <div><b>{t.title}</b><span className="muted">@{t.artist.handle} · {t.genre}</span></div>
              </Link>
              {r != null ? <span className="rate-pill">★ {Number(r).toFixed(1)}</span> : <span className="votes">▲ {Math.round(votes)}</span>}
            </li>
          )
        })}
      </ol>
      {!items.length && <p className="muted">No votes yet this week — be the first.</p>}
    </section>
  )
}

export function ArtistPromo({ loggedIn }: { loggedIn: boolean }) {
  return (
    <div className="promo-card">
      <p className="eyebrow">For artists</p>
      <h3>Your next release, front and center.</h3>
      <p className="muted small-text">Upload a video or a track with cover art. It goes straight into the reel feed.</p>
      <Link className="btn primary" href={loggedIn ? '/upload' : '/login?mode=signup&next=/upload'}>Upload music ↗</Link>
    </div>
  )
}

export function LivePromo() {
  return (
    <div className="promo-card live">
      <p className="eyebrow">Votune Live</p>
      <h3>Go live. Earn the stage.</h3>
      <p className="muted small-text">Live listening sessions unlock at 500 subscribers and 100 listener hours.</p>
      <Link className="btn ghost" href="/live">Check eligibility</Link>
    </div>
  )
}

export function GenreChips() {
  return <div className="chips">{GENRES.slice(0, 14).map(g => <Link key={g} href={`/?g=${encodeURIComponent(g)}`} className="chip">{g}</Link>)}</div>
}

export function NewReleases({ tracks }: { tracks: DTrack[] }) {
  return (
    <div className="grid five">
      {tracks.map(t => { const img = posterUrl(t); return (
        <Link key={t.id} href={`/t/${t.id}`} className="tile">
          {img ? <img src={img} alt="" /> : <div className="tile-ph">♪</div>}
          {t.vip && <span className="badge">🔒 VIP</span>}
          <span className="tile-title">{t.title}<small>@{t.artist.handle}</small></span>
        </Link>) })}
    </div>
  )
}
