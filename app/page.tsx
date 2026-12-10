import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Reels from '@/components/Reels'
import WelcomeBanner from '@/components/WelcomeBanner'
import { ArtistPromo, GenreChips, LivePromo, NewReleases, Trending } from '@/components/DiscoverBlocks'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import { discoverData } from '@/lib/discover'
import { GENRES, type Track } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function HomePage({ searchParams }: { searchParams: Promise<{ feed?: string; g?: string }> }) {
  const { feed, g } = await searchParams
  const { sb, user, profile } = await getSessionProfile()
  if (user && profile && !profile.onboarded) redirect('/welcome')
  const mode = feed === 'subscribed' && user ? 'subscribed' : 'foryou'
  const urlGenres = g ? g.split(',').filter(x => (GENRES as readonly string[]).includes(x)) : null
  const genres = urlGenres?.length ? urlGenres : null
  const { data } = await sb.rpc('get_feed', { p_limit: 8, p_offset: 0, p_mode: mode, p_genres: genres })
  const tracks = await hydrate(sb, (data ?? []) as Track[], user?.id ?? null)
  const reels = <Reels initial={tracks} userId={user?.id ?? null} mode={mode} genres={genres}
    myGenres={genres ?? (profile?.genres?.length ? profile.genres : [])} embedded={false} />

  // Phones get the full-screen TikTok-style feed. Desktop gets the Discover-style home with the reel player inside.
  const ua = (await headers()).get('user-agent') ?? ''
  const isPhone = /Mobi|Android|iPhone|iPod/i.test(ua) && !/iPad|Tablet/i.test(ua)
  if (isPhone) return <>{reels}{!user && <WelcomeBanner />}</>

  const { trending, fresh, ratings } = await discoverData(sb)
  return (
    <div className="page wide home-desktop">
      {!user && <WelcomeBanner />}
      <div className="row-between home-head">
        <div>
          <p className="eyebrow"><span className="live-dot" /> Music first · people powered</p>
          <h1>Your next favorite starts here.</h1>
          <p className="muted">Swipe new music, subscribe to rising artists, and vote the weekly charts.</p>
        </div>
      </div>
      <div className="home-layout">
        <div className="home-reel">
          <Reels initial={tracks} userId={user?.id ?? null} mode={mode} genres={genres}
            myGenres={genres ?? (profile?.genres?.length ? profile.genres : [])} embedded />
          <p className="muted small-text" style={{ marginTop: 8 }}>Use ↑ / ↓ or scroll inside the player for the next reel · M to mute</p>
        </div>
        <aside className="home-rail">
          <Trending items={trending} ratings={ratings} />
          <ArtistPromo loggedIn={!!user} />
        </aside>
      </div>
      <div className="row-between" style={{ marginTop: 26 }}><div><p className="eyebrow">Browse by genre</p><h2 style={{ margin: '4px 0 0' }}>Discover more music</h2></div></div>
      <GenreChips />
      <NewReleases tracks={fresh} />
      <div className="promo-row"><LivePromo /><ArtistPromo loggedIn={!!user} /></div>
    </div>
  )
}
