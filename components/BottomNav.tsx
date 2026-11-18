'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function BottomNav({ handle, isAdmin }: { handle: string | null; isAdmin: boolean }) {
  const path = usePathname()
  const items = [
    { href: '/', icon: '⌂', label: 'Feed' },
    { href: '/charts', icon: '▲', label: 'Charts' },
    { href: '/upload', icon: '＋', label: 'Upload', cta: true },
    { href: '/me', icon: '♪', label: 'Me' },
    ...(isAdmin ? [{ href: '/admin', icon: '⚑', label: 'Admin' }] : []),
  ]
  const isActive = (h: string) => h === '/' ? path === '/' || path.startsWith('/t/') : path.startsWith(h) || (h === '/me' && !!handle && path === `/a/${handle}`)
  return (
    <nav className="bottom-nav">
      <Link href="/" className="nav-brand">∿ soundwave<span>.</span></Link>
      {items.map(i => (
        <Link key={i.href} href={i.href} className={`${isActive(i.href) ? 'active' : ''} ${i.cta ? 'cta' : ''}`}>
          <span>{i.icon}</span>{i.label}
        </Link>
      ))}
    </nav>
  )
}
