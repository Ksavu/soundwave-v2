import Link from 'next/link'
import { redirect } from 'next/navigation'
import Reels from '@/components/Reels'
import { ArtistPromo, GenreGrid, LivePromo, NewReleases, Trending } from '@/components/DiscoverBlocks'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import { discoverData } from '@/lib/discover'
import { feedGenres, selectedGenres } from '@/lib/prefs'
import { posterUrl, type Track } from '@/lib/types'

export const dynamic = 'force-dynamic'

/** Discover — the home page, laid out like soundwaves.space. Anyone can browse without an account. */
export default async function DiscoverHome() {
  const { sb, user, profile } = await getSessionProfile()
  if (user && profile && !profile.onboarded) redirect('/welcome')
  const genres = await feedGenres(profile)
  const [{ data }, d, mine] = await Promise.all([
    sb.rpc('get_feed', { p_limit: 8, p_offset: 0, p_mode: 'foryou', p_genres: genres }),
    discoverData(sb),
    selectedGenres(profile),
  ])
  const tracks = await hydrate(sb, (data ?? []) as Track[], user?.id ?? null)
  const covers = new Map<string, string>()
  for (const t of d.fresh) { const p = posterUrl(t); if (p && !t.vip && !covers.has(t.genre)) covers.set(t.genre, p) }

  return (
    <div className="container">
      <div className="eyebrow"><span className="live-dot" /> Live community network</div>
      <h1>Your next favorite starts here.</h1>
      <p className="muted lead">Upload your music or videos. Subscribe to rising artists. Rate &amp; vote for the songs you love.</p>
      <div className="row-gap" style={{ marginTop: 14 }}>
        {user ? <>
          <Link href="/reels" className="btn primary">▷ Open Reels</Link>
          <Link href="/upload" className="btn">＋ Upload &amp; Studio</Link>
        </> : <>
          <Link href="/login?mode=signup&next=/welcome" className="btn primary">🎧 Listener Sign Up (Pick Genres)</Link>
          <Link href="/login?mode=signup&next=%2Fwelcome%3Frole%3Dcreator" className="btn">🎙️ Creator Sign Up</Link>
        </>}
      </div>

      <div className="home-layout">
        <Reels initial={tracks} userId={user?.id ?? null} genres={genres} myGenres={mine} variant="card" showTabs={false} />
        <div className="rail">
          <Trending items={d.trending} ratings={d.ratings} />
          <ArtistPromo loggedIn={!!user} />
        </div>
      </div>

      <div className="section-head"><div><div className="eyebrow">Browse by genre</div><h2>Discover more music</h2></div><Link href="/reels" className="btn tiny">All reels ↗</Link></div>
      <GenreGrid covers={covers} />

      <div className="section-head"><div><div className="eyebrow">Fresh drops</div><h2>New releases</h2></div></div>
      <NewReleases tracks={d.fresh} />

      <div className="promo-row"><LivePromo /><ArtistPromo loggedIn={!!user} /></div>
    </div>
  )
}
