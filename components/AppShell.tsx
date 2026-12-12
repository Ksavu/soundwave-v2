'use client'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import GenreSheet from './GenreSheet'
import InstallApp from './InstallApp'

type Props = {
  children: React.ReactNode
  user: { id: string; handle: string; name: string; avatar: string | null; isAdmin: boolean; isLabel?: boolean; role: string } | null
  points: number | null
  genres: string[]
  totalGenres: number
}

const NAV = [
  { href: '/', ico: '⌂', label: 'Discover' },
  { href: '/reels', ico: '▷', label: 'Reels' },
  { href: '/charts', ico: '♨', label: 'Top Charts' },
  { href: '/library', ico: '♡', label: 'My Music' },
  { href: '/rewards', ico: '★', label: 'Rewards' },
  { href: '/live', ico: '◉', label: 'LIVE' },
  { href: '/upload', ico: '＋', label: 'Upload & Studio' },
  { href: '/safety', ico: '♢', label: 'Trust & Safety' },
]
const MOBILE = [
  { href: '/', ico: '⌂', label: 'Discover' },
  { href: '/reels', ico: '▷', label: 'Reels' },
  { href: '/charts', ico: '♨', label: 'Top' },
  { href: '/library', ico: '♡', label: 'My' },
  { href: '/rewards', ico: '★', label: 'Rewards' },
]

export default function AppShell({ children, user, points, genres, totalGenres }: Props) {
  const path = usePathname()
  const router = useRouter()
  const [genreOpen, setGenreOpen] = useState(false)
  const [q, setQ] = useState('')
  const active = (h: string) => h === '/' ? path === '/' : path.startsWith(h)
  const isReels = path.startsWith('/reels') || path.startsWith('/t/')

  return (
    <div className={`shell ${isReels ? 'reels-route' : ''}`}>
      <aside className="sidebar">
        <Link href="/" className="brand"><img src="/icon.svg" alt="" className="brand-icon" /><span className="brand-name">votune<span>.</span></span></Link>
        <nav className="nav">
          {NAV.map(n => <Link key={n.href} href={n.href} className={active(n.href) ? 'active' : ''}><span className="ico">{n.ico}</span>{n.label}</Link>)}
          {user?.isLabel && <Link href="/label" className={active('/label') ? 'active' : ''}><span className="ico">◎</span>Label studio</Link>}
          {user?.isAdmin && <Link href="/admin" className={active('/admin') ? 'active' : ''}><span className="ico">⚑</span>Admin</Link>}
        </nav>
        {user ? (
          <Link href="/me" className="sidebar-card me-card">
            {user.avatar ? <img src={user.avatar} alt="" className="av" /> : <span className="av">{user.name.slice(0, 1).toUpperCase()}</span>}
            <div><b>{user.name}</b><span>@{user.handle} · {user.role === 'artist' ? 'Creator' : 'Listener'}</span></div>
          </Link>
        ) : (
          <div className="sidebar-card">
            <b>Join Votune</b>
            <p>Sign up as a Listener to pick your Reels genres, or as a Creator to upload releases.</p>
            <Link href="/login?mode=signup" className="btn primary full">Sign Up / Log In ↗</Link>
          </div>
        )}
      </aside>

      <div className="main">
        <header className="topbar">
          <Link href="/" className="mobile-brand"><img src="/icon.svg" alt="Votune" width={30} height={30} /><b className="hide-xs">vt<span>.</span></b></Link>
          <form className="search-wrap" onSubmit={e => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`) }}>
            <span className="search-ico">⌕</span>
            <input className="search-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Search songs, artists, genres…" aria-label="Search" />
          </form>
          <div className="top-actions">
            <Link href="/search" className="btn tiny show-sm" aria-label="Search">⌕</Link>
            <InstallApp />
            <button className="btn tiny" onClick={() => setGenreOpen(true)} aria-label="Genres">☷<span className="hide-sm"> Genres ({genres.length === totalGenres ? 'All' : genres.length})</span></button>
            {user ? <>
              <Link href="/rewards" className="wp-pill hide-sm">★ {(points ?? 0).toLocaleString()} TP</Link>
              <Link href="/upload" className="btn tiny primary" aria-label="Upload">＋<span className="hide-sm"> Upload</span></Link>
              <Link href="/me" className="top-av" aria-label="My account">{user.avatar ? <img src={user.avatar} alt="" /> : user.name.slice(0, 1).toUpperCase()}</Link>
            </> : <>
              <Link href="/login" className="btn tiny">Log In</Link>
              <Link href="/login?mode=signup" className="btn tiny primary">Sign Up</Link>
            </>}
          </div>
        </header>
        <div className="content">{children}</div>
        <footer className="site-footer">
          <span>© {new Date().getFullYear()} Votune</span>
          <Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/copyright">Copyright</Link><Link href="/safety">Trust &amp; Safety</Link>
        </footer>
      </div>

      <nav className="mobile-nav">
        {MOBILE.map(n => <Link key={n.href} href={n.href} className={active(n.href) ? 'active' : ''}><b>{n.ico}</b>{n.label}</Link>)}
      </nav>
      {genreOpen && <GenreSheet initial={genres} userId={user?.id ?? null} onClose={() => setGenreOpen(false)} />}
    </div>
  )
}
