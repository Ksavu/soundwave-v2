'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { GENRES } from '@/lib/types'
import GenrePicker from './GenrePicker'

export function GenresEditor({ userId, initial }: { userId: string; initial: string[] }) {
  const [g, setG] = useState(initial.length ? initial : [...GENRES]), [msg, setMsg] = useState('')
  const router = useRouter()
  async function save() {
    if (!g.length) return setMsg('Pick at least one')
    await supabaseBrowser().from('profiles').update({ genres: g }).eq('id', userId)
    setMsg('Saved — your feed now shows these genres'); router.refresh()
  }
  return <div className="form"><GenrePicker value={g} onChange={setG} /><button className="btn primary" onClick={save}>Save feed genres</button>{msg && <p className="muted small-text">{msg}</p>}</div>
}

export function HiddenList({ userId, items }: { userId: string; items: { artist_id: string; handle: string }[] }) {
  const [list, setList] = useState(items)
  async function unhide(id: string) {
    await supabaseBrowser().from('hidden_artists').delete().eq('user_id', userId).eq('artist_id', id)
    setList(l => l.filter(x => x.artist_id !== id))
  }
  if (!list.length) return <p className="muted">No hidden artists. Use the ⚑ button on any reel to hide or report.</p>
  return <div className="list">{list.map(x => (
    <div className="list-row row-between" key={x.artist_id}><span>@{x.handle}</span><button className="btn ghost sm" onClick={() => unhide(x.artist_id)}>Unhide</button></div>
  ))}</div>
}
