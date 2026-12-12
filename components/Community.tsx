'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'

type Who = { handle: string; name: string; avatar_url: string | null }
export type CReply = { id: string; body: string; created_at: string; user_id: string; user: Who | null }
export type CPost = { id: string; body: string; image_url: string | null; subscribers_only: boolean; created_at: string
  likes: number; liked: boolean; replies: CReply[] }

const ago = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`
  return new Date(d).toLocaleDateString()
}
const Avatar = ({ w, size = 40 }: { w: Who | null; size?: number }) => w?.avatar_url
  ? <img src={w.avatar_url} alt="" className="c-av" style={{ width: size, height: size }} />
  : <span className="c-av" style={{ width: size, height: size }}>{(w?.name ?? '?').slice(0, 1).toUpperCase()}</span>

export default function Community({ artistId, artist, posts, canPost, me, lockedCount, subscribed }: {
  artistId: string; artist: Who; posts: CPost[]; canPost: boolean; me: (Who & { id: string }) | null; lockedCount: number; subscribed: boolean
}) {
  return (
    <div className="community">
      {canPost && <Composer artistId={artistId} artist={artist} meId={me!.id} />}
      {lockedCount > 0 && !subscribed && !canPost && (
        <div className="notice">🔒 {lockedCount} subscriber-only post{lockedCount > 1 ? 's' : ''} — subscribe to {artist.name} to see {lockedCount > 1 ? 'them' : 'it'}.</div>
      )}
      {posts.map(p => <Post key={p.id} p={p} artist={artist} canManage={canPost} me={me} />)}
      {!posts.length && <p className="muted center-text">{canPost ? 'Your first post shows up here — share news, a cover reveal or a release date.' : `${artist.name} hasn’t posted yet.`}</p>}
    </div>
  )
}

function Composer({ artistId, artist, meId }: { artistId: string; artist: Who; meId: string }) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [img, setImg] = useState<File | null>(null)
  const [subsOnly, setSubsOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function post() {
    if (!body.trim()) return
    setBusy(true); setErr('')
    try {
      let image_url: string | undefined
      if (img) {
        if (img.size > 8 * 1024 * 1024) throw new Error('Image max 8 MB')
        const sb = supabaseBrowser()
        const path = `${meId}/post-${Date.now()}.${img.name.split('.').pop()?.toLowerCase() || 'jpg'}`
        const { error } = await sb.storage.from('images').upload(path, img, { contentType: img.type })
        if (error) throw error
        image_url = sb.storage.from('images').getPublicUrl(path).data.publicUrl
      }
      const res = await fetch('/api/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artist_id: artistId, body, image_url, subscribers_only: subsOnly }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Could not post')
      setBody(''); setImg(null); setSubsOnly(false); router.refresh()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="c-card c-composer">
      <div className="c-head"><Avatar w={artist} /><b>Post as {artist.name}</b></div>
      <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={1000} rows={3} placeholder="Share news, a cover reveal, a release date…" />
      <div className="c-compose-bar">
        <label className="btn sm ghost">🖼 {img ? img.name.slice(0, 18) : 'Image'}<input type="file" accept="image/*" hidden onChange={e => setImg(e.target.files?.[0] ?? null)} /></label>
        <label className="c-check"><input type="checkbox" checked={subsOnly} onChange={e => setSubsOnly(e.target.checked)} /> Subscribers only</label>
        <span className="muted small-text">{body.length}/1000</span>
        <button className="btn primary sm" onClick={post} disabled={busy || !body.trim()}>{busy ? 'Posting…' : 'Post'}</button>
      </div>
      {err && <p className="error">{err}</p>}
    </div>
  )
}

function Post({ p, artist, canManage, me }: { p: CPost; artist: Who; canManage: boolean; me: (Who & { id: string }) | null }) {
  const router = useRouter()
  const sb = supabaseBrowser()
  const [liked, setLiked] = useState(p.liked)
  const [likes, setLikes] = useState(p.likes)
  const [replies, setReplies] = useState(p.replies)
  const [open, setOpen] = useState(p.replies.length <= 2)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [gone, setGone] = useState(false)
  const login = () => router.push('/login?next=' + encodeURIComponent(location.pathname + location.search))

  async function like() {
    if (!me) return login()
    setLiked(!liked); setLikes(likes + (liked ? -1 : 1))
    const { error } = liked
      ? await sb.from('post_likes').delete().eq('post_id', p.id).eq('user_id', me.id)
      : await sb.from('post_likes').insert({ post_id: p.id, user_id: me.id })
    if (error) { setLiked(liked); setLikes(likes) }
  }
  async function reply() {
    if (!me) return login()
    const body = text.trim(); if (!body) return
    setErr('')
    const { data, error } = await sb.from('post_replies').insert({ post_id: p.id, user_id: me.id, body }).select('id,created_at').single()
    if (error) return setErr(/Slow down/.test(error.message) ? error.message : 'Could not reply')
    setReplies([...replies, { id: data.id, created_at: data.created_at, body, user_id: me.id, user: me }]); setText(''); setOpen(true)
  }
  async function delReply(id: string) {
    const { error } = await sb.from('post_replies').delete().eq('id', id)
    if (!error) setReplies(replies.filter(r => r.id !== id))
  }
  async function delPost() {
    if (!confirm('Delete this post and its replies?')) return
    const res = await fetch(`/api/posts/${p.id}`, { method: 'DELETE' })
    if (res.ok) { setGone(true); router.refresh() }
  }
  if (gone) return null
  const shown = open ? replies : replies.slice(-2)
  return (
    <article className="c-card" id={`post-${p.id}`}>
      <div className="c-head">
        <Avatar w={artist} />
        <div><b>{artist.name}</b><span className="muted small-text"> · {ago(p.created_at)}</span>
          {p.subscribers_only && <span className="vip-tag" style={{ marginLeft: 8 }}>🔒 Subscribers</span>}</div>
        {canManage && <button className="c-del" onClick={delPost} aria-label="Delete post">✕</button>}
      </div>
      <p className="c-body">{p.body}</p>
      {p.image_url && <img src={p.image_url} alt="" className="c-img" />}
      <div className="c-actions">
        <button className={liked ? 'on' : ''} onClick={like}>{liked ? '♥' : '♡'} {likes}</button>
        <span>💬 {replies.length}</span>
      </div>
      <div className="c-replies">
        {!open && replies.length > 2 && <button className="c-more" onClick={() => setOpen(true)}>View all {replies.length} replies</button>}
        {shown.map(r => (
          <div key={r.id} className="c-reply">
            <Avatar w={r.user} size={28} />
            <div><Link href={`/a/${r.user?.handle}`}><b>@{r.user?.handle}</b></Link> <span className="muted small-text">{ago(r.created_at)}</span>
              <p>{r.body}</p></div>
            {(canManage || r.user_id === me?.id) && <button className="c-del" onClick={() => delReply(r.id)} aria-label="Delete reply">✕</button>}
          </div>
        ))}
        <div className="c-reply-box">
          <input value={text} onChange={e => setText(e.target.value)} maxLength={500} placeholder={me ? 'Add a reply…' : 'Log in to reply'}
            onFocus={() => { if (!me) login() }} onKeyDown={e => { if (e.key === 'Enter') reply() }} />
          <button className="btn sm" onClick={reply} disabled={!text.trim()}>Reply</button>
        </div>
        {err && <p className="error small-text">{err}</p>}
      </div>
    </article>
  )
}
