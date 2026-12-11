'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES, type Album, type Track } from '@/lib/types'

type Mine = Pick<Track, 'id' | 'title' | 'genre' | 'caption' | 'cover_url' | 'format' | 'vip' | 'status' | 'is_audio' | 'visual_style' | 'visual_color' | 'created_at' | 'album_id' | 'track_no'> & { artist_id: string; artist_name?: string }
export type MyAlbum = Album & { tracks: number; artist_name?: string }
const STATUS: Record<string, string> = { live: 'Live', processing: 'Processing…', errored: 'Failed' }

export default function MyUploads({ tracks, albums = [], userId, artists = [] }: { tracks: Mine[]; albums?: MyAlbum[]; userId: string; artists?: { id: string; name: string }[] }) {
  const [editing, setEditing] = useState<string | null>(null)
  if (!tracks.length && !albums.length) return null
  const A = new Map(albums.map(a => [a.id, a]))
  return (<>
    <section className="my-uploads">
      <div className="row-between"><h2>Albums &amp; EPs</h2>
        {editing !== 'new-album' && <button className="btn sm primary" onClick={() => setEditing('new-album')}>+ New album</button>}</div>
      {editing === 'new-album' && <EditAlbum userId={userId} artists={artists} onClose={() => setEditing(null)} />}
      {!albums.length && editing !== 'new-album' && <p className="muted small-text">No albums yet. Create one, then put tracks in it with Edit → Release.</p>}
      <div className="up-list">
        {albums.map(a => editing === a.id
          ? <EditAlbum key={a.id} a={a} userId={userId} onClose={() => setEditing(null)} />
          : <AlbumRow key={a.id} a={a} onEdit={() => setEditing(a.id)} />)}
      </div>
    </section>
    {tracks.length > 0 && <section className="my-uploads">
      <div className="row-between"><h2>My uploads</h2><span className="muted small-text">{tracks.length} track{tracks.length > 1 ? 's' : ''}</span></div>
      <div className="up-list">
        {tracks.map(t => editing === t.id
          ? <EditTrack key={t.id} t={t} userId={userId} albums={albums.filter(a => a.artist_id === t.artist_id)} onClose={() => setEditing(null)} />
          : <Row key={t.id} t={t} album={t.album_id ? A.get(t.album_id) : undefined} onEdit={() => setEditing(t.id)} />)}
      </div>
    </section>}
  </>)
}

