import type { Metadata, Viewport } from 'next'
import AppShell from '@/components/AppShell'
import { getSessionProfile } from '@/lib/supabase/server'
import { selectedGenres } from '@/lib/prefs'
import { GENRES } from '@/lib/types'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://votune.space'),
  title: { default: 'Votune — swipe new music, vote the charts', template: '%s · Votune' },
  description: 'Swipe new music, subscribe to rising artists and vote the weekly charts.',
  appleWebApp: { capable: true, title: 'Votune', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { themeColor: '#050608', viewportFit: 'cover', width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { sb, profile } = await getSessionProfile()
  const { data: pts } = profile ? await sb.from('user_points').select('available').eq('user_id', profile.id).maybeSingle() : { data: null }
  const genres = await selectedGenres(profile)
  return (
    <html lang="en">
      <body>
        <AppShell
          user={profile ? { id: profile.id, handle: profile.handle, name: profile.name, avatar: profile.avatar_url, isAdmin: profile.is_admin, isLabel: !!profile.is_label, role: profile.role } : null}
          points={profile ? pts?.available ?? 0 : null} genres={genres} totalGenres={GENRES.length}>
          {children}
        </AppShell>
      </body>
    </html>
  )
}
