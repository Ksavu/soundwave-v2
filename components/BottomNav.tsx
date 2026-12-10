'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function BottomNav({ handle, isAdmin, points }: { handle: string | null; isAdmin: boolean; points: number | null }) {
  const path = usePathname()
  const items = [
    { href: '/', icon: '⌂', label: 'Feed' },
    { href: '/discover', icon: '◎', label: 'Discover' },
    { href: '/charts', icon: '▲', label: 'Charts', desktop: true },
    { href: '/upload', icon: '＋', label: 'Upload', cta: true },
    { href: '/rewards', icon: '★', label: 'Rewards' },
    { href: '/live', icon: '◉', label: 'Live', desktop: true },
    { href: '/me', icon: '♪', label: 'Me' },
    ...(isAdmin ? [{ href: '/admin', icon: '⚑', label: 'Admin', desktop: true }] : []),
  ]
  const isActive = (h: string) => h === '/' ? path === '/' || path.startsWith('/t/') : path.startsWith(h) || (h === '/me' && !!handle && (path === `/a/${handle}` || path === `/@${handle}`))
  return (
    <nav className="bottom-nav">
      <Link href="/" className="nav-brand"><img src="/icon.svg" alt="" width={30} height={30} /><b>votune<span>.</span></b></Link>
      {items.map(i => (
        <Link key={i.href} href={i.href} className={`${isActive(i.href) ? 'active' : ''} ${i.cta ? 'cta' : ''} ${i.desktop ? 'desk' : ''}`}>
          <span>{i.icon}</span>{i.label}
        </Link>
      ))}
      {points != null && <Link href="/rewards" className="nav-points">★ {points.toLocaleString()} TP</Link>}
      {!handle && <Link href="/login?mode=signup" className="nav-join">Join free</Link>}
    </nav>
  )
}
