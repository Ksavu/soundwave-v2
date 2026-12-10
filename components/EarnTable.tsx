import { POINTS } from '@/lib/types'

const ROWS: [string, string, string][] = [
  ['🎉', 'Finish signing up', '+50'],
  ['＋', 'Save a track to My Music', '+5'],
  ['↑', 'Vote for a track in the weekly chart', '+5'],
  ['🔔', 'Subscribe to an artist', '+5'],
  ['🎧', 'Listen to a track to the end', '+2'],
  ['↗', 'Share a release link (3 per day)', '+10'],
  ['🎙️', 'Publish your own release', '+25'],
  ['✅', 'Daily challenges', '+15 – 20'],
]

/** How many TunePoints each action earns — shown to everyone on the Rewards page. */
export default function EarnTable() {
  return (
    <section className="glass-card">
      <h3 style={{ marginBottom: 4 }}>How to earn {POINTS}</h3>
      <p className="muted small-text" style={{ margin: '0 0 6px' }}>Everyone starts at 0. Each action pays once per track or artist, so points reflect real listening.</p>
      {ROWS.map(([ico, label, pts]) => (
        <div className="track-row" key={label}>
          <span className="earn-ico">{ico}</span>
          <div className="track-meta"><b>{label}</b></div>
          <span className="earn-pts">{pts}</span>
        </div>
      ))}
    </section>
  )
}
