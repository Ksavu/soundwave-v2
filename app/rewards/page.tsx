import Link from 'next/link'
import RewardsClient from '@/components/RewardsClient'
import EarnTable from '@/components/EarnTable'
import { getSessionProfile } from '@/lib/supabase/server'
import { POINTS, level } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Rewards' }

export default async function RewardsPage() {
  const { sb, user, profile } = await getSessionProfile()
  const { data: items } = await sb.from('reward_items').select('*').order('sort')
  if (!user || !profile) return (
    <div className="container">
      <div className="eyebrow">Votune rewards</div>
      <h1>{POINTS} &amp; Rewards Store</h1>
      <p className="muted lead">Earn {POINTS} through verified music discovery. Points have no cash value and never buy chart ranks.</p>
      <div className="stats-4">
        <div className="stat"><strong>0</strong><span>Available {POINTS}</span></div>
        <div className="stat"><strong>Listener</strong><span>Level (0% to 500)</span><i className="lvbar"><b style={{ width: '0%' }} /></i></div>
        <div className="stat"><strong>+50</strong><span>Welcome bonus on sign-up</span></div>
        <div className="stat"><strong>0</strong><span>Rewards redeemed</span></div>
      </div>
      <div className="two-col" style={{ marginTop: 18 }}>
      <EarnTable />
      <section className="glass-card">
        <h3 style={{ marginBottom: 6 }}>Daily Discovery Challenges</h3>
        {[['Vote for a track in this week’s chart', 15], ['Save 2 tracks to My Music', 20], ['Share a release link', 15]].map(([t, p]) => (
          <div className="track-row" key={t as string}>
            <div className="track-meta"><b>{t}</b><span>+{p} {POINTS}</span></div>
            <Link href="/login?mode=signup&next=/rewards" className="btn tiny primary">Sign up to claim</Link>
          </div>
        ))}
        <p className="muted small-text" style={{ marginTop: 10 }}>Levels: Listener → Supporter (500) → Insider (2,000) → Elite (5,000) → Legend (15,000).</p>
      </section>
      </div>
      <h2>Rewards Store</h2>
      <div className="grid three" style={{ marginTop: 12 }}>{(items ?? []).map(i => (
        <div className="glass-card reward" key={i.id}>
          <div className="eyebrow">{i.tag}</div><h3>{i.title}</h3><p className="muted small-text">{i.description}</p>
          <div className="row-between"><b>{i.cost} {POINTS}</b><Link href="/login?mode=signup&next=/rewards" className="btn tiny">Join to redeem</Link></div>
        </div>
      ))}</div>
    </div>
  )
  const [{ data: pts }, { data: challenges }, { data: redemptions }, { data: history }] = await Promise.all([
    sb.from('user_points').select('*').eq('user_id', user.id).maybeSingle(),
    sb.rpc('challenge_status'),
    sb.from('redemptions').select('id,item_id,status,created_at').eq('user_id', user.id).order('created_at', { ascending: false }),
    sb.from('points_ledger').select('points,reason,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(12),
  ])
  const lv = level(pts?.lifetime ?? 0)
  return (
    <div className="container">
      <div className="eyebrow">Votune rewards</div>
      <h1>{POINTS} &amp; Rewards Store</h1>
      <p className="muted">Earn {POINTS} through real music discovery. Points have no cash value and never buy chart positions.</p>
      <div className="stats-4">
        <div className="stat"><strong>{pts?.available ?? 0}</strong><span>Available {POINTS}</span></div>
        <div className="stat"><strong>{lv.name}{profile.badge === 'supporter' && ' ✦'}</strong><span>{lv.next ? `${lv.pct}% to ${lv.next}` : 'Top level'}</span><i className="lvbar"><b style={{ width: `${lv.pct}%` }} /></i></div>
        <div className="stat"><strong>{pts?.weekly ?? 0}</strong><span>Earned this week</span></div>
        <div className="stat"><strong>{redemptions?.length ?? 0}</strong><span>Rewards redeemed</span></div>
      </div>
      <RewardsClient challenges={challenges ?? []} items={items ?? []} available={pts?.available ?? 0}
        owned={(redemptions ?? []).filter(r => r.status !== 'cancelled').map(r => r.item_id)} />
      <div className="two-col" style={{ marginTop: 22 }}>
        <EarnTable />
        <section className="glass-card">
          <h3>Recent activity</h3>
          <div className="list">{(history ?? []).map((h, i) => (
            <div className="list-row row-between" key={i}><span>{h.reason}</span><b className={h.points < 0 ? 'neg' : 'pos'}>{h.points > 0 ? '+' : ''}{h.points}</b></div>
          ))}{!history?.length && <p className="muted">Nothing yet — go save, vote or subscribe.</p>}</div>
        </section>
      </div>
    </div>
  )
}
