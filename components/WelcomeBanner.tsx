'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'

const KEY = 'votune-welcome-dismissed'

/** First-visit hint for signed-out visitors. Never blocks browsing; closes for good once dismissed. */
export default function WelcomeBanner() {
  const [show, setShow] = useState(false)
  useEffect(() => { try { setShow(!localStorage.getItem(KEY)) } catch { setShow(true) } }, [])
  if (!show) return null
  const close = () => { setShow(false); try { localStorage.setItem(KEY, '1') } catch {} }
  return (
    <div className="welcome-banner" role="status">
      <img src="/icon.svg" alt="" width={34} height={34} />
      <div><b>Swipe new music. Vote the charts.</b><span>Browse freely — join to vote, subscribe and upload.</span></div>
      <Link href="/login?mode=signup" className="btn primary sm" onClick={close}>Join free</Link>
      <button onClick={close} aria-label="Close">✕</button>
    </div>
  )
}
