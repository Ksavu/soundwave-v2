import { redirect } from 'next/navigation'
import ResetPasswordForm from '@/components/ResetPasswordForm'
import { getSessionProfile } from '@/lib/supabase/server'

export const metadata = { title: 'Set a new password' }
export default async function ResetPasswordPage() {
  const { user } = await getSessionProfile()
  if (!user) redirect('/login?error=reset')
  return (
    <div className="container narrow">
      <h1>Set a new password</h1>
      <ResetPasswordForm />
    </div>
  )
}
