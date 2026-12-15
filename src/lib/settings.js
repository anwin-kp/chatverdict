// Settings live in memory; they are written to localStorage only if the user opts in.
const KEY = 'chatverdict.settings.v1'

export const DEFAULT_SETTINGS = {
  provider: 'gemini',
  keys: {},     // provider -> api key
  models: {},   // provider -> model id
  baseUrl: '',
  remember: false,
  anonymise: true,
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw), remember: true }
  } catch { /* storage unavailable */ }
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(s) {
  try {
    if (s.remember) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch { /* storage unavailable */ }
}
