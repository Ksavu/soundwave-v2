import Link from 'next/link'
import { supabaseServer } from '@/lib/supabase/server'
import { GENRES, posterUrl, type Track } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Weekly charts' }

export default async function ChartsPage({ searchParams }: { searchParams: Promise<{ genre?: string }> }) {
  const { genre } = await searchParams
  const g = GENRES.find(x => x === genre) ?? null
  const sb = await supabaseServer()
  const { data: rows } = await sb.rpc('weekly_chart', { p_genre: g })
  const ids = (rows ?? []).map((r: { track_id: string }) => r.track_id)
  const { data: tracks } = ids.length
    ? await sb.from('tracks').select('*, artist:profiles!tracks_artist_id_fkey(handle,name)').in('id', ids)
    : { data: [] }
  const byId = new Map((tracks ?? []).map((t: Track & { artist: { handle: string; name: string } }) => [t.id, t]))
  return (
    <div className="page">
      <p className="eyebrow">Voted by listeners · resets every Monday</p>
      <h1>Weekly charts</h1>
      <p className="muted">Ranked by this week’s votes and full listens. Paid placements never affect the charts.</p>
      <div className="chips">
        <Link href="/charts" className={!g ? 'chip on' : 'chip'}>All</Link>
        {GENRES.map(x => <Link key={x} href={`/charts?genre=${encodeURIComponent(x)}`} className={g === x ? 'chip on' : 'chip'}>{x}</Link>)}
      </div>
      <ol className="chart">
        {(rows ?? []).map((r: { track_id: string; votes: number; plays: number }, i: number) => {
          const t = byId.get(r.track_id)
          if (!t) return null
          const img = posterUrl(t)
          return (
            <li key={r.track_id}>
              <span className={`rank ${i < 3 ? 'top' : ''}`}>{i + 1}</span>
              <Link href={`/t/${t.id}`} className="chart-row">
                {img ? <img src={img} alt="" /> : <div className="tile-ph sm">♪</div>}
                <div><b>{t.title}{t.is_demo && <span className="tag demo sm">DEMO</span>}</b><span className="muted">@{t.artist?.handle} · {t.genre}</span></div>
              </Link>
              <span className="votes">▲ {Math.round(r.votes)}</span>
            </li>
          )
        })}
      </ol>
      {!rows?.length && <p className="muted">No votes yet this week — go vote in the feed.</p>}
    </div>
  )
}
