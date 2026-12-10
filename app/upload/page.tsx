import { redirect } from 'next/navigation'
import UploadForm from '@/components/UploadForm'
import { getSessionProfile } from '@/lib/supabase/server'

export const metadata = { title: 'Upload' }
export default async function UploadPage() {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?mode=signup&next=/upload')
  if (!profile.onboarded) redirect('/welcome?role=creator&next=/upload')
  return (
    <div className="container narrow">
      <p className="eyebrow">Creator studio</p>
      <h1>Upload &amp; Visual Studio</h1>
      <p className="muted">Music video, visualizer, or audio + cover art. Vertical 9:16 video looks best in the feed.</p>
      <UploadForm userId={user.id} handle={profile.handle} />
    </div>
  )
}
