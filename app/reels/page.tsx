import { redirect } from 'next/navigation'
import Reels from '@/components/Reels'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import { feedGenres, selectedGenres } from '@/lib/prefs'
import type { Track } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Reels' }

export default async function ReelsPage({ searchParams }: { searchParams: Promise<{ feed?: string; g?: string }> }) {
  const { feed, g } = await searchParams
  const { sb, user, profile } = await getSessionProfile()
  if (user && profile && !profile.onboarded) redirect('/welcome?next=/reels')
  const mode = feed === 'subscribed' && user ? 'subscribed' : 'foryou'
  const genres = await feedGenres(profile, g)
  const [{ data }, mine] = await Promise.all([
    sb.rpc('get_feed', { p_limit: 8, p_offset: 0, p_mode: mode, p_genres: genres }),
    selectedGenres(profile),
  ])
  const tracks = await hydrate(sb, (data ?? []) as Track[], user?.id ?? null)
  return <div className="reels-mode"><Reels initial={tracks} userId={user?.id ?? null} mode={mode} genres={genres} myGenres={genres ?? mine} /></div>
}
