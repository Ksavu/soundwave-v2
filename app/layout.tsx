import type { Metadata, Viewport } from 'next'
import BottomNav from '@/components/BottomNav'
import { getSessionProfile } from '@/lib/supabase/server'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'Votune — swipe new music, vote the charts', template: '%s · Votune' },
  description: 'Swipe new music, follow rising artists and vote the weekly charts.',
  appleWebApp: { capable: true, title: 'Votune', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { themeColor: '#0b0c16', viewportFit: 'cover', width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { sb, profile } = await getSessionProfile()
  const { data: pts } = profile ? await sb.from('user_points').select('available').eq('user_id', profile.id).maybeSingle() : { data: null }
  return (
    <html lang="en">
      <body>
        <main className="shell">{children}</main>
        <BottomNav handle={profile?.handle ?? null} isAdmin={!!profile?.is_admin} points={profile ? pts?.available ?? 0 : null} />
      </body>
    </html>
  )
}
