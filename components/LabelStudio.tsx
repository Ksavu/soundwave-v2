'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES } from '@/lib/types'

type Artist = { id: string; handle: string; name: string; avatar_url: string | null; bio: string | null; primary_genre: string | null; releases: number }

async function uploadImage(userId: string, file: File, kind: string) {
  if (file.size > 8 * 1024 * 1024) throw new Error('Image max 8 MB')
  const sb = supabaseBrowser()
  const path = `${userId}/${kind}-${Date.now()}.${file.name.split('.').pop()?.toLowerCase() || 'jpg'}`
  const { error } = await sb.storage.from('images').upload(path, file, { contentType: file.type })
  if (error) throw error
  return sb.storage.from('images').getPublicUrl(path).data.publicUrl
}

export default function LabelStudio({ artists, userId, max }: { artists: Artist[]; userId: string; max: number }) {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <section className="my-uploads">
      <div className="row-between"><h2>Artists</h2>
        {!adding && artists.length < max && <button className="btn primary sm" onClick={() => setAdding(true)}>+ Add artist</button>}</div>
      {adding && <ArtistForm userId={userId} onClose={() => setAdding(false)} />}
      <div className="up-list">
        {artists.map(a => editing === a.id
          ? <ArtistForm key={a.id} userId={userId} artist={a} onClose={() => setEditing(null)} />
          : <ArtistRow key={a.id} a={a} onEdit={() => setEditing(a.id)} />)}
        {!artists.length && !adding && <p className="muted">No artists yet — add your first one.</p>}
      </div>
    </section>
  )
}

function ArtistRow({ a, onEdit }: { a: Artist; onEdit: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function del() {
    if (!confirm(`Remove ${a.name} (@${a.handle})? Their page and ALL their tracks are deleted. This can't be undone.`)) return
    setBusy(true); setErr('')
    const res = await fetch(`/api/label/artists/${a.id}`, { method: 'DELETE' })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setErr(j.error || 'Could not remove')
    router.refresh()
  }
  return (
    <div className="up-row">
      {a.avatar_url ? <img src={a.avatar_url} alt="" className="round" /> : <div className="up-ph round">{a.name.slice(0, 1).toUpperCase()}</div>}
      <div className="up-info">
        <Link href={`/a/${a.handle}`} className="up-title">{a.name}</Link>
        <span className="muted small-text">@{a.handle}{a.primary_genre ? ` · ${a.primary_genre}` : ''} · {a.releases} release{a.releases === 1 ? '' : 's'}</span>
        {err && <span className="error small-text">{err}</span>}
      </div>
      <div className="up-actions">
        <Link className="btn sm primary" href={`/upload?as=${a.id}`}>Upload</Link>
        <button className="btn sm" onClick={onEdit} disabled={busy}>Edit</button>
        <button className="btn sm danger" onClick={del} disabled={busy}>{busy ? '…' : 'Remove'}</button>
      </div>
    </div>
  )
}

function ArtistForm({ userId, artist, onClose }: { userId: string; artist?: Artist; onClose: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [avatar, setAvatar] = useState<string | null>(artist?.avatar_url ?? null)

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    try {
      const av = f.get('avatar') as File, bn = f.get('banner') as File
      const body: Record<string, unknown> = {
        name: f.get('name'), handle: f.get('handle'), bio: f.get('bio'), genre: f.get('genre'),
        avatar_url: av?.size ? await uploadImage(userId, av, 'artist-avatar') : undefined,
        banner_url: bn?.size ? await uploadImage(userId, bn, 'artist-banner') : undefined,
      }
      const res = await fetch(artist ? `/api/label/artists/${artist.id}` : '/api/label/artists', {
        method: artist ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Could not save')
      onClose(); router.refresh()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <form className="form up-edit" onSubmit={save}>
      <b>{artist ? `Edit ${artist.name}` : 'New artist'}</b>
      <div className="up-edit-top">
        {avatar ? <img src={avatar} alt="" className="round" /> : <div className="up-ph round">♪</div>}
        <label>Photo<input type="file" name="avatar" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) setAvatar(URL.createObjectURL(file)) }} /></label>
      </div>
      <div className="form-row">
        <label>Artist name<input name="name" defaultValue={artist?.name} required maxLength={60} /></label>
        <label>Handle <small>(votune.space/@handle)</small><input name="handle" defaultValue={artist?.handle} required maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" /></label>
      </div>
      <label>Main genre<select name="genre" defaultValue={artist?.primary_genre ?? 'Hip-Hop'}>{GENRES.map(g => <option key={g}>{g}</option>)}</select></label>
      <label>Bio<textarea name="bio" defaultValue={artist?.bio ?? ''} maxLength={300} rows={2} /></label>
      <label>Banner <small>(optional)</small><input type="file" name="banner" accept="image/*" /></label>
      <div className="row-between">
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : artist ? 'Save' : 'Create artist'}</button>
      </div>
      {err && <p className="error">{err}</p>}
    </form>
  )
}
