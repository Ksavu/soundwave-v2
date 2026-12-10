'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabaseBrowser } from '@/lib/supabase/client'
import type { FeedTrack } from '@/lib/types'
import ReportSheet from './ReportSheet'

type C = { id: string; body: string; created_at: string; user_id: string; parent_id: string | null; author: { handle: string; avatar_url: string | null } | null }
type Props = { track: FeedTrack; userId: string | null; onClose: () => void; onPosted: () => void; requireAuth: () => boolean }

const ago = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000
  return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`
}

export default function CommentsSheet({ track, userId, onClose, onPosted, requireAuth }: Props) {
  const sb = supabaseBrowser()
  const [items, setItems] = useState<C[] | null>(null)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<C | null>(null)
  const [reporting, setReporting] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    sb.from('comments').select('id,body,created_at,user_id,parent_id,author:profiles!comments_user_id_fkey(handle,avatar_url)')
      .eq('track_id', track.id).order('created_at').limit(200)
      .then(({ data }: { data: unknown[] | null }) => setItems((data ?? []) as C[]))
  }, [sb, track.id])

  async function post(e: React.FormEvent) {
    e.preventDefault()
    if (!requireAuth() || !text.trim()) return
    setBusy(true)
    const { data, error } = await sb.from('comments')
      .insert({ track_id: track.id, user_id: userId, body: text.trim(), parent_id: replyTo?.parent_id ?? replyTo?.id ?? null })
      .select('id,body,created_at,user_id,parent_id,author:profiles!comments_user_id_fkey(handle,avatar_url)').single()
    setBusy(false)
    if (!error && data) { setItems(i => [...(i ?? []), data as unknown as C]); setText(''); setReplyTo(null); onPosted() }
  }

  async function remove(id: string) {
    await sb.from('comments').delete().eq('id', id)
    setItems(i => i?.filter(c => c.id !== id && c.parent_id !== id) ?? null)
  }

  const top = items?.filter(c => !c.parent_id) ?? []
  const replies = (id: string) => items?.filter(c => c.parent_id === id) ?? []
  const Row = ({ c, reply }: { c: C; reply?: boolean }) => (
    <div className={`comment ${reply ? 'reply' : ''}`}>
      <Link href={`/a/${c.author?.handle}`} className="c-author">@{c.author?.handle}</Link>
      <p>{c.body}</p>
      <div className="c-meta">
        <span>{ago(c.created_at)}</span>
        <button onClick={() => { setReplyTo(c); }}>Reply</button>
        {c.user_id === userId
          ? <button onClick={() => remove(c.id)}>Delete</button>
          : userId && <button onClick={() => setReporting(c.id)}>Report</button>}
      </div>
    </div>
  )

  if (reporting && userId) return <ReportSheet targetType="comment" targetId={reporting} userId={userId} onClose={() => setReporting(null)} onDone={() => setReporting(null)} />

  return (
    <div className="sheet-layer" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Comments">
        <div className="sheet-head"><b>{track.comments} comments</b><button onClick={onClose} aria-label="Close">✕</button></div>
        <div className="sheet-body">
          {items === null ? <p className="muted">Loading…</p>
            : !top.length ? <p className="muted">No comments yet. Start the conversation.</p>
            : top.map(c => <div key={c.id}><Row c={c} />{replies(c.id).map(r => <Row key={r.id} c={r} reply />)}</div>)}
        </div>
        <form className="sheet-input" onSubmit={post}>
          {replyTo && <div className="replying">Replying to @{replyTo.author?.handle} <button type="button" onClick={() => setReplyTo(null)}>✕</button></div>}
          <input value={text} onChange={e => setText(e.target.value)} maxLength={280}
            placeholder={userId ? 'Add a comment…' : 'Sign in to comment'} onFocus={() => !userId && requireAuth()} />
          <button disabled={busy || !text.trim()}>Post</button>
        </form>
      </div>
    </div>
  )
}
