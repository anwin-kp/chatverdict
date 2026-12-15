import { localDate } from './dates.js'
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
  const items = []
  const starts = []
  let hay = ''
  for (const m of messages) {
    if (m.type !== 'text' || !m.text) continue
    const n = norm(m.text)
    if (!n) continue
    items.push({ sender: m.sender, ts: m.ts, n, words: null })
    starts.push(hay.length)
    hay += n + ' '
  }
  return { items, starts, hay, words: null }
}

// word -> message ids; built only when a fuzzy match is actually needed
function wordIndex(index) {
  if (index.words) return index.words
  const words = new Map()
  index.items.forEach((m, id) => {
    for (const w of new Set(m.n.split(' '))) {
      let list = words.get(w)
      if (!list) words.set(w, (list = []))
      list.push(id)
    }
  })
  return (index.words = words)
}

// binary search: which message does character offset `pos` fall in?
function at(index, pos) {
  let lo = 0
  let hi = index.starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (index.starts[mid] <= pos) lo = mid
    else hi = mid - 1
  }
  return lo
}

/**
 * Finds the message a quote came from. Accepts exact substrings, quotes stitched
 * from up to 4 consecutive messages ("a / b"), and near matches (≥85% of words present).
 * @returns {{ok: boolean, sender?: string, ts?: number}}
 */
export function verifyQuote(index, quote, sender) {
  const q = norm(String(quote || '').replace(/\s\/\s/g, ' '))
  if (q.length < 2 || !index.items.length) return { ok: false }

  // exact or stitched: native substring search over all messages at once
  for (let pos = index.hay.indexOf(q); pos !== -1; pos = index.hay.indexOf(q, pos + 1)) {
    const first = at(index, pos)
    const last = at(index, pos + q.length - 1)
    if (last - first <= 3) {
      // an exact match must start on a word boundary
      const prev = index.hay[pos - 1]
      if (pos === index.starts[first] || prev === ' ') return { ok: true, sender: index.items[first].sender, ts: index.items[first].ts }
    }
  }

  // fuzzy: only score messages that contain the quote's rarest word
  const qWords = q.split(' ')
  if (qWords.length < 4) return { ok: false, sender }
  let rare = null
  for (const w of qWords) {
    const list = wordIndex(index).get(w)
    if (list && (!rare || list.length < rare.length)) rare = list
  }
  if (!rare || rare.length > 20000) return { ok: false, sender }
  let best = null
  for (const id of rare) {
    const m = index.items[id]
    m.words ??= new Set(m.n.split(' '))
    let hit = 0
    for (const w of qWords) if (m.words.has(w)) hit++
    const score = hit / qWords.length
    if (score >= 0.85 && (!best || score > best.score)) best = { score, m }
  }
  if (best) return { ok: true, sender: best.m.sender, ts: best.m.ts }
  return { ok: false, sender }
}

