import { formatDuration } from '../lib/stats.js'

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
  const months = stats.monthly.slice(-24)

  return (
    <>
      <section className="tiles fade-in">
        <div className="tile"><b>{stats.total.toLocaleString()}</b><span>messages</span></div>
        <div className="tile"><b>{stats.activeDays.toLocaleString()}</b><span>days talking</span></div>
        <div className="tile"><b>{stats.sessions.toLocaleString()}</b><span>conversations</span></div>
        <div className="tile"><b>{(stats.total / Math.max(1, stats.activeDays)).toFixed(0)}</b><span>msgs / active day</span></div>
      </section>

      <section className="card fade-in">
        <h2>The numbers</h2>
        <div className="legend">
          {people.map((p, i) => (
            <span key={p.name}><span className="dot" style={{ background: COLORS[i % COLORS.length] }} />{p.name}</span>
          ))}
          {stats.participants.length > 8 && <span className="muted">+{stats.participants.length - 8} more</span>}
        </div>

        <h3>Effort score</h3>
        <p className="muted small">A rough mix of who starts conversations, replies faster, double-texts and asks questions.</p>
        <SplitBar items={people.map((p) => ({ name: p.name, value: p.effort }))} />

        <h3>Who talks more</h3>
        <SplitBar items={people.map((p) => ({ name: p.name, value: p.messages }))} />

        <h3>Who starts conversations</h3>
        <p className="muted small">First message after 6+ hours of silence.</p>
        <SplitBar items={people.map((p) => ({ name: p.name, value: p.initiations }))} />

        <div className="metrics">
          <Metric label="Typical reply time" people={people} get={(p) => p.medianReplyMs} fmt={formatDuration} hint="Median time to reply, ignoring gaps over a day" />
          <Metric label="Double texts" people={people} get={(p) => p.doubleTexts} hint="Texting again after 20+ minutes with no reply" />
          <Metric label="Words per message" people={people} get={(p) => p.avgWords} fmt={(v) => v.toFixed(1)} />
          <Metric label="Questions asked" people={people} get={(p) => p.questions} />
          <Metric label="Late-night texts" people={people} get={(p) => p.lateNight} hint="Between midnight and 5am" />
          <Metric label="Last word" people={people} get={(p) => p.lastWord} hint="Sent the final message before a 6h+ silence" />
          <Metric label="Emojis" people={people} get={(p) => p.emojis} />
          <Metric label="Deleted messages" people={people} get={(p) => p.deleted} />
        </div>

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

      <section className="card fade-in">
        <h2>What changed over time</h2>
        <div className="months">
          {months.map((m) => (
            <div className="month" key={m.month} title={`${m.month}: ${m.total} messages`}>
              <div className="month-bar" style={{ height: `${(m.total / maxMonth) * 100}%` }}>
                {people.map((p, i) => (
                  <div key={p.name} style={{ flex: m[p.name] || 0, background: COLORS[i % COLORS.length] }} />
                ))}
              </div>
              <span className="month-label">{m.month.slice(2).replace('-', '/')}</span>
            </div>
          ))}
        </div>
        {stats.monthly.length > 24 && <p className="muted small">Showing the last 24 months.</p>}

        {stats.periods?.length > 1 && (
          <>
            <h3>Phase by phase</h3>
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
                        <b>{p.name.split(' ')[0]}</b> {Math.round(p.share * 100)}% · started {p.initiations} · replies in {formatDuration(p.medianReplyMs)}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <h3>When you talk</h3>
        <div className="hours">
          {stats.hourly.map((c, h) => (
            <div key={h} className="hour" title={`${h}:00 — ${c} messages`}>
              <div className="hour-bar" style={{ height: `${(c / maxHour) * 100}%` }} />
              {h % 3 === 0 && <span>{h}</span>}
            </div>
          ))}
        </div>
        <p className="muted small">
          Busiest day: {stats.busiestDay?.date} ({stats.busiestDay?.count} messages) · Favourite day:{' '}
          {DAYS[stats.weekday.indexOf(Math.max(...stats.weekday))]} · Talked on {stats.activeDays} days
        </p>
      </section>
    </>
  )
}
