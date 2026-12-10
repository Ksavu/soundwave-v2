'use client'
import { GENRES } from '@/lib/types'

export default function GenrePicker({ value, onChange }: { value: string[]; onChange: (g: string[]) => void }) {
  const all = value.length === GENRES.length
  return (
    <div>
      <div className="row-between" style={{ marginBottom: 8 }}>
        <span className="muted small-text">{value.length} selected</span>
        <button type="button" className="link-btn" onClick={() => onChange(all ? [] : [...GENRES])}>{all ? 'Clear' : 'Select all'}</button>
      </div>
      <div className="genre-picker-grid">
        {GENRES.map(g => {
          const on = value.includes(g)
          return <button type="button" key={g} className={`g-pill ${on ? 'on' : ''}`} onClick={() => onChange(on ? value.filter(x => x !== g) : [...value, g])}>{on ? '✓ ' : ''}{g}</button>
        })}
      </div>
    </div>
  )
}
