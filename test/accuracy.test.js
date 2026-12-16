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

  let report = {
    who_cares_more: {
      winner: 'anu', scores: { anu: 3, RAHUL: 1 },
      evidence: [{ quote: 'you are honestly my favourite person' }, { quote: 'made up line that never happened' }],
    },
    people: [{ name: 'Rahul ', evidence: [{ quote: 'invented' }] }],
    best_moment: { quote: 'a fake moment' },
  }
  report = verifyReport(report, chat.messages, chat.participants)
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
    if (!init?.body) {
      // model list request
      const models = ['gemini-3.8-flash-tts', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'text-embedding-004']
      return new Response(JSON.stringify({ models: models.map((n) => ({ name: 'models/' + n, supportedGenerationMethods: n.includes('embed') ? ['embedContent'] : ['generateContent'] })) }), { status: 200 })
    }
    const body = JSON.parse(init.body)
    calls.push({ url, body })
    const out = handler(body, calls.length)
    if (out.status) return new Response(JSON.stringify({ error: { message: out.msg || 'slow down' } }), { status: out.status })
    const text = JSON.stringify(out)
    if (String(url).includes('streamGenerateContent')) {
      // real Gemini streams Server-Sent Events in several chunks
      const half = Math.ceil(text.length / 2)
      const sse = [text.slice(0, half), text.slice(half)]
        .map((t, i) => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] }, ...(i ? { finishReason: 'STOP' } : {}) }] })}\r\n\r\n`).join('')
      return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 })
  }
  return calls
}

test('analyse: short chat sends the full transcript in one call', async () => {
  const calls = mockFetch(() => ({ title: 'x', people: [] }))
  const stats = computeStats(chat)
  const { report, coverage } = await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k' }, chat, stats, chatType: 'Crush', tone: 'honest' })
  assert.equal(calls.length, 1)
  assert.equal(coverage.mode, 'full')
  assert.equal(report.title, 'x')
  const user = calls[0].body.contents[0].parts[0].text
  assert.match(user, /message 1-0 about/)
  assert.match(user, /favourite person/)
})

test('analyse: quick mode is one request even for long chats; falls back to another model on 429', async () => {
  const big = { participants: ['A', 'B'], messages: [] }
  for (let i = 0; i < 12000; i++)
    big.messages.push({ ts: 1.7e12 + i * 600000, sender: i % 3 ? 'A' : 'B', text: `line ${i} ` + 'x'.repeat(30), type: 'text' })
  const stats = computeStats(big)
  const models = []
  mockFetch((body, n) => (n === 1 ? { status: 429 } : { title: 'quick' }))
  const origFetch = globalThis.fetch
  globalThis.fetch = (url, init) => { if (init?.body) models.push(url.match(/models\/([^:]+)/)[1]); return origFetch(url, init) }
  const progress = []
  const notes = []
  const out = await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k', shared: true }, chat: big, stats, chatType: 'Friend', tone: 'honest', onProgress: (p) => { notes.push(p); progress.push(p) } })
  assert.ok(progress.some((p) => /thinking|words/.test(p.label || '')), 'streaming progress reported')
  assert.equal(out.report.title, 'quick')
  assert.equal(out.coverage.mode, 'sampled')
  assert.equal(models.length, 2)
  assert.notEqual(models[0], models[1]) // switched model instead of waiting
  assert.equal(out.model, models[1])
  assert.ok(notes.some((p) => /switching/i.test(p.note || '')))
})

test('fitTranscript keeps recent messages and dates', async () => {
  const { fitTranscript } = await import('../src/lib/ai.js')
  const lines = []
  for (let d = 0; d < 400; d++) { lines.push(`--- day${d} ---`); for (let k = 0; k < 20; k++) lines.push(`10:0${k % 10} A: msg ${d}-${k} padding padding`) }
  const t = fitTranscript(lines, 40_000)
  assert.ok(t.sampled)
  assert.ok(t.text.length < 44_000)
  assert.match(t.text, /msg 399-19/)
  assert.match(t.text, /msg 0-/)
  assert.match(t.text, /lines skipped/)
  // every excerpt starts after a date header
  for (const part of t.text.split(/\[… \d+ lines skipped …\]\n/).slice(1)) assert.match(part, /^--- day/)
})

test('analyse: deep mode reads every part', async () => {
  const big = { participants: ['A', 'B'], messages: [] }
  for (let i = 0; i < 12000; i++)
    big.messages.push({ ts: 1.7e12 + i * 600000, sender: i % 3 ? 'A' : 'B', text: `line ${i} ` + 'x'.repeat(30), type: 'text' })
  const stats = computeStats(big)
  const calls = mockFetch((body) =>
    body.systemInstruction.parts[0].text.includes('analysing part') ? { summary: 'notes', key_moments: [] } : { title: 'final' })
  const out = await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k' }, chat: big, stats, chatType: 'Work', tone: 'honest', deep: true })
  assert.equal(out.coverage.mode, 'parts')
  assert.ok(out.coverage.parts >= 3)
  assert.equal(calls.length, out.coverage.parts + 1)
  assert.equal(out.report.title, 'final')
})

test('anonymise hides names inside messages and restores them', async () => {
  const { anonymise, deAnonymise } = await import('../src/lib/anonymise.js')
  const chat = {
    participants: ['Rahul Nair', 'സന്ദീപ്', 'Al'],
    messages: [
      { ts: 1, sender: 'Rahul Nair', text: 'സന്ദീപ് are you coming? @Rahul says hi. Rahulx is not a name', type: 'text' },
      { ts: 2, sender: 'Al', text: 'Also also Al', type: 'text' },
    ],
  }
  const { chat: a, alias } = anonymise(chat)
  assert.equal(a.messages[0].sender, 'Person A')
  assert.equal(a.messages[0].text, 'Person B are you coming? @Person A says hi. Rahulx is not a name')
  assert.equal(a.messages[1].text, 'Also also Person C') // 'Also' is not touched
  const back = deAnonymise({ s: 'Person A and Person B', scores: { 'Person C': 1 } }, alias)
  assert.deepEqual(back, { s: 'Rahul Nair and സന്ദീപ്', scores: { Al: 1 } })
})

test('normalizeReport survives junk output', async () => {
  const { normalizeReport } = await import('../src/lib/verify.js')
  const r = normalizeReport({ title: 42, people: [null, { name: 'A', green_flags: 'kind' }], who_cares_more: { scores: [{ name: 'A', score: 60 }] }, awards: 'x' })
  assert.equal(r.title, '42')
  assert.equal(r.people.length, 1)
  assert.deepEqual(r.people[0].green_flags, ['kind'])
  assert.deepEqual(r.who_cares_more.scores, { A: 60 })
  assert.deepEqual(r.awards, [])
  assert.equal(normalizeReport(null).title, 'The Verdict')
})

test('signals, streaks, silence, heatmap', () => {
  const text = [
    '01/03/2024, 09:00 - A: good morning!! 😂😂',
    '01/03/2024, 09:05 - B: hahaha love you',
    '02/03/2024, 22:00 - A: sorry, thank you so much',
    '03/03/2024, 23:00 - B: good night',
    '20/03/2024, 10:00 - A: hello?? miss you',
  ].join('\n')
  const s = computeStats(parseAny([{ name: 'c.txt', text }]))
  const A = s.participants.find((p) => p.name === 'A')
  const B = s.participants.find((p) => p.name === 'B')
  assert.deepEqual(A.signals, { laughs: 1, affection: 1, sorry: 1, thanks: 1, goodMorning: 1, goodNight: 0 })
  assert.deepEqual(B.signals, { laughs: 1, affection: 1, sorry: 0, thanks: 0, goodMorning: 0, goodNight: 1 })
  assert.equal(s.streak.len, 3)
  assert.equal(s.longestGap.brokenBy, 'A')
  assert.equal(s.heat.flat().reduce((a, b) => a + b, 0), 5)
})

test('reply buckets, vibe and stat awards', async () => {
  const { statAwards } = await import('../src/lib/stats.js')
  const lines = []
  for (let d = 1; d <= 20; d++) {
    lines.push(`${String(d).padStart(2, '0')}/03/2024, 23:58 - A: hey?? 😂 love it`)
    lines.push(`${String(d).padStart(2, '0')}/03/2024, 23:59 - A: you there?`)
    lines.push(`${String(d + 1).padStart(2, '0')}/03/2024, 01:30 - B: yeah sorry`)
  }
  const s = computeStats(parseAny([{ name: 'c.txt', text: lines.join('\n') }]))
  const B = s.participants.find((p) => p.name === 'B')
  assert.equal(B.replyBuckets.reduce((a, b) => a + b, 0), B.messages)
  assert.equal(B.replyBuckets[3], 20) // 91 minutes → 30m-2h
  assert.ok(s.vibe.length >= 1 && s.vibe[0].laughs > 0)
  const awards = statAwards(s)
  const by = Object.fromEntries(awards.map((a) => [a.id, a.name]))
  // awards are capped and spread across people, so check the ones present are right
  const expected = { chatter: 'A', speed: 'B', sorry: 'B', laugh: 'A' }
  assert.ok(!by.slow, 'no redundant "slowest" award in a 2-person chat')
  for (const a of awards) for (const b of awards) if (a !== b && a.id !== b.id) assert.ok(!(a.value === b.value && /replies in/.test(a.value)), 'no tie-looking awards')
  for (const [id, who] of Object.entries(expected)) if (by[id]) assert.equal(by[id], who, id)
  assert.ok(by.sorry && by.speed) // B's clear wins survive the cap
  assert.ok(new Set(awards.map((a) => a.name)).size === 2)
  assert.ok(awards.length <= 8)
  assert.equal(by.laugh, 'A')
})

test('prompt adapts to chat type, tone and question; new fields normalize', async () => {
  const { normalizeReport } = await import('../src/lib/verify.js')
  const calls = mockFetch(() => ({ title: 't' }))
  const stats = computeStats(chat)
  await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k' }, chat, stats, chatType: 'Crush', tone: 'savage', focus: 'does he like me?' })
  const sys = calls[0].body.systemInstruction.parts[0].text
  assert.match(sys, /Are they into it\?/)
  assert.match(sys, /SAVAGE ROAST/)
  assert.match(sys, /"answer"/)
  assert.match(sys, /who is more into it/)
  assert.match(sys, /CASUAL/)
  assert.match(sys, /No report-speak/)
  calls.length = 0
  await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k' }, chat, stats, chatType: 'Work', tone: 'wholesome' })
  const sys2 = calls[0].body.systemInstruction.parts[0].text
  assert.match(sys2, /Team performance review/)
  assert.match(sys2, /WHOLESOME/)
  assert.doesNotMatch(sys2, /"answer"/)

  const r = normalizeReport({
    answer: 'Yes.', insights: ['plain string', { emoji: '🌙', text: 'night texts' }],
    special: { title: 'X', items: [{ label: 'Interest', name: 'A', score: '140' }, { value: 'v' }, null], advice: 'go' },
    most_likely_to: [{ name: 'A', thing: 'Most likely to reply late' }],
    what_changed: [{ era: 'The Era', period: 'Jan' }],
    people: [{ name: 'A', one_liner: 'zing' }],
  })
  assert.equal(r.answer, 'Yes.')
  assert.equal(r.insights.length, 2)
  assert.equal(r.special.items[0].score, 100)
  assert.equal(r.special.items[1].score, null)
  assert.equal(r.most_likely_to[0].thing, 'reply late')
  assert.equal(r.what_changed[0].era, 'The Era')
  assert.equal(r.people[0].one_liner, 'zing')
})

test('minute-precision exports: same-minute replies are "< 1m", not 0, and still earn effort credit', async () => {
  const { formatReply } = await import('../src/lib/stats.js')
  const lines = []
  for (let i = 0; i < 40; i++) {
    lines.push(`01/03/2024, 10:${String(i).padStart(2, '0')} - A: q${i}`)
    lines.push(`01/03/2024, 10:${String(i).padStart(2, '0')} - B: same-minute reply ${i}`) // B always replies instantly
  }
  const chat = parseAny([{ name: 'c.txt', text: lines.join('\n') }])
  assert.equal(chat.precision, 60000)
  const s = computeStats(chat)
  const A = s.participants.find((p) => p.name === 'A')
  const B = s.participants.find((p) => p.name === 'B')
  assert.equal(B.medianReplyMs, 30000)
  assert.equal(formatReply(B.medianReplyMs, s.precision), '< 1m')
  assert.equal(formatReply(A.medianReplyMs, s.precision), '1m')
  assert.ok(B.effort > 0)

  // iOS exports have seconds: keep exact values
  const ios = parseAny([{ name: 'c.txt', text: '[01/03/2024, 10:00:00] A: hi\n[01/03/2024, 10:00:12] B: yo\n[01/03/2024, 10:00:40] A: ok' }])
  assert.equal(ios.precision, 1000)
  assert.equal(computeStats(ios).participants.find((p) => p.name === 'B').medianReplyMs, 12000)
})

test('moments, catchphrases, then-vs-now, perspective and courtroom reach the prompt', async () => {
  const { normalizeReport } = await import('../src/lib/verify.js')
  const lines = []
  const day = (d) => { const x = new Date(2024, 0, 1 + d); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}` }
  for (let d = 0; d < 200; d++) {
    if (d > 60 && d < 100) continue // a 40-day silence
    lines.push(`${day(d)}, 21:00 - Anu: ${d === 0 ? 'hey stranger' : d < 30 ? 'good night ❤️ see you tomorrow' : 'ok see you tomorrow'}`)
    lines.push(`${day(d)}, 21:05 - Rahul: ${d === 100 ? 'so we are just not talking now?' : 'haha see you tomorrow'}`)
  }
  const chat = parseAny([{ name: 'c.txt', text: lines.join('\n') }])
  const s = computeStats(chat)
  assert.equal(s.moments.first.text, 'hey stranger')
  assert.equal(s.moments.firstLove[0].sender, 'Anu')
  assert.equal(s.moments.breaker.text, 'ok see you tomorrow') // Anu sends first that day
  assert.ok(s.catchphrases.find((c) => c.name === 'Rahul').phrases.some(([k]) => k === 'haha see you tomorrow'))
  const then = s.thenNow.then.people.find((p) => p.name === 'Anu')
  const now = s.thenNow.now.people.find((p) => p.name === 'Anu')
  assert.ok(then.goodNights > 20 && now.goodNights === 0)

  const calls = mockFetch(() => ({ title: 't' }))
  await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k' }, chat, stats: s, chatType: 'Friend', tone: 'honest', me: 'Anu' })
  const sys = calls[0].body.systemInstruction.parts[0].text
  const user = calls[0].body.contents[0].parts[0].text
  assert.match(sys, /the person reading this is "Anu"/)
  assert.match(sys, /Receipts rule/)
  assert.match(sys, /"charge"/)
  assert.match(sys, /then_vs_now/)
  assert.match(user, /First message ever — Anu/)
  assert.match(user, /Then vs now/)
  assert.match(user, /Catchphrases/)

  const r = normalizeReport({ people: [{ name: 'Anu', charge: 'Ghosting', charge_receipt: '40 days', defence: 'came back', sentence: 'reply daily' }], most_likely_to: [{ name: 'Anu', thing: 'x', receipt: 'y' }], then_vs_now: 'less' })
  assert.equal(r.people[0].charge, 'Ghosting')
  assert.equal(r.most_likely_to[0].receipt, 'y')
  assert.equal(r.then_vs_now, 'less')
})

