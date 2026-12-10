import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase/server'

// Handles: Google OAuth return, email confirmation, magic links, password-reset links
export async function GET(req: Request) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const next = url.searchParams.get('next') ?? '/'
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/'
  if (url.searchParams.get('error') || !code)
    return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(safeNext)}`, url.origin))
  const sb = await supabaseServer()
  const { error } = await sb.auth.exchangeCodeForSession(code)
  if (error) return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(safeNext)}`, url.origin))
  // first sign-in → choose Listener / Creator and genres
  const { data: { user } } = await sb.auth.getUser()
  if (user && safeNext !== '/reset-password') {
    const { data: p } = await sb.from('profiles').select('onboarded').eq('id', user.id).single()
    if (p && !p.onboarded) return NextResponse.redirect(new URL(`/welcome?next=${encodeURIComponent(safeNext)}`, url.origin))
  }
  return NextResponse.redirect(new URL(safeNext, url.origin))
}
