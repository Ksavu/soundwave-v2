import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSessionProfile } from '@/lib/supabase/server'
import { deleteDemoArtist, deleteDemoContent, handOverArtist, setLabel, resolveLive, resolveRedemption, resolveReport, setPlan, setVerified } from './actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Admin' }

export default async function AdminPage() {
  const { sb, profile } = await getSessionProfile()
  if (!profile?.is_admin) notFound()
  const { data: reports } = await sb.from('reports').select('*').eq('status', 'open').order('created_at').limit(100)
  const commentIds = (reports ?? []).filter(r => r.target_type === 'comment').map(r => r.target_id)
  const { data: comments } = commentIds.length ? await sb.from('comments').select('id,body,track_id').in('id', commentIds) : { data: [] }
  const C = new Map((comments ?? []).map(c => [c.id, c]))
  const [{ data: reds }, { data: lives }, { count: demoCount }, { data: labelReqs }, { data: demos }] = await Promise.all([
    sb.from('redemptions').select('id,item_id,cost,created_at,user:profiles!redemptions_user_id_fkey(handle)').eq('status', 'pending').order('created_at'),
    sb.from('live_requests').select('id,route,created_at,user:profiles!live_requests_user_id_fkey(handle)').eq('status', 'pending').order('created_at'),
    sb.from('profiles').select('id', { count: 'exact', head: true }).eq('is_demo', true),
    sb.from('profiles').select('id,handle,name').eq('label_requested', true).eq('is_label', false).order('created_at'),
    sb.from('profiles').select('id,handle,name').eq('is_demo', true).order('name'),
  ])
  const h = (x: unknown) => (x as { handle: string } | null)?.handle ?? '?'
  return (
    <div className="container">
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
      <h2>Reward redemptions to deliver</h2>
      <div className="list">{(reds ?? []).map(r => (
        <div key={r.id} className="report row-between"><span><b>@{h(r.user)}</b> · {r.item_id} · {r.cost} pts</span>
          <form action={resolveRedemption}><input type="hidden" name="id" value={r.id} />
            <button name="action" value="fulfil" className="btn primary sm">Mark delivered</button>
            <button name="action" value="cancel" className="btn ghost sm">Cancel &amp; refund</button></form></div>
      ))}{!reds?.length && <p className="muted">None pending.</p>}</div>

      <h2>Live verification requests</h2>
      <div className="list">{(lives ?? []).map(r => (
        <div key={r.id} className="report row-between"><span><b>@{h(r.user)}</b> · via {r.route}</span>
          <form action={resolveLive}><input type="hidden" name="id" value={r.id} />
            <button name="action" value="approve" className="btn primary sm">Approve</button>
            <button name="action" value="reject" className="btn ghost sm">Reject</button></form></div>
      ))}{!lives?.length && <p className="muted">None pending.</p>}</div>

      <h2>Label requests</h2>
      <div className="list">{(labelReqs ?? []).map(r => (
        <div key={r.id} className="report row-between"><span><b>{r.name}</b> · <Link href={`/a/${r.handle}`}>@{r.handle}</Link></span>
          <form action={setLabel}><input type="hidden" name="id" value={r.id} />
            <button name="v" value="1" className="btn primary sm">Approve</button>
            <button name="v" value="0" className="btn ghost sm">Reject</button></form></div>
      ))}{!labelReqs?.length && <p className="muted">None pending.</p>}</div>
      <form action={setLabel} className="form inline">
        <input name="handle" placeholder="handle" required />
        <button name="v" value="1" className="btn primary">Make label</button>
        <button name="v" value="0" className="btn ghost">Remove label</button>
      </form>

      <h2>Hand an artist over to their own login</h2>
      <p className="muted">For label-managed artists. They then sign in with “Forgot password” on this email and keep their page and subscribers.</p>
      <form action={handOverArtist} className="form inline">
        <input name="handle" placeholder="artist handle" required />
        <input name="email" type="email" placeholder="artist’s email" required />
        <button className="btn primary">Hand over</button>
      </form>

      <h2>Set creator plan</h2>
      <form action={setPlan} className="form inline">
        <input name="handle" placeholder="handle" required />
        <select name="plan"><option>Free</option><option>Creator Pro</option><option>Creator Plus</option></select>
        <button className="btn primary">Save plan</button>
      </form>

      <h2>Verify an artist</h2>
      <form action={setVerified} className="form inline">
        <input name="handle" placeholder="handle" required />
        <button name="v" value="1" className="btn primary">Verify</button>
        <button name="v" value="0" className="btn ghost">Unverify</button>
      </form>

      <h2>Demo content</h2>
      <p className="muted">{demoCount ?? 0} demo accounts (LONEK, Tyler J, Marlon Tega, NOVA, ELARA) with placeholder audio.
        When real artists have joined, remove them all — tracks, votes, ratings and points go with them.</p>
      <div className="list">{(demos ?? []).map(d => (
        <div key={d.id} className="report row-between"><span><b>{d.name}</b> · <Link href={`/a/${d.handle}`}>@{d.handle}</Link></span>
          <form action={deleteDemoArtist}><input type="hidden" name="id" value={d.id} />
            <button className="btn danger sm">Delete</button></form></div>
      ))}</div>
      <form action={deleteDemoContent} className="form inline">
        <input name="confirm" placeholder="type DELETE" required />
        <button className="btn danger" disabled={!demoCount}>Delete all demo content</button>
      </form>
    </div>
  )
}