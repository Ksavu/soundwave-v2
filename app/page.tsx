import Reels from '@/components/Reels'
import { getSessionProfile } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import type { Track } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function FeedPage() {
  const { sb, user } = await getSessionProfile()
  const { data } = await sb.rpc('get_feed', { p_limit: 8, p_offset: 0 })
  const tracks = await hydrate(sb, (data ?? []) as Track[], user?.id ?? null)
  return <Reels initial={tracks} userId={user?.id ?? null} />
}
