import { forwardRef } from 'react'

const COLORS = ['#ff6b9d', '#4fc3f7', '#ffd166', '#06d6a0', '#b388ff', '#ff9f43', '#90a4ae', '#f06292']
const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s || '')

// 1080×1920 story-sized card, rendered off-screen and turned into a PNG for sharing.
const ShareCard = forwardRef(function ShareCard({ report: r, names }, ref) {
  const color = (n) => COLORS[Math.max(0, names.indexOf(n)) % COLORS.length]
  const scores = Object.entries(r.who_cares_more?.scores || {}).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const total = scores.reduce((s, [, v]) => s + v, 0) || 1
  return (
    <div className="story-wrap" aria-hidden="true">
      <div ref={ref} className="story">
        <div className="story-top">⚖️ CHATVERDICT</div>
        <div className="story-title">{clip(r.title, 60)}</div>
        <div className="story-vibe">{clip(r.vibe, 120)}</div>

        {r.who_cares_more && (
          <div className="story-box">
            <div className="story-label">WHO CARES MORE?</div>
            <div className="story-winner" style={{ color: color(r.who_cares_more.winner) }}>{clip(r.who_cares_more.winner, 22)}</div>
            <div className="story-bar">
              {scores.map(([n, v]) => (
                <div key={n} style={{ flex: v / total, background: color(n) }}><span>{clip(n.split(' ')[0], 10)} {v}</span></div>
              ))}
            </div>
          </div>
        )}

        <div className="story-people">
          {(r.people || []).slice(0, 3).map((p) => (
            <div key={p.name} className="story-person" style={{ borderColor: color(p.name) }}>
              <b>{clip(p.name, 18)}</b>
              <span style={{ color: color(p.name) }}>{clip(p.archetype, 28)}</span>
            </div>
          ))}
        </div>

        <div className="story-final">“{clip(r.final_verdict, 200)}”</div>
        <div className="story-foot">Get yours free → anwin-kp.github.io/chatverdict</div>
      </div>
    </div>
  )
})

export default ShareCard
