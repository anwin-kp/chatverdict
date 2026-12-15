import { useRef, useState } from 'react'
import ShareCard from './ShareCard.jsx'

const COLORS = ['#ff6b9d', '#4fc3f7', '#ffd166', '#06d6a0', '#b388ff', '#ff9f43', '#90a4ae', '#f06292']

function toMarkdown(r, title) {
  const L = []
  L.push(`# ${r.title || 'ChatVerdict'}${title ? ` — ${title}` : ''}`, '', `_${r.vibe || ''}_`, '')
  if (r.who_cares_more) {
    L.push('## Who cares more', `**${r.who_cares_more.winner}** (confidence: ${r.who_cares_more.confidence || 'n/a'})`, '')
    for (const [n, s] of Object.entries(r.who_cares_more.scores || {})) L.push(`- ${n}: ${s}`)
    L.push('', r.who_cares_more.explanation || '', '')
    for (const e of r.who_cares_more.evidence || []) L.push(`> "${e.quote}" — ${e.sender}${e.date ? `, ${e.date}` : ''}`)
    L.push('')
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
  if (r.awards?.length) {
    L.push('## Awards')
    for (const a of r.awards) L.push(`- 🏆 **${a.award}**: ${a.name} — ${a.reason}`)
    L.push('')
  }
  if (r.best_moment?.verified) L.push('## Best moment', `> ${r.best_moment.quote}`, '', r.best_moment.why, '')
  if (r.prediction) L.push('## Prediction', r.prediction, '')
  if (r.final_verdict) L.push('## Final verdict', r.final_verdict, '')
  L.push('—', 'Made with ChatVerdict · https://anwin-kp.github.io/chatverdict/')
  return L.join('\n')
}

function Quotes({ items, color }) {
  if (!items?.length) return null
  return (
    <div className="quotes">
      {items.slice(0, 3).map((e, i) => (
        <figure key={i} className="quote" style={{ borderLeftColor: color(e.sender) }}>
          <blockquote>“{e.quote}”</blockquote>
          <figcaption>
            <span>— {e.sender}{e.date ? ` · ${e.date}` : ''}</span>
            <span className="verified" title="Found word-for-word in your chat">✓ verified</span>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}

export default function ReportView({ report: r, stats, title }) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState('')
  const ref = useRef(null)
  const storyRef = useRef(null)
  const names = stats.participants.map((p) => p.name)
  const color = (name) => COLORS[Math.max(0, names.indexOf(name)) % COLORS.length]
  const scores = Object.entries(r.who_cares_more?.scores || {}).sort((a, b) => b[1] - a[1])
  const total = scores.reduce((s, [, v]) => s + (Number(v) || 0), 0) || 1
  const statEffort = stats.participants.filter((p) => scores.some(([n]) => n === p.name))
  const cov = r._meta?.coverage
  const ver = r._verification

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toMarkdown(r, title))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked */ }
  }

  const shareImage = async (kind) => {
    setBusy(kind)
    try {
      const { toBlob } = await import('html-to-image')
      const node = kind === 'story' ? storyRef.current : ref.current
      const blob = await toBlob(node, kind === 'story'
        ? { width: 1080, height: 1920, pixelRatio: 1, backgroundColor: '#0e0b16' }
        : { pixelRatio: 2, backgroundColor: '#0e0b16', filter: (n) => !n.classList?.contains('no-print') })
      const file = new File([blob], 'chatverdict.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: r.title, text: 'My ChatVerdict 👀' })
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'chatverdict.png'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }
    } catch (e) {
      if (e.name !== 'AbortError') alert('Could not create the image on this browser. Try "Copy text" instead.')
    } finally {
      setBusy('')
    }
  }

  const download = () => {
    const blob = new Blob([toMarkdown(r, title)], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'chatverdict-report.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <section id="report" className="report">
      <div ref={ref} className="report-inner">
        <div className="card verdict-hero pop-in">
          <div className="eyebrow">⚖️ The Judge's verdict</div>
          <h1>{r.title}</h1>
          <p className="lead">{r.vibe}</p>
        </div>

        {r.who_cares_more && (
          <div className="card pop-in">
            <h2>Who cares more?</h2>
            <div className="winner-row">
              <div className="winner" style={{ color: color(r.who_cares_more.winner) }}>{r.who_cares_more.winner}</div>
              {r.who_cares_more.confidence && <span className={`conf ${r.who_cares_more.confidence}`}>{r.who_cares_more.confidence} confidence</span>}
            </div>
            <div className="label-sm">The Judge says</div>
            <div className="split tall">
              {scores.map(([n, v]) => (
                <div key={n} className="split-seg grow" style={{ flex: (Number(v) || 0) / total, background: color(n) }}>
                  <span>{n.split(' ')[0]} · {v}</span>
                </div>
              ))}
            </div>
            {statEffort.length > 1 && (
              <>
                <div className="label-sm">The numbers say (effort index): {statEffort.map((p) => `${p.name.split(' ')[0]} ${p.effort}`).join(' · ')}</div>
                <div className="split thin">
                  {statEffort.map((p) => (
                    <div key={p.name} className="split-seg" style={{ flex: p.effort || 0.001, background: color(p.name), opacity: 0.75 }} title={`${p.name}: ${p.effort}`} />
                  ))}
                </div>
              </>
            )}
            <p>{r.who_cares_more.explanation}</p>
            <Quotes items={r.who_cares_more.evidence} color={color} />
          </div>
        )}

        {r.what_changed?.length > 0 && (
          <div className="card pop-in">
            <h2>What changed</h2>
            <ol className="timeline">
              {r.what_changed.map((c, i) => (
                <li key={i}>
                  <b>{c.period}</b>
                  <p>{c.summary}</p>
                  <Quotes items={c.evidence?.slice(0, 1)} color={color} />
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="people">
          {(r.people || []).map((p) => (
            <div className="card person pop-in" key={p.name} style={{ borderTopColor: color(p.name) }}>
              <div className="person-name">{p.name}</div>
              <div className="archetype" style={{ color: color(p.name) }}>{p.archetype}</div>
              <p>{p.verdict}</p>
              {p.green_flags?.length > 0 && <div className="flags">{p.green_flags.map((f, i) => <span key={i} className="flag green">🟢 {f}</span>)}</div>}
              {p.red_flags?.length > 0 && <div className="flags">{p.red_flags.map((f, i) => <span key={i} className="flag red">🚩 {f}</span>)}</div>}
              <Quotes items={p.evidence?.slice(0, 2)} color={color} />
            </div>
          ))}
        </div>

        {r.awards?.length > 0 && (
          <div className="card pop-in">
            <h2>🏆 Awards</h2>
            <div className="awards">
              {r.awards.map((a, i) => (
                <div className="award" key={i}>
                  <div className="award-title">{a.award}</div>
                  <div className="award-name" style={{ color: color(a.name) }}>{a.name}</div>
                  <div className="muted small">{a.reason}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {((r.best_moment?.quote && r.best_moment.verified) || r.inside_jokes?.length > 0) && (
          <div className="card pop-in">
            {r.best_moment?.verified && (
              <>
                <h2>Best moment</h2>
                <Quotes items={[r.best_moment]} color={color} />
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

        <div className="card verdict-final pop-in">
          {r.prediction && (<><h3>🔮 Prediction</h3><p>{r.prediction}</p></>)}
          <h2>Final verdict</h2>
          <p className="lead">{r.final_verdict}</p>
          <div className="watermark">chatverdict · anwin-kp.github.io/chatverdict</div>
        </div>
      </div>

      <div className="actions no-print">
        <button className="primary" onClick={() => shareImage('story')} disabled={!!busy}>{busy === 'story' ? 'Creating…' : '📱 Share story'}</button>
        <button className="ghost" onClick={() => shareImage('full')} disabled={!!busy}>{busy === 'full' ? 'Creating…' : '📸 Full report image'}</button>
        <button className="ghost" onClick={copy}>{copied ? '✓ Copied' : '📋 Copy text'}</button>
        <button className="ghost" onClick={download}>⬇️ .md</button>
        <button className="ghost" onClick={() => window.print()}>🖨️ PDF</button>
      </div>
      <p className="muted small center no-print">
        {cov?.mode === 'parts'
          ? `Deep read: all ${cov.total.toLocaleString()} messages in ${cov.parts} parts`
          : cov?.mode === 'sampled'
            ? `Stats from all ${cov.total.toLocaleString()} messages; the AI read recent messages in full plus excerpts from the whole history`
            : `Read all ${cov?.total?.toLocaleString()} messages`}{' '}
        with {r._meta?.model}.{' '}
        {ver?.checked ? `${ver.checked - ver.removed}/${ver.checked} quotes verified${ver.removed ? `, ${ver.removed} unverifiable removed` : ''}. ` : ''}
        It's AI — entertaining, not gospel.
      </p>
      <ShareCard ref={storyRef} report={r} names={names} />
    </section>
  )
}
