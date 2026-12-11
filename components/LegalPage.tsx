import Link from 'next/link'
import { LEGAL } from '@/lib/legal'

export default function LegalPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <div className="container narrow legal">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p className="muted small-text">Last updated: {LEGAL.updated}</p>
      <div className="legal-nav"><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/copyright">Copyright</Link><Link href="/safety">Trust &amp; Safety</Link></div>
      <article className="glass-card legal-body">{children}</article>
    </div>
  )
}
