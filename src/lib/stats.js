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
  laughs: { label: 'Laughs', emoji: '😂', re: /(?:\b(?:a?ha){2,}h*\b|\b(?:he){2,}\b|\blo+l\b|\blmf?ao\b|\brofl\b|😂|🤣|😆|😹|💀)/iu },
  affection: { label: 'Affection', emoji: '❤️', re: /(?:\blove\b|\bluv\b|\bmiss (?:you|u|ya)\b|\bmissing you\b|\bxoxo\b|❤|♥|💕|💖|💗|💘|💞|😘|🥰|😍|🫶|🤗)/iu },
  sorry: { label: 'Apologies', emoji: '🙏', re: /(?:\bsorry\b|\bsry\b|\bsorr+y+\b|\bapologi[sz]e|\bmy bad\b|\bmaaf\b)/iu },
  thanks: { label: 'Thank-yous', emoji: '🤝', re: /(?:\bthanks?\b|\bthank you\b|\bthx\b|\bty\b|\btysm\b|\bnandi\b|\bshukriya\b|\bdhanyavad)/iu },
  goodMorning: { label: 'Good mornings', emoji: '🌅', re: /(?:\bgood ?mor(?:ning|nin|n)\b|\bgm\b|\bmorning+\b)/iu },
  goodNight: { label: 'Good nights', emoji: '🌙', re: /(?:\bgood ?ni(?:ght|te)\b|\bgn\b|\bnight night\b|\bsweet dreams\b|\bsd\b)/iu },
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

export function computeStats({ messages, participants }) {
  const people = {}
  for (const p of participants) {
    people[p] = {
      name: p, messages: 0, words: 0, media: 0, deleted: 0, emojis: 0, questions: 0,
      lateNight: 0, initiations: 0, doubleTexts: 0, lastWord: 0, replyTimes: [],
      signals: Object.fromEntries(Object.keys(SIGNALS).map((k) => [k, 0])),
      longest: '', emojiCount: {}, wordCount: {},
    }
  }

  const hourly = Array(24).fill(0)
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0)) // weekday x hour
  let longestGap = null
  const weekday = Array(7).fill(0)
  const monthly = {} // month -> { person: count }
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
      for (const k in SIGNALS) if (SIGNALS[k].re.test(m.text)) p.signals[k]++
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
      if (prev.sender !== m.sender && gap <= MAX_REPLY) p.replyTimes.push(gap)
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
    }
  })

  // "Effort score": rough heuristic of who puts in more. 0-100, relative within the chat.
  const fastest = Math.min(...list.map((p) => p.medianReplyMs ?? Infinity))
  for (const p of list) {
    const replySpeed = p.medianReplyMs ? Math.min(1, (fastest || 1) / p.medianReplyMs) : 0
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
    heat,
    longestGap,
    streak: best,
    periods: computePeriods(messages, participants),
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
    topEmojis: top(allEmoji, 8),
  }
}

// Splits the chat into up to 6 equal time periods with per-person numbers,
// so "what changed" is grounded in data rather than vibes.
export function computePeriods(messages, participants) {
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
    else if (prev.sender !== m.sender && m.ts - prev.ts <= MAX_REPLY) p.replies.push(m.ts - prev.ts)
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

export function formatDuration(ms) {
  if (ms == null) return '—'
  const s = ms / 1000
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${(s / 3600).toFixed(1)}h`
  return `${(s / 86400).toFixed(1)}d`
}
