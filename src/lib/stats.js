import { localDate } from './dates.js'
// Computes chat statistics entirely in the browser.

const SESSION_GAP = 6 * 60 * 60 * 1000 // a new "conversation" starts after 6h of silence
const DOUBLE_TEXT_GAP = 20 * 60 * 1000 // texting again after 20 min with no reply
const MAX_REPLY = 24 * 60 * 60 * 1000 // ignore "replies" slower than a day
const EMOJI_RE = /\p{Extended_Pictographic}/gu

const STOP = new Set(
  `a an the and or but if then so to of in on at for with from by is are was were be been am i you he she it we they me him her us them my your his its our their this that these those there here what which who whom when where why how not no yes ok okay do does did done have has had will would can could should just like im i'm its it's dont don't u ur r ya ye yeah yea oh ah haha hahaha lol lmao omg na nah too also very really all any some more most much get got go going gonna wanna one about up out as than into over then now still even only well sure know think want see say said let lets let's ll ve re s t m d`.split(/\s+/)
)

// Behaviour signals (English + common Manglish/Hinglish spellings). Counted per message.
export const SIGNALS = {
  laughs: { label: 'Laughs', emoji: '😂', hint: ['haha', 'hehe', 'aha', 'lol', 'lmao', 'lmfao', 'rofl', '😂', '🤣', '😆', '😹', '💀', 'hah'], re: /(?:\b(?:a?ha){2,}h*\b|\b(?:he){2,}\b|\blo+l\b|\blmf?ao\b|\brofl\b|😂|🤣|😆|😹|💀)/iu },
  affection: { label: 'Affection', emoji: '❤️', hint: ['love', 'luv', 'miss', 'xoxo', '❤', '♥', '💕', '💖', '💗', '💘', '💞', '😘', '🥰', '😍', '🫶', '🤗'], re: /(?:\blove\b|\bluv\b|\bmiss (?:you|u|ya)\b|\bmissing you\b|\bxoxo\b|❤|♥|💕|💖|💗|💘|💞|😘|🥰|😍|🫶|🤗)/iu },
  sorry: { label: 'Apologies', emoji: '🙏', hint: ['sor', 'sry', 'apolog', 'my bad', 'maaf'], re: /(?:\bsorry\b|\bsry\b|\bsorr+y+\b|\bapologi[sz]e|\bmy bad\b|\bmaaf\b)/iu },
  thanks: { label: 'Thank-yous', emoji: '🤝', hint: ['thank', 'thx', 'ty', 'nandi', 'shukriya', 'dhanyavad'], re: /(?:\bthanks?\b|\bthank you\b|\bthx\b|\bty\b|\btysm\b|\bnandi\b|\bshukriya\b|\bdhanyavad)/iu },
  goodMorning: { label: 'Good mornings', emoji: '🌅', hint: ['mor', 'gm'], re: /(?:\bgood ?mor(?:ning|nin|n)\b|\bgm\b|\bmorning+\b)/iu },
  goodNight: { label: 'Good nights', emoji: '🌙', hint: ['nig', 'nit', 'gn', 'sweet dreams', 'sd'], re: /(?:\bgood ?ni(?:ght|te)\b|\bgn\b|\bnight night\b|\bsweet dreams\b|\bsd\b)/iu },
}

// Fast check: run a signal's regex only if one of its cheap substrings is present.
export function hasSignal(k, lower, text) {
  const sg = SIGNALS[k]
  return sg.hint.some((h) => lower.includes(h)) && sg.re.test(text)
}

