'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'

type Mode = 'signin' | 'signup' | 'forgot' | 'magic'

export default function LoginForm({ next, initialError, startMode = 'signin' }: { next: string; initialError?: string; startMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(startMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError ?? '')
  const [notice, setNotice] = useState('')
  const router = useRouter()
  const sb = supabaseBrowser()
  const callback = (to: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(to)}`

  async function google() {
    setBusy(true); setError('')
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback(next) } })
    if (error) { setError(error.message); setBusy(false) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signin') {
        const { data, error } = await sb.auth.signInWithPassword({ email, password })
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password' : error.message)
        const { data: p } = await sb.from('profiles').select('onboarded').eq('id', data.user.id).single()
        router.push(p && !p.onboarded ? `/welcome?next=${encodeURIComponent(next)}` : next); router.refresh()
        return
      }
      if (mode === 'signup') {
        if (password.length < 8) throw new Error('Password must be at least 8 characters')
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: callback(next) } })
        if (error) throw error
        if (data.session) { router.push(`/welcome?next=${encodeURIComponent(next)}`); router.refresh(); return }
        setNotice(`Almost done — confirm your account from the email we sent to ${email}.`)
      }
      if (mode === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: callback('/reset-password') })
        if (error) throw error
        setNotice(`If ${email} has an account, a reset link is on its way.`)
      }
      if (mode === 'magic') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: callback(next) } })
        if (error) throw error
        setNotice(`Check ${email} for your sign-in link.`)
      }
    } catch (err) {
      setError((err as Error).message || 'Something went wrong')
    }
    setBusy(false)
  }

  const go = (m: Mode) => { setMode(m); setError(''); setNotice('') }

  return (
    <div className="auth">
      {(mode === 'signin' || mode === 'signup') && (
        <>
          <div className="tabs">
            <button className={mode === 'signup' ? 'on' : ''} onClick={() => go('signup')}>🎧 / 🎙️ Sign up</button>
            <button className={mode === 'signin' ? 'on' : ''} onClick={() => go('signin')}>Log in</button>
          </div>
          <button className="btn google" onClick={google} disabled={busy}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
            Continue with Google
          </button>
          {mode === 'signup' && <p className="fine" style={{ margin: '8px 0 0' }}>By continuing you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>}
          <div className="or"><span>or with email</span></div>
        </>
      )}
      {mode === 'forgot' && <p className="muted">Enter your email and we’ll send a link to set a new password.</p>}
      {mode === 'magic' && <p className="muted">We’ll email you a one-time sign-in link — no password needed.</p>}

      {notice ? <p className="notice">{notice}</p> : (
        <form onSubmit={submit} className="form" style={{ marginTop: 8 }}>
          <label>Email<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          {(mode === 'signin' || mode === 'signup') && (
            <label>Password
              <input type="password" required minLength={mode === 'signup' ? 8 : undefined}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'signup' ? 'At least 8 characters' : ''} />
            </label>
          )}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Email me a link'}
          </button>
        </form>
      )}
      {error && <p className="error">{error}</p>}

      <div className="auth-links">
        {mode === 'signin' && <><button onClick={() => go('forgot')}>Forgot password?</button><button onClick={() => go('magic')}>Email me a sign-in link</button></>}
        {(mode === 'forgot' || mode === 'magic') && <button onClick={() => go('signin')}>← Back to sign in</button>}
      </div>
      {mode === 'signup' && <p className="fine">By signing up (including with Google) you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>, and to only upload music you own or have rights to.</p>}
    </div>
  )
}
