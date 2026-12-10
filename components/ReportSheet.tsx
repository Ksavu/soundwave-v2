'use client'
import { useState } from 'react'
import { supabaseBrowser } from '@/lib/supabase/client'

const REASONS = ['Stolen / copyrighted music', 'Spam or fake engagement', 'Hate or harassment', 'Sexual or violent content', 'Something else']
type Props = {
  targetType: 'track' | 'comment' | 'profile'; targetId: string; userId: string
  onClose: () => void; onDone: () => void; onHide?: () => void; hideLabel?: string
}

export default function ReportSheet({ targetType, targetId, userId, onClose, onDone, onHide, hideLabel }: Props) {
  const [sent, setSent] = useState(false)
  async function send(reason: string) {
    await supabaseBrowser().from('reports').insert({ reporter_id: userId, target_type: targetType, target_id: targetId, reason })
    setSent(true); setTimeout(onDone, 900)
  }
  return (
    <div className="sheet-layer" onClick={onClose}>
      <div className="sheet small" onClick={e => e.stopPropagation()} role="dialog" aria-label="Safety">
        <div className="sheet-head"><b>Trust &amp; Safety</b><button onClick={onClose} aria-label="Close">✕</button></div>
        <div className="sheet-body">
          {sent ? <p>Thanks — we’ll review it.</p> : <>
            {onHide && <button className="sheet-option strong" onClick={onHide}>🙈 {hideLabel ?? 'Hide this artist'}</button>}
            <p className="muted small-text" style={{ margin: '12px 0 2px' }}>Report this {targetType}:</p>
            {REASONS.map(r => <button key={r} className="sheet-option" onClick={() => send(r)}>{r}</button>)}
          </>}
        </div>
      </div>
    </div>
  )
}
