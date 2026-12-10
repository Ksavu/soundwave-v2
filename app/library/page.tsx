import Link from 'next/link'
import { getSessionProfile } from '@/lib/supabase/server'
import { TrackRow } from '@/components/DiscoverBlocks'
import { TRACK_SELECT, type DTrack } from '@/lib/discover'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My Music' }

export default async function LibraryPage() {
  const { sb, user } = await getSessionProfile()
  const head = <><div className="eyebrow">Your library</div><h1>My Music &amp; Subscriptions</h1><p className="muted lead">Saved tracks and artists you follow on votune.space.</p></>
  if (!user) return (
    <div className="container">{head}
      <div className="glass-card" style={{ marginTop: 18 }}><p className="muted">Sign up to save songs and subscribe to artists — they’ll all be here.</p>
        <Link className="btn primary" href="/login?mode=signup&next=/library">🎧 Listener Sign Up</Link></div>
    </div>
  )
  const [{ data: saves }, { data: subs }, { data: ratings }] = await Promise.all([
    sb.from('saves').select(`created_at, track:tracks(${TRACK_SELECT})`).eq('user_id', user.id).order('created_at', { ascending: false }),
    sb.from('follows').select('artist:profiles!follows_artist_id_fkey(id,handle,name,avatar_url,primary_genre)').eq('follower_id', user.id),
    sb.from('track_stats').select('track_id,rating'),
  ])
  const R = new Map((ratings ?? []).map((r: { track_id: string; rating: number | null }) => [r.track_id, r.rating]))
  const saved = (saves ?? []).map(s => s.track as unknown as DTrack).filter(Boolean)
  const artists = (subs ?? []).map(s => s.artist as unknown as { id: string; handle: string; name: string; avatar_url: string | null; primary_genre: string | null }).filter(Boolean)
  return (
    <div className="container">{head}
      <div className="two-col" style={{ marginTop: 18 }}>
        <section className="glass-card">
          <h3 style={{ marginBottom: 8 }}>Saved Songs ({saved.length})</h3>
          {saved.map((t, i) => <TrackRow key={t.id} t={t} i={i} rating={R.get(t.id)} />)}
          {!saved.length && <p className="muted">Tap “＋ Save” on any reel to add tracks here.</p>}
        </section>
        <section className="glass-card">
          <h3 style={{ marginBottom: 8 }}>Subscribed Artists ({artists.length})</h3>
          {artists.map(a => (
            <Link key={a.id} href={`/@${a.handle}`} className="track-row">
              {a.avatar_url ? <img className="track-cover round" src={a.avatar_url} alt="" /> : <span className="track-cover round ph">{a.name.slice(0, 1).toUpperCase()}</span>}
              <span className="track-meta"><b>{a.name}</b><span>@{a.handle}{a.primary_genre ? ` · ${a.primary_genre}` : ''}</span></span>
              <span className="btn tiny">View ↗</span>
            </Link>
          ))}
          {!artists.length && <p className="muted">Subscribe to artists from Reels to follow their drops.</p>}
        </section>
      </div>
    </div>
  )
}
