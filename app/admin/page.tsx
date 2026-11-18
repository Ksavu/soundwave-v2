import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSessionProfile } from '@/lib/supabase/server'
import { resolveReport, setVerified } from './actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Admin' }

export default async function AdminPage() {
  const { sb, profile } = await getSessionProfile()
  if (!profile?.is_admin) notFound()
  const { data: reports } = await sb.from('reports').select('*').eq('status', 'open').order('created_at').limit(100)
  const commentIds = (reports ?? []).filter(r => r.target_type === 'comment').map(r => r.target_id)
  const { data: comments } = commentIds.length ? await sb.from('comments').select('id,body,track_id').in('id', commentIds) : { data: [] }
  const C = new Map((comments ?? []).map(c => [c.id, c]))
  return (
    <div className="page">
      <h1>Moderation</h1>
      <p className="muted">{reports?.length ?? 0} open reports</p>
      <div className="list">
        {(reports ?? []).map(r => {
          const c = C.get(r.target_id)
          const href = r.target_type === 'track' ? `/t/${r.target_id}` : c ? `/t/${c.track_id}` : '#'
          return (
            <div key={r.id} className="report">
              <div><b>{r.target_type}</b> · {r.reason} · <span className="muted">{new Date(r.created_at).toLocaleString()}</span></div>
              {c && <blockquote>{c.body}</blockquote>}
              <div className="report-actions">
                <Link href={href} className="btn ghost" target="_blank">Open</Link>
                <form action={resolveReport}>
                  <input type="hidden" name="id" value={r.id} /><input type="hidden" name="type" value={r.target_type} /><input type="hidden" name="target" value={r.target_id} />
                  <button name="action" value="remove" className="btn danger">Remove</button>
                  <button name="action" value="dismiss" className="btn ghost">Dismiss</button>
                </form>
              </div>
            </div>
          )
        })}
      </div>
      <h2>Verify an artist</h2>
      <form action={setVerified} className="form inline">
        <input name="handle" placeholder="handle" required />
        <button name="v" value="1" className="btn primary">Verify</button>
        <button name="v" value="0" className="btn ghost">Unverify</button>
      </form>
    </div>
  )
}
