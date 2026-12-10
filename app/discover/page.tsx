import Link from 'next/link'
import { getSessionProfile } from '@/lib/supabase/server'
import { discoverData } from '@/lib/discover'
import { posterUrl } from '@/lib/types'
import { ArtistPromo, GenreChips, LivePromo, NewReleases, Trending } from '@/components/DiscoverBlocks'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Discover' }

export default async function DiscoverPage() {
  const { sb, user } = await getSessionProfile()
  const { trending, fresh, ratings } = await discoverData(sb)
  const featured = fresh.find(t => !t.vip && t.cover_url)
  return (
    <div className="page wide">
      <p className="eyebrow"><span className="live-dot" /> Music first · people powered</p>
      <h1>Your next favorite starts here.</h1>
      <p className="muted">Swipe new music, subscribe to rising artists, and vote the weekly charts.</p>
      <GenreChips />
      <div className="discover-grid">
        {featured && (
          <Link href={`/t/${featured.id}`} className="feature-card">
            <img src={posterUrl(featured)!} alt="" />
            <div><small>FEATURED RELEASE</small><b>{featured.title}</b><span>@{featured.artist.handle} · {featured.genre}</span></div>
            <span className="feature-play">▶ Play reel</span>
          </Link>
        )}
        <Trending items={trending} ratings={ratings} />
      </div>
      <h2>New releases</h2>
      <NewReleases tracks={fresh} />
      <div className="promo-row"><ArtistPromo loggedIn={!!user} /><LivePromo /></div>
    </div>
  )
}
