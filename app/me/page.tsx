import Link from 'next/link'
import { redirect } from 'next/navigation'
import ProfileEditor from '@/components/ProfileEditor'
import { getSessionProfile } from '@/lib/supabase/server'
import { posterUrl, type Track } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Me' }

const LABEL: Record<string, string> = { follow: 'subscribed to you', like: 'liked your track', comment: 'commented on your track' }

export default async function MePage() {
  const { sb, user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?next=/me')
  const [{ data: saves }, { data: notes }] = await Promise.all([
    sb.from('saves').select('track:tracks(*)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
    sb.from('notifications').select('id,type,target_id,read,created_at,actor:profiles!notifications_actor_id_fkey(handle)')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
  ])
  if (notes?.some(n => !n.read)) await sb.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false)
  const saved = (saves ?? []).map(s => s.track as unknown as Track).filter(Boolean)
  return (
    <div className="page narrow">
      <div className="row-between">
        <h1>Me</h1>
        <Link className="btn ghost" href={`/a/${profile.handle}`}>View public profile</Link>
      </div>

      <h2>Activity</h2>
      <div className="list">
        {(notes ?? []).map(n => {
          const actor = (n.actor as unknown as { handle: string } | null)?.handle
          return (
            <Link key={n.id} href={n.type === 'follow' ? `/a/${actor}` : `/t/${n.target_id}`} className={`list-row ${n.read ? '' : 'unread'}`}>
              <b>@{actor}</b>&nbsp;{LABEL[n.type] ?? n.type}
            </Link>
          )
        })}
        {!notes?.length && <p className="muted">Nothing yet.</p>}
      </div>

      <h2>Saved</h2>
      <div className="grid">
        {saved.map(t => { const img = posterUrl(t); return (
          <Link key={t.id} href={`/t/${t.id}`} className="tile">{img ? <img src={img} alt="" /> : <div className="tile-ph">♪</div>}<span className="tile-title">{t.title}</span></Link>
        ) })}
        {!saved.length && <p className="muted">Tracks you save appear here.</p>}
      </div>

      <h2>Edit profile</h2>
      <ProfileEditor profile={profile} />
    </div>
  )
}
