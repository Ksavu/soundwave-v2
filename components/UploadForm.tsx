'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES, POINTS, type Album } from '@/lib/types'
import Visualizer from './Visualizer'

const MAX_VIDEO = 500 * 1024 * 1024, MAX_AUDIO = 60 * 1024 * 1024, MAX_WAV = 250 * 1024 * 1024, MAX_IMG = 8 * 1024 * 1024

type As = { id: string; name: string; handle: string }
export type AlbumOpt = Pick<Album, 'id' | 'artist_id' | 'title' | 'kind'> & { next: number }
export default function UploadForm({ userId, handle, artists = [], defaultAs, albums = [] }: { userId: string; handle: string; artists?: As[]; defaultAs?: string; albums?: AlbumOpt[] }) {
  const router = useRouter()
  const [asId, setAsId] = useState(defaultAs ?? userId)
  const [albumSel, setAlbumSel] = useState('')
  const myAlbums = albums.filter(a => a.artist_id === asId)
  const nextNo = albumSel === 'new' ? 1 : myAlbums.find(a => a.id === albumSel)?.next
  const asHandle = artists.find(a => a.id === asId)?.handle ?? handle
  const [pct, setPct] = useState(0)
  const [phase, setPhase] = useState<'form' | 'uploading' | 'done' | 'error'>('form')
  const [err, setErr] = useState('')
  const [vStyle, setVStyle] = useState<'bars' | 'wave' | 'ring'>('bars')
  const [vColor, setVColor] = useState('#a27cff')
  const [vip, setVip] = useState(false)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const [live, setLive] = useState(false)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const media = f.get('media') as File
    const cover = f.get('cover') as File
    const wav = /wav|wave/i.test(media?.type ?? '') || /\.wav$/i.test(media?.name ?? '')
    const isAudio = media?.type.startsWith('audio/') || wav
    if (!media?.size) return setErr('Choose a video or audio file')
    if (media.size > (wav ? MAX_WAV : isAudio ? MAX_AUDIO : MAX_VIDEO)) return setErr(wav ? 'WAV max 250 MB' : isAudio ? 'MP3 / M4A max 60 MB' : 'Video max 500 MB')
    if (albumSel === 'new' && !String(f.get('album_title') ?? '').trim()) return setErr('Enter the album title')
    if ((isAudio || vip) && !cover?.size) return setErr(vip ? 'VIP drops need cover art — it’s what non-subscribers see' : 'Audio uploads need cover art — it’s what people see in the feed')
    if (cover?.size > MAX_IMG) return setErr('Cover max 8 MB')
    setErr(''); setPhase('uploading')

    try {
      let cover_url: string | null = null
      if (cover?.size) {
        const sb = supabaseBrowser()
        const path = `${userId}/cover-${Date.now()}.${cover.name.split('.').pop()?.toLowerCase() || 'jpg'}`
        const { error } = await sb.storage.from('images').upload(path, cover, { contentType: cover.type, upsert: false })
        if (error) throw error
        cover_url = sb.storage.from('images').getPublicUrl(path).data.publicUrl
      }
      let album_id: string | null = albumSel && albumSel !== 'new' ? albumSel : null
      if (albumSel === 'new') {
        const ar = await fetch('/api/albums', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ artist_id: asId, title: f.get('album_title'), kind: f.get('album_kind'), year: f.get('album_year'), cover_url }) })
        const aj = await ar.json()
        if (!ar.ok) throw new Error(aj.error || 'Could not create album')
        album_id = aj.id
        setAlbumSel(aj.id) // "Upload another track" continues the same album
      }
      const res = await fetch('/api/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: f.get('title'), genre: f.get('genre'), caption: f.get('caption'), cover_url,
          format: 'Single', album_id, track_no: f.get('track_no') || null, vip, visual_style: vStyle, visual_color: vColor, file_type: media.type, file_size: media.size, file_name: media.name, artist_id: asId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)

      // PUT the file straight to Mux, with progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', json.uploadUrl)
        if (json.storage === 'r2') xhr.setRequestHeader('Content-Type', json.contentType)
        xhr.upload.onprogress = ev => ev.lengthComputable && setPct(Math.round(ev.loaded / ev.total * 100))
        xhr.onload = () => xhr.status < 300 ? resolve() : reject(new Error('Upload failed'))
        xhr.onerror = () => reject(new Error('Network error during upload'))
        xhr.send(media)
      })
      if (json.storage === 'r2') {
        const done = await fetch('/api/upload/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trackId: json.trackId, contentType: json.contentType }) })
        const dj = await done.json()
        if (!done.ok) throw new Error(dj.error || 'Could not publish')
        setLive(true)
      }
      setPhase('done')
    } catch (e) {
      setErr((e as Error).message || 'Upload failed'); setPhase('error')
    }
  }

  if (phase === 'done') return (
    <div className="notice">
      <b>Uploaded!</b> {live ? 'Your track is live in Reels now.' : 'Your track is processing and goes live in the feed in a minute or two.'}
      <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}><Link className="btn primary" href={`/a/${asHandle}`}>{asId === userId ? 'View my profile' : 'View artist page'}</Link>
        <button className="btn" onClick={() => { setPhase('form'); setPct(0); setLive(false); setCoverPreview(null); router.refresh() }}>Upload another track</button></div>
    </div>
  )

  return (
    <form onSubmit={submit} className="form">
      {artists.length > 0 && <label>Upload as<select value={asId} onChange={e => { setAsId(e.target.value); setAlbumSel('') }}>
        {artists.map(a => <option key={a.id} value={a.id}>{a.name} — @{a.handle}</option>)}</select></label>}
      <label>Video or audio file <small>(MP3 / M4A up to 60 MB — live instantly · WAV up to 250 MB — converted, live in ~1 min · vertical video up to 500 MB)</small><input type="file" name="media" accept="video/*,audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,.mp3,.m4a,.wav" required /></label>
      <label>Cover art <small>(required for audio and VIP)</small><input type="file" name="cover" accept="image/*"
        onChange={e => { const file = e.target.files?.[0]; setCoverPreview(file ? URL.createObjectURL(file) : null) }} /></label>
      <label>Title<input name="title" required maxLength={90} placeholder="Track name" /></label>
      <div className="form-row">
        <label>Genre<select name="genre">{GENRES.map(g => <option key={g}>{g}</option>)}</select></label>
        <label>Release<select value={albumSel} onChange={e => setAlbumSel(e.target.value)}>
          <option value="">Single (no album)</option>
          {myAlbums.map(a => <option key={a.id} value={a.id}>{a.kind}: {a.title}</option>)}
          <option value="new">+ New album / EP…</option></select></label>
      </div>
      {albumSel === 'new' && <div className="form-row three">
        <label>Album title<input name="album_title" maxLength={90} placeholder="Album name" /></label>
        <label>Type<select name="album_kind"><option>Album</option><option>EP</option></select></label>
        <label>Year<input name="album_year" type="number" min={1900} max={2100} defaultValue={new Date().getFullYear()} /></label>
      </div>}
      {albumSel && <label>Track number <small>{albumSel === 'new' ? '(the cover art above becomes the album cover)' : `(next free: ${nextNo})`}</small>
        <input name="track_no" type="number" min={1} max={99} placeholder={String(nextNo ?? 1)} /></label>}
      <label>Caption<textarea name="caption" maxLength={350} rows={3} placeholder="Tell listeners about it" /></label>
      <label className="check vip-check"><input type="checkbox" checked={vip} onChange={e => setVip(e.target.checked)} />
        <span><b>★ VIP drop — subscribers only.</b> Only people subscribed to you can play it; everyone else sees the cover and a Subscribe button.</span></label>

      <div className="studio">
        <div className="row-between"><b>Visual Studio</b><span className="muted small-text">Shown on audio-only releases</span></div>
        <div className="studio-stage">
          {coverPreview && <img src={coverPreview} alt="" className="studio-cover" />}
          <Visualizer style={vStyle} color={vColor} playing className="studio-viz" />
        </div>
        <div className="form-row">
          <label>Style<select value={vStyle} onChange={e => setVStyle(e.target.value as 'bars' | 'wave' | 'ring')}>
            <option value="bars">Metro Bars</option><option value="wave">Frequency Wave</option><option value="ring">Halo Ring</option></select></label>
          <label>Color<input type="color" value={vColor} onChange={e => setVColor(e.target.value)} className="color-input" /></label>
        </div>
      </div>

      <label className="check"><input type="checkbox" required /> I own or have licensed all rights to this music and artwork. Stolen uploads are removed and accounts banned.</label>
      {phase === 'uploading' && <div className="bar"><i style={{ width: `${pct}%` }} /><span>{pct}%</span></div>}
      <button className="btn primary" disabled={phase === 'uploading'}>{phase === 'uploading' ? 'Uploading…' : `Publish to reels (+25 ${POINTS})`}</button>
      {err && <p className="error">{err}</p>}
    </form>
  )
}
