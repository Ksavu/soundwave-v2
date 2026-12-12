import Link from 'next/link'
import { redirect } from 'next/navigation'
import ProfileEditor from '@/components/ProfileEditor'
import { GenresEditor } from '@/components/MeExtras'
import { getSessionProfile } from '@/lib/supabase/server'
import { POINTS, level } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Me' }

const LABEL: Record<string, string> = { follow: 'subscribed to you', like: 'liked your track', comment: 'commented on your track', post: 'posted in Community', reply: 'replied to a Community post' }

export default async function MePage() {
  const { sb, user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?next=/me')
  if (!profile.onboarded) redirect('/welcome?next=/me')
  const [{ data: notes }, { data: pts }] = await Promise.all([
    sb.from('notifications').select('id,type,target_id,read,created_at,actor:profiles!notifications_actor_id_fkey(handle)')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    sb.from('user_points').select('*').eq('user_id', user.id).maybeSingle(),
  ])
  const lv = level(pts?.lifetime ?? 0)
  if (notes?.some(n => !n.read)) await sb.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false)
  return (
    <div className="container narrow">
      <div className="row-between">
        <h1>Me</h1>
        <Link className="btn ghost" href={`/@${profile.handle}`}>View public profile</Link>
      </div>

      <Link href="/rewards" className="points-card">
        <div><small>{POINTS}</small><b>{pts?.available ?? 0}</b></div>
        <div><small>Level</small><b>{lv.name}{profile.badge === 'supporter' && ' ✦'}</b></div>
        <div><small>Account</small><b>{profile.role === 'artist' ? 'Creator' : 'Listener'}</b></div>
        <span>Rewards ↗</span>
      </Link>
      {profile.role !== 'artist' && <Link href="/welcome?role=creator&next=/upload" className="btn ghost" style={{ marginTop: 10 }}>🎙️ Create a creator profile</Link>}

      <div className="row-gap" style={{ marginTop: 12 }}>
        <Link href="/library" className="btn tiny">♡ My Music</Link><Link href="/safety" className="btn tiny">♢ Trust &amp; Safety</Link><Link href="/live" className="btn tiny">◉ Live</Link>
      </div>

      <h2>Activity</h2>
      <div className="list">
        {(notes ?? []).map(n => {
          const actor = (n.actor as unknown as { handle: string } | null)?.handle
          return (
            <Link key={n.id} href={n.type === 'follow' ? `/@${actor}` : n.type === 'post' || n.type === 'reply' ? `/post/${n.target_id}` : `/t/${n.target_id}`} className={`list-row ${n.read ? '' : 'unread'}`}>
              <b>@{actor}</b>&nbsp;{LABEL[n.type] ?? n.type}
            </Link>
          )
        })}
        {!notes?.length && <p className="muted">Nothing yet.</p>}
      </div>

      <h2>Feed genres</h2>
      <GenresEditor userId={user.id} initial={profile.genres ?? []} />

      <h2>Edit profile</h2>
      <ProfileEditor profile={profile} />
    </div>
  )
}