// Walks the report, verifying evidence quotes. Unverified evidence is removed;
// an unverified best_moment is flagged rather than dropped.
// Coerces whatever the model returned into the shape the UI expects.
export function normalizeReport(r) {
  const str = (v, max = 2000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).trim().slice(0, max)
  const arr = (v) => (Array.isArray(v) ? v : v ? [v] : [])
  const strs = (v, n = 8) => arr(v).map((x) => str(typeof x === 'object' ? x?.text || x?.name || '' : x, 200)).filter(Boolean).slice(0, n)
  const ev = (v) => arr(v).filter((e) => e && typeof e === 'object').map((e) => ({ quote: str(e.quote, 400), sender: str(e.sender, 80) })).slice(0, 4)
  r = r && typeof r === 'object' ? r : {}
  const w = r.who_cares_more && typeof r.who_cares_more === 'object' ? r.who_cares_more : null
  let scores = w?.scores
  if (Array.isArray(scores)) scores = Object.fromEntries(scores.map((x) => [x?.name, x?.score]))
  return {
    title: str(r.title, 120) || 'The Verdict',
    answer: str(r.answer, 1200),
    insights: arr(r.insights).map((x) => (typeof x === 'string' ? { emoji: '💡', text: x } : x))
      .filter((x) => x && typeof x === 'object' && x.text).map((x) => ({ emoji: str(x.emoji, 8) || '💡', text: str(x.text, 300) })).slice(0, 6),
    special: r.special && typeof r.special === 'object' ? {
      title: str(r.special.title, 60),
      items: arr(r.special.items).filter((i) => i && typeof i === 'object' && (i.label || i.value)).map((i) => ({
        label: str(i.label, 60), name: str(i.name, 80), value: str(i.value, 120), detail: str(i.detail, 500),
        score: Number.isFinite(Number(i.score)) && i.score !== '' && i.score != null ? Math.max(0, Math.min(100, Math.round(Number(i.score)))) : null,
      })).slice(0, 10),
      advice: str(r.special.advice, 400),
    } : null,
    most_likely_to: arr(r.most_likely_to).filter((x) => x && typeof x === 'object' && x.thing)
      .map((x) => ({ name: str(x.name, 80), thing: str(x.thing, 200).replace(/^most likely to\s*/i, ''), receipt: str(x.receipt, 120) })).slice(0, 6),
    vibe: str(r.vibe, 400),
    who_cares_more: w && {
      winner: str(w.winner, 80),
      scores: scores && typeof scores === 'object' ? scores : {},
      confidence: /^(low|medium|high)$/i.test(w.confidence) ? w.confidence.toLowerCase() : '',
      explanation: str(w.explanation),
      evidence: ev(w.evidence),
    },
    what_changed: arr(r.what_changed).filter((c) => c && typeof c === 'object')
      .map((c) => ({ era: str(c.era, 60), period: str(c.period, 60), summary: str(c.summary, 800), evidence: ev(c.evidence) })).slice(0, 8),
    people: arr(r.people).filter((p) => p && typeof p === 'object' && p.name)
      .map((p) => ({ name: str(p.name, 80), archetype: str(p.archetype, 60), verdict: str(p.verdict, 1200),
        green_flags: strs(p.green_flags), red_flags: strs(p.red_flags), evidence: ev(p.evidence),
        texting_style: str(p.texting_style, 80), one_liner: str(p.one_liner, 200), one_liner_receipt: str(p.one_liner_receipt, 120),
        charge: str(p.charge, 120), charge_receipt: str(p.charge_receipt, 120), defence: str(p.defence, 300), sentence: str(p.sentence, 200) })).slice(0, 12),
    then_vs_now: str(r.then_vs_now, 800),
    compatibility: r.compatibility && typeof r.compatibility === 'object' && Number.isFinite(Number(r.compatibility.score))
      ? { score: Math.max(0, Math.min(100, Math.round(Number(r.compatibility.score)))), label: str(r.compatibility.label, 40), reason: str(r.compatibility.reason, 400) }
      : null,
    awards: arr(r.awards).filter((a) => a && typeof a === 'object' && a.award)
      .map((a) => ({ award: str(a.award, 60), name: str(a.name, 80), reason: str(a.reason, 300) })).slice(0, 8),
    inside_jokes: strs(r.inside_jokes, 10),
    best_moment: r.best_moment && typeof r.best_moment === 'object' ? { quote: str(r.best_moment.quote, 400), why: str(r.best_moment.why, 600) } : null,
    prediction: str(r.prediction, 600),
    final_verdict: str(r.final_verdict, 1200),
  }
}

export function verifyReport(report, messages, participants) {
  report = normalizeReport(report)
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
      if (v.ts) e.date = localDate(v.ts)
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
      report.best_moment.date = localDate(v.ts)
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
  for (const m of report.most_likely_to || []) m.name = canon(m.name)
  for (const i of report.special?.items || []) if (i.name) i.name = canon(i.name)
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