const median = (arr) => {
  if (!arr.length) return null
  const s = [...arr].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

const top = (counter, n) =>
  Object.entries(counter).sort((a, b) => b[1] - a[1]).slice(0, n)

const monthKey = (ts) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// With minute-precision timestamps a same-minute reply measures as 0; the real gap is
// somewhere in 0-59s, so use the midpoint. Bigger gaps are already accurate to ±1 minute.
const replyGap = (gap, precision) => (precision >= 60000 && gap < 60000 ? 30000 : gap)

export function computeStats({ messages, participants, precision = 1000 }) {
  const people = {}
  for (const p of participants) {
    people[p] = {
      name: p, messages: 0, words: 0, media: 0, deleted: 0, emojis: 0, questions: 0,
      lateNight: 0, initiations: 0, doubleTexts: 0, lastWord: 0, replyTimes: [],
      signals: Object.fromEntries(Object.keys(SIGNALS).map((k) => [k, 0])),
      replyBuckets: [0, 0, 0, 0, 0], // <1m, 1-5m, 5-30m, 30m-2h, 2h+
      longest: '', emojiCount: {}, wordCount: {},
    }
  }

  const hourly = Array(24).fill(0)
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0)) // weekday x hour
  let longestGap = null
  const weekday = Array(7).fill(0)
  const monthly = {} // month -> { person: count }
  const warm = {} // month -> { laughs, affection, n }
  const daily = {}
  let sessions = 0

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    const prev = messages[i - 1]
    const next = messages[i + 1]
    const p = people[m.sender]
    const d = new Date(m.ts)

    p.messages++
    hourly[d.getHours()]++
    heat[d.getDay()][d.getHours()]++
    if (prev && (!longestGap || m.ts - prev.ts > longestGap.ms))
      longestGap = { ms: m.ts - prev.ts, from: prev.ts, to: m.ts, brokenBy: m.sender, lastBefore: prev.sender }
    weekday[d.getDay()]++
    const mk = monthKey(m.ts)
    monthly[mk] ??= {}
    monthly[mk][m.sender] = (monthly[mk][m.sender] || 0) + 1
    const dk = localDate(m.ts)
    daily[dk] = (daily[dk] || 0) + 1
    if (d.getHours() < 5) p.lateNight++

    if (m.type === 'media') p.media++
    if (m.type === 'deleted') p.deleted++
    if (m.type === 'text') {
      const words = m.text.split(/\s+/).filter(Boolean)
      p.words += words.length
      if (m.text.includes('?')) p.questions++
      const lower = m.text.toLowerCase()
      for (const k in SIGNALS) {
        if (hasSignal(k, lower, m.text)) {
          p.signals[k]++
          if (k === 'laughs' || k === 'affection') { warm[mk] ??= { laughs: 0, affection: 0 }; warm[mk][k]++ }
        }
      }
      if (m.text.length > p.longest.length) p.longest = m.text
      for (const e of m.text.match(EMOJI_RE) || []) {
        p.emojis++
        p.emojiCount[e] = (p.emojiCount[e] || 0) + 1
      }
      for (let w of words) {
        w = w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '')
        if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w) || w.startsWith('http')) continue
        p.wordCount[w] = (p.wordCount[w] || 0) + 1
      }
    }

    // Conversation starters and enders
    if (!prev || m.ts - prev.ts > SESSION_GAP) {
      p.initiations++
      sessions++
    }
    if (!next || next.ts - m.ts > SESSION_GAP) p.lastWord++

    if (prev) {
      const gap = m.ts - prev.ts
      if (prev.sender !== m.sender && gap <= MAX_REPLY) {
        p.replyTimes.push(replyGap(gap, precision))
        p.replyBuckets[gap < 6e4 ? 0 : gap < 3e5 ? 1 : gap < 18e5 ? 2 : gap < 72e5 ? 3 : 4]++
      }
      if (prev.sender === m.sender && gap >= DOUBLE_TEXT_GAP && gap <= SESSION_GAP) p.doubleTexts++
    }
  }

  const total = messages.length
  const list = participants.map((name) => {
    const p = people[name]
    const med = median(p.replyTimes)
    return {
      name,
      messages: p.messages,
      share: p.messages / total,
      words: p.words,
      avgWords: p.messages ? p.words / Math.max(1, p.messages - p.media - p.deleted) : 0,
      media: p.media,
      deleted: p.deleted,
      emojis: p.emojis,
      questions: p.questions,
      lateNight: p.lateNight,
      initiations: p.initiations,
      initiationShare: sessions ? p.initiations / sessions : 0,
      doubleTexts: p.doubleTexts,
      lastWord: p.lastWord,
      medianReplyMs: med,
      longest: p.longest.slice(0, 400),
      topEmojis: top(p.emojiCount, 5),
      topWords: top(p.wordCount, 8),
      signals: p.signals,
      replyBuckets: p.replyBuckets,
    }
  })

  // "Effort score": rough heuristic of who puts in more. 0-100, relative within the chat.
  const fastest = Math.min(...list.map((p) => p.medianReplyMs ?? Infinity))
  for (const p of list) {
    const replySpeed = p.medianReplyMs != null ? Math.min(1, Math.max(fastest, 1000) / Math.max(p.medianReplyMs, 1000)) : 0
    const raw =
      0.3 * p.initiationShare +
      0.25 * p.share +
      0.2 * replySpeed +
      0.15 * Math.min(1, p.doubleTexts / Math.max(1, p.messages / 50)) +
      0.1 * Math.min(1, p.questions / Math.max(1, p.messages / 5))
    p.effortRaw = raw
  }
  const sumRaw = list.reduce((s, p) => s + p.effortRaw, 0) || 1
  for (const p of list) p.effort = Math.round((p.effortRaw / sumRaw) * 100)

  const months = Object.keys(monthly).sort()
  const busiest = top(daily, 1)[0]
  const allEmoji = {}
  for (const name of participants)
    for (const [e, c] of Object.entries(people[name].emojiCount)) allEmoji[e] = (allEmoji[e] || 0) + c

  // Streaks of consecutive days with at least one message
  const days = Object.keys(daily).sort()
  let best = { len: 0 }
  let run = 0
  let runStart = null
  for (let i = 0; i < days.length; i++) {
    const contiguous = i > 0 && (Date.parse(days[i]) - Date.parse(days[i - 1])) <= 26 * 3600e3
    run = contiguous ? run + 1 : 1
    if (run === 1) runStart = days[i]
    if (run > best.len) best = { len: run, from: runStart, to: days[i] }
  }

  return {
    moments: computeMoments(messages, participants, longestGap, busiest ? { date: busiest[0], count: busiest[1] } : null),
    thenNow: computeThenNow(messages, participants, precision),
    catchphrases: computeCatchphrases(messages, participants),
    heat,
    longestGap,
    streak: best,
    periods: computePeriods(messages, participants, precision),
    precision,
    total,
    participants: list,
    isGroup: participants.length > 2,
    first: messages[0].ts,
    last: messages[messages.length - 1].ts,
    activeDays: Object.keys(daily).length,
    sessions,
    busiestDay: busiest ? { date: busiest[0], count: busiest[1] } : null,
    hourly,
    weekday,
    monthly: months.map((m) => ({ month: m, ...monthly[m], total: Object.values(monthly[m]).reduce((a, b) => a + b, 0) })),
    // warmth = % of messages that contain laughter or affection, per month
    vibe: months.map((m) => {
      const n = Object.values(monthly[m]).reduce((a, b) => a + b, 0)
      return { month: m, n, laughs: (warm[m]?.laughs || 0) / n, affection: (warm[m]?.affection || 0) / n }
    }),
    topEmojis: top(allEmoji, 8),
  }
}

