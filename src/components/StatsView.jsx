import { useEffect, useState } from 'react'
import { formatDuration, formatReply, SIGNALS, statAwards } from '../lib/stats.js'

function CountUp({ value, decimals = 0 }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(value); return }
    let raf
    const start = performance.now()
    const tick = (t) => {
      const k = Math.min(1, (t - start) / 900)
      setV(value * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString()}</>
}

const BUCKETS = ['< 1 min', '1–5 min', '5–30 min', '30m–2h', '2h +']
const BUCKET_COLORS = ['#06d6a0', '#7ee0b5', '#ffd166', '#ff9f43', '#ff6b6b']

function ReplyMeter({ people }) {
  return (
    <div className="replymeter">
      {people.map((p) => {
        const b = p.replyBuckets || []
        const tot = b.reduce((a, c) => a + c, 0)
        if (!tot) return null
        return (
          <div key={p.name} className="rm-row">
            <span className="rm-name">{p.name.split(' ')[0]}</span>
            <div className="split thin rm-bar">
              {b.map((c, i) => <div key={i} className="split-seg" style={{ flex: c || 0.0001, background: BUCKET_COLORS[i] }} title={`${BUCKETS[i]}: ${c}`} />)}
            </div>
            <span className="rm-pct">{Math.round(((b[0] + b[1]) / tot) * 100)}% fast</span>
          </div>
        )
      })}
      <div className="rm-legend">{BUCKETS.map((l, i) => <span key={l}><i style={{ background: BUCKET_COLORS[i] }} />{l}</span>)}</div>
    </div>
  )
}

function VibeChart({ vibe }) {
  const pts = vibe.filter((v) => v.n >= 10).slice(-24)
  if (pts.length < 2) return null
  const W = 600, H = 120, P = 6
  const max = Math.max(0.05, ...pts.map((v) => Math.max(v.laughs, v.affection)))
  const line = (k) => pts.map((v, i) => `${P + (i / (pts.length - 1)) * (W - 2 * P)},${H - P - (v[k] / max) * (H - 2 * P)}`).join(' ')
  const area = (k) => `${P},${H - P} ${line(k)} ${W - P},${H - P}`
  return (
    <div className="vibe">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Laughter and affection per month">
        <polygon points={area('laughs')} fill="rgba(255,209,102,.15)" />
        <polygon points={area('affection')} fill="rgba(255,107,157,.15)" />
        <polyline points={line('laughs')} fill="none" stroke="#ffd166" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        <polyline points={line('affection')} fill="none" stroke="#ff6b9d" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="vibe-axis"><span>{pts[0].month}</span><span>{pts[pts.length - 1].month}</span></div>
      <div className="rm-legend"><span><i style={{ background: '#ffd166' }} />😂 laughter</span><span><i style={{ background: '#ff6b9d' }} />❤️ affection</span><span className="muted">% of messages per month</span></div>
    </div>
  )
}

const fmtDay = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function Moments({ mo, colorOf }) {
  if (!mo) return null
  const items = [
    mo.first && { icon: '👋', label: 'Where it all started', m: mo.first },
    ...(mo.firstLove || []).map((m) => ({ icon: '❤️', label: `${m.sender}'s first "love/miss you"`, m })),
    mo.breaker && { icon: '🔕', label: `Broke a ${formatDuration(mo.breaker.gapMs)} silence`, m: mo.breaker },
    mo.longest && { icon: '📜', label: `Longest message (${mo.longest.words} words)`, m: mo.longest },
  ].filter(Boolean)
  if (!items.length) return null
  return (
    <div className="moments">
      {items.map((it, i) => (
        <div className="moment" key={i}>
          <div className="moment-head"><span>{it.icon} {it.label}</span><span className="muted small">{fmtDay(it.m.ts)}</span></div>
          <div className="moment-text"><b style={{ color: colorOf(it.m.sender) }}>{it.m.sender}:</b> {it.m.text}</div>
        </div>
      ))}
    </div>
  )
}

