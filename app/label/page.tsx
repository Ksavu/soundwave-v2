import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { MAX_LABEL_ARTISTS, roster } from '@/lib/label'
import LabelStudio from '@/components/LabelStudio'
import { requestLabel } from './actions'

export const metadata = { title: 'Label studio' }
export const dynamic = 'force-dynamic'

export default async function LabelPage() {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile) redirect('/login?next=/label')

  if (!profile.is_label) return (
    <div className="container narrow">
      <p className="eyebrow">For labels &amp; production houses</p>
      <h1>Label studio</h1>
      <p className="muted">Run several artists from one login. Each artist gets their own page, subscribers, VIP drops and chart spot —
        you upload and manage everything for them.</p>
      <ul className="label-perks">
        <li>Up to {MAX_LABEL_ARTISTS} artist profiles, each with its own @handle</li>
        <li>“Upload as” any of your artists</li>
        <li>A “Label” badge on every artist page and a roster on yours</li>
        <li>Hand an artist their own login later — they keep their subscribers</li>
      </ul>
      <p className="muted small-text">To keep the charts fair, a label can’t vote for or rate its own artists. Label accounts are approved by the Votune team.</p>
      {profile.label_requested
        ? <div className="notice"><b>Request sent.</b> We’ll review it soon — this page unlocks once approved.</div>
        : <form action={requestLabel}><button className="btn primary">Request a label account</button></form>}
    </div>
  )

  const admin = supabaseAdmin()
  const artists = await roster(admin, user.id)
  const ids = artists.map(a => a.id)
  const { data: tr } = ids.length ? await admin.from('tracks').select('artist_id').in('artist_id', ids).eq('status', 'live') : { data: [] }
  const counts: Record<string, number> = {}
  for (const t of tr ?? []) counts[t.artist_id] = (counts[t.artist_id] ?? 0) + 1

  return (
    <div className="container narrow">
      <p className="eyebrow">Label studio</p>
      <h1>{profile.name}</h1>
      <p className="muted">{artists.length} / {MAX_LABEL_ARTISTS} artists · <Link href={`/a/${profile.handle}`}>View label page</Link> · <Link href="/upload">Upload</Link></p>
      <LabelStudio userId={user.id} max={MAX_LABEL_ARTISTS} artists={artists.map(a => ({ ...a, releases: counts[a.id] ?? 0 }))} />
    </div>
  )
}
