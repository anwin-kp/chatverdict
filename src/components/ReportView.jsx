import { useState } from 'react'

const COLORS = ['#ff6b9d', '#4fc3f7', '#ffd166', '#06d6a0', '#b388ff', '#ff9f43', '#90a4ae', '#f06292']

function toMarkdown(r, title) {
  const L = []
  L.push(`# ${r.title || 'ChatVerdict'}${title ? ` — ${title}` : ''}`, '', `_${r.vibe || ''}_`, '')
  if (r.who_cares_more) {
    L.push('## Who cares more', `**${r.who_cares_more.winner}**`, '')
    for (const [n, s] of Object.entries(r.who_cares_more.scores || {})) L.push(`- ${n}: ${s}`)
    L.push('', r.who_cares_more.explanation || '', '')
  }
  if (r.what_changed?.length) {
    L.push('## What changed')
    for (const c of r.what_changed) L.push(`- **${c.period}** — ${c.summary}`)
    L.push('')
  }
  for (const p of r.people || []) {
    L.push(`## ${p.name} — ${p.archetype || ''}`, p.verdict || '')
    if (p.green_flags?.length) L.push(`🟢 ${p.green_flags.join(' · ')}`)
    if (p.red_flags?.length) L.push(`🚩 ${p.red_flags.join(' · ')}`)
    L.push('')
  }
  if (r.best_moment) L.push('## Best moment', `> ${r.best_moment.quote}`, '', r.best_moment.why, '')
  if (r.prediction) L.push('## Prediction', r.prediction, '')
  if (r.final_verdict) L.push('## Final verdict', r.final_verdict, '')
  L.push('—', 'Made with ChatVerdict')
  return L.join('\n')
}

export default function ReportView({ report: r, stats, title }) {
  const [copied, setCopied] = useState(false)
  const names = stats.participants.map((p) => p.name)
  const color = (name) => COLORS[Math.max(0, names.indexOf(name)) % COLORS.length]
  const scores = Object.entries(r.who_cares_more?.scores || {})
  const total = scores.reduce((s, [, v]) => s + (Number(v) || 0), 0) || 1

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toMarkdown(r, title))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked */ }
  }

  const download = () => {
    const blob = new Blob([toMarkdown(r, title)], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'chatverdict-report.md'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <section id="report" className="report">
      <div className="card verdict-hero">
        <div className="eyebrow">⚖️ The Judge's verdict</div>
        <h1>{r.title}</h1>
        <p className="lead">{r.vibe}</p>
      </div>

      {r.who_cares_more && (
        <div className="card">
          <h2>Who cares more?</h2>
          <div className="winner">{r.who_cares_more.winner}</div>
          <div className="split tall">
            {scores.map(([n, v]) => (
              <div key={n} className="split-seg" style={{ flex: (Number(v) || 0) / total, background: color(n) }}>
                <span>{n} · {v}</span>
              </div>
            ))}
          </div>
          <p>{r.who_cares_more.explanation}</p>
        </div>
      )}

      {r.what_changed?.length > 0 && (
        <div className="card">
          <h2>What changed</h2>
          <ol className="timeline">
            {r.what_changed.map((c, i) => (
              <li key={i}><b>{c.period}</b><p>{c.summary}</p></li>
            ))}
          </ol>
        </div>
      )}

      <div className="people">
        {(r.people || []).map((p) => (
          <div className="card person" key={p.name} style={{ borderTopColor: color(p.name) }}>
            <div className="person-name">{p.name}</div>
            <div className="archetype" style={{ color: color(p.name) }}>{p.archetype}</div>
            <p>{p.verdict}</p>
            {p.green_flags?.length > 0 && <div className="flags">{p.green_flags.map((f, i) => <span key={i} className="flag green">🟢 {f}</span>)}</div>}
            {p.red_flags?.length > 0 && <div className="flags">{p.red_flags.map((f, i) => <span key={i} className="flag red">🚩 {f}</span>)}</div>}
          </div>
        ))}
      </div>

      {(r.best_moment || r.inside_jokes?.length > 0) && (
        <div className="card">
          {r.best_moment && (
            <>
              <h2>Best moment</h2>
              <blockquote>{r.best_moment.quote}</blockquote>
              <p className="muted">{r.best_moment.why}</p>
            </>
          )}
          {r.inside_jokes?.length > 0 && (
            <>
              <h3>Inside jokes</h3>
              <div className="chips">{r.inside_jokes.map((j, i) => <span key={i} className="chip">{j}</span>)}</div>
            </>
          )}
        </div>
      )}

      <div className="card verdict-final">
        {r.prediction && (<><h3>🔮 Prediction</h3><p>{r.prediction}</p></>)}
        <h2>Final verdict</h2>
        <p className="lead">{r.final_verdict}</p>
      </div>

      <div className="actions no-print">
        <button className="primary" onClick={copy}>{copied ? 'Copied!' : '📋 Copy report'}</button>
        <button className="ghost" onClick={download}>⬇️ Download .md</button>
        <button className="ghost" onClick={() => window.print()}>🖨️ Save as PDF</button>
      </div>
      <p className="muted small center">
        Generated by {r._meta?.model}. {r._meta?.sampled && `Long chat: the AI read ${r._meta.included.toLocaleString()} messages sampled across the whole timeline. `}
        It's AI — entertaining, not gospel.
      </p>
    </section>
  )
}