test('Gemini: live model list is ranked, retired/odd models skipped, and the real error is reported', async () => {
  const { rankGeminiModels } = await import('../src/lib/ai.js')
  const ranked = rankGeminiModels(['gemini-2.5-pro', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-image', 'gemini-3.9-flash-preview'])
  assert.deepEqual(ranked.slice(0, 4), ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'])
  assert.ok(!ranked.some((n) => /tts|image|pro/.test(n)))

})

test('Gemini free limits: daily-exhausted models are remembered, minute limits wait once, real reason shown', async () => {
  const store = {}
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: (k) => { delete store[k] } }
  const { nextPacificMidnight } = await import('../src/lib/ai.js')
  const until = nextPacificMidnight(Date.UTC(2026, 11, 16, 9, 0)) // 1:00 PT
  assert.equal(new Date(until).toISOString(), '2026-12-17T08:00:00.000Z') // next midnight PST = 08:00 UTC

  // 1) first model's daily quota is gone → switch, and remember it
  const seen = []
  mockFetch((body, n) => (n === 1 ? { status: 429, msg: 'Quota exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier, limit: 20' } : { title: 'ok' }))
  const orig = globalThis.fetch
  globalThis.fetch = (url, init) => { if (init?.body) seen.push(url.match(/models\/([^:]+)/)[1]); return orig(url, init) }
  const cfg = { provider: 'gemini', apiKey: 'k', shared: true, model: 'gemini-3.8-flash' }
  const r1 = await analyse({ punch: false, cfg, chat, stats: computeStats(chat), chatType: 'Friend', tone: 'honest' })
  assert.equal(r1.report.title, 'ok')
  assert.equal(seen[0], 'gemini-3.8-flash')
  assert.notEqual(seen[1], 'gemini-3.8-flash')
  const saved = JSON.parse(store['chatverdict.exhaustedModels'])
  const entry = Object.entries(saved).find(([k]) => k.endsWith(':gemini-3.8-flash'))
  assert.ok(entry && entry[1] > Date.now())
  assert.ok(!Object.keys(saved).some((k) => k.includes('k:') && k.startsWith('k'))) // the key itself is never stored

  // 2) next run skips the exhausted model entirely
  seen.length = 0
  mockFetch(() => ({ title: 'ok2' }))
  globalThis.fetch = ((o) => (url, init) => { if (init?.body) seen.push(url.match(/models\/([^:]+)/)[1]); return o(url, init) })(globalThis.fetch)
  await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k', shared: true, model: 'gemini-3.8-flash' }, chat, stats: computeStats(chat), chatType: 'Friend', tone: 'honest' })
  assert.equal(seen.length, 1)
  assert.notEqual(seen[0], 'gemini-3.8-flash')

  // 2b) a NEW key (different project) is not affected by the old key's memory
  seen.length = 0
  await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'brand-new-key', shared: true, model: 'gemini-3.8-flash' }, chat, stats: computeStats(chat), chatType: 'Friend', tone: 'honest' })
  assert.equal(seen[0], 'gemini-3.8-flash')

  // 3) everything out for the day → clear message with Google's reason, no waiting
  mockFetch(() => ({ status: 429, msg: 'RequestsPerDay limit: 500' }))
  const t0 = Date.now()
  const err = await analyse({ punch: false, cfg: { provider: 'gemini', apiKey: 'k', shared: true }, chat, stats: computeStats(chat), chatType: 'Friend', tone: 'honest' }).catch((e) => e)
  assert.match(err.message, /used up today's free AI requests/)
  assert.match(err.detail, /Google said: RequestsPerDay/)
  assert.deepEqual(err.actions, ['ownKey'])
  assert.ok(Date.now() - t0 < 3000)
  delete globalThis.localStorage
})

