import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseWhatsApp } from '../src/lib/parser.js'
import { computeStats } from '../src/lib/stats.js'
import { buildTranscript } from '../src/lib/sample.js'

const android = `12/31/23, 9:15 PM - Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them. Tap to learn more.
12/31/23, 9:15 PM - Anu: hey! happy new year eve 🎉
12/31/23, 9:20 PM - Rahul: haha same to you
what are you doing tonight?
1/1/24, 12:01 AM - Anu: <Media omitted>
1/1/24, 12:02 AM - Anu: you there?? 😅
1/1/24, 10:30 AM - Rahul: sorry slept early <This message was edited>
1/13/24, 3:00 PM - Rahul: This message was deleted`

const ios = `‎[31/12/2023, 21:15:32] Anu: ‎Messages and calls are end-to-end encrypted.
[31/12/2023, 21:15:40] Anu: hey
[31/12/2023, 21:16:02] Rahul: hi! 😊
[01/01/2024, 00:01:00] Anu: ‎image omitted
[13/01/2024, 15:00:00] Rahul: multi
line message`

const ambiguous24h = `01/02/2024, 10:00 - A: one
01/02/2024, 10:05 - B: two
02/02/2024, 09:00 - A: three
03/02/2024, 09:00 - B: four
04/02/2024, 09:00 - A: five`

test('parses Android 12h format with multi-line and system lines', () => {
  const r = parseWhatsApp(android)
  assert.equal(r.format, 'MDY')
  assert.equal(r.messages.length, 6)
  assert.deepEqual(r.participants.sort(), ['Anu', 'Rahul'])
  assert.match(r.messages[1].text, /what are you doing tonight\?/)
  assert.equal(r.messages[2].type, 'media')
  assert.equal(r.messages[4].edited, true)
  assert.equal(r.messages[4].text, 'sorry slept early')
  assert.equal(r.messages[5].type, 'deleted')
  assert.equal(new Date(r.messages[2].ts).getHours(), 0)
  assert.equal(new Date(r.messages[0].ts).getHours(), 21)
})

test('parses iOS bracket format', () => {
  const r = parseWhatsApp(ios)
  assert.equal(r.format, 'DMY')
  assert.equal(r.messages.length, 4) // encryption notice dropped
  assert.equal(r.messages.find((m) => m.type === 'media').sender, 'Anu')
  assert.equal(r.messages.at(-1).text, 'multi\nline message')
  assert.equal(new Date(r.messages.at(-1).ts).getMonth(), 0)
})

test('resolves ambiguous dates chronologically', () => {
  const r = parseWhatsApp(ambiguous24h)
  assert.equal(r.format, 'DMY')
  assert.equal(r.messages.length, 5)
})

test('stats and transcript', () => {
  const s = computeStats(parseWhatsApp(android))
  const anu = s.participants.find((p) => p.name === 'Anu')
  const rahul = s.participants.find((p) => p.name === 'Rahul')
  assert.equal(s.total, 6)
  assert.equal(anu.initiations, 1)
  assert.equal(rahul.initiations, 2) // 10:30 AM after 10h silence, and Jan 13
  assert.equal(anu.emojis, 2)
  assert.equal(anu.effort + rahul.effort, 100)

  const big = { messages: [], participants: ['A', 'B'] }
  for (let i = 0; i < 20000; i++)
    big.messages.push({ ts: 1e12 + i * 60000, sender: i % 2 ? 'A' : 'B', text: 'message number ' + i, type: 'text' })
  const t = buildTranscript(big.messages, 50_000)
  assert.ok(t.sampled)
  assert.ok(t.text.length <= 55_000)
  assert.match(t.text, /message number 0\b/)
  assert.match(t.text, /message number 19999\b/)
})

test('rejects non-chat text', () => {
  assert.throws(() => parseWhatsApp('hello world\nnot a chat'))
})
