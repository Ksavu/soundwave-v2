import { redirect } from 'next/navigation'
import Link from 'next/link'
import UploadForm from '@/components/UploadForm'
import MyUploads from '@/components/MyUploads'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { roster } from '@/lib/label'

export const metadata = { title: 'Upload' }
export const dynamic = 'force-dynamic'
export default async function UploadPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?mode=signup&next=/upload')
  if (!profile.onboarded) redirect('/welcome?role=creator&next=/upload')
  const { as } = await searchParams
  const admin = supabaseAdmin()
  const artists = profile.is_label ? await roster(admin, user.id) : []
  const names = new Map([[user.id, profile.name], ...artists.map(a => [a.id, a.name] as [string, string])])
  const { data: mine } = await admin.from('tracks')
    .select('id,artist_id,title,genre,caption,cover_url,format,vip,status,is_audio,visual_style,visual_color,created_at')
    .in('artist_id', [...names.keys()]).neq('status', 'removed').order('created_at', { ascending: false }).limit(200)
  return (
    <div className="container narrow">
      <p className="eyebrow">Creator studio</p>
      <h1>Upload &amp; Visual Studio</h1>
      <p className="muted">Music video, visualizer, or audio + cover art. Vertical 9:16 video looks best in the feed.
        {' '}{profile.is_label ? <Link href="/label">Manage your label’s artists →</Link> : <Link href="/label">Run a label or production house? →</Link>}</p>
      <UploadForm userId={user.id} handle={profile.handle}
        artists={artists.length ? [{ id: user.id, name: `${profile.name} (label)`, handle: profile.handle }, ...artists.map(a => ({ id: a.id, name: a.name, handle: a.handle }))] : []}
        defaultAs={artists.some(a => a.id === as) ? as : undefined} />
      <MyUploads tracks={(mine ?? []).map(t => ({ ...t, artist_name: artists.length ? names.get(t.artist_id) : undefined }))} userId={user.id} />
    </div>
  )
}
