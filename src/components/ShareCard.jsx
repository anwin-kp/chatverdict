import { forwardRef } from 'react'
import { formatDuration } from '../lib/stats.js'

const COLORS = ['#ff6b9d', '#4fc3f7', '#ffd166', '#06d6a0', '#b388ff', '#ff9f43', '#90a4ae', '#f06292']
const WHO = {
  Crush: 'WHO’S MORE INTO IT?', Situationship: 'WHO’S MORE INVESTED?', Work: 'WHO CARRIES THE TEAM?', Classmate: 'WHO CARRIES THE PROJECT?',
  Family: 'WHO KEEPS THE FAMILY TOGETHER?', Parent: 'WHO KEEPS IN TOUCH MORE?', 'Friend group': 'WHO HOLDS THE GROUP TOGETHER?', Ex: 'WHO HELD ON LONGER?',
}
const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s || '')
const initial = (name) => (Array.from(String(name || '?').trim())[0] || '?').toUpperCase()

// 1080×1920 story-sized card, rendered off-screen and turned into a PNG for sharing.
const ShareCard = forwardRef(function ShareCard({ report: r, names, stats }, ref) {
  const color = (n) => COLORS[Math.max(0, names.indexOf(n)) % COLORS.length]
  const scores = Object.entries(r.who_cares_more?.scores || {}).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const total = scores.reduce((s, [, v]) => s + v, 0) || 1
  const hasAnswer = !!(r.answer && r._meta?.focus)
  const scored = r.special?.items?.find((i) => i.score != null)
  const middle = hasAnswer || !!scored // a "you asked" / type-specific block takes the quote's place
  const people = (r.people || []).slice(0, middle ? 2 : 3)
  const quote = middle ? null : r.best_moment?.verified ? r.best_moment : r.who_cares_more?.evidence?.[0]
  const award = r.awards?.[0]
  const tiles = [
    stats?.total && [stats.total.toLocaleString(), 'messages'],
    stats?.streak?.len && [`${stats.streak.len}`, 'day streak'],
    stats?.longestGap?.ms && [formatDuration(stats.longestGap.ms), 'longest silence'],
  ].filter(Boolean)
  const winner = r.who_cares_more?.winner

  return (
    <div className="story-wrap" aria-hidden="true">
      <div ref={ref} className="story">
        <div className="story-top">
          <span><span className="story-logo">⚖️</span> CHATVERDICT</span>
          {stats?.first && <span className="story-date">{new Date(stats.first).getFullYear()}{new Date(stats.last).getFullYear() !== new Date(stats.first).getFullYear() ? `–${new Date(stats.last).getFullYear()}` : ''}</span>}
        </div>

        <div>
          <div className="story-title">{clip(r.title, 56)}</div>
          {r.vibe && <div className="story-vibe">{clip(r.vibe, 110)}</div>}
        </div>

        {r.who_cares_more && (
          <div className="story-box">
            <div className="story-label">{WHO[r._meta?.chatType] || 'WHO CARES MORE?'}</div>
            <div className="story-winner-row">
              {winner && !/^tie$/i.test(winner) && <div className="story-avatar" style={{ background: color(winner) }}>{initial(winner)}</div>}
              <div className="story-winner" style={{ color: color(winner) }}>{clip(winner, 16)}</div>
            </div>
            {r.compatibility && (
              <div className="story-compat">{(r.people?.length || 0) > 2 ? 'Group chemistry' : 'Compatibility'} <b>{r.compatibility.score}%</b>{r.compatibility.label ? ` · ${clip(r.compatibility.label, 26)}` : ''}</div>
            )}
            <div className="story-bar">
              {scores.map(([n, v]) => (
                <div key={n} style={{ flex: v / total, background: color(n) }}><span>{v / total > 0.18 ? `${clip(n.split(' ')[0], 9)} ${v}` : v}</span></div>
              ))}
            </div>
          </div>
        )}

        {tiles.length > 0 && !hasAnswer && (
          <div className="story-tiles">
            {tiles.map(([v, l]) => (
              <div key={l} className="story-tile"><b>{v}</b><span>{l}</span></div>
            ))}
          </div>
        )}

        {hasAnswer ? (
          <div className="story-answer"><div className="story-label">YOU ASKED: “{clip(r._meta.focus, 44)}”</div><div>{clip(r.answer, 120)}</div></div>
        ) : scored ? (() => {
          const it = scored
          return (
            <div className="story-answer">
              <div className="story-label">{clip((r.special.title || '').toUpperCase(), 40)}</div>
              <div>{clip(it.label, 30)}{it.name ? ` · ${clip(it.name, 14)}` : ''}: <b style={{ color: '#ffd166' }}>{it.score}%</b>{it.value ? ` — ${clip(it.value, 40)}` : ''}</div>
            </div>
          )
        })() : null}

        {people.length > 0 && (
          <div className="story-people">
            {people.map((p) => (
              <div key={p.name} className="story-person" style={{ borderColor: color(p.name) }}>
                <b>{clip(p.name, 16)}</b>
                <span style={{ color: color(p.name) }}>{clip(p.archetype, 24)}</span>
              </div>
            ))}
          </div>
        )}

        {quote?.quote ? (
          <div className="story-quote" style={{ borderColor: color(quote.sender) }}>
            <div>“{clip(quote.quote, 110)}”</div>
            <small>— {quote.sender} <em>✓ verified</em></small>
          </div>
        ) : award && !middle ? (
          <div className="story-quote"><div>🏆 {clip(award.award, 30)}: {clip(award.name, 20)}</div><small>{clip(award.reason, 80)}</small></div>
        ) : null}

        <div className="story-final">
          <div className="story-label">FINAL VERDICT</div>
          <div>{clip(r.final_verdict, middle ? 130 : 170)}</div>
        </div>

        <div className="story-foot"><span>Get yours free</span> anwin-kp.github.io/chatverdict</div>
      </div>
    </div>
  )
})

export default ShareCard
