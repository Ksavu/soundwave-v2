import Link from 'next/link'
import { GENRES, posterUrl } from '@/lib/types'
import type { DTrack } from '@/lib/discover'

export function TrackRow({ t, i, rating, votes, highlight }: { t: DTrack; i: number; rating?: number | null; votes?: number; highlight?: boolean }) {
  const img = posterUrl(t)
  return (
    <div className="track-row">
      <span className={`rank-num ${highlight && i === 0 ? 'top1' : ''}`}>{String(i + 1).padStart(2, '0')}</span>
      <Link href={`/t/${t.id}`}>{img ? <img className="track-cover" src={img} alt="" /> : <span className="track-cover ph">♪</span>}</Link>
      <Link href={`/t/${t.id}`} className="track-meta">
        <b>{t.title}{t.vip && <span className="vip-tag sm">VIP</span>}{t.is_demo && <span className="tag demo sm">DEMO</span>}</b>
        <span>@{t.artist.handle} · {t.genre}</span>
      </Link>
      {rating != null && <span className="rate-pill">★ {Number(rating).toFixed(1)}</span>}
      {votes != null && <Link href={`/t/${t.id}`} className="vote-pill">↑ {Math.round(votes).toLocaleString()}</Link>}
    </div>
  )
}

export function Trending({ items, ratings }: { items: { track: DTrack; votes: number }[]; ratings: Map<string, number | null> }) {
  return (
    <section className="glass-card">
      <div className="row-between">
        <div><div className="eyebrow hot">Community chart</div><h2>Top Trending</h2></div>
        <Link href="/charts" className="btn tiny">Full Chart ↗</Link>
      </div>
      <div style={{ marginTop: 8 }}>
        {items.map(({ track, votes }, i) => <TrackRow key={track.id} t={track} i={i} rating={ratings.get(track.id)} votes={votes} highlight />)}
        {!items.length && <p className="muted">No votes yet this week — vote in Reels to start the chart.</p>}
      </div>
    </section>
  )
}

export function ArtistPromo({ loggedIn }: { loggedIn: boolean }) {
  return (
    <section className="glass-card promo">
      <div className="eyebrow">✦ For artists</div>
      <h3 style={{ margin: '8px 0 4px' }}>Your next release, front and center.</h3>
      <p className="muted small-text">Upload a video or a track with cover art — it goes straight into the Reels feed. Charts are never for sale.</p>
      <Link className="btn primary" href={loggedIn ? '/upload' : '/login?mode=signup&next=/upload'}>＋ Upload a release</Link>
    </section>
  )
}

export function LivePromo() {
  return (
    <section className="glass-card promo live">
      <div className="eyebrow">Votune Live</div>
      <h3 style={{ margin: '8px 0 4px' }}>Go live. Earn the stage.</h3>
      <p className="muted small-text">Live listening sessions unlock at 500 subscribers and 100 listener hours.</p>
      <Link className="btn" href="/live">Check eligibility</Link>
    </section>
  )
}

/** Square genre boxes (like the demo), using a real cover from that genre when one exists. */
export function GenreGrid({ covers }: { covers: Map<string, string> }) {
  const list = GENRES.slice(0, 8)
  const hues = [265, 320, 200, 30, 170, 290, 10, 230]
  return (
    <div className="genre-grid">
      {list.map((g, i) => (
        <Link key={g} href={`/reels?g=${encodeURIComponent(g)}`} className="genre-box" style={{ background: `linear-gradient(140deg, hsl(${hues[i]} 70% 35%), hsl(${hues[i] + 40} 70% 18%))` }}>
          {covers.get(g) && <img src={covers.get(g)} alt="" />}
          <span>{g}</span>
        </Link>
      ))}
    </div>
  )
}

export function NewReleases({ tracks }: { tracks: DTrack[] }) {
  return (
    <div className="release-grid">
      {tracks.map(t => { const img = posterUrl(t); return (
        <Link key={t.id} href={`/t/${t.id}`} className="release-tile">
          {img ? <img src={img} alt="" /> : <div className="tile-ph">♪</div>}
          {t.vip && <span className="badge">🔒 VIP</span>}
          <span className="release-meta"><b>{t.title}</b><small>@{t.artist.handle}</small></span>
        </Link>) })}
    </div>
  )
}
