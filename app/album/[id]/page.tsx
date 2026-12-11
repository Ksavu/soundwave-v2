import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSessionProfile, supabaseServer } from '@/lib/supabase/server'

type P = { params: Promise<{ id: string }> }
const UUID = /^[0-9a-f-]{36}$/i
const dur = (s: number | null) => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : ''

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params
  if (!UUID.test(id)) return {}
  const sb = await supabaseServer()
  const { data: a } = await sb.from('albums').select('title,kind,cover_url,artist:profiles!albums_artist_id_fkey(name)').eq('id', id).single()
  if (!a) return {}
  const artist = (a.artist as unknown as { name: string } | null)?.name
  const title = `${a.title}${artist ? ` — ${artist}` : ''}`
  return { title, description: `${a.kind} on Votune`, openGraph: { title, type: 'music.album', images: a.cover_url ? [{ url: a.cover_url }] : undefined } }
}

export const dynamic = 'force-dynamic'

export default async function AlbumPage({ params }: P) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const { sb } = await getSessionProfile()
  const { data: a } = await sb.from('albums').select('*').eq('id', id).single()
  if (!a) notFound()
  const [{ data: artist }, { data: tracks }] = await Promise.all([
    sb.from('profiles').select('handle,name,verified').eq('id', a.artist_id).single(),
    sb.from('tracks').select('id,title,track_no,duration,vip,status').eq('album_id', id).eq('status', 'live')
      .order('track_no', { ascending: true, nullsFirst: false }).order('created_at'),
  ])
  const list = tracks ?? []
  const total = list.reduce((s, t) => s + (t.duration ?? 0), 0)
  return (
    <div className="container narrow">
      <div className="album-head">
        {a.cover_url ? <img src={a.cover_url} alt="" /> : <div className="ph">💿</div>}
        <div>
          <p className="eyebrow">{a.kind}{a.year ? ` · ${a.year}` : ''}</p>
          <h1>{a.title}</h1>
          {artist && <Link href={`/a/${artist.handle}`} className="artist-handle">{artist.name}{artist.verified && <span className="tick">✓</span>}</Link>}
          <p className="muted small-text">{list.length} track{list.length === 1 ? '' : 's'}{total ? ` · ${Math.round(total / 60)} min` : ''}</p>
          {list.length > 0 && <Link href={`/album/${id}/play`} className="btn primary">▶ Play all</Link>}
        </div>
      </div>
      <div className="tracklist">
        {list.map((t, i) => (
          <Link key={t.id} href={`/album/${id}/play?from=${t.id}`}>
            <span className="no">{t.track_no ?? i + 1}</span>
            <span>{t.title}{t.vip && <span className="vip-tag" style={{ marginLeft: 8 }}>VIP</span>}</span>
            <span className="muted small-text">{dur(t.duration)}</span>
          </Link>
        ))}
        {!list.length && <p className="muted">No tracks in this {a.kind.toLowerCase()} yet.</p>}
      </div>
    </div>
  )
}
