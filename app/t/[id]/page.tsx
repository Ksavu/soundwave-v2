import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Reels from '@/components/Reels'
import { getSessionProfile, supabaseServer } from '@/lib/supabase/server'
import { hydrate } from '@/lib/feed'
import { posterUrl, type Track } from '@/lib/types'

type P = { params: Promise<{ id: string }> }
const UUID = /^[0-9a-f-]{36}$/i

// Rich previews when a track link is shared on WhatsApp / Instagram / X
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params
  if (!UUID.test(id)) return {}
  const sb = await supabaseServer()
  const { data: t } = await sb.from('tracks').select('*, artist:profiles!tracks_artist_id_fkey(name,handle)').eq('id', id).single()
  if (!t) return {}
  const title = `${t.artist?.name ?? t.artist?.handle} — ${t.title}`
  const image = t.vip ? t.cover_url : posterUrl(t)
  return {
    title, description: t.caption || `Listen to ${t.title} on Votune`,
    openGraph: { title, description: t.caption || undefined, type: 'music.song', images: image ? [{ url: image }] : undefined },
    twitter: { card: 'summary_large_image', title, images: image ? [image] : undefined },
  }
}

export const dynamic = 'force-dynamic'

export default async function TrackPage({ params }: P) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const { sb, user } = await getSessionProfile()
  const { data: track } = await sb.from('tracks').select('*').eq('id', id).single()
  if (!track) notFound()
  if (track.status !== 'live') return (
    <div className="container"><h1>{track.title}</h1><p className="muted">{track.status === 'processing' ? 'Still processing — check back in a minute.' : 'This track is not available.'}</p></div>
  )
  const { data: rest } = await sb.rpc('get_feed', { p_limit: 8, p_offset: 0 })
  const list = [track as Track, ...((rest ?? []) as Track[]).filter(t => t.id !== id)]
  const hydrated = await hydrate(sb, list, user?.id ?? null)
  return <div className="reels-mode"><Reels initial={hydrated} userId={user?.id ?? null} feedOffset={8} showTabs={false} /></div>
}
