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

export default function StatsView({ stats }) {
  const people = stats.participants.slice(0, 8)
  const maxMonth = Math.max(...stats.monthly.map((m) => m.total), 1)
  const maxHour = Math.max(...stats.hourly, 1)
  const months = stats.monthly.slice(-24)

  return (
    <>
      <section className="card">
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

      <section className="card">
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