// Splits the chat into up to 6 equal time periods with per-person numbers,
// so "what changed" is grounded in data rather than vibes.
export function computePeriods(messages, participants, precision = 1000) {
  const first = messages[0].ts
  const last = messages[messages.length - 1].ts
  const months = Math.max(1, Math.round((last - first) / (30 * 864e5)))
  const n = Math.min(6, months, Math.max(1, Math.floor(messages.length / 30)))
  const span = (last - first) / n || 1
  const buckets = Array.from({ length: n }, (_, i) => ({
    start: first + i * span,
    end: first + (i + 1) * span,
    total: 0,
    people: Object.fromEntries(participants.map((p) => [p, { messages: 0, initiations: 0, replies: [], words: 0 }])),
  }))
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    const prev = messages[i - 1]
    const b = buckets[Math.min(n - 1, Math.floor((m.ts - first) / span))]
    const p = b.people[m.sender]
    b.total++
    p.messages++
    if (m.type === 'text') p.words += m.text.split(/\s+/).filter(Boolean).length
    if (!prev || m.ts - prev.ts > SESSION_GAP) p.initiations++
    else if (prev.sender !== m.sender && m.ts - prev.ts <= MAX_REPLY) p.replies.push(replyGap(m.ts - prev.ts, precision))
  }
  return buckets.map((b) => {
    const days = Math.max(1, (b.end - b.start) / 864e5)
    return {
      start: b.start,
      end: b.end,
      total: b.total,
      perDay: b.total / days,
      people: participants.map((name) => {
        const p = b.people[name]
        return {
          name,
          messages: p.messages,
          share: b.total ? p.messages / b.total : 0,
          initiations: p.initiations,
          medianReplyMs: median(p.replies),
          avgWords: p.messages ? p.words / p.messages : 0,
        }
      }),
    }
  })
}

