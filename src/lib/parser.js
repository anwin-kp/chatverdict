// WhatsApp chat export parser.
// Handles Android ("31/12/23, 21:15 - Name: hi") and iOS ("[31/12/2023, 21:15:32] Name: hi")
// formats, 12h/24h clocks, DMY/MDY/YMD dates and multi-line messages.

const LINE_RE =
  /^\[?(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]?\s*(?:[-–—]\s*)?(.*)$/

const MEDIA_RE =
  /^(<media omitted>|<[^<>]* omitted>|<attached: .*>|null|(image|video|audio|sticker|gif|document|contact card) omitted|.*\.(jpg|jpeg|png|webp|mp4|opus|pdf) \(file attached\))$/i
const DELETED_RE = /^(this message was deleted|you deleted this message)\.?$/i
// iOS puts some system notices under a person's name
const SYSTEM_TEXT_RE =
  /^(messages and calls are end-to-end encrypted|messages to this group are now secured|.*created group|.*changed (the|this) group|.*changed the subject|.*added you|.*joined using this group's invite link|missed (voice|video) call|.*security code changed|disappearing messages)/i
const EDITED_SUFFIX_RE = /\s*<this message was edited>$/i

function clean(s) {
  return s
    .replace(/[‎‏‪-‮⁦-⁩﻿]/g, '')
    .replace(/[  ]/g, ' ')
}

function toTimestamp(order, p) {
  let [a, b, c] = [p.a, p.b, p.c]
  let y, m, d
  if (order === 'YMD') [y, m, d] = [a, b, c]
  else if (order === 'MDY') [m, d, y] = [a, b, c]
  else [d, m, y] = [a, b, c]
  if (y < 100) y += 2000
  let h = p.h
  if (p.ampm) {
    const pm = /p/i.test(p.ampm)
    if (pm && h < 12) h += 12
    if (!pm && h === 12) h = 0
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return NaN
  return new Date(y, m - 1, d, h, p.min, p.sec).getTime()
}

function detectOrder(parts) {
  if (parts.some((p) => p.a > 31)) return 'YMD'
  if (parts.some((p) => p.a > 12)) return 'DMY'
  if (parts.some((p) => p.b > 12)) return 'MDY'
  // Ambiguous: pick the ordering that keeps timestamps most chronological.
  const score = (order) => {
    let bad = 0
    let prev = -Infinity
    for (const p of parts) {
      const t = toTimestamp(order, p)
      if (Number.isNaN(t)) { bad += 5; continue }
      if (t < prev) bad++
      prev = t
    }
    return bad
  }
  return score('MDY') < score('DMY') ? 'MDY' : 'DMY'
}

/**
 * @param {string} text raw export text
 * @returns {{messages: Array, participants: string[], format: string}}
 */
export function parseWhatsApp(text) {
  const lines = clean(text).split(/\r?\n/)
  const raw = [] // { parts, body }

  for (const line of lines) {
    const m = line.match(LINE_RE)
    if (m) {
      raw.push({
        parts: {
          a: +m[1], b: +m[2], c: +m[3],
          h: +m[4], min: +m[5], sec: m[6] ? +m[6] : 0,
          ampm: m[7] || null,
        },
        body: m[8],
      })
    } else if (raw.length) {
      raw[raw.length - 1].body += '\n' + line
    }
  }

  if (!raw.length) {
    throw new Error(
      "Couldn't find any messages. Make sure this is a WhatsApp export (Chat → ⋮ → More → Export chat → Without media)."
    )
  }

  const order = detectOrder(raw.map((r) => r.parts))
  // Android exports have no seconds ("21:04"): times are only accurate to the minute
  const precision = raw.some((r) => r.parts.sec) || /\d{1,2}[:.]\d{2}[:.]\d{2}/.test(lines.slice(0, 50).join('\n')) ? 1000 : 60000
  const messages = []
  for (const r of raw) {
    const ts = toTimestamp(order, r.parts)
    if (Number.isNaN(ts)) continue
    const idx = r.body.indexOf(': ')
    if (idx <= 0 || idx > 60) continue // system message (joined, encryption notice, etc.)
    const sender = r.body.slice(0, idx).trim()
    let body = r.body.slice(idx + 2).trim()
    if (SYSTEM_TEXT_RE.test(body)) continue
    const edited = EDITED_SUFFIX_RE.test(body)
    body = body.replace(EDITED_SUFFIX_RE, '')
    const type = MEDIA_RE.test(body) ? 'media' : DELETED_RE.test(body) ? 'deleted' : 'text'
    messages.push({ ts, sender, text: type === 'text' ? body : '', type, edited })
  }

  if (!messages.length) throw new Error('Found the chat, but no messages from people in it.')

  messages.sort((x, y) => x.ts - y.ts)
  const counts = {}
  for (const m of messages) counts[m.sender] = (counts[m.sender] || 0) + 1
  const participants = Object.keys(counts).sort((x, y) => counts[y] - counts[x])
  return { messages, participants, format: order, precision }
}
