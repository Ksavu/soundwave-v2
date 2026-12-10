import Link from 'next/link'
import { getSessionProfile } from '@/lib/supabase/server'
import { HiddenList } from '@/components/MeExtras'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Trust & Safety' }

export default async function SafetyPage() {
  const { sb, user } = await getSessionProfile()
  const { data: hidden } = user
    ? await sb.from('hidden_artists').select('artist_id, artist:profiles!hidden_artists_artist_id_fkey(handle)').eq('user_id', user.id)
    : { data: [] }
  return (
    <div className="container">
      <div className="eyebrow">Safety by design</div>
      <h1>Trust &amp; Safety</h1>
      <p className="muted lead">Votune protects organic discovery with vote limits, copyright reports and instant creator hiding.</p>
      <div className="two-col" style={{ marginTop: 18 }}>
        <section className="glass-card">
          <h3 style={{ marginBottom: 8 }}>Hidden Artists ({hidden?.length ?? 0})</h3>
          {user ? <HiddenList userId={user.id} items={(hidden ?? []).map(h => ({ artist_id: h.artist_id, handle: (h.artist as unknown as { handle: string })?.handle ?? '?' }))} />
            : <p className="muted">Log in to hide artists from your Reels &amp; Discover. <Link href="/login" className="link-btn">Log In</Link></p>}
        </section>
        <section className="glass-card">
          <h3 style={{ marginBottom: 8 }}>How we keep it fair</h3>
          <ul className="earn-list plain">
            <li><b>⚑ Safety button</b> on every reel: hide an artist instantly or report stolen music, spam, hate or explicit content.</li>
            <li><b>Charts can’t be bought.</b> One vote per song per week; brand-new accounts count less; paid placements never touch rankings.</li>
            <li><b>Copyright first.</b> Uploaders confirm they own the rights; reported tracks are reviewed and removed, repeat offenders banned.</li>
            <li><b>Real people.</b> Email or Google sign-in, rate limits on uploads and points.</li>
          </ul>
        </section>
      </div>
    </div>
  )
}
