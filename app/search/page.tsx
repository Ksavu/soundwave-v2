import Link from 'next/link'
import { getSessionProfile } from '@/lib/supabase/server'
import { TrackRow } from '@/components/DiscoverBlocks'
import { TRACK_SELECT, type DTrack } from '@/lib/discover'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Search' }

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams
  const term = q.trim().slice(0, 60).replace(/[%_,()]/g, ' ')
  const { sb } = await getSessionProfile()
  const [{ data: tracks }, { data: artists }] = term ? await Promise.all([
    sb.from('tracks').select(TRACK_SELECT).eq('status', 'live').or(`title.ilike.%${term}%,genre.ilike.%${term}%,caption.ilike.%${term}%`).limit(30),
    sb.from('profiles').select('id,handle,name,avatar_url,primary_genre').or(`handle.ilike.%${term}%,name.ilike.%${term}%`).limit(12),
  ]) : [{ data: [] }, { data: [] }]
  return (
    <div className="container">
      <div className="eyebrow">Find your sound</div>
      <h1>Search{term && <>: “{term}”</>}</h1>
      <form action="/search" className="search-page-form">
        <input name="q" defaultValue={q} placeholder="Songs, artists, genres…" aria-label="Search" autoFocus={!term} />
        <button className="btn primary">Search</button>
      </form>
      <div className="two-col" style={{ marginTop: 18 }}>
        <section className="glass-card">
          <h3 style={{ marginBottom: 8 }}>Songs ({tracks?.length ?? 0})</h3>
          {((tracks ?? []) as DTrack[]).map((t, i) => <TrackRow key={t.id} t={t} i={i} />)}
          {!tracks?.length && <p className="muted">No songs found. Try an artist, title or genre.</p>}
        </section>
        <section className="glass-card">
          <h3 style={{ marginBottom: 8 }}>Artists ({artists?.length ?? 0})</h3>
          {(artists ?? []).map(a => (
            <Link key={a.id} href={`/@${a.handle}`} className="track-row">
              {a.avatar_url ? <img className="track-cover round" src={a.avatar_url} alt="" /> : <span className="track-cover round ph">{a.name.slice(0, 1).toUpperCase()}</span>}
              <span className="track-meta"><b>{a.name}</b><span>@{a.handle}{a.primary_genre ? ` · ${a.primary_genre}` : ''}</span></span>
            </Link>
          ))}
          {!artists?.length && <p className="muted">No artists found.</p>}
        </section>
      </div>
    </div>
  )
}
