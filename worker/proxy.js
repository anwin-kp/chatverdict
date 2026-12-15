// ChatVerdict — Cloudflare Worker that holds your Gemini key server-side.
// Visitors' browsers call this Worker; the Worker adds the key and forwards to Gemini.
// Setup: see worker/README.md. Secret: GEMINI_API_KEY. Optional var: ALLOWED_ORIGINS.

const DEFAULT_ORIGINS = ['https://anwin-kp.github.io', 'http://localhost:5173', 'http://localhost:4173']
const MAX_BODY = 3_000_000 // ~3 MB of chat text per request
const LIMIT = 12 // requests per IP…
const WINDOW_MS = 10 * 60 * 1000 // …per 10 minutes (one long chat ≈ 3-8 requests)
const hits = new Map() // best-effort, per Worker instance

function cors(origin, allowed) {
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

const json = (status, body, headers) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()) : DEFAULT_ORIGINS
    const origin = request.headers.get('Origin') || ''
    const h = cors(origin, allowed)

    if (request.method === 'OPTIONS') return new Response(null, { headers: h })
    if (request.method !== 'POST') return json(405, { error: { message: 'POST only' } }, h)
    if (!allowed.includes(origin)) return json(403, { error: { message: 'Origin not allowed' } }, h)

    const url = new URL(request.url)
    const m = url.pathname.match(/^\/v1beta\/models\/(gemini-[\w.\-]+):(generateContent|streamGenerateContent)$/)
    if (!m) return json(404, { error: { message: 'Unknown path' } }, h)

    const len = Number(request.headers.get('Content-Length') || 0)
    if (len > MAX_BODY) return json(413, { error: { message: 'Chat too long for the free shared key' } }, h)

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
    const now = Date.now()
    const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS)
    if (recent.length >= LIMIT) {
      return json(429, { error: { message: 'Free limit reached — try again in a few minutes or add your own key.' } }, { ...h, 'Retry-After': '120' })
    }
    recent.push(now)
    hits.set(ip, recent)

    const qs = m[2] === 'streamGenerateContent' ? '?alt=sse' : ''
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m[1]}:${m[2]}${qs}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: request.body,
    })
    const out = new Headers(h)
    out.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json')
    const ra = upstream.headers.get('Retry-After')
    if (ra) out.set('Retry-After', ra)
    return new Response(upstream.body, { status: upstream.status, headers: out })
  },
}
