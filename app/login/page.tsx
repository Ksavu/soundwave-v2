import LoginForm from '@/components/LoginForm'
export const metadata = { title: 'Sign in' }
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return (
    <div className="page narrow">
      <h1>Join Soundwave</h1>
      <p className="muted">Sign in with your email — no password needed.</p>
      <LoginForm next={next ?? '/'} />
    </div>
  )
}