test('classifyError reads Gemini error details (the generic "exceeded your current quota" case)', async () => {
  const { classifyError } = await import('../src/lib/ai.js')
  const generic = 'You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits.'
  const withDetails = (quotaId, quotaValue = '5', retryDelay = '33s') => ({
    error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: generic, details: [
      { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId, quotaValue }] },
      { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay },
    ] },
  })
  const perMin = classifyError(429, withDetails('GenerateRequestsPerMinutePerProjectPerModel-FreeTier'))
  assert.equal(perMin.kind, 'minute')
  assert.equal(perMin.retryAfter, 33)
  assert.ok(!/For more information/.test(perMin.raw))
  assert.equal(classifyError(429, withDetails('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '20', '19000s')).kind, 'day')
  assert.equal(classifyError(429, withDetails('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '0')).kind, 'nofree')
  assert.equal(classifyError(429, [{ error: { message: generic, details: [{ violations: [{ quotaId: 'X-PerDay' }] }] } }]).kind, 'day') // streaming array form
  assert.equal(classifyError(400, { error: { message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } }).kind, 'auth')
  assert.equal(classifyError(400, { error: { message: 'User location is not supported for the API use.' } }).kind, 'region')
  assert.equal(classifyError(503, { error: { message: 'The model is overloaded. Please try again later.' } }).kind, 'overloaded')
  assert.equal(classifyError(429, { error: { message: 'You exceeded your current quota', type: 'insufficient_quota' } }).kind, 'billing') // OpenAI
  assert.equal(classifyError(400, { error: { message: 'The input token count exceeds the maximum number of tokens allowed' } }).kind, 'toolong')
})

test('free-mode deep read is paced and capped', async () => {
  const big = { participants: ['A', 'B'], messages: [] }
  for (let i = 0; i < 12000; i++)
    big.messages.push({ ts: 1.7e12 + i * 600000, sender: i % 3 ? 'A' : 'B', text: `line ${i} ` + 'x'.repeat(30), type: 'text' })
  const times = []
  mockFetch((body) => { times.push(Date.now()); return body.systemInstruction.parts[0].text.includes('analysing part') ? { summary: 'n' } : { title: 'deep-free' } })
  const ai = await import('../src/lib/ai.js')
  const notes = []
  const cfg = { provider: 'gemini', apiKey: 'paced-key', shared: true }
  // shrink the pacing gap for the test
  const orig = Date.now
  let fake = orig()
  Date.now = () => fake
  const realSetTimeout = globalThis.setTimeout
  globalThis.setTimeout = (fn, ms) => { fake += ms; return realSetTimeout(fn, 0) }
  try {
    const out = await ai.analyse({ punch: false, cfg, chat: big, stats: computeStats(big), chatType: 'Work', tone: 'honest', deep: true, onProgress: (p) => notes.push(p) })
    assert.equal(out.report.title, 'deep-free')
    assert.equal(out.coverage.mode, 'parts')
    for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 12_000, 'requests spaced ≥12s')
    assert.ok(notes.some((p) => /Pacing requests/.test(p.note || '')))
  } finally {
    Date.now = orig
    globalThis.setTimeout = realSetTimeout
  }
})

test('punch-up editor: rewrites only text, keeps quotes/scores/names, falls back safely', async () => {
  const { mergeEdits } = await import('../src/lib/ai.js')
  const base = {
    title: 'A chat', vibe: 'They talk a lot.', final_verdict: 'It is fine.',
    who_cares_more: { winner: 'Anu', scores: { Anu: 60, Rahul: 40 }, explanation: 'Anu starts more chats.', evidence: [{ quote: 'hey stranger', sender: 'Anu' }] },
    people: [{ name: 'Anu', archetype: 'The Talker', verdict: 'Talks a lot.', one_liner: 'Talks.', evidence: [{ quote: 'hey stranger', sender: 'Anu' }] }],
    insights: [{ emoji: '🌙', text: 'Late texts happen.' }],
    best_moment: { quote: 'hey stranger', why: 'first' },
  }
  const edits = {
    title: 'The Hey Stranger Files', vibe: 'Anu talks, Rahul nods — in text form.', final_verdict: 'x'.repeat(5000), // too long → ignored
    who_cares_more: { explanation: 'Anu starts 6 out of 10 chats. Rahul RSVPs.' },
    people: [{ archetype: 'The Opening Act', verdict: 'Anu is the group chat\'s alarm clock.', one_liner: '', name: 'HACKED' }],
    insights: ['After 11pm Anu gets philosophical.', 'extra item'], // wrong length → ignored
  }
  const out = mergeEdits(base, edits)
  assert.equal(out.title, 'The Hey Stranger Files')
  assert.equal(out.final_verdict, 'It is fine.')
  assert.equal(out.who_cares_more.explanation, 'Anu starts 6 out of 10 chats. Rahul RSVPs.')
  assert.equal(out.people[0].archetype, 'The Opening Act')
  assert.equal(out.people[0].one_liner, 'Talks.') // empty edit ignored
  assert.equal(out.people[0].name, 'Anu') // names never editable
  assert.equal(out.insights[0].text, 'Late texts happen.')
  assert.deepEqual(out.who_cares_more.scores, base.who_cares_more.scores)
  assert.equal(out.people[0].evidence[0].quote, 'hey stranger')
  assert.equal(base.title, 'A chat') // original untouched

  // full flow: second call is the editor, on a non-lite model, with higher temperature
  const calls = mockFetch((body) => body.systemInstruction.parts[0].text.includes('head writer')
    ? { title: 'Punched!', vibe: 'Way funnier vibe.' }
    : { title: 'Plain', vibe: 'Plain vibe.', people: [] })
  const r = await analyse({ cfg: { provider: 'gemini', apiKey: 'punch-key', shared: true }, chat, stats: computeStats(chat), chatType: 'Friend', tone: 'savage' })
  assert.equal(r.report.title, 'Punched!')
  assert.equal(calls.length, 2)
  assert.ok(!/lite/.test(calls[1].url))
  assert.equal(calls[1].body.generationConfig.temperature, 0.95)
  assert.equal(calls[0].body.generationConfig.temperature, 0.85)

  // editor failing → original report, no error
  mockFetch((body) => body.systemInstruction.parts[0].text.includes('head writer') ? { status: 500 } : { title: 'Plain' })
  const r2 = await analyse({ cfg: { provider: 'gemini', apiKey: 'punch-key-2', shared: true }, chat, stats: computeStats(chat), chatType: 'Friend', tone: 'savage' })
  assert.equal(r2.report.title, 'Plain')
})
