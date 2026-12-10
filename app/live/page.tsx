import Link from 'next/link'
import LiveRequestButton from '@/components/LiveRequestButton'
import { getSessionProfile } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Live' }

export default async function LivePage() {
  const { sb, user, profile } = await getSessionProfile()
  const head = (
    <>
      <div className="eyebrow">Votune Live</div>
      <h1>Go live. Earn the stage.</h1>
      <p className="muted">Live listening sessions unlock when you reach <b>500 subscribers and 100 listener hours</b> in the last 90 days — or with a verified Creator Pro / Plus plan.</p>
    </>
  )
  if (!user || !profile) return <div className="container">{head}<Link className="btn primary" style={{ marginTop: 16 }} href="/login?mode=signup&next=/live">Sign up as a creator</Link></div>
  const [{ data: e }, { data: req }] = await Promise.all([
    sb.rpc('live_eligibility').single(),
    sb.from('live_requests').select('status,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  const el = e as { followers: number; listener_hours: number; plan: string; milestone_ok: boolean; plan_ok: boolean } | null
  const f = Number(el?.followers ?? 0), h = Number(el?.listener_hours ?? 0)
  const status = profile.live_enabled ? 'Approved — Live is enabled' : req?.status === 'pending' ? 'Verification requested' : req?.status === 'rejected' ? 'Not approved yet' : 'Not requested'
  return (
    <div className="container">
      {head}
      <div className="two-col" style={{ marginTop: 18 }}>
        <section className="glass-card">
          <h3>Your creator metrics</h3>
          <div className="meter"><div className="row-between"><span>Subscribers</span><b>{f} / 500</b></div><i><b style={{ width: `${Math.min(100, f / 5)}%` }} /></i></div>
          <div className="meter"><div className="row-between"><span>Listener hours (90 days)</span><b>{h} / 100</b></div><i><b style={{ width: `${Math.min(100, h)}%` }} /></i></div>
          <p className="muted small-text">Plan: <b>{el?.plan ?? 'Free'}</b></p>
        </section>
        <section className="glass-card">
          <p className="eyebrow">Verification status</p>
          <h2 style={{ margin: '6px 0' }}>{status}</h2>
          <p className="muted small-text">Organic milestone: <b>{el?.milestone_ok ? 'Qualified' : 'Needs 500 subscribers & 100 hours'}</b></p>
          {profile.live_enabled
            ? <p className="notice">You’re approved. Live broadcasting is rolling out — we’ll notify you when your Go Live button appears.</p>
            : <LiveRequestButton disabled={!(el?.milestone_ok || el?.plan_ok) || req?.status === 'pending'} />}
        </section>
      </div>
    </div>
  )
}
