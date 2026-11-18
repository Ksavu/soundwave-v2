'use client'
import { useState } from 'react'
import Link from 'next/link'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES } from '@/lib/types'

const MAX_VIDEO = 500 * 1024 * 1024, MAX_AUDIO = 60 * 1024 * 1024, MAX_IMG = 8 * 1024 * 1024

export default function UploadForm({ userId, handle }: { userId: string; handle: string }) {
  const [pct, setPct] = useState(0)
  const [phase, setPhase] = useState<'form' | 'uploading' | 'done' | 'error'>('form')
  const [err, setErr] = useState('')

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const media = f.get('media') as File
    const cover = f.get('cover') as File
    const isAudio = media?.type.startsWith('audio/')
    if (!media?.size) return setErr('Choose a video or audio file')
    if (media.size > (isAudio ? MAX_AUDIO : MAX_VIDEO)) return setErr(isAudio ? 'Audio max 60 MB' : 'Video max 500 MB')
    if (isAudio && !cover?.size) return setErr('Audio uploads need cover art — it’s what people see in the feed')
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
      const res = await fetch('/api/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: f.get('title'), genre: f.get('genre'), caption: f.get('caption'), cover_url }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)

      // PUT the file straight to Mux, with progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', json.uploadUrl)
        xhr.upload.onprogress = ev => ev.lengthComputable && setPct(Math.round(ev.loaded / ev.total * 100))
        xhr.onload = () => xhr.status < 300 ? resolve() : reject(new Error('Upload failed'))
        xhr.onerror = () => reject(new Error('Network error during upload'))
        xhr.send(media)
      })
      setPhase('done')
    } catch (e) {
      setErr((e as Error).message || 'Upload failed'); setPhase('error')
    }
  }

  if (phase === 'done') return (
    <div className="notice">
      <b>Uploaded!</b> Your track is processing and goes live in the feed in a minute or two.
      <div style={{ marginTop: 12 }}><Link className="btn primary" href={`/a/${handle}`}>View my profile</Link></div>
    </div>
  )

  return (
    <form onSubmit={submit} className="form">
      <label>Video or audio file<input type="file" name="media" accept="video/*,audio/*" required /></label>
      <label>Cover art <small>(required for audio)</small><input type="file" name="cover" accept="image/*" /></label>
      <label>Title<input name="title" required maxLength={90} placeholder="Track name" /></label>
      <label>Genre<select name="genre">{GENRES.map(g => <option key={g}>{g}</option>)}</select></label>
      <label>Caption<textarea name="caption" maxLength={350} rows={3} placeholder="Tell listeners about it" /></label>
      <label className="check"><input type="checkbox" required /> I own or have licensed all rights to this music and artwork. Stolen uploads are removed and accounts banned.</label>
      {phase === 'uploading' && <div className="bar"><i style={{ width: `${pct}%` }} /><span>{pct}%</span></div>}
      <button className="btn primary" disabled={phase === 'uploading'}>{phase === 'uploading' ? 'Uploading…' : 'Publish'}</button>
      {err && <p className="error">{err}</p>}
    </form>
  )
}
