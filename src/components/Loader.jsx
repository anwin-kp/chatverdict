import { useEffect, useState } from 'react'

const QUIPS = [
  'Counting every "ok" and "hmm"…',
  'Reading between the lines…',
  'Screenshotting the evidence (jk)…',
  'Measuring the gap between "seen" and "reply"…',
  'Checking who texts first after a fight…',
  'Cross-examining the double texts…',
  'Looking for the inside jokes…',
  'Weighing late-night messages…',
  'Consulting the emoji evidence…',
  'Deciding who cares more…',
]

export default function Loader({ progress, onCancel }) {
  const [now, setNow] = useState(Date.now())
  const [q, setQ] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    const t2 = setInterval(() => setQ((x) => (x + 1) % QUIPS.length), 2800)
    return () => { clearInterval(t); clearInterval(t2) }
  }, [])
  const secs = Math.floor((now - progress.started) / 1000)
  // creep forward slowly while waiting so the bar never looks frozen
  const shown = Math.min(98, progress.pct + Math.min(20, secs * 0.4))

  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="gavel">⚖️</div>
      <div className="loader-label">{progress.label}</div>
      <div className="bar"><div className="bar-fill" style={{ width: `${shown}%` }} /></div>
      <div className="loader-meta">
        <span className="muted small quip" key={q}>{progress.note || QUIPS[q]}</span>
        <span className="muted small">{secs}s</span>
      </div>
      <button className="ghost small-btn" onClick={onCancel}>Cancel</button>
    </div>
  )
}
