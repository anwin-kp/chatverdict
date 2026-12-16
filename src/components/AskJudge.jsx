import { useRef, useState } from 'react'
import ErrorBox from './ErrorBox.jsx'

const SUGGESTIONS = {
  default: ['Who is more likely to apologise first?', 'When were they closest?', 'What do they argue about most?', 'Who is funnier — with proof?'],
  group: ['Who is the glue of this group?', 'Who gets ignored the most?', 'Who would plan the trip?', 'Who is the funniest — with proof?'],
}

// Renders answer text: keeps line breaks and highlights "quoted" parts.
function Answer({ text }) {
  return text.split(/\n+/).map((line, i) => (
    <p key={i}>
      {line.split(/(“[^”]+”|"[^"]+")/g).map((part, j) =>
        /^["“]/.test(part) ? <mark key={j} className="q">{part}</mark> : part
      )}
    </p>
  ))
}

export default function AskJudge({ onAsk, isGroup, onAction }) {
  const [turns, setTurns] = useState([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const endRef = useRef(null)

  const send = async (question) => {
    question = question.trim()
    if (!question || busy) return
    setBusy(true); setErr(''); setQ('')
    setTurns((t) => [...t, { q: question, a: null }])
    try {
      const a = await onAsk(question, turns.filter((t) => t.a))
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x)))
    } catch (e) {
      setErr({ message: e.message, detail: e.detail, actions: (e.actions || []).filter((a) => a !== 'retry') })
      setTurns((t) => t.slice(0, -1))
      setQ(question)
    } finally {
      setBusy(false)
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
    }
  }

  const asked = new Set(turns.map((t) => t.q))
  const chips = SUGGESTIONS[isGroup ? 'group' : 'default'].filter((s) => !asked.has(s))

  return (
    <section className={`card ask ${turns.length ? "" : "empty"}`}>
      <h2>💬 Ask the Judge</h2>
      <p className="muted small">Still curious? Ask away — answers come straight from your messages.</p>

      <div className="turns">
        {turns.map((t, i) => (
          <div key={i} className="turn">
            <div className="bubble me">{t.q}</div>
            <div className="bubble judge">
              {t.a == null ? <span className="typing"><i /><i /><i /></span> : <Answer text={t.a} />}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {chips.length > 0 && (
        <div className="chips ask-chips">
          {chips.map((s) => (
            <button key={s} className="chip btn-chip" onClick={() => send(s)} disabled={busy}>{s}</button>
          ))}
        </div>
      )}

      <form className="ask-row" onSubmit={(e) => { e.preventDefault(); send(q) }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="is she losing interest??" maxLength={300} disabled={busy} aria-label="Ask the Judge" />
        <button className="primary" disabled={busy || !q.trim()}>{busy ? '…' : 'Ask'}</button>
      </form>
      <ErrorBox error={err} onAction={onAction} />
    </section>
  )
}
