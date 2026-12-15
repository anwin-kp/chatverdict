import { useEffect, useRef, useState } from 'react'
import { analyse, CHAT_TYPES, TONES, PROVIDERS, SHARED, sharedAvailable } from './lib/ai.js'
import { computeStats } from './lib/stats.js'
import { verifyReport } from './lib/verify.js'
import { readChatFiles, titleFromFileName } from './lib/loadFile.js'
import { loadSettings, saveSettings } from './lib/settings.js'
import { SAMPLE_CHAT } from './lib/sampleChat.js'
import Upload from './components/Upload.jsx'
import StatsView from './components/StatsView.jsx'
import ReportView from './components/ReportView.jsx'
import Settings from './components/Settings.jsx'
import Loader from './components/Loader.jsx'
import { anonymise, deAnonymise } from './lib/anonymise.js'

// Parse off the main thread; fall back to the main thread on browsers without module workers.
async function parseDirect(files) {
  const { parseAny } = await import('./lib/parsers.js')
  const chat = parseAny(files)
  return { chat, stats: computeStats(chat) }
}

function parseInWorker(files, onStage) {
  return new Promise((resolve, reject) => {
    let w
    let heard = false
    try {
      w = new Worker(new URL('./lib/worker.js', import.meta.url), { type: 'module' })
    } catch {
      parseDirect(files).then(resolve, reject)
      return
    }
    w.onmessage = (e) => {
      heard = true
      const d = e.data
      if (d.stage) onStage(d.stage)
      if (d.error) { w.terminate(); reject(new Error(d.error)) }
      if (d.done) { w.terminate(); resolve(d) }
    }
    w.onerror = (e) => {
      w.terminate()
      if (!heard) parseDirect(files).then(resolve, reject)
      else reject(new Error(e.message || 'Could not read this file.'))
    }
    w.postMessage({ files })
  })
}

