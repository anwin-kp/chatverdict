// Local 👍/👎 ratings per report section, to learn which parts land. Never leaves the device
// unless the user copies them.
const KEY = 'chatverdict.ratings.v1'

export function loadRatings() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} }
}

// ratings: { [section]: { up, down, byType: { [chatType]: {up, down} }, byTone: {...} } }
export function rate(section, value, { chatType, tone } = {}, previous) {
  const all = loadRatings()
  const s = (all[section] ??= { up: 0, down: 0, byType: {}, byTone: {} })
  const bump = (obj, v, d) => { if (v) obj[v] = Math.max(0, (obj[v] || 0) + d) }
  for (const [v, d] of [[previous, -1], [value, 1]]) {
    if (!v) continue
    bump(s, v, d)
    if (chatType) bump((s.byType[chatType] ??= {}), v, d)
    if (tone) bump((s.byTone[tone] ??= {}), v, d)
  }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* ignore */ }
  return all
}

export function clearRatings() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  return {}
}
