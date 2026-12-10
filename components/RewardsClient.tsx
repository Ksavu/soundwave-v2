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
      <section className="card" style={{ marginTop: 18 }}>
        <h3>Daily discovery challenges</h3>
        {challenges.map(c => (
          <div className="list-row row-between" key={c.id}>
            <div><b>{c.title}</b><div className="muted small-text">+{c.points} {POINTS}{!c.done && !c.claimed ? ' · not done yet today' : ''}</div></div>
            <button className={`btn ${c.claimed ? 'ghost' : 'primary'} sm`} disabled={c.claimed || !c.done || busy === c.id} onClick={() => claim(c.id)}>
              {c.claimed ? '✓ Claimed' : `Claim +${c.points}`}
            </button>
          </div>
        ))}
      </section>
      <h2>Rewards store</h2>
      <div className="grid three">
        {items.map(it => {
          const have = owned.includes(it.id) && it.kind !== 'fulfil'
          return (
            <div className="card reward" key={it.id}>
              <p className="eyebrow">{it.tag}</p><h3>{it.title}</h3><p className="muted small-text">{it.description}</p>
              <div className="row-between"><b>{it.cost} {POINTS}</b>
                <button className={`btn sm ${available >= it.cost && !have ? 'primary' : 'ghost'}`} disabled={have || available < it.cost || busy === it.id} onClick={() => redeem(it)}>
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
