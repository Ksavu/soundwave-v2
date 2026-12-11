import { redirect } from 'next/navigation'
import UploadForm from '@/components/UploadForm'
import MyUploads from '@/components/MyUploads'
import { getSessionProfile } from '@/lib/supabase/server'

export const metadata = { title: 'Upload' }
export const dynamic = 'force-dynamic'
export default async function UploadPage() {
  const { sb, user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?mode=signup&next=/upload')
  if (!profile.onboarded) redirect('/welcome?role=creator&next=/upload')
  const { data: mine } = await sb.from('tracks')
    .select('id,title,genre,caption,cover_url,format,vip,status,is_audio,visual_style,visual_color,created_at')
    .eq('artist_id', user.id).neq('status', 'removed').order('created_at', { ascending: false }).limit(100)
  return (
    <div className="container narrow">
      <p className="eyebrow">Creator studio</p>
      <h1>Upload &amp; Visual Studio</h1>
      <p className="muted">Music video, visualizer, or audio + cover art. Vertical 9:16 video looks best in the feed.</p>
      <UploadForm userId={user.id} handle={profile.handle} />
      <MyUploads tracks={mine ?? []} userId={user.id} />
    </div>
  )
}
