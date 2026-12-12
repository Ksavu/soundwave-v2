'use client'
import { useState } from 'react'
export default function ShareButton({ title, className = 'btn ghost' }: { title: string; className?: string }) {
  const [done, setDone] = useState(false)
  async function share() {
    const url = location.href.split('?')[0]
    try { if (navigator.share) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1800) } } catch {}
  }
  return <button className={className} onClick={share}>{done ? '✓ Copied' : '↗ Share'}</button>
}
