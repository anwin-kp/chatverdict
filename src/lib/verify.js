// Checks AI-quoted text against the real chat so fabricated quotes never reach the report.

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{N}\p{Extended_Pictographic}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function buildIndex(messages) {
  return messages
    .filter((m) => m.type === 'text' && m.text)
    .map((m) => ({ sender: m.sender, ts: m.ts, n: norm(m.text), words: new Set(norm(m.text).split(' ')) }))
}

/**
 * Finds the message a quote came from. Accepts exact substrings, quotes stitched
 * from consecutive messages ("a / b"), and near matches (≥85% of words present).
 * @returns {{ok: boolean, sender?: string, ts?: number}}
 */
export function verifyQuote(index, quote, sender) {
  const q = norm(String(quote || '').replace(/\s\/\s/g, ' '))
  if (q.length < 2) return { ok: false }
  const qWords = q.split(' ')
  let best = null
  for (let i = 0; i < index.length; i++) {
    const m = index[i]
    if (m.n.includes(q)) return { ok: true, sender: m.sender, ts: m.ts }
    // stitched across up to 4 consecutive messages
    if (q.length > m.n.length && q.startsWith(m.n.slice(0, Math.min(12, m.n.length)))) {
      let joined = m.n
      for (let k = 1; k < 4 && i + k < index.length; k++) {
        joined += ' ' + index[i + k].n
        if (joined.includes(q)) return { ok: true, sender: m.sender, ts: m.ts }
      }
    }
    if (qWords.length >= 4) {
      let hit = 0
      for (const w of qWords) if (m.words.has(w)) hit++
      const score = hit / qWords.length
      if (score >= 0.85 && (!best || score > best.score)) best = { score, m }
    }
  }
  if (best) return { ok: true, sender: best.m.sender, ts: best.m.ts }
  return { ok: false, sender }
}

// Walks the report, verifying evidence quotes. Unverified evidence is removed;
// an unverified best_moment is flagged rather than dropped.
export function verifyReport(report, messages, participants) {
  const index = buildIndex(messages)
  let checked = 0
  let removed = 0
  const fix = (list) =>
    (Array.isArray(list) ? list : []).filter((e) => {
      if (!e || !e.quote) return false
      checked++
      const v = verifyQuote(index, e.quote, e.sender)
      if (!v.ok) { removed++; return false }
      e.verified = true
      if (v.ts) e.date = new Date(v.ts).toISOString().slice(0, 10)
      if (v.sender) e.sender = v.sender
      return true
    })

  if (report.who_cares_more) report.who_cares_more.evidence = fix(report.who_cares_more.evidence)
  for (const p of report.people || []) p.evidence = fix(p.evidence)
  for (const c of report.what_changed || []) c.evidence = fix(c.evidence)
  if (report.best_moment?.quote) {
    checked++
    const v = verifyQuote(index, report.best_moment.quote)
    report.best_moment.verified = v.ok
    if (v.ok) {
      report.best_moment.sender = v.sender
      report.best_moment.date = new Date(v.ts).toISOString().slice(0, 10)
    } else removed++
  }

  // Map names the model wrote back to real participants (case/spacing differences)
  const canon = (name) => {
    if (!name) return name
    const n = norm(name)
    return participants.find((p) => norm(p) === n) ||
      participants.find((p) => norm(p).startsWith(n) || n.startsWith(norm(p))) || name
  }
  for (const p of report.people || []) p.name = canon(p.name)
  for (const a of report.awards || []) a.name = canon(a.name)
  if (report.who_cares_more) {
    const w = report.who_cares_more
    if (w.winner && !/^tie$/i.test(w.winner)) w.winner = canon(w.winner)
    const entries = Object.entries(w.scores || {}).map(([k, v]) => [canon(k), Math.max(0, Number(v) || 0)])
    const sum = entries.reduce((s, [, v]) => s + v, 0)
    w.scores = Object.fromEntries(entries.map(([k, v]) => [k, sum ? Math.round((v / sum) * 100) : 0]))
  }
  report._verification = { checked, removed }
  return report
}