function ThenNow({ tn, colorOf, precision }) {
  if (!tn) return null
  // each row: [label, then value, now value, display fn, person]
  const rows = [['Messages / day', tn.then.perDay, tn.now.perDay, (v) => v.toFixed(1)]]
  for (const p of tn.then.people.slice(0, 4)) {
    const n = tn.now.people.find((x) => x.name === p.name) || {}
    if (!p.messages && !n.messages) continue
    const first = p.name.split(' ')[0]
    rows.push(
      [`${first} texts first`, p.startedShare, n.startedShare || 0, (v) => `${Math.round(v * 100)}%`, p.name],
      [`${first} replies in`, p.medianReplyMs, n.medianReplyMs, (v) => formatReply(v, precision), p.name],
      [`${first}'s good nights`, p.goodNights, n.goodNights || 0, (v) => String(v), p.name],
    )
  }
  const arrow = (a, b, fmt) => {
    if (a == null || b == null || fmt(a) === fmt(b)) return ''
    return b > a ? ' ▲' : ' ▼'
  }
  return (
    <table className="thennow">
      <thead><tr><th /><th>First month</th><th>Last month</th></tr></thead>
      <tbody>
        {rows.map(([label, a, b, fmt, who], i) => (
          <tr key={i}>
            <td style={who ? { color: colorOf(who) } : null}>{label}</td>
            <td>{a == null ? '—' : fmt(a)}</td>
            <td>{b == null ? '—' : fmt(b)}<span className="tn-arrow">{arrow(a, b, fmt)}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Heatmap({ heat }) {
  const max = Math.max(1, ...heat.flat())
  const order = [1, 2, 3, 4, 5, 6, 0] // Mon..Sun
  return (
    <div className="heat" role="img" aria-label="Messages by weekday and hour">
      {order.map((d) => (
        <div className="heat-row" key={d}>
          <span className="heat-day">{DAYS[d][0]}</span>
          {heat[d].map((c, h) => (
            <i key={h} title={`${DAYS[d]} ${h}:00 — ${c} msgs`} style={{ opacity: c ? 0.15 + 0.85 * (c / max) : 0.06 }} />
          ))}
        </div>
      ))}
      <div className="heat-row heat-axis"><span className="heat-day" />{Array.from({ length: 24 }, (_, h) => <span key={h}>{h % 6 === 0 ? h : ''}</span>)}</div>
    </div>
  )
}

const COLORS = ['#ff6b9d', '#4fc3f7', '#ffd166', '#06d6a0', '#b388ff', '#ff9f43', '#90a4ae', '#f06292']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function SplitBar({ items, format = (v) => `${Math.round(v * 100)}%` }) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1
  return (
    <div className="split">
      {items.map((it, i) => (
        <div
          key={it.name}
          className="split-seg"
          style={{ flex: it.value / total, background: COLORS[i % COLORS.length] }}
          title={`${it.name}: ${format(it.value / total)}`}
        >
          {it.value / total > 0.12 && <span>{format(it.value / total)}</span>}
        </div>
      ))}
    </div>
  )
}

function Metric({ label, people, get, fmt = (v) => v.toLocaleString(), hint }) {
  return (
    <div className="metric">
      <div className="metric-label">{label}{hint && <span className="hint" title={hint}>ⓘ</span>}</div>
      {people.map((p, i) => (
        <div key={p.name} className="metric-row">
          <span className="dot" style={{ background: COLORS[i % COLORS.length] }} />
          <span className="metric-name">{p.name}</span>
          <span className="metric-val">{fmt(get(p))}</span>
        </div>
      ))}
    </div>
  )
}

const fmtRange = (a, b) => {
  const o = { month: 'short', year: '2-digit' }
  const x = new Date(a).toLocaleDateString(undefined, o)
  const y = new Date(b).toLocaleDateString(undefined, o)
  return x === y ? x : `${x} – ${y}`
}

function trend(periods, i) {
  if (!i) return ''
  const prev = periods[i - 1].perDay
  const cur = periods[i].perDay
  if (!prev) return ''
  const ch = (cur - prev) / prev
  if (ch > 0.25) return '▲'
  if (ch < -0.25) return '▼'
  return '→'
}

export default function StatsView({ stats }) {
  const people = stats.participants.slice(0, 8)
  const maxMonth = Math.max(...stats.monthly.map((m) => m.total), 1)
  const maxHour = Math.max(...stats.hourly, 1)
  const [showAll, setShowAll] = useState(false)
  const awards = statAwards(stats)
  const colorOf = (n) => COLORS[Math.max(0, stats.participants.findIndex((p) => p.name === n)) % COLORS.length]
  const months = stats.monthly.slice(-24)

  return (
    <>
      <section className="tiles fade-in">
        <div className="tile"><b><CountUp value={stats.total} /></b><span>messages</span></div>
        <div className="tile"><b><CountUp value={stats.activeDays} /></b><span>days talking</span></div>
        <div className="tile"><b><CountUp value={stats.streak?.len || 0} /></b><span>day streak (best)</span></div>
        <div className="tile"><b>{formatDuration(stats.longestGap?.ms)}</b><span>longest silence</span></div>
      </section>

      <section className="card fade-in">
        <h2>The receipts 🧾</h2>
        <div className="legend">
          {people.map((p, i) => (
            <span key={p.name}><span className="dot" style={{ background: COLORS[i % COLORS.length] }} />{p.name}</span>
          ))}
          {stats.participants.length > 8 && <span className="muted">+{stats.participants.length - 8} more</span>}
        </div>

        <h3>Who's putting in the work</h3>
        <p className="muted small">Texting first, replying fast, double texts, asking questions — all mashed into one score.</p>
        <SplitBar items={people.map((p) => ({ name: p.name, value: p.effort }))} />

        <h3>Who won't stop texting</h3>
        <SplitBar items={people.map((p) => ({ name: p.name, value: p.messages }))} />

        <h3>Who texts first</h3>
        <p className="muted small">First message after 6+ hours of nothing.</p>
        <SplitBar items={people.map((p) => ({ name: p.name, value: p.initiations }))} />

        <h3>Reply-o-meter</h3>
        <p className="muted small">How fast everyone hits reply.</p>
        <ReplyMeter people={people} />

        <div className={`metrics ${showAll ? '' : 'clipped'}`}>
          <Metric label="Typical reply time" people={people} get={(p) => p.medianReplyMs} fmt={(v) => formatReply(v, stats.precision)} hint={stats.precision >= 60000 ? 'Median time to reply, ignoring gaps over a day. This export only records minutes, so very fast replies show as < 1m' : 'Median time to reply, ignoring gaps over a day'} />
          <Metric label="Double texts" people={people} get={(p) => p.doubleTexts} hint="Texting again after 20+ minutes with no reply" />
          <Metric label="Words per message" people={people} get={(p) => p.avgWords} fmt={(v) => v.toFixed(1)} />
          <Metric label="Questions asked" people={people} get={(p) => p.questions} />
          <Metric label="Late-night texts" people={people} get={(p) => p.lateNight} hint="Between midnight and 5am" />
          <Metric label="Last word" people={people} get={(p) => p.lastWord} hint="Sent the final message before a 6h+ silence" />
          <Metric label="Emojis" people={people} get={(p) => p.emojis} />
          <Metric label="Deleted messages" people={people} get={(p) => p.deleted} />
          {Object.entries(SIGNALS).map(([k, sg]) => (
            <Metric key={k} label={`${sg.emoji} ${sg.label}`} people={people} get={(p) => p.signals?.[k] || 0} hint="Messages containing this — counted in English, Manglish & Hinglish spellings" />
          ))}
        </div>
        <button className="ghost show-more" onClick={() => setShowAll((x) => !x)}>{showAll ? 'Show less' : 'Show all the stats ↓'}</button>

        <div className="metrics">
          {people.map((p, i) => (
            <div className="metric" key={p.name}>
              <div className="metric-label"><span className="dot" style={{ background: COLORS[i % COLORS.length] }} />{p.name}'s favourites</div>
              <div className="emoji-row">{p.topEmojis.map(([e, c]) => <span key={e} title={c}>{e}</span>)}{!p.topEmojis.length && <span className="muted">no emojis</span>}</div>
              <div className="chips">{p.topWords.slice(0, 6).map(([w]) => <span key={w} className="chip">{w}</span>)}</div>
            </div>
          ))}
        </div>
      </section>

      {(stats.moments?.first || stats.catchphrases?.length > 0) && (
        <section className="card fade-in">
          <h2>📸 Moments</h2>
          <p className="muted small">Real messages, pulled straight from your chat.</p>
          <Moments mo={stats.moments} colorOf={colorOf} />
          {stats.catchphrases?.length > 0 && (
            <>
              <h3>Catchphrases</h3>
              <div className="catch">
                {stats.catchphrases.slice(0, 6).map((c) => (
                  <div key={c.name} className="catch-row">
                    <b style={{ color: colorOf(c.name) }}>{c.name.split(' ')[0]}</b>
                    <div className="chips">{c.phrases.map(([k, n]) => <span key={k} className="chip">“{k}” <span className="muted">×{n}</span></span>)}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {stats.thenNow && (
        <section className="card fade-in">
          <h2>⏳ Then vs now</h2>
          <p className="muted small">Your first 30 days vs your last 30 days.</p>
          <ThenNow tn={stats.thenNow} colorOf={colorOf} precision={stats.precision} />
        </section>
      )}

      {awards.length > 0 && (
        <section className="card fade-in">
          <h2>🏅 Leaderboard</h2>
          <p className="muted small">Pure numbers, no AI. No arguing with these.</p>
          <div className="lb">
            {awards.map((a) => (
              <div className="lb-item" key={a.id}>
                <span className="lb-icon">{a.icon}</span>
                <div>
                  <div className="lb-title">{a.title}</div>
                  <div className="lb-name" style={{ color: COLORS[Math.max(0, people.findIndex((p) => p.name === a.name)) % COLORS.length] }}>{a.name}</div>
                  <div className="muted small">{a.value}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card fade-in">
        <h2>How it's been going 📈</h2>
        <div className="months">
          {months.map((m, mi) => (
            <div className="month" key={m.month} title={`${m.month}: ${m.total} messages`}>
              <div className="month-bar" style={{ height: `${(m.total / maxMonth) * 100}%` }}>
                {people.map((p, i) => (
                  <div key={p.name} style={{ flex: m[p.name] || 0, background: COLORS[i % COLORS.length] }} />
                ))}
              </div>
              <span className="month-label">{mi % Math.ceil(months.length / 8) === 0 || mi === months.length - 1 ? m.month.slice(2).replace('-', '/') : ''}</span>
            </div>
          ))}
        </div>
        {stats.monthly.length > 24 && <p className="muted small">Showing the last 24 months.</p>}

        {stats.vibe && stats.vibe.filter((v) => v.n >= 10).length >= 2 && (
          <>
            <h3>Vibe over time</h3>
            <VibeChart vibe={stats.vibe} />
          </>
        )}

        {stats.periods?.length > 1 && (
          <>
            <h3>Chapter by chapter</h3>
            <div className="periods">
              {stats.periods.map((b, i) => (
                <div className="period" key={i}>
                  <div className="period-head">
                    <b>{fmtRange(b.start, b.end)}</b>
                    <span className="muted small">{b.perDay.toFixed(1)} msgs/day {trend(stats.periods, i)}</span>
                  </div>
                  <div className="split thin">
                    {b.people.slice(0, 8).map((p, j) => (
                      <div key={p.name} className="split-seg" style={{ flex: p.messages || 0.0001, background: COLORS[j % COLORS.length] }} title={`${p.name}: ${p.messages}`} />
                    ))}
                  </div>
                  <div className="period-people">
                    {b.people.slice(0, 4).filter((p) => p.messages).map((p) => (
                      <span key={p.name} className="small">
                        <b>{p.name.split(' ')[0]}</b> {Math.round(p.share * 100)}% · started {p.initiations} · replies in {formatReply(p.medianReplyMs, stats.precision)}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <h3>When the chat's alive</h3>
        {stats.heat ? <Heatmap heat={stats.heat} /> : (
          <div className="hours">
            {stats.hourly.map((c, h) => (
              <div key={h} className="hour" title={`${h}:00 — ${c} messages`}>
                <div className="hour-bar" style={{ height: `${(c / maxHour) * 100}%` }} />
                {h % 3 === 0 && <span>{h}</span>}
              </div>
            ))}
          </div>
        )}
        <p className="muted small">
          Busiest day: {stats.busiestDay?.date} ({stats.busiestDay?.count} messages) · Favourite day:{' '}
          {DAYS[stats.weekday.indexOf(Math.max(...stats.weekday))]} · Peak hour: {stats.hourly.indexOf(Math.max(...stats.hourly))}:00
          {stats.longestGap && stats.longestGap.ms > 864e5 && (
            <> · Longest silence {formatDuration(stats.longestGap.ms)} ({new Date(stats.longestGap.from).toLocaleDateString()}), broken by <b>{stats.longestGap.brokenBy}</b></>
          )}
        </p>
      </section>
    </>
  )
}
