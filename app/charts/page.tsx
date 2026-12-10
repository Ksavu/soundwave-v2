import Link from 'next/link'
import { supabaseServer } from '@/lib/supabase/server'
import { TrackRow } from '@/components/DiscoverBlocks'
import { TRACK_SELECT, type DTrack } from '@/lib/discover'
import { GENRES } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Top Charts' }

export default async function ChartsPage({ searchParams }: { searchParams: Promise<{ genre?: string }> }) {
  const { genre } = await searchParams
  const g = GENRES.find(x => x === genre) ?? null
  const sb = await supabaseServer()
  const [{ data: rows }, { data: stats }] = await Promise.all([sb.rpc('weekly_chart', { p_genre: g }), sb.from('track_stats').select('track_id,rating')])
  const ids = (rows ?? []).map((r: { track_id: string }) => r.track_id)
  const { data: tracks } = ids.length ? await sb.from('tracks').select(TRACK_SELECT).in('id', ids) : { data: [] }
  const byId = new Map(((tracks ?? []) as DTrack[]).map(t => [t.id, t]))
  const R = new Map((stats ?? []).map((s: { track_id: string; rating: number | null }) => [s.track_id, s.rating]))
  return (
    <div className="container">
      <div className="eyebrow hot">Community rankings</div>
      <h1>Votune Top Charts</h1>
      <p className="muted lead">100% community-voted rankings, reset every Monday. Paid plans and promotions never buy chart spots.</p>
      <div className="chips" style={{ margin: '16px 0' }}>
        <Link href="/charts" className={!g ? 'chip on' : 'chip'}>All</Link>
        {GENRES.slice(0, 12).map(x => <Link key={x} href={`/charts?genre=${encodeURIComponent(x)}`} className={g === x ? 'chip on' : 'chip'}>{x}</Link>)}
      </div>
      <div className="glass-card">
        {(rows ?? []).map((r: { track_id: string; votes: number }, i: number) => {
          const t = byId.get(r.track_id)
          return t ? <TrackRow key={t.id} t={t} i={i} rating={R.get(t.id)} votes={r.votes} highlight /> : null
        })}
        {!rows?.length && <p className="muted">No tracks here yet.</p>}
      </div>
    </div>
  )
}
