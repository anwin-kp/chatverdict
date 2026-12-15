import { useEffect, useMemo, useState } from 'react'
import { parseWhatsApp } from './lib/parser.js'
import { computeStats } from './lib/stats.js'
import { buildTranscript } from './lib/sample.js'
import { buildPrompt, callModel, parseReport, CHAT_TYPES, TONES, PROVIDERS } from './lib/ai.js'
import { readChatFile, titleFromFileName } from './lib/loadFile.js'
import { loadSettings, saveSettings } from './lib/settings.js'
import { SAMPLE_CHAT } from './lib/sampleChat.js'
import Upload from './components/Upload.jsx'
import StatsView from './components/StatsView.jsx'
import ReportView from './components/ReportView.jsx'
import Settings from './components/Settings.jsx'

// Replace names with "Person A/B/…" before sending, then swap them back in the report.
function anonymise(chat) {
  const alias = {}
  chat.participants.forEach((p, i) => {
    alias[p] = `Person ${i < 26 ? String.fromCharCode(65 + i) : i + 1}`
  })
  return {
    alias,
    chat: {
      participants: chat.participants.map((p) => alias[p]),
      messages: chat.messages.map((m) => ({ ...m, sender: alias[m.sender] })),
    },
  }
}

function deAnonymise(obj, alias) {
  // Longest alias first so "Person 1" doesn't clobber "Person 12"
  const pairs = Object.entries(alias).sort((a, b) => b[1].length - a[1].length)
  const swap = (s) => pairs.reduce((acc, [real, fake]) => acc.split(fake).join(real), s)
  const walk = (v) => {
    if (typeof v === 'string') return swap(v)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, val]) => [swap(k), walk(val)]))
    return v
  }
  return walk(obj)
}

export default function App() {
  const [chat, setChat] = useState(null)
  const [title, setTitle] = useState(null)
  const [error, setError] = useState('')
  const [settings, setSettings] = useState(loadSettings)
  const [showSettings, setShowSettings] = useState(false)
  const [chatType, setChatType] = useState(CHAT_TYPES[0])
  const [tone, setTone] = useState('honest')
  const [focus, setFocus] = useState('')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => saveSettings(settings), [settings])

  const stats = useMemo(() => (chat ? computeStats(chat) : null), [chat])

  const openText = (text, name) => {
    setError('')
    setReport(null)
    try {
      const parsed = parseWhatsApp(text)
      setChat(parsed)
      setTitle(name)
      if (parsed.participants.length > 2) setChatType('Friend group')
    } catch (e) {
      setError(e.message)
    }
  }

  const onFile = async (file) => {
    try {
      const { text, fileName } = await readChatFile(file)
      openText(text, titleFromFileName(fileName) || titleFromFileName(file.name))
    } catch (e) {
      setError(e.message)
    }
  }

  const generate = async () => {
    const provider = settings.provider
    if (!settings.keys[provider] && provider !== 'custom') {
      setShowSettings(true)
      return
    }
    setLoading(true)
    setError('')
    try {
      let source = chat
      let alias = null
      if (settings.anonymise) ({ chat: source, alias } = anonymise(chat))
      const s = computeStats(source)
      const transcript = buildTranscript(source.messages)
      const prompt = buildPrompt({ stats: s, transcript, chatType, tone, focus })
      const text = await callModel(
        { provider, apiKey: settings.keys[provider], model: settings.models[provider], baseUrl: settings.baseUrl },
        prompt
      )
      let r = parseReport(text)
      if (alias) r = deAnonymise(r, alias)
      r._meta = { sampled: transcript.sampled, included: transcript.included, model: settings.models[provider] || PROVIDERS[provider].defaultModel, tone, chatType }
      setReport(r)
      setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 50)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setChat(null); setReport(null); setError(''); setFocus(''); setTitle(null)
  }

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={reset}>⚖️ ChatVerdict</button>
        <button className="ghost" onClick={() => setShowSettings(true)}>
          ⚙️ {settings.keys[settings.provider] ? PROVIDERS[settings.provider].label : 'Add API key'}
        </button>
      </header>

      {!chat && (
        <Upload onFile={onFile} onSample={() => openText(SAMPLE_CHAT, 'Maya & Leo (demo)')} error={error} />
      )}

      {chat && stats && (
        <main className="content">
          <section className="card hero-mini">
            <div>
              <h1>{title || stats.participants.map((p) => p.name).join(' & ')}</h1>
              <p className="muted">
                {stats.total.toLocaleString()} messages · {new Date(stats.first).toLocaleDateString()} →{' '}
                {new Date(stats.last).toLocaleDateString()}
              </p>
            </div>
            <button className="ghost" onClick={reset}>Upload another</button>
          </section>

          <StatsView stats={stats} />

          <section className="card">
            <h2>Get the verdict</h2>
            <p className="muted">
              Uses your own AI key. Your chat goes straight from this browser to {PROVIDERS[settings.provider].label} — no server in between.
            </p>
            <div className="field-row">
              <label>
                What is this chat?
                <select value={chatType} onChange={(e) => setChatType(e.target.value)}>
                  {CHAT_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label>
                Tone
                <select value={tone} onChange={(e) => setTone(e.target.value)}>
                  {Object.keys(TONES).map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
                </select>
              </label>
            </div>
            <label>
              Anything specific you want to know? (optional)
              <input
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="e.g. Does she actually like me? Who's the funniest in the group?"
                maxLength={200}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={settings.anonymise}
                onChange={(e) => setSettings({ ...settings, anonymise: e.target.checked })}
              />
              Replace names with "Person A/B…" before sending (names typed inside messages are not changed)
            </label>
            <button className="primary big" onClick={generate} disabled={loading}>
              {loading ? 'The Judge is reading every message…' : report ? 'Generate again' : '⚖️ Get the verdict'}
            </button>
            {error && <p className="error">{error}</p>}
          </section>

          {report && <ReportView report={report} stats={stats} title={title} />}
        </main>
      )}

      {showSettings && (
        <Settings settings={settings} onChange={setSettings} onClose={() => setShowSettings(false)} />
      )}

      <footer className="footer">
        Free &amp; open source · Your chat never touches our servers (there aren't any) ·{' '}
        <a href="https://github.com/" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
    </div>
  )
}
