'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES, POINTS, type Profile } from '@/lib/types'
import GenrePicker from './GenrePicker'

export default function WelcomeForm({ profile, next, initialRole }: { profile: Profile; next: string; initialRole: 'listener' | 'creator' }) {
  const [role, setRole] = useState(initialRole)
  const [genres, setGenres] = useState<string[]>(profile.genres?.length ? profile.genres : [...GENRES])
  const [name, setName] = useState(profile.name)
  const [handle, setHandle] = useState(profile.handle)
  const [primary, setPrimary] = useState(profile.primary_genre ?? 'Hip-Hop')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const router = useRouter()

  async function save() {
    setErr('')
    if (!genres.length) return setErr('Pick at least one genre for your feed')
    const h = handle.toLowerCase().trim()
    if (role === 'creator' && !/^[a-z0-9_]{3,24}$/.test(h)) return setErr('Handle: 3–24 letters, numbers or _')
    setBusy(true)
    const patch = role === 'creator'
      ? { onboarded: true, role: 'artist', genres: genres.includes(primary) ? genres : [...genres, primary], primary_genre: primary, name: name.trim() || h, handle: h }
      : { onboarded: true, role: profile.role === 'artist' ? 'artist' : 'listener', genres, name: name.trim() || profile.name }
    const { error } = await supabaseBrowser().from('profiles').update(patch).eq('id', profile.id)
    setBusy(false)
    if (error) return setErr(error.code === '23505' ? 'That handle is taken' : error.message)
    router.push(role === 'creator' && next === '/' ? '/upload' : next); router.refresh()
  }

  return (
    <div className="form">
      <div className="role-cards">
        <button type="button" className={`role-card ${role === 'listener' ? 'on' : ''}`} onClick={() => setRole('listener')}>
          <span>🎧</span><b>Listener</b><small>Swipe new music, subscribe to artists, vote the charts.</small>
        </button>
        <button type="button" className={`role-card ${role === 'creator' ? 'on' : ''}`} onClick={() => setRole('creator')}>
          <span>🎙️</span><b>Creator</b><small>Claim your @handle, upload releases, grow subscribers.</small>
        </button>
      </div>

      <label>{role === 'creator' ? 'Artist / creator name' : 'Your name'}<input value={name} onChange={e => setName(e.target.value)} maxLength={60} /></label>
      {role === 'creator' && <>
        <label>Creator handle (@)<input value={handle} onChange={e => setHandle(e.target.value)} maxLength={24} placeholder="yourname" /></label>
        <label>Primary genre<select value={primary} onChange={e => setPrimary(e.target.value)}>{GENRES.map(g => <option key={g}>{g}</option>)}</select></label>
      </>}

      <div className="field-block">
        <b>Genres for your feed</b>
        <p className="muted small-text">Only these genres appear in your reels. Change them any time.</p>
        <GenrePicker value={genres} onChange={setGenres} />
      </div>

      <button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : `Start listening (+50 ${POINTS})`}</button>
      {err && <p className="error">{err}</p>}
    </div>
  )
}
