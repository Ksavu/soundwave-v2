'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'

export default function LiveRequestButton({ disabled }: { disabled: boolean }) {
  const [msg, setMsg] = useState('')
  const router = useRouter()
  async function go() {
    const { data } = await supabaseBrowser().rpc('request_live')
    setMsg(data === 'ok' ? 'Request sent — we’ll review it.' : String(data)); router.refresh()
  }
  return <>
    <button className="btn primary" disabled={disabled} onClick={go}>Request Live verification</button>
    {msg && <p className="muted small-text">{msg}</p>}
  </>
}
