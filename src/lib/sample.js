// Builds a transcript for the AI that fits a character budget.
// Long chats are cut into evenly spaced windows across the whole timeline
// so the model sees the beginning, the middle and the latest messages.

const pad = (n) => String(n).padStart(2, '0')
const fmt = (ts) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const line = (m) =>
  `[${fmt(m.ts)}] ${m.sender}: ${m.type === 'text' ? m.text.replace(/\n+/g, ' / ') : m.type === 'media' ? '<media>' : '<deleted>'}`

export function buildTranscript(messages, budget = 120_000, windows = 12) {
  const lines = messages.map(line)
  const totalLen = lines.reduce((s, l) => s + l.length + 1, 0)
  if (totalLen <= budget) return { text: lines.join('\n'), sampled: false, included: lines.length }

  const perWindow = Math.floor(budget / windows)
  const out = []
  let included = 0
  let lastEnd = 0
  for (let w = 0; w < windows; w++) {
    // last window is anchored to the very end of the chat
    let start = w === windows - 1 ? null : Math.floor((w / windows) * lines.length)
    let chunk = []
    let len = 0
    if (start === null) {
      let i = lines.length - 1
      while (i >= lastEnd && len + lines[i].length < perWindow) {
        chunk.unshift(lines[i]); len += lines[i].length + 1; i--
      }
      start = i + 1
    } else {
      start = Math.max(start, lastEnd)
      let i = start
      while (i < lines.length && len + lines[i].length < perWindow) {
        chunk.push(lines[i]); len += lines[i].length + 1; i++
      }
    }
    if (!chunk.length) continue
    if (start > lastEnd) out.push(`... [${start - lastEnd} messages skipped] ...`)
    out.push(...chunk)
    included += chunk.length
    lastEnd = start + chunk.length
  }
  if (lastEnd < lines.length) out.push(`... [${lines.length - lastEnd} messages skipped] ...`)
  return { text: out.join('\n'), sampled: true, included }
}
