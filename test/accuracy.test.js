import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAny } from '../src/lib/parsers.js'
import { computeStats } from '../src/lib/stats.js'
import { verifyReport, verifyQuote, buildIndex } from '../src/lib/verify.js'
import { analyse, parseJSON } from '../src/lib/ai.js'

const tg = {
  name: 'Anu',
  type: 'personal_chat',
  messages: [
    { id: 1, type: 'service', date: '2024-01-01T10:00:00', actor: 'Anu', action: 'phone_call' },
    { id: 2, type: 'message', date: '2024-01-01T10:00:00', date_unixtime: '1704103200', from: 'Anu', text: 'hello there' },
    { id: 3, type: 'message', date: '2024-01-01T10:05:00', date_unixtime: '1704103500', from: 'Rahul', text: ['see ', { type: 'link', text: 'this' }] },
    { id: 4, type: 'message', date: '2024-01-02T10:05:00', date_unixtime: '1704189900', from: 'Rahul', text: '', photo: 'photos/1.jpg' },
  ],
}

// Meta exports store UTF-8 bytes as Latin-1 escapes: \u00f0\u009f\u0098\u0082 is 😂
const ig = {
  participants: [{ name: 'Maya' }, { name: 'Leo' }],
  messages: [
    { sender_name: 'Leo', timestamp_ms: 1704189900000, content: 'haha \u00f0\u009f\u0098\u0082' },
    { sender_name: 'Maya', timestamp_ms: 1704103500000, content: 'Leo reacted \u2764 to your message' },
    { sender_name: 'Maya', timestamp_ms: 1704103200000, content: 'cafÃ© tonight?' },
  ],
}

test('parses Telegram JSON', () => {
  const r = parseAny([{ name: 'result.json', text: JSON.stringify(tg) }])
  assert.equal(r.source, 'Telegram')
  assert.equal(r.messages.length, 3)
  assert.equal(r.messages[1].text, 'see this')
  assert.equal(r.messages[2].type, 'media')
})

test('parses Instagram JSON and fixes encoding', () => {
  const r = parseAny([{ name: 'message_1.json', text: JSON.stringify(ig) }])
  assert.equal(r.messages.length, 2)
  assert.equal(r.messages[0].text, 'café tonight?')
  assert.equal(r.messages[1].text, 'haha 😂')
})

const wa = []
for (let d = 1; d <= 28; d++)
  for (let h = 0; h < 6; h++) {
    const who = h % 2 ? 'Rahul' : 'Anu'
    wa.push(`${d}/02/2024, ${10 + h}:0${h} - ${who}: message ${d}-${h} about the weekend plan`)
  }
wa.push('28/02/2024, 20:00 - Anu: you are honestly my favourite person 🥹')
const chat = parseAny([{ name: 'chat.txt', text: wa.join('\n') }])

test('period stats', () => {
  const s = computeStats(chat)
  assert.ok(s.periods.length >= 1)
  const sum = s.periods.reduce((a, b) => a + b.total, 0)
  assert.equal(sum, chat.messages.length)
})

test('quote verification', () => {
  const idx = buildIndex(chat.messages)
  assert.equal(verifyQuote(idx, 'You are honestly my favourite person 🥹').ok, true)
  assert.equal(verifyQuote(idx, '“you are honestly my favorite person”').ok, false) // spelling differs on a short quote
  assert.equal(verifyQuote(idx, 'message 3-2 about the weekend plan').ok, true)
  assert.equal(verifyQuote(idx, 'I will always love you forever').ok, false)

  const report = {
    who_cares_more: {
      winner: 'anu', scores: { anu: 3, RAHUL: 1 },
      evidence: [{ quote: 'you are honestly my favourite person' }, { quote: 'made up line that never happened' }],
    },
    people: [{ name: 'Rahul ', evidence: [{ quote: 'invented' }] }],
    best_moment: { quote: 'a fake moment' },
  }
  verifyReport(report, chat.messages, chat.participants)
  assert.equal(report.who_cares_more.winner, 'Anu')
  assert.deepEqual(report.who_cares_more.scores, { Anu: 75, Rahul: 25 })
  assert.equal(report.who_cares_more.evidence.length, 1)
  assert.equal(report.who_cares_more.evidence[0].sender, 'Anu')
  assert.equal(report.people[0].name, 'Rahul')
  assert.equal(report.people[0].evidence.length, 0)
  assert.equal(report.best_moment.verified, false)
  assert.equal(report._verification.removed, 3)
})

test('parseJSON tolerates fences and trailing commas', () => {
  assert.deepEqual(parseJSON('```json\n{"a": [1,2,],}\n```'), { a: [1, 2] })
})

function mockFetch(handler) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body)
    calls.push({ url, body })
    const out = handler(body, calls.length)
    if (out.status) return new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: out.status })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }), { status: 200 })
  }
  return calls
}

test('analyse: short chat sends the full transcript in one call', async () => {
  const calls = mockFetch(() => ({ title: 'x', people: [] }))
  const stats = computeStats(chat)
  const { report, coverage } = await analyse({ cfg: { provider: 'gemini', apiKey: 'k' }, chat, stats, chatType: 'Crush', tone: 'honest' })
  assert.equal(calls.length, 1)
  assert.equal(coverage.mode, 'full')
  assert.equal(report.title, 'x')
  const user = calls[0].body.contents[0].parts[0].text
  assert.match(user, /message 1-0 about/)
  assert.match(user, /favourite person/)
})

test('analyse: long chat is read in parts, retries rate limits', async () => {
  const big = { participants: ['A', 'B'], messages: [] }
  for (let i = 0; i < 6000; i++)
    big.messages.push({ ts: 1.7e12 + i * 600000, sender: i % 3 ? 'A' : 'B', text: `line ${i} ` + 'x'.repeat(20), type: 'text' })
  let limited = false
  const calls = mockFetch((body, n) => {
    if (n === 2 && !limited) { limited = true; return { status: 503 } }
    const sys = body.systemInstruction.parts[0].text
    return sys.includes('analysing part') ? { summary: 'notes', key_moments: [] } : { title: 'final' }
  })
  const stats = computeStats(big)
  const progress = []
  const ai = await import('../src/lib/ai.js')
  // now with gemini and a tiny budget to force parts
  ai.CONTEXT_CHARS.gemini = 50_000
  calls.length = 0
  const out = await analyse({ cfg: { provider: 'gemini', apiKey: 'k' }, chat: big, stats, chatType: 'Work', tone: 'honest', onProgress: (p) => progress.push(p) })
  assert.equal(out.coverage.mode, 'parts')
  assert.ok(out.coverage.parts >= 4)
  assert.equal(out.report.title, 'final')
  assert.ok(progress.some((p) => p.note && /retrying/.test(p.note)))
})
