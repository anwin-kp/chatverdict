import { useRef, useState } from 'react'
import ShareCard from './ShareCard.jsx'
import Confetti from './Confetti.jsx'
import { rate } from '../lib/feedback.js'

const COLORS = ['#ff6b9d', '#4fc3f7', '#ffd166', '#06d6a0', '#b388ff', '#ff9f43', '#90a4ae', '#f06292']
const SITE = 'anwin-kp.github.io/chatverdict'

const AWARD_ICONS = [
  [/night|owl|3 ?am|insomnia/i, '🦉'], [/ghost|vanish|disappear|silent/i, '👻'], [/hype|cheer|support/i, '📣'],
  [/funn|comed|laugh|joke|meme/i, '😂'], [/emoji/i, '🎨'], [/essay|novel|paragraph|long|poet/i, '📜'],
  [/fast|speed|quick|instant|reply/i, '⚡'], [/double|spam|flood/i, '📨'], [/sorry|apolog/i, '🙏'],
  [/morning|early/i, '🌅'], [/plot|twist|surprise/i, '🌀'], [/glue|heart|care|mom|dad|parent/i, '🫶'],
  [/question|curious/i, '❓'], [/food|hungry|eat/i, '🍕'], [/drama|chaos/i, '🎭'], [/plan|organi/i, '🗓️'],
]
const awardIcon = (a) => (AWARD_ICONS.find(([re]) => re.test(`${a.award} ${a.reason}`)) || [, '🏆'])[1]
const WHO_TITLE = {
  Crush: 'Who’s more into it?', Situationship: 'Who’s more invested?', Work: 'Who carries the team?', Classmate: 'Who carries the group project?',
  Family: 'Who keeps the family together?', Parent: 'Who keeps in touch more?', 'Friend group': 'Who holds the group together?', Ex: 'Who held on longer?',
}
const initial = (name) => (Array.from(String(name || '?').trim())[0] || '?').toUpperCase()

