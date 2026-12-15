// Detects the export type and turns it into { messages, participants, source }.
// Supported: WhatsApp (.txt / .zip), Telegram Desktop (result.json), Instagram / Messenger (message_N.json).
import { parseWhatsApp } from './parser.js'

const MEDIA_TG = new Set(['photo', 'video_file', 'voice_message', 'video_message', 'sticker', 'animation', 'audio_file'])

function tgText(t) {
  if (typeof t === 'string') return t
  if (Array.isArray(t)) return t.map((x) => (typeof x === 'string' ? x : x?.text || '')).join('')
  return ''
}

export function parseTelegram(json) {
  const list = json.messages || json.chats?.list?.[0]?.messages
  if (!Array.isArray(list)) throw new Error('This Telegram export has no messages.')
  const messages = []
  for (const m of list) {
    if (m.type !== 'message' || !m.from) continue
    const ts = m.date_unixtime ? +m.date_unixtime * 1000 : new Date(m.date).getTime()
    if (!Number.isFinite(ts)) continue
    const text = tgText(m.text).trim()
    const isMedia = !text && (m.photo || m.file || MEDIA_TG.has(m.media_type))
    messages.push({
      ts,
      sender: String(m.from).trim(),
      text: isMedia ? '' : text || (m.sticker_emoji ?? ''),
      type: isMedia ? 'media' : 'text',
      edited: !!m.edited,
    })
  }
  return { ...finish(messages, 'Telegram'), title: json.name || null }
}

// Meta exports store UTF-8 bytes as Latin-1 code points ("ðŸ˜‚" instead of 😂).
export function fixMeta(s) {
  if (typeof s !== 'string') return ''
  try {
    const bytes = Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff)
    if ([...s].some((c) => c.charCodeAt(0) > 255)) return s
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return s
  }
}

export function parseMeta(jsons) {
  const messages = []
  let src = 'Instagram'
  for (const json of jsons) {
    if (json.thread_path?.startsWith('inbox/') && !json.thread_path.includes('instagram')) src = 'Messenger'
    for (const m of json.messages || []) {
      if (!m.sender_name || !m.timestamp_ms) continue
      const content = fixMeta(m.content || '')
      if (/(^|\s)(liked a message|reacted .+ to your message|sent an attachment\.?)$/i.test(content)) continue
      const isMedia = !content && (m.photos || m.videos || m.audio_files || m.gifs || m.share || m.sticker)
      if (!content && !isMedia) continue
      messages.push({
        ts: m.timestamp_ms,
        sender: fixMeta(m.sender_name),
        text: isMedia ? '' : content,
        type: isMedia ? 'media' : 'text',
        edited: false,
      })
    }
  }
  return { ...finish(messages, src), title: fixMeta(jsons[0]?.title || '') || null }
}

function finish(messages, source) {
  if (!messages.length) throw new Error(`No messages found in this ${source} export.`)
  messages.sort((a, b) => a.ts - b.ts)
  const counts = {}
  for (const m of messages) counts[m.sender] = (counts[m.sender] || 0) + 1
  const participants = Object.keys(counts).sort((a, b) => counts[b] - counts[a])
  return { messages, participants, source, precision: source === 'Telegram' ? 1000 : 1 }
}

/**
 * @param {{name: string, text: string}[]} files
 */
export function parseAny(files) {
  const jsonFiles = files.filter((f) => f.name.toLowerCase().endsWith('.json'))
  if (jsonFiles.length) {
    const parsed = jsonFiles.map((f) => {
      try { return JSON.parse(f.text) } catch { return null }
    }).filter(Boolean)
    const tg = parsed.find((j) => Array.isArray(j.messages) && j.messages.some((m) => 'date' in m && 'type' in m) || j.chats)
    if (tg) return parseTelegram(tg)
    const meta = parsed.filter((j) => Array.isArray(j.messages) && Array.isArray(j.participants))
    if (meta.length) return parseMeta(meta)
    throw new Error("This JSON doesn't look like a Telegram or Instagram/Messenger chat export.")
  }
  const txt = files.find((f) => f.name.toLowerCase().endsWith('.txt')) || files[0]
  return { ...parseWhatsApp(txt.text), source: 'WhatsApp' }
}
