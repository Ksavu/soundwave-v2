'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES, type Track } from '@/lib/types'

type Mine = Pick<Track, 'id' | 'title' | 'genre' | 'caption' | 'cover_url' | 'format' | 'vip' | 'status' | 'is_audio' | 'visual_style' | 'visual_color' | 'created_at'> & { artist_name?: string }
const STATUS: Record<string, string> = { live: 'Live', processing: 'Processing…', errored: 'Failed' }

export default function MyUploads({ tracks, userId }: { tracks: Mine[]; userId: string }) {
  const [editing, setEditing] = useState<string | null>(null)
  if (!tracks.length) return null
  return (
    <section className="my-uploads">
      <div className="row-between"><h2>My uploads</h2><span className="muted small-text">{tracks.length} track{tracks.length > 1 ? 's' : ''}</span></div>
      <div className="up-list">
        {tracks.map(t => editing === t.id
          ? <EditTrack key={t.id} t={t} userId={userId} onClose={() => setEditing(null)} />
          : <Row key={t.id} t={t} onEdit={() => setEditing(t.id)} />)}
      </div>
    </section>
  )
}

function Row({ t, onEdit }: { t: Mine; onEdit: () => void }) {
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
        <span className="muted small-text">{t.artist_name ? <b>{t.artist_name} · </b> : null}{t.genre} · {t.format}{t.vip ? ' · ★ VIP' : ''} · <b className={`st-${t.status}`}>{STATUS[t.status] ?? t.status}</b></span>
        {err && <span className="error small-text">{err}</span>}
      </div>
      <div className="up-actions">
        <button className="btn sm" onClick={onEdit} disabled={busy}>Edit</button>
        <button className="btn sm danger" onClick={del} disabled={busy}>{busy ? '…' : 'Delete'}</button>
      </div>
    </div>
  )
}

function EditTrack({ t, userId, onClose }: { t: Mine; userId: string; onClose: () => void }) {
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
        body: JSON.stringify({ title: f.get('title'), genre: f.get('genre'), format: f.get('format'), caption: f.get('caption'),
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
        <label>Format<select name="format" defaultValue={t.format}><option>Single</option><option>EP</option><option>Album</option></select></label>
      </div>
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