function toMarkdown(r, title) {
  const L = []
  L.push(`# ${r.title || 'ChatVerdict'}${title ? ` — ${title}` : ''}`, '', `_${r.vibe || ''}_`, '')
  if (r.answer) L.push(`## You asked: ${r._meta?.focus || ''}`, r.answer, '')
  if (r.compatibility) L.push(`**Compatibility: ${r.compatibility.score}%** — ${r.compatibility.label}. ${r.compatibility.reason}`, '')
  if (r.who_cares_more) {
    L.push('## Who cares more', `**${r.who_cares_more.winner}** (confidence: ${r.who_cares_more.confidence || 'n/a'})`, '')
    for (const [n, s] of Object.entries(r.who_cares_more.scores || {})) L.push(`- ${n}: ${s}`)
    L.push('', r.who_cares_more.explanation || '', '')
    for (const e of r.who_cares_more.evidence || []) L.push(`> "${e.quote}" — ${e.sender}${e.date ? `, ${e.date}` : ''}`)
    L.push('')
  }
  if (r.insights?.length) {
    L.push('## What we noticed')
    for (const i of r.insights) L.push(`- ${i.emoji} ${i.text}`)
    L.push('')
  }
  if (r.special?.items?.length) {
    L.push(`## ${r.special.title}`)
    for (const i of r.special.items) L.push(`- **${i.label}**${i.name ? ` (${i.name})` : ''}: ${i.value || ''}${i.score != null ? ` — ${i.score}/100` : ''}${i.detail ? `. ${i.detail}` : ''}`)
    if (r.special.advice) L.push('', `💡 ${r.special.advice}`)
    L.push('')
  }
  if (r.then_vs_now) L.push('## Then vs now', r.then_vs_now, '')
  if (r.what_changed?.length) {
    L.push('## What changed')
    for (const c of r.what_changed) L.push(`- **${c.era ? `${c.era} (${c.period})` : c.period}** — ${c.summary}`)
    L.push('')
  }
  for (const p of r.people || []) {
    L.push(`## ${p.name} — ${p.archetype || ''}`, p.one_liner ? `> ${p.one_liner}` : '', p.texting_style ? `_Texting style: ${p.texting_style}_` : '', p.verdict || '')
    if (p.charge) L.push(`⚖️ Charged with: ${p.charge}${p.charge_receipt ? ` (🧾 ${p.charge_receipt})` : ''}`)
    if (p.defence) L.push(`🛡️ Defence: ${p.defence}`)
    if (p.sentence) L.push(`🔨 Sentence: ${p.sentence}`)
    if (p.green_flags?.length) L.push(`🟢 ${p.green_flags.join(' · ')}`)
    if (p.red_flags?.length) L.push(`🚩 ${p.red_flags.join(' · ')}`)
    L.push('')
  }
  if (r.most_likely_to?.length) {
    L.push('## Most likely to…')
    for (const m of r.most_likely_to) L.push(`- **${m.name}**: ${m.thing}`)
    L.push('')
  }
  if (r.awards?.length) {
    L.push('## Awards')
    for (const a of r.awards) L.push(`- ${awardIcon(a)} **${a.award}**: ${a.name} — ${a.reason}`)
    L.push('')
  }
  if (r.best_moment?.verified) L.push('## Best moment', `> ${r.best_moment.quote}`, '', r.best_moment.why, '')
  if (r.prediction) L.push('## Prediction', r.prediction, '')
  if (r.final_verdict) L.push('## Final verdict', r.final_verdict, '')
  L.push('—', `Made with ChatVerdict · https://${SITE}/`)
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

function Gauge({ score, size = 96 }) {
  const r = 40
  const c = 2 * Math.PI * r
  return (
    <svg className="gauge" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Compatibility ${score}%`}>
      <defs>
        <linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff6b9d" /><stop offset="1" stopColor="#ffd166" /></linearGradient>
      </defs>
      <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="10" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="url(#gg)" strokeWidth="10" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 50 50)" className="gauge-arc" />
      <text x="50" y="56" textAnchor="middle" className="gauge-text">{score}%</text>
    </svg>
  )
}

function Rate({ id, meta }) {
  const [v, setV] = useState(null)
  if (!id || !meta) return null
  const click = (val) => { const next = v === val ? null : val; rate(id, next, meta, v); setV(next) }
  return (
    <span className="rate no-print" role="group" aria-label="Rate this section">
      <button className={v === 'up' ? 'on' : ''} aria-pressed={v === 'up'} aria-label="This was good" onClick={() => click('up')}>👍</button>
      <button className={v === 'down' ? 'on' : ''} aria-pressed={v === 'down'} aria-label="This missed" onClick={() => click('down')}>👎</button>
    </span>
  )
}

function Section({ icon, title, children, className = '', rateId, meta }) {
  return (
    <div className={`card rsec ${className}`}>
      {title && <h2 className="rsec-title"><span className="rsec-icon">{icon}</span><span className="rsec-text">{title}</span><Rate id={rateId} meta={meta} /></h2>}
      {children}
    </div>
  )
}

const Receipt = ({ children }) => (children ? <div className="receipt">🧾 {children}</div> : null)

function Meter({ score, color }) {
  return (
    <div className="meter"><div className="meter-fill grow" style={{ width: `${score}%`, background: color || 'linear-gradient(90deg, #ff6b9d, #ffd166)' }} /><span>{score}</span></div>
  )
}

function Special({ sp, color, rm }) {
  if (!sp?.items?.length) return null
  const signal = (l) => (/green/i.test(l) ? 'green' : /red/i.test(l) ? 'red' : /mixed/i.test(l) ? 'mixed' : '')
  return (
    <Section icon="🔎" title={sp.title} className="pop-in special" rateId="special" meta={rm}>
      <div className="sp-items">
        {sp.items.map((i, k) => (
          <div key={k} className={`sp-item ${signal(i.label)}`}>
            <div className="sp-head">
              <span className="sp-label">{i.label}</span>
              {i.name && <span className="sp-name" style={{ color: color(i.name) }}>{i.name}</span>}
            </div>
            {i.value && <div className="sp-value">{i.value}</div>}
            {i.score != null && <Meter score={i.score} color={i.name ? color(i.name) : null} />}
            {i.detail && <div className="sp-detail">{i.detail}</div>}
          </div>
        ))}
      </div>
      {sp.advice && <div className="sp-advice">💡 {sp.advice}</div>}
    </Section>
  )
}

// The report content. Rendered on screen and again, off-screen, as a high-res poster.
function ReportBody({ r, color, statEffort, meta, rateable }) {
  const chatType = r._meta?.chatType
  const rm = rateable ? { chatType, tone: r._meta?.tone } : null
  const scores = Object.entries(r.who_cares_more?.scores || {}).sort((a, b) => b[1] - a[1])
  const total = scores.reduce((s, [, v]) => s + (Number(v) || 0), 0) || 1
  return (
    <>
      <div className="card verdict-hero pop-in">
        <div className="eyebrow">⚖️ The Judge has spoken</div>
        <h1>{r.title}</h1>
        {r.vibe && <p className="lead">{r.vibe}</p>}
        {r.compatibility && (
          <div className="compat">
            <Gauge score={r.compatibility.score} />
            <div className="compat-text">
              <div className="label-sm">{(r.people?.length || 0) > 2 ? 'Group chemistry' : 'Compatibility'}</div>
              <div className="compat-label">{r.compatibility.label}</div>
              {r.compatibility.reason && <div className="muted small">{r.compatibility.reason}</div>}
            </div>
          </div>
        )}
        {meta && <div className="hero-meta">{meta}</div>}
      </div>

      {r.answer && (
        <Section icon="🎯" title="You asked" className="pop-in answer" rateId="answer" meta={rm}>
          {r._meta?.focus && <div className="asked">“{r._meta.focus}”</div>}
          <p className="body big-answer">{r.answer}</p>
        </Section>
      )}

      {r.who_cares_more && (
        <Section icon="💘" title={WHO_TITLE[chatType] || 'Who cares more?'} className="pop-in" rateId="who" meta={rm}>
          <div className="winner-row">
            <div className="winner-avatar" style={{ background: color(r.who_cares_more.winner) }}>{initial(r.who_cares_more.winner)}</div>
            <div className="winner" style={{ color: color(r.who_cares_more.winner) }}>{r.who_cares_more.winner}</div>
            {r.who_cares_more.confidence && <span className={`conf ${r.who_cares_more.confidence}`}>{r.who_cares_more.confidence} confidence</span>}
          </div>
          <div className="label-sm">The Judge's call</div>
          <div className="split tall">
            {scores.map(([n, v]) => (
              <div key={n} className="split-seg grow" style={{ flex: (Number(v) || 0) / total, background: color(n) }}>
                <span>{n.split(' ')[0]} · {v}</span>
              </div>
            ))}
          </div>
          {statEffort?.length > 1 && (
            <>
              <div className="label-sm">The numbers say (effort index): {statEffort.map((p) => `${p.name.split(' ')[0]} ${p.effort}`).join(' · ')}</div>
              <div className="split thin">
                {statEffort.map((p) => (
                  <div key={p.name} className="split-seg" style={{ flex: p.effort || 0.001, background: color(p.name), opacity: 0.75 }} />
                ))}
              </div>
            </>
          )}
          {r.who_cares_more.explanation && <p className="body">{r.who_cares_more.explanation}</p>}
          <Quotes items={r.who_cares_more.evidence} color={color} />
        </Section>
      )}

      {r.insights?.length > 0 && (
        <Section icon="👀" title="Stuff you probably missed" className="pop-in" rateId="insights" meta={rm}>
          <div className="insights">
            {r.insights.map((x, i) => (
              <div className="insight" key={i}><span className="ins-emoji">{x.emoji}</span><span>{x.text}</span></div>
            ))}
          </div>
        </Section>
      )}

      <Special sp={r.special} color={color} rm={rm} />

      {r.then_vs_now && (
        <Section icon="⏳" title="Then vs now" className="pop-in" rateId="then_now" meta={rm}>
          <p className="body">{r.then_vs_now}</p>
        </Section>
      )}

      {r.what_changed?.length > 0 && (
        <Section icon="📈" title="The eras" className="pop-in" rateId="eras" meta={rm}>
          <ol className="timeline">
            {r.what_changed.map((c, i) => (
              <li key={i}>
                {c.era ? <><b className="era">{c.era}</b> <span className="muted small">{c.period}</span></> : <b>{c.period}</b>}
                <p>{c.summary}</p>
                <Quotes items={c.evidence?.slice(0, 1)} color={color} />
              </li>
            ))}
          </ol>
        </Section>
      )}

      <div className="people">
        {(r.people || []).map((p) => (
          <div className="card person pop-in" key={p.name} style={{ borderTopColor: color(p.name) }}>
            <div className="person-head">
              <div className="avatar" style={{ background: color(p.name) }}>{initial(p.name)}</div>
              <div>
                <div className="person-name">{p.name}</div>
                <div className="archetype" style={{ color: color(p.name) }}>{p.archetype}</div>
              </div>
            </div>
            {p.one_liner && <div className="one-liner">“{p.one_liner}”{p.one_liner_receipt && <Receipt>{p.one_liner_receipt}</Receipt>}</div>}
            {p.texting_style && <div className="style-chip">💬 {p.texting_style}</div>}
            <p className="body">{p.verdict}</p>
            {(p.charge || p.defence || p.sentence) && (
              <div className="trial">
                {p.charge && <div className="trial-row charge"><span>⚖️ Charged with</span><b>{p.charge}</b><Receipt>{p.charge_receipt}</Receipt></div>}
                {p.defence && <div className="trial-row defence"><span>🛡️ The defence</span><div>{p.defence}</div></div>}
                {p.sentence && <div className="trial-row sentence"><span>🔨 Sentence</span><div>{p.sentence}</div></div>}
              </div>
            )}
            {(p.green_flags?.length > 0 || p.red_flags?.length > 0) && (
              <div className="flag-cols">
                {p.green_flags?.length > 0 && (
                  <ul className="flaglist green">{p.green_flags.map((f, i) => <li key={i}>{f}</li>)}</ul>
                )}
                {p.red_flags?.length > 0 && (
                  <ul className="flaglist red">{p.red_flags.map((f, i) => <li key={i}>{f}</li>)}</ul>
                )}
              </div>
            )}
            <Quotes items={p.evidence?.slice(0, 2)} color={color} />
          </div>
        ))}
      </div>

      {r.most_likely_to?.length > 0 && (
        <Section icon="🔮" title="Most likely to…" className="pop-in" rateId="most_likely" meta={rm}>
          <div className="mlt">
            {r.most_likely_to.map((m, i) => (
              <div className="mlt-item" key={i}>
                <div className="avatar sm" style={{ background: color(m.name) }}>{initial(m.name)}</div>
                <div><b style={{ color: color(m.name) }}>{m.name}</b><div>{m.thing}</div><Receipt>{m.receipt}</Receipt></div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {r.awards?.length > 0 && (
        <Section icon="🏆" title="Awards" className="pop-in" rateId="awards" meta={rm}>
          <div className="awards">
            {r.awards.map((a, i) => (
              <div className="award" key={i}>
                <div className="award-icon">{awardIcon(a)}</div>
                <div>
                  <div className="award-title">{a.award}</div>
                  <div className="award-name" style={{ color: color(a.name) }}>{a.name}</div>
                  <div className="muted small">{a.reason}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {(r.best_moment?.verified || r.inside_jokes?.length > 0) && (
        <Section icon="🥹" title={r.best_moment?.verified ? 'The moment' : 'Inside jokes'} className="pop-in">
          {r.best_moment?.verified && (
            <>
              <Quotes items={[r.best_moment]} color={color} />
              {r.best_moment.why && <p className="muted">{r.best_moment.why}</p>}
            </>
          )}
          {r.inside_jokes?.length > 0 && (
            <>
              {r.best_moment?.verified && <h3>Inside jokes</h3>}
              <div className="chips">{r.inside_jokes.map((j, i) => <span key={i} className="chip">{j}</span>)}</div>
            </>
          )}
        </Section>
      )}

      <div className="card verdict-final pop-in">
        {r.prediction && (
          <div className="prediction">
            <div className="label-sm">🔮 Prediction</div>
            <p>{r.prediction}</p>
          </div>
        )}
        <div className="label-sm">⚖️ Final verdict</div>
        <p className="final">{r.final_verdict}</p>
        <div className="watermark">⚖️ ChatVerdict · {SITE}</div>
      </div>
    </>
  )
}

// Largest pixel ratio that keeps the canvas under mobile browser limits (~16M pixels on iOS).
const safeRatio = (node, want = 2) => {
  const area = node.scrollWidth * node.scrollHeight
  return Math.max(0.5, Math.min(want, Math.sqrt(14e6 / Math.max(1, area))))
}

export default function ReportView({ report: r, stats, title }) {
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState('')
  const storyRef = useRef(null)
  const posterRef = useRef(null)
  const names = stats.participants.map((p) => p.name)
  const color = (name) => COLORS[Math.max(0, names.indexOf(name)) % COLORS.length]
  const scoreNames = Object.keys(r.who_cares_more?.scores || {})
  const statEffort = stats.participants.filter((p) => scoreNames.includes(p.name) && p.effort != null)
  const cov = r._meta?.coverage
  const ver = r._verification

  const fmt = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  const meta = [
    title,
    stats.total ? `${stats.total.toLocaleString()} messages` : null,
    stats.first ? `${fmt(stats.first)} – ${fmt(stats.last)}` : null,
    r._meta?.range && r._meta.range !== 'All time' ? r._meta.range : null,
  ].filter(Boolean).join(' · ')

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
      await document.fonts?.ready
      const node = kind === 'story' ? storyRef.current : posterRef.current
      const blob = await toBlob(node, kind === 'story'
        ? { width: 1080, height: 1920, pixelRatio: 1, backgroundColor: '#0e0b16', cacheBust: true }
        : { pixelRatio: safeRatio(node), backgroundColor: '#0e0b16', cacheBust: true })
      const fileName = `chatverdict-${kind}.png`
      const file = new File([blob], fileName, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: r.title, text: `My ChatVerdict 👀 ${SITE}` })
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = fileName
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

  const printPdf = () => {
    const old = document.title
    document.title = `ChatVerdict - ${r.title}`.replace(/[^\p{L}\p{N} _.-]+/gu, '')
    window.print()
    setTimeout(() => { document.title = old }, 1000)
  }

  return (
    <section id="report" className="report">
      <div className="print-header">
        <span>⚖️ ChatVerdict</span>
        <span>{meta}</span>
      </div>

      <Confetti />
      <div className="report-inner">
        <ReportBody r={r} color={color} statEffort={statEffort} meta={meta} rateable />
      </div>
      <div className="rate-people no-print">
        <span className="muted small">How were the people cards, charges & one-liners?</span>
        <Rate id="people" meta={{ chatType: r._meta?.chatType, tone: r._meta?.tone }} />
      </div>

      <div className="share-panel card no-print">
        <div className="label-sm">Show it off 📤</div>
        <div className="share-grid">
          <button className="share-btn primary" onClick={() => shareImage('story')} disabled={!!busy}>
            <span className="share-ic">📱</span>
            <span><b>{busy === 'story' ? 'Creating…' : 'Story'}</b><small>Instagram / WhatsApp status</small></span>
          </button>
          <button className="share-btn" onClick={() => shareImage('poster')} disabled={!!busy}>
            <span className="share-ic">🖼️</span>
            <span><b>{busy === 'poster' ? 'Creating…' : 'Full image'}</b><small>The whole thing, HD</small></span>
          </button>
          <button className="share-btn" onClick={printPdf}>
            <span className="share-ic">📄</span>
            <span><b>PDF</b><small>Save or print it</small></span>
          </button>
          <button className="share-btn" onClick={copy}>
            <span className="share-ic">📋</span>
            <span><b>{copied ? 'Copied ✓' : 'Copy text'}</b><small>Paste anywhere</small></span>
          </button>
        </div>
        <button className="link small md-link" onClick={download}>Download as Markdown</button>
      </div>

      <p className="muted small center no-print">
        {cov?.mode === 'parts'
          ? `Deep read: all ${cov.total.toLocaleString()} messages in ${cov.parts} parts`
          : cov?.mode === 'sampled'
            ? `Stats from all ${cov.total.toLocaleString()} messages; the AI read recent messages in full plus excerpts from the whole history`
            : cov?.total ? `Read all ${cov.total.toLocaleString()} messages` : ''}{' '}
        with {r._meta?.model}.{' '}
        {ver?.checked ? `${ver.checked - ver.removed}/${ver.checked} quotes verified${ver.removed ? `, ${ver.removed} unverifiable removed` : ''}. ` : ''}
        It's AI — for fun, not a court ruling 😉
      </p>

      {/* off-screen renders used for image export */}
      <div className="poster-wrap" aria-hidden="true">
        <div ref={posterRef} className="poster">
          <div className="poster-top"><span>⚖️ CHATVERDICT</span><span>{SITE}</span></div>
          <ReportBody r={r} color={color} statEffort={statEffort} meta={meta} />
        </div>
      </div>
      <ShareCard ref={storyRef} report={r} names={names} stats={stats} />
    </section>
  )
}
