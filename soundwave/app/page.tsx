import { redirect } from 'next/navigation'
import Reels from '@/components/Reels'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import { GENRES, type Track } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ feed?: string; g?: string }> }) {
  const { feed, g } = await searchParams
  const { sb, user, profile } = await getSessionProfile()
  if (user && profile && !profile.onboarded) redirect('/welcome')
  const mode = feed === 'subscribed' && user ? 'subscribed' : 'foryou'
  const urlGenres = g ? g.split(',').filter(x => (GENRES as readonly string[]).includes(x)) : null
  const genres = urlGenres?.length ? urlGenres : null
  const { data } = await sb.rpc('get_feed', { p_limit: 8, p_offset: 0, p_mode: mode, p_genres: genres })
  const tracks = await hydrate(sb, (data ?? []) as Track[], user?.id ?? null)
  return <Reels initial={tracks} userId={user?.id ?? null} mode={mode} genres={genres}
    myGenres={genres ?? (profile?.genres?.length ? profile.genres : [])} />
}
