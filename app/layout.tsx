import type { Metadata, Viewport } from 'next'
import BottomNav from '@/components/BottomNav'
import { getSessionProfile } from '@/lib/supabase/server'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'Soundwave — discover what’s next', template: '%s · Soundwave' },
  description: 'Swipe new music, follow rising artists and vote the weekly charts.',
  appleWebApp: { capable: true, title: 'Soundwave', statusBarStyle: 'black-translucent' },
}
export const viewport: Viewport = { themeColor: '#0b0c16', viewportFit: 'cover', width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getSessionProfile()
  return (
    <html lang="en">
      <body>
        <main className="shell">{children}</main>
        <BottomNav handle={profile?.handle ?? null} isAdmin={!!profile?.is_admin} />
      </body>
    </html>
  )
}