export default function App() {
  const [data, setData] = useState(null) // { chat, stats }
  const [title, setTitle] = useState(null)
  const [error, setError] = useState('')
  const [parsing, setParsing] = useState('')
  const [settings, setSettings] = useState(loadSettings)
  const [showSettings, setShowSettings] = useState(false)
  const [chatType, setChatType] = useState(CHAT_TYPES[0])
  const [tone, setTone] = useState('honest')
  const [focus, setFocus] = useState('')
  const [report, setReport] = useState(null)
  const [progress, setProgress] = useState(null)
  const [deep, setDeep] = useState(false)
  const [threads, setThreads] = useState(null)
  const abortRef = useRef(null)

  useEffect(() => saveSettings(settings), [settings])

  const load = async (files, name) => {
    setError(''); setReport(null); setParsing('Opening file…')
    try {
      const { chat, stats } = await parseInWorker(files, setParsing)
      setData({ chat, stats })
      setTitle(name || chat.title || null)
      setChatType(chat.participants.length > 2 ? 'Friend group' : 'Friend')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setError(e.message)
    } finally {
      setParsing('')
    }
  }

  const onFiles = async (fileList) => {
    try {
      const list = [...fileList]
      const size = list.reduce((s, f) => s + f.size, 0)
      if (size > 500e6) throw new Error('That file is over 500 MB. Export the chat "Without media" — it will be a few MB.')
      setParsing('Opening file…')
      const files = await readChatFiles(list)
      if (files.threads) { setParsing(''); setThreads(files.threads); return }
      await load(files, titleFromFileName(files[0].name) || titleFromFileName(list[0]?.name))
    } catch (e) {
      setParsing(''); setError(e.message)
    }
  }

  const generate = async () => {
    const provider = settings.provider
    const own = !!settings.keys[provider] || provider === 'custom'
    if (!own && !sharedAvailable()) { setShowSettings(true); return }
    const cfg = own
      ? { provider, apiKey: settings.keys[provider], model: settings.models[provider], baseUrl: settings.baseUrl }
      : { provider: 'gemini', apiKey: SHARED.apiKey, proxyUrl: SHARED.proxyUrl, model: SHARED.model, shared: true }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setError('')
    setProgress({ pct: 5, label: 'Preparing the chat…', started: Date.now() })
    try {
      let source = data.chat
      let alias = null
      if (settings.anonymise) ({ chat: source, alias } = anonymise(data.chat))
      const stats = alias ? computeStats(source) : data.stats
      const { report: raw, coverage, model } = await analyse({
        cfg,
        chat: source, stats, chatType, tone, focus, deep,
        signal: ctrl.signal,
        onProgress: (p) => setProgress((old) => ({ ...old, ...p, note: p.note ?? (p.label ? '' : old?.note) })),
      })
      setProgress((o) => ({ ...o, pct: 95, label: 'Fact-checking quotes against your chat…', note: '' }))
      let r = verifyReport(raw, source.messages, source.participants)
      if (alias) r = deAnonymise(r, alias)
      r._meta = { coverage, model: model || cfg.model || PROVIDERS[cfg.provider].defaultModel, provider: cfg.shared ? 'free shared key' : PROVIDERS[cfg.provider].label, tone, chatType }
      setReport(r)
      setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message)
    } finally {
      setProgress(null)
      abortRef.current = null
    }
  }

  const reset = () => {
    abortRef.current?.abort()
    setData(null); setReport(null); setError(''); setFocus(''); setTitle(null)
  }

  const stats = data?.stats
  const ownKey = !!settings.keys[settings.provider] || settings.provider === 'custom'
  const keyReady = ownKey || sharedAvailable()

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={reset}><span className="logo">⚖️</span> ChatVerdict</button>
        <button className={`ghost pill ${keyReady ? 'ok' : ''}`} onClick={() => setShowSettings(true)}>
          {ownKey ? `● ${PROVIDERS[settings.provider].label}` : keyReady ? '✨ Free mode' : '🔑 Add API key'}
        </button>
      </header>

      {!data && (
        <Upload
          onFiles={onFiles}
          onSample={() => load([{ name: 'sample.txt', text: SAMPLE_CHAT }], 'Maya & Leo (demo)')}
          error={error}
          parsing={parsing}
          threads={threads}
          onPickThread={(t) => { setThreads(null); load(t.files, t.title) }}
        />
      )}

      {data && stats && (
        <main className="content">
          <section className="card hero-mini fade-in">
            <div>
              <span className="badge">{data.chat.source}</span>
              <h1>{title || stats.participants.slice(0, 4).map((p) => p.name).join(' & ')}{stats.participants.length > 4 ? ' & co' : ''}</h1>
              <p className="muted">
                {stats.total.toLocaleString()} messages · {new Date(stats.first).toLocaleDateString()} → {new Date(stats.last).toLocaleDateString()}
              </p>
            </div>
            <button className="ghost" onClick={reset}>New chat</button>
          </section>

          <StatsView stats={stats} />

          <section className="card fade-in" id="verdict-form">
            <h2>Get the verdict</h2>
            {!ownKey && keyReady && (
              <p className="note small">
                ✨ Free mode — no key needed. Your chat is sent to Google Gemini's free tier, where Google may use it to improve its products; keep "Hide names" on, or{' '}
                <button className="link" onClick={() => setShowSettings(true)}>use your own key</button> for more privacy and no shared limits.
              </p>
            )}
            <p className="muted small">
              The Judge reads the <b>whole</b> chat (long chats are read in parts), sticks to the real numbers above, and every quote is fact-checked against your messages.
            </p>
            <div className="field-row">
              <label>
                What is this chat?
                <select value={chatType} onChange={(e) => setChatType(e.target.value)}>
                  {CHAT_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <div className="label">
                Tone
                <div className="seg">
                  {Object.keys(TONES).map((t) => (
                    <button key={t} className={tone === t ? 'active' : ''} onClick={() => setTone(t)} type="button">
                      {t === 'savage' ? '🔥 Savage' : t === 'honest' ? '🎯 Honest' : '🫶 Wholesome'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <label>
              Anything specific you want to know? <span className="muted">(optional)</span>
              <input value={focus} onChange={(e) => setFocus(e.target.value)} maxLength={200}
                placeholder="e.g. Does she actually like me? Who's the funniest in the group?" />
            </label>
            {stats.total > 3000 && (
              <label className="check">
                <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} />
                <span>
                  Deep read — the AI reads every single message in parts. More detailed, but takes a few minutes
                  {!ownKey ? ' and often hits free-mode limits (best with your own key)' : ''}. Off = quick verdict in under a minute.
                </span>
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={settings.anonymise} onChange={(e) => setSettings({ ...settings, anonymise: e.target.checked })} />
              <span>Hide names from the AI (sent as "Person A/B…", restored in your report)</span>
            </label>

            {progress ? (
              <Loader progress={progress} onCancel={() => abortRef.current?.abort()} />
            ) : (
              <button className="primary big" onClick={generate}>
                {report ? '↻ Generate again' : keyReady ? '⚖️ Get the verdict' : '🔑 Add a free API key to continue'}
              </button>
            )}
            {error && <p className="error">{error}</p>}
          </section>

          {report && <ReportView report={report} stats={stats} title={title} />}
        </main>
      )}

      {showSettings && <Settings settings={settings} onChange={setSettings} onClose={() => setShowSettings(false)} />}

      <footer className="footer">
        Free &amp; open source · No servers, no tracking, no analytics · Chats go only to the AI provider you use ·{' '}
        <a href="https://github.com/anwin-kp/chatverdict" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
    </div>
  )
}
