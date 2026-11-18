'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import type { Profile } from '@/lib/types'

export default function ProfileEditor({ profile }: { profile: Profile }) {
  const [msg, setMsg] = useState('')
  const router = useRouter()
  const sb = supabaseBrowser()

  async function upload(file: File, kind: 'avatar' | 'banner') {
    const path = `${profile.id}/${kind}-${Date.now()}.${file.name.split('.').pop()?.toLowerCase() || 'jpg'}`
    const { error } = await sb.storage.from('images').upload(path, file, { contentType: file.type })
    if (error) throw error
    return sb.storage.from('images').getPublicUrl(path).data.publicUrl
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const handle = String(f.get('handle')).toLowerCase().trim()
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) return setMsg('Handle: 3–24 letters, numbers or _')
    setMsg('Saving…')
    try {
      const patch: Partial<Profile> = { handle, name: String(f.get('name')).trim().slice(0, 60), bio: String(f.get('bio')).slice(0, 300) }
      const av = f.get('avatar') as File, bn = f.get('banner') as File
      if (av?.size) patch.avatar_url = await upload(av, 'avatar')
      if (bn?.size) patch.banner_url = await upload(bn, 'banner')
      const { error } = await sb.from('profiles').update(patch).eq('id', profile.id)
      if (error) throw new Error(error.code === '23505' ? 'That handle is taken' : error.message)
      setMsg('Saved'); router.refresh()
    } catch (e) { setMsg((e as Error).message) }
  }

  return (
    <form className="form" onSubmit={save}>
      <label>Display name<input name="name" defaultValue={profile.name} maxLength={60} /></label>
      <label>Handle<input name="handle" defaultValue={profile.handle} maxLength={24} /></label>
      <label>Bio<textarea name="bio" defaultValue={profile.bio ?? ''} maxLength={300} rows={3} /></label>
      <label>Avatar<input type="file" name="avatar" accept="image/*" /></label>
      <label>Banner<input type="file" name="banner" accept="image/*" /></label>
      <button className="btn primary">Save profile</button>
      <button type="button" className="btn ghost" onClick={async () => { await sb.auth.signOut(); router.push('/'); router.refresh() }}>Sign out</button>
      {msg && <p className="muted">{msg}</p>}
    </form>
  )
}