function AlbumRow({ a, onEdit }: { a: MyAlbum; onEdit: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function del() {
    if (!confirm(`Delete the ${a.kind.toLowerCase()} "${a.title}"? Its tracks stay up as singles.`)) return
    setBusy(true)
    const res = await fetch(`/api/albums/${a.id}`, { method: 'DELETE' })
    setBusy(false)
    if (res.ok) router.refresh()
  }
  return (
    <div className="up-row">
      {a.cover_url ? <img src={a.cover_url} alt="" /> : <div className="up-ph">💿</div>}
      <div className="up-info">
        <Link href={`/album/${a.id}`} className="up-title">{a.title}</Link>
        <span className="muted small-text">{a.artist_name ? <b>{a.artist_name} · </b> : null}{a.kind}{a.year ? ` · ${a.year}` : ''} · {a.tracks} track{a.tracks === 1 ? '' : 's'}</span>
      </div>
      <div className="up-actions">
        <button className="btn sm" onClick={onEdit} disabled={busy}>Edit</button>
        <button className="btn sm danger" onClick={del} disabled={busy}>{busy ? '…' : 'Delete'}</button>
      </div>
    </div>
  )
}

function EditAlbum({ a, userId, artists = [], onClose }: { a?: MyAlbum; userId: string; artists?: { id: string; name: string }[]; onClose: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [cover, setCover] = useState<string | null>(a?.cover_url ?? null)
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    try {
      let cover_url: string | undefined
      const file = f.get('cover') as File
      if (file?.size) {
        if (file.size > 8 * 1024 * 1024) throw new Error('Cover max 8 MB')
        const sb = supabaseBrowser()
        const path = `${userId}/album-${Date.now()}.${file.name.split('.').pop()?.toLowerCase() || 'jpg'}`
        const { error } = await sb.storage.from('images').upload(path, file, { contentType: file.type })
        if (error) throw error
        cover_url = sb.storage.from('images').getPublicUrl(path).data.publicUrl
      }
      const res = await fetch(a ? `/api/albums/${a.id}` : '/api/albums', { method: a ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: f.get('title'), kind: f.get('kind'), year: f.get('year'), cover_url, artist_id: f.get('artist_id') || undefined }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Could not save')
      onClose(); router.refresh()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <form className="form up-edit" onSubmit={save}>
      <div className="up-edit-top">
        {cover ? <img src={cover} alt="" /> : <div className="up-ph">💿</div>}
        <label>Album cover<input type="file" name="cover" accept="image/*" onChange={e => { const file = e.target.files?.[0]; if (file) setCover(URL.createObjectURL(file)) }} /></label>
      </div>
      {!a && artists.length > 1 && <label>Artist<select name="artist_id">{artists.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
      <div className="form-row three">
        <label>Title<input name="title" defaultValue={a?.title} required maxLength={90} /></label>
        <label>Type<select name="kind" defaultValue={a?.kind ?? 'Album'}><option>Album</option><option>EP</option></select></label>
        <label>Year<input name="year" type="number" min={1900} max={2100} defaultValue={a ? a.year ?? '' : new Date().getFullYear()} /></label>
      </div>
      <div className="row-between">
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : a ? 'Save album' : 'Create album'}</button>
      </div>
      {err && <p className="error">{err}</p>}
    </form>
  )
}

function Row({ t, album, onEdit }: { t: Mine; album?: MyAlbum; onEdit: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function del() {
    if (!confirm(`Delete "${t.title}"? Its audio/video and cover are deleted and it disappears from Votune. This can't be undone.`)) return
    setBusy(true); setErr('')
    const res = await fetch(`/api/tracks/${t.id}`, { method: 'DELETE' })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setErr(j.error || 'Could not delete')
    router.refresh()
  }
  return (
    <div className="up-row">
      {t.cover_url ? <img src={t.cover_url} alt="" /> : <div className="up-ph">♪</div>}
      <div className="up-info">
        <Link href={`/t/${t.id}`} className="up-title">{t.title}</Link>
        <span className="muted small-text">{t.artist_name ? <b>{t.artist_name} · </b> : null}{t.genre} · {album ? `${album.title} #${t.track_no ?? '?'}` : 'Single'}{t.vip ? ' · ★ VIP' : ''} · <b className={`st-${t.status}`}>{STATUS[t.status] ?? t.status}</b></span>
        {err && <span className="error small-text">{err}</span>}
      </div>
      <div className="up-actions">
        <button className="btn sm" onClick={onEdit} disabled={busy}>Edit</button>
        <button className="btn sm danger" onClick={del} disabled={busy}>{busy ? '…' : 'Delete'}</button>
      </div>
    </div>
  )
}

function EditTrack({ t, userId, albums, onClose }: { t: Mine; userId: string; albums: MyAlbum[]; onClose: () => void }) {
  const [albumSel, setAlbumSel] = useState(t.album_id ?? '')
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [cover, setCover] = useState<string | null>(t.cover_url)

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErr('')
    try {
      let cover_url: string | undefined
      const file = f.get('cover') as File
      if (file?.size) {
        if (file.size > 8 * 1024 * 1024) throw new Error('Cover max 8 MB')
        const sb = supabaseBrowser()
        const path = `${userId}/cover-${Date.now()}.${file.name.split('.').pop()?.toLowerCase() || 'jpg'}`
        const { error } = await sb.storage.from('images').upload(path, file, { contentType: file.type })
        if (error) throw error
        cover_url = sb.storage.from('images').getPublicUrl(path).data.publicUrl
      }
      const res = await fetch(`/api/tracks/${t.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: f.get('title'), genre: f.get('genre'), album_id: albumSel || null, track_no: f.get('track_no') || null, caption: f.get('caption'),
          visual_style: f.get('visual_style'), visual_color: f.get('visual_color'), cover_url }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Could not save')
      onClose(); router.refresh()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <form className="form up-edit" onSubmit={save}>
      <div className="up-edit-top">
        {cover ? <img src={cover} alt="" /> : <div className="up-ph">♪</div>}
        <label>Change cover <small>(optional)</small><input type="file" name="cover" accept="image/*"
          onChange={e => { const file = e.target.files?.[0]; if (file) setCover(URL.createObjectURL(file)) }} /></label>
      </div>
      <label>Title<input name="title" defaultValue={t.title} required maxLength={90} /></label>
      <div className="form-row">
        <label>Genre<select name="genre" defaultValue={t.genre}>{GENRES.map(g => <option key={g}>{g}</option>)}</select></label>
        <label>Release<select value={albumSel} onChange={e => setAlbumSel(e.target.value)}>
          <option value="">Single (no album)</option>
          {albums.map(a => <option key={a.id} value={a.id}>{a.kind}: {a.title}</option>)}</select></label>
      </div>
      {albumSel && <label>Track number<input name="track_no" type="number" min={1} max={99} defaultValue={albumSel === t.album_id ? t.track_no ?? '' : ''} /></label>}
      <label>Caption<textarea name="caption" defaultValue={t.caption ?? ''} maxLength={350} rows={2} /></label>
      {t.is_audio && <div className="form-row">
        <label>Visualizer<select name="visual_style" defaultValue={t.visual_style}>
          <option value="bars">Metro Bars</option><option value="wave">Frequency Wave</option><option value="ring">Halo Ring</option></select></label>
        <label>Color<input type="color" name="visual_color" defaultValue={t.visual_color} className="color-input" /></label>
      </div>}
      <p className="muted small-text">To change the audio/video file or VIP setting, delete the track and upload it again.</p>
      <div className="row-between">
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
      {err && <p className="error">{err}</p>}
    </form>
  )
}
