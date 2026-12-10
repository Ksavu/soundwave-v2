import { redirect } from 'next/navigation'
import WelcomeForm from '@/components/WelcomeForm'
import { getSessionProfile } from '@/lib/supabase/server'

export const metadata = { title: 'Welcome' }
export const dynamic = 'force-dynamic'

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string; role?: string }> }) {
  const { next, role } = await searchParams
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?next=/welcome')
  const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : '/'
  return (
    <div className="container narrow">
      <p className="eyebrow">Welcome to Votune</p>
      <h1>How will you use Votune?</h1>
      <p className="muted">You can switch to a creator profile any time.</p>
      <WelcomeForm profile={profile} next={safeNext} initialRole={role === 'creator' ? 'creator' : profile.role === 'artist' ? 'creator' : 'listener'} />
    </div>
  )
}
