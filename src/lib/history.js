// Optional, opt-in history of verdicts. Stored only in this browser's localStorage.
const KEY = 'chatverdict.history.v1'
const MAX = 12

export function loadHistory() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] }
}

export function saveToHistory(entry) {
  const list = [entry, ...loadHistory().filter((e) => e.id !== entry.id)].slice(0, MAX)
  for (let n = list.length; n > 0; n--) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, n))); return list.slice(0, n) } catch { /* quota: drop oldest */ }
  }
  return []
}

export function removeFromHistory(id) {
  const list = loadHistory().filter((e) => e.id !== id)
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* ignore */ }
  return list
}

export function clearHistory() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  return []
}

const FLAG = 'chatverdict.keepHistory'
export function historyEnabled() {
  try { return localStorage.getItem(FLAG) === '1' } catch { return false }
}
export function setHistoryEnabled(on) {
  try {
    if (on) localStorage.setItem(FLAG, '1')
    else { localStorage.removeItem(FLAG); localStorage.removeItem(KEY) }
  } catch { /* ignore */ }
}
