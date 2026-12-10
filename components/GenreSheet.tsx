'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import GenrePicker from './GenrePicker'

/** "Choose genres to listen" — saved to the profile when signed in, and to a cookie for everyone. */
export default function GenreSheet({ initial, userId, onClose }: { initial: string[]; userId: string | null; onClose: () => void }) {
  const [g, setG] = useState(initial)
  const [err, setErr] = useState('')
  const router = useRouter()
  async function save() {
    if (!g.length) return setErr('Pick at least one genre')
    document.cookie = `vt_genres=${encodeURIComponent(g.join(','))}; path=/; max-age=31536000; samesite=lax`
    if (userId) await supabaseBrowser().from('profiles').update({ genres: g }).eq('id', userId)
    onClose()
    const u = new URL(location.href); u.searchParams.delete('g')
    router.replace(u.pathname + u.search, { scroll: false }); router.refresh()
  }
  return (
    <div className="sheet-layer" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Choose genres">
        <div className="sheet-head"><div><p className="eyebrow">Reels algorithm</p><b>Choose genres to listen</b></div><button onClick={onClose} aria-label="Close">✕</button></div>
        <div className="sheet-body"><p className="muted small-text">Only your selected genres appear in Discover &amp; Reels.</p><GenrePicker value={g} onChange={setG} />{err && <p className="error">{err}</p>}</div>
        <div className="sheet-foot"><button className="btn primary" onClick={save}>Save reels genres</button></div>
      </div>
    </div>
  )
}
