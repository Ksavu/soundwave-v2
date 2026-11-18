'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'

export default function FollowButton({ artistId, userId, initial }: { artistId: string; userId: string | null; initial: boolean }) {
  const [on, setOn] = useState(initial)
  const router = useRouter()
  async function click() {
    if (!userId) return router.push('/login?next=' + encodeURIComponent(location.pathname))
    setOn(!on)
    const sb = supabaseBrowser()
    const { error } = on
      ? await sb.from('follows').delete().eq('follower_id', userId).eq('artist_id', artistId)
      : await sb.from('follows').insert({ follower_id: userId, artist_id: artistId })
    if (error) setOn(on)
    else router.refresh()
  }
  return <button className={`btn ${on ? 'ghost' : 'primary'}`} onClick={click}>{on ? 'Subscribed ✓' : 'Subscribe'}</button>
}
