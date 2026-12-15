// Local-time date key (YYYY-MM-DD). toISOString() would use UTC and shift
// late-night messages to the wrong day for anyone outside UTC (e.g. India, +5:30).
const pad = (n) => String(n).padStart(2, '0')
export const localDate = (ts) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
