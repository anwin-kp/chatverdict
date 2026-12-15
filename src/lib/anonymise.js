// Replaces participant names with "Person A/B/…" before anything is sent to the AI,
// including when names are typed inside messages ("Rahul are you coming?", "@Rahul").
// Without this the AI sees "Person B" as sender and "Rahul" in the text and may think
// they're two different people.

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// word boundaries that also work for Malayalam, Hindi, emoji names etc.
const bounded = (s, flags) => new RegExp(`(?<![\\p{L}\\p{N}_])${esc(s)}(?![\\p{L}\\p{N}_])`, flags)

export function makeAliases(participants) {
  const alias = {}
  participants.forEach((p, i) => {
    alias[p] = `Person ${i < 26 ? String.fromCharCode(65 + i) : i + 1}`
  })
  // patterns: full names first, then unambiguous first names (≥3 letters, not shared)
  const firsts = {}
  for (const p of participants) {
    const f = p.split(/\s+/)[0]
    if (f !== p && f.length >= 3) firsts[f] = firsts[f] ? null : p
  }
  const patterns = [
    ...participants.filter((p) => p.length >= 2).map((p) => [bounded(p, 'giu'), alias[p]]),
    ...Object.entries(firsts).filter(([, p]) => p).map(([f, p]) => [bounded(f, 'gu'), alias[p]]),
  ].sort((a, b) => b[0].source.length - a[0].source.length)
  return { alias, patterns }
}

export function anonymise(chat) {
  const { alias, patterns } = makeAliases(chat.participants)
  const scrub = (t) => patterns.reduce((acc, [re, a]) => acc.replace(re, a), t)
  return {
    alias,
    chat: {
      ...chat,
      participants: chat.participants.map((p) => alias[p]),
      messages: chat.messages.map((m) => ({ ...m, sender: alias[m.sender], text: m.text ? scrub(m.text) : m.text })),
    },
  }
}

export function deAnonymise(obj, alias) {
  // longest alias first so "Person 1" can't clobber "Person 12"
  const pairs = Object.entries(alias).sort((a, b) => b[1].length - a[1].length)
  const swap = (s) => pairs.reduce((acc, [real, fake]) => acc.replace(bounded(fake, 'g'), real), s)
  const walk = (v) => {
    if (typeof v === 'string') return swap(v)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, val]) => [swap(k), walk(val)]))
    return v
  }
  return walk(obj)
}
