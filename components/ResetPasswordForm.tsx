'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'

export default function ResetPasswordForm() {
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const router = useRouter()
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pw.length < 8) return setMsg('At least 8 characters')
    if (pw !== pw2) return setMsg('Passwords don’t match')
    setBusy(true)
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setMsg(error.message)
    router.push('/'); router.refresh()
  }
  return (
    <form className="form" onSubmit={submit}>
      <label>New password<input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} required /></label>
      <label>Repeat password<input type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} required /></label>
      <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      {msg && <p className="error">{msg}</p>}
    </form>
  )
}
