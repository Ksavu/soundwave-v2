'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabaseBrowser } from '@/lib/supabase/client'
import { POINTS } from '@/lib/types'

type Challenge = { id: string; title: string; points: number; done: boolean; claimed: boolean }
type Item = { id: string; title: string; tag: string; description: string; cost: number; kind: string }

export default function RewardsClient({ challenges, items, available, owned }: { challenges: Challenge[]; items: Item[]; available: number; owned: string[] }) {
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState('')
  const router = useRouter()
  const sb = supabaseBrowser()

  async function claim(id: string) {
    setBusy(id)
    const { data } = await sb.rpc('claim_challenge', { p_id: id })
    setBusy(''); setMsg(data ? `+${data} ${POINTS} claimed` : 'Not completed yet'); router.refresh()
  }
  async function redeem(it: Item) {
    if (!confirmRedeem(it)) return
    setBusy(it.id)
    const { data, error } = await sb.rpc('redeem_reward', { p_item: it.id })
    setBusy('')
    setMsg(error ? error.message : data === 'ok' ? (it.kind === 'fulfil' ? `Redeemed! We’ll contact you to deliver “${it.title}”.` : `Unlocked: ${it.title}`) : String(data))
    router.refresh()
  }
  const confirmRedeem = (it: Item) => window.confirm(`Spend ${it.cost} ${POINTS} on “${it.title}”?`)

  return (
    <>
      {msg && <p className="notice">{msg}</p>}
      <section className="glass-card" style={{ marginTop: 18 }}>
        <h3 style={{ marginBottom: 6 }}>Daily Discovery Challenges</h3>
        {challenges.map(c => (
          <div className="track-row" key={c.id}>
            <div className="track-meta"><b>{c.title}</b><span>+{c.points} {POINTS}{!c.done && !c.claimed ? ' · not done yet today' : ''}</span></div>
            <button className={`btn tiny ${c.claimed ? 'selected' : 'primary'}`} disabled={c.claimed || !c.done || busy === c.id} onClick={() => claim(c.id)}>
              {c.claimed ? '✓ Claimed' : `Claim +${c.points}`}
            </button>
          </div>
        ))}
      </section>
      <h2>Rewards Store</h2>
      <div className="grid three" style={{ marginTop: 12 }}>
        {items.map(it => {
          const have = owned.includes(it.id) && it.kind !== 'fulfil'
          return (
            <div className="glass-card reward" key={it.id}>
              <div className="eyebrow">{it.tag}</div><h3>{it.title}</h3><p className="muted small-text">{it.description}</p>
              <div className="row-between"><b>{it.cost} {POINTS}</b>
                <button className={`btn tiny ${available >= it.cost && !have ? 'primary' : ''}`} disabled={have || available < it.cost || busy === it.id} onClick={() => redeem(it)}>
                  {have ? '✓ Owned' : 'Redeem'}
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