// Reply times: never show a fake-precise "0s"/"30s" when the export only has minutes.
export function formatReply(ms, precision = 1000) {
  if (ms == null) return '—'
  if (precision >= 60000 && ms < 60000) return '< 1m'
  return formatDuration(ms)
}

export function formatDuration(ms) {
  if (ms == null) return '—'
  const s = ms / 1000
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${(s / 3600).toFixed(1)}h`
  return `${(s / 86400).toFixed(1)}d`
}

// Deterministic awards from the numbers — no AI needed. Only awarded when there is a clear winner.
export function statAwards(stats) {
  const ps = stats.participants.filter((p) => p.messages >= Math.max(5, stats.total * 0.02))
  if (ps.length < 2) return []
  const out = []
  const give = (id, icon, title, get, fmt, { low = false, min = 1, minGap = 0.08 } = {}) => {
    const vals = ps.map((p) => ({ p, v: get(p) })).filter((x) => x.v != null && Number.isFinite(x.v))
    if (vals.length < 2) return
    vals.sort((a, b) => (low ? a.v - b.v : b.v - a.v))
    const [a, b] = vals
    if (!low && a.v < min) return
    // only a clear winner: at least 8% ahead of the runner-up
    const gap = low ? (b.v - a.v) / Math.max(b.v, 1e-9) : (a.v - b.v) / Math.max(a.v, 1e-9)
    if (gap < minGap) return
    // never award a "win" that looks like a tie on screen (e.g. "1m" vs "1m")
    if (fmt(a.v, a.p) === fmt(b.v, b.p)) return
    out.push({ id, icon, title, name: a.p.name, value: fmt(a.v, a.p), gap })
  }
  const per100 = (p, k) => (p.signals?.[k] || 0) / Math.max(1, p.messages) * 100
  give('chatter', '🗣️', 'Chatterbox', (p) => p.messages, (v) => `${v.toLocaleString()} messages`)
  give('starter', '🚀', 'Conversation starter', (p) => p.initiations, (v) => `started ${v} chats`)
  give('speed', '⚡', 'Speed replier', (p) => p.medianReplyMs, (v) => `replies in ${formatReply(v, stats.precision)}`, { low: true, minGap: 0.25 })
  // with two people "slowest" is just the flip side of "fastest", so only award it in groups
  if (ps.length > 2) give('slow', '🐢', 'Takes their time', (p) => p.medianReplyMs, (v) => `replies in ${formatReply(v, stats.precision)}`, { minGap: 0.25 })
  give('owl', '🦉', 'Night owl', (p) => p.lateNight, (v) => `${v} texts after midnight`, { min: 3 })
  give('double', '📨', 'Double texter', (p) => p.doubleTexts, (v) => `${v} double texts`, { min: 3 })
  give('essay', '📜', 'Essay writer', (p) => p.avgWords, (v) => `${v.toFixed(1)} words/msg`)
  give('emoji', '🎨', 'Emoji artist', (p) => p.emojis / Math.max(1, p.messages) * 100, (v, p) => `${p.emojis.toLocaleString()} emojis`, { min: 2 })
  give('laugh', '😂', 'Easiest to make laugh', (p) => per100(p, 'laughs'), (v, p) => `${p.signals.laughs} laughs`, { min: 1 })
  give('sweet', '🥰', 'Sweetheart', (p) => per100(p, 'affection'), (v, p) => `${p.signals.affection} affectionate texts`, { min: 0.5 })
  give('sorry', '🙏', 'Says sorry most', (p) => p.signals?.sorry || 0, (v) => `${v} sorrys`, { min: 2 })
  give('curious', '❓', 'Most curious', (p) => p.questions, (v) => `${v} questions`, { min: 3 })
  give('last', '🎤', 'Gets the last word', (p) => p.lastWord, (v) => `${v} times`, { min: 3 })
  give('deleted', '🫣', 'Delete button user', (p) => p.deleted, (v) => `${v} deleted`, { min: 3 })

  // Spread awards across people (round-robin by biggest lead) and keep the list short
  const byName = {}
  for (const a of out.sort((x, y) => y.gap - x.gap)) (byName[a.name] ??= []).push(a)
  const lists = Object.values(byName)
  const picked = []
  for (let i = 0; picked.length < 8 && lists.some((l) => l[i]); i++)
    for (const l of lists) if (l[i] && picked.length < 8) picked.push(l[i])
  return picked
}

const clipText = (t, n = 220) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
const AFFECTION_FIRST = /(?:\blove (?:you|u|ya)\b|\bluv (?:you|u)\b|\bmiss (?:you|u|ya)\b|\bily\b|❤|😘|🥰)/iu

// Specific, real moments for the report (and for the AI to call back to).
export function computeMoments(messages, participants, longestGap, busiest) {
  const texts = messages.filter((m) => m.type === 'text' && m.text)
  const m0 = texts[0]
  const firstLove = {}
  for (const m of texts) {
    if (!firstLove[m.sender] && AFFECTION_FIRST.test(m.text)) firstLove[m.sender] = { ts: m.ts, sender: m.sender, text: clipText(m.text) }
    if (Object.keys(firstLove).length === participants.length) break
  }
  let longest = null
  for (const m of texts) if (!longest || m.text.length > longest.text.length) longest = m
  let breaker = null
  if (longestGap && longestGap.ms > 2 * 864e5) {
    const m = messages.find((x) => x.ts === longestGap.to && x.sender === longestGap.brokenBy)
    if (m) breaker = { ts: m.ts, sender: m.sender, text: m.type === 'text' ? clipText(m.text) : '[media]', gapMs: longestGap.ms }
  }
  let busiestDay = null
  if (busiest) {
    const day = texts.filter((m) => localDate(m.ts) === busiest.date)
    // a few messages from the middle of the busiest day, as a taste of what happened
    const mid = Math.max(0, Math.floor(day.length / 2) - 2)
    busiestDay = { date: busiest.date, count: busiest.count, sample: day.slice(mid, mid + 4).map((m) => ({ sender: m.sender, text: clipText(m.text, 120) })) }
  }
  return {
    first: m0 ? { ts: m0.ts, sender: m0.sender, text: clipText(m0.text) } : null,
    firstLove: Object.values(firstLove).sort((a, b) => a.ts - b.ts),
    breaker,
    longest: longest && longest.text.length > 120 ? { ts: longest.ts, sender: longest.sender, text: clipText(longest.text, 300), words: longest.text.split(/\s+/).length } : null,
    busiestDay,
  }
}

// Most repeated 2-4 word phrases per person (their "catchphrases").
export function computeCatchphrases(messages, participants) {
  const counts = Object.fromEntries(participants.map((p) => [p, {}]))
  // very long chats: an even sample of ~30k messages finds the same favourites much faster
  const step = Math.max(1, Math.floor(messages.length / 30000))
  for (let idx = 0; idx < messages.length; idx += step) {
    const m = messages[idx]
    if (m.type !== 'text' || !m.text || !counts[m.sender]) continue
    const w = m.text.toLowerCase().replace(/[^\p{L}\p{N}\p{Extended_Pictographic}' ]+/gu, ' ').split(/\s+/).filter(Boolean)
    const seen = new Set()
    for (let n = 2; n <= 4; n++) {
      for (let i = 0; i + n <= w.length; i++) {
        const g = w.slice(i, i + n)
        if (g.every((x) => STOP.has(x)) || g.some((x) => x.length > 20)) continue
        const k = g.join(' ')
        if (seen.has(k)) continue
        seen.add(k)
        counts[m.sender][k] = (counts[m.sender][k] || 0) + 1
      }
    }
  }
  // pairs of consecutive words, used to skip overlapping phrases ("sorry i was" / "i was busy")
  const pairs = (k) => { const w = k.split(' '); return w.slice(1).map((x, i) => w[i] + ' ' + x) }
  return participants.map((p) => {
    const sorted = Object.entries(counts[p]).filter(([, c]) => c >= 3)
      .sort((a, b) => b[1] - a[1] || b[0].split(' ').length - a[0].split(' ').length)
      .map(([k, c]) => [k, c * step])
    const picked = []
    for (const [k, c] of sorted) {
      if (picked.length >= 3) break
      if (picked.some(([k2]) => pairs(k).some((x) => pairs(k2).includes(x)))) continue
      picked.push([k, c])
    }
    return { name: p, phrases: picked }
  }).filter((x) => x.phrases.length)
}

// First 30 days vs last 30 days, when the chat is long enough to compare.
export function computeThenNow(messages, participants, precision = 1000) {
  const first = messages[0].ts
  const last = messages[messages.length - 1].ts
  if (last - first < 120 * 864e5) return null
  const win = 30 * 864e5
  const slice = (from, to) => {
    const ms = messages.filter((m) => m.ts >= from && m.ts < to)
    if (ms.length < 20) return null
    const ppl = Object.fromEntries(participants.map((p) => [p, { messages: 0, initiations: 0, replies: [], gn: 0, laughs: 0, love: 0 }]))
    let sessions = 0
    ms.forEach((m, i) => {
      const p = ppl[m.sender]
      if (!p) return
      const prev = ms[i - 1]
      p.messages++
      if (!prev || m.ts - prev.ts > SESSION_GAP) { p.initiations++; sessions++ }
      else if (prev.sender !== m.sender && m.ts - prev.ts <= MAX_REPLY) p.replies.push(replyGap(m.ts - prev.ts, precision))
      if (m.type === 'text') {
        const lower = m.text.toLowerCase()
        if (hasSignal('goodNight', lower, m.text)) p.gn++
        if (hasSignal('laughs', lower, m.text)) p.laughs++
        if (hasSignal('affection', lower, m.text)) p.love++
      }
    })
    const days = Math.max(1, (Math.min(to, last + 1) - from) / 864e5)
    return {
      from, to: Math.min(to, last), total: ms.length, perDay: ms.length / days,
      people: participants.map((n) => ({
        name: n, messages: ppl[n].messages, share: ppl[n].messages / ms.length,
        startedShare: sessions ? ppl[n].initiations / sessions : 0,
        medianReplyMs: median(ppl[n].replies), goodNights: ppl[n].gn, laughs: ppl[n].laughs, affection: ppl[n].love,
      })),
    }
  }
  const then = slice(first, first + win)
  const now = slice(last - win, last + 1)
  return then && now ? { then, now } : null
}
