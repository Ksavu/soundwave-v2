import LoginForm from '@/components/LoginForm'
export const metadata = { title: 'Sign in' }
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string }> }) {
  const { next, error, mode } = await searchParams
  const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : '/'
  return (
    <div className="container narrow">
      <h1>{mode === 'signup' ? 'Join Votune' : 'Welcome back'}</h1>
      <p className="muted">Sign up as a listener or a creator — you’ll choose after creating your account.</p>
      <LoginForm next={safeNext} initialError={error ? 'Sign-in failed — please try again.' : undefined} startMode={mode === 'signup' ? 'signup' : 'signin'} />
    </div>
  )
}
