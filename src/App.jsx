import { useEffect, useMemo, useRef, useState } from 'react'
import { analyse, ask, LANGUAGES, CHAT_TYPES, TONES, PROVIDERS, SHARED, sharedAvailable } from './lib/ai.js'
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
import ErrorBox from './components/ErrorBox.jsx'
import { anonymise, deAnonymise } from './lib/anonymise.js'
import AskJudge from './components/AskJudge.jsx'
import { loadHistory, saveToHistory, removeFromHistory, historyEnabled, setHistoryEnabled } from './lib/history.js'

const RANGES = { all: ['All time', Infinity], '1y': ['Last year', 365], '6m': ['6 months', 182], '3m': ['3 months', 91], '1m': ['Last month', 30] }

// Keeps only messages from the last `days` days of the chat.
function sliceChat(chat, days) {
  if (!Number.isFinite(days)) return chat
  const from = chat.messages[chat.messages.length - 1].ts - days * 864e5
  const messages = chat.messages.filter((m) => m.ts >= from)
  const counts = {}
  for (const m of messages) counts[m.sender] = (counts[m.sender] || 0) + 1
  return { ...chat, messages, participants: Object.keys(counts).sort((a, b) => counts[b] - counts[a]) }
}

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
  const [language, setLanguage] = useState(() => { try { return localStorage.getItem('chatverdict.lang') || 'English' } catch { return 'English' } })
  useEffect(() => { try { localStorage.setItem('chatverdict.lang', language) } catch { /* ignore */ } }, [language])
  const [focus, setFocus] = useState('')
  const [report, setReport] = useState(null)
  const [progress, setProgress] = useState(null)
  const [deep, setDeep] = useState(false)
  const [me, setMe] = useState('')
  const [threads, setThreads] = useState(null)
  const [range, setRange] = useState('all')
  const [history, setHistory] = useState(loadHistory)
  const [historyOn, setHistoryOn] = useState(historyEnabled)
  const [viewing, setViewing] = useState(null)
  const [ctaVisible, setCtaVisible] = useState(false)
  const abortRef = useRef(null)
  const lastRun = useRef(null)

  useEffect(() => saveSettings(settings), [settings])

  // "Install app" prompt (Android/desktop Chrome)
  const [installEvt, setInstallEvt] = useState(null)
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setInstallEvt(e) }
    window.addEventListener('beforeinstallprompt', on)
    window.addEventListener('appinstalled', () => setInstallEvt(null))
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])
  const install = async () => {
    if (!installEvt) return
    installEvt.prompt()
    await installEvt.userChoice.catch(() => {})
    setInstallEvt(null)
  }

  // A chat shared into the installed app (WhatsApp → Share → ChatVerdict)
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('shared') || !('caches' in window)) return
    window.history.replaceState(null, '', location.pathname)
    ;(async () => {
      try {
        const cache = await caches.open('cv-share')
        const keys = await cache.keys()
        const files = []
        for (const k of keys) {
          const res = await cache.match(k)
          const name = decodeURIComponent(res.headers.get('x-name') || 'chat.txt')
          files.push(new File([await res.blob()], name, { type: res.headers.get('content-type') || '' }))
          await cache.delete(k)
        }
        if (files.length) onFiles(files)
        else setError('Nothing was shared. In WhatsApp: Export chat → Without media → share to ChatVerdict.')
      } catch (e) {
        setError('Could not open the shared chat: ' + e.message)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = async (files, name) => {
    setError(''); setReport(null); setParsing('Opening file…')
    try {
      const { chat, stats } = await parseInWorker(files, setParsing)
      setData({ chat, stats })
      setRange('all')
      setMe('')
      setViewing(null)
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

  // The chat/stats currently in view (whole chat or a recent time range)
  const view = useMemo(() => {
    if (!data) return null
    if (range === 'all') return data
    const chat = sliceChat(data.chat, RANGES[range][1])
    return chat.messages.length ? { chat, stats: computeStats(chat) } : data
  }, [data, range])

  const makeCfg = () => {
    const provider = settings.provider
    const own = !!settings.keys[provider] || provider === 'custom'
    if (!own && !sharedAvailable()) return null
    return own
      ? { provider, apiKey: settings.keys[provider], model: settings.models[provider], baseUrl: settings.baseUrl }
      : { provider: 'gemini', apiKey: SHARED.apiKey, proxyUrl: SHARED.proxyUrl, model: SHARED.model, shared: true }
  }

  const generate = async () => {
    const cfg = makeCfg()
    if (!cfg) { setShowSettings(true); return }
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setError('')
    setProgress({ pct: 5, label: 'Preparing the chat…', started: Date.now() })
    try {
      let source = view.chat
      let alias = null
      if (settings.anonymise) ({ chat: source, alias } = anonymise(view.chat))
      const stats = alias ? computeStats(source) : view.stats
      const meSent = me && alias ? alias[me] : me
      lastRun.current = { source, alias, stats, me: meSent }
      const { report: raw, coverage, model } = await analyse({
        cfg,
        chat: source, stats, chatType, tone, focus, deep: deep && !cfg.shared, language, me: meSent,
        signal: ctrl.signal,
        onProgress: (p) => setProgress((old) => ({ ...old, ...p, note: p.note ?? (p.label ? '' : old?.note) })),
      })
      setProgress((o) => ({ ...o, pct: 95, label: 'Fact-checking quotes against your chat…', note: '' }))
      let r = verifyReport(raw, source.messages, source.participants)
      if (alias) r = deAnonymise(r, alias)
      r._meta = { coverage, model: model || cfg.model || PROVIDERS[cfg.provider].defaultModel, provider: cfg.shared ? 'free shared key' : PROVIDERS[cfg.provider].label, tone, chatType, language, me, focus: focus.trim(), range: RANGES[range][0] }
      setReport(r)
      if (historyOn) {
        setHistory(saveToHistory({
          id: Date.now(),
          title: title || view.stats.participants.slice(0, 3).map((p) => p.name).join(' & '),
          created: Date.now(),
          source: data.chat.source,
          total: view.stats.total,
          people: view.stats.participants.slice(0, 12).map((p) => ({ name: p.name, effort: p.effort })),
          report: r,
        }))
      }
      setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (e) {
      if (e.name !== 'AbortError') setError({ message: e.message, detail: e.detail, actions: e.actions || ['retry'] })
    } finally {
      setProgress(null)
      abortRef.current = null
    }
  }

  // Buttons inside error messages
  const onErrorAction = (a) => {
    if (a === 'retry') generate()
    else if (a === 'ownKey') { setSettings((s) => ({ ...s, provider: 'gemini' })); setShowSettings(true) }
    else if (a === 'settings') setShowSettings(true)
    else if (a === 'shorter') { setRange('6m'); setReport(null); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    else if (a === 'quick') { setDeep(false); setError('') }
  }

  const onAsk = async (question, turns) => {
    const cfg = makeCfg()
    if (!cfg) { setShowSettings(true); throw new Error('Add an API key first.') }
    const run = lastRun.current
    const a = await ask({ cfg, chat: run.source, stats: run.stats, report, question, history: turns, tone, language, me: run.me })
    return run.alias ? deAnonymise(a, run.alias) : a
  }

  const reset = () => {
    abortRef.current?.abort()
    setData(null); setReport(null); setError(''); setFocus(''); setTitle(null); setViewing(null)
  }

  // Floating "Get the verdict" button while the form is off-screen
  useEffect(() => {
    const el = document.getElementById('verdict-form')
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setCtaVisible(!e.isIntersecting && e.boundingClientRect.top > 0))
    io.observe(el)
    return () => io.disconnect()
  }, [data, report])

  const stats = view?.stats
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

      {!data && viewing && (
        <main className="content">
          <section className="card hero-mini fade-in">
            <div>
              <span className="badge">Saved verdict · {new Date(viewing.created).toLocaleDateString()}</span>
              <h1>{viewing.title}</h1>
              <p className="muted">{viewing.total?.toLocaleString()} messages · {viewing.source}</p>
            </div>
            <button className="ghost" onClick={() => setViewing(null)}>← Back</button>
          </section>
          <ReportView report={viewing.report} stats={{ participants: viewing.people }} title={viewing.title} />
        </main>
      )}

      {!data && !viewing && history.length > 0 && !parsing && (
        <section className="card history fade-in">
          <div className="history-head">
            <h2>Your past verdicts</h2>
            <span className="muted small">Only saved on this phone</span>
          </div>
          {history.map((h) => (
            <div className="history-item" key={h.id}>
              <button className="history-open" onClick={() => setViewing(h)}>
                <b>{h.report?.title || h.title}</b>
                <span className="muted small">{h.title} · {new Date(h.created).toLocaleDateString()}</span>
              </button>
              <button className="ghost icon-btn" aria-label={`Delete ${h.title}`} onClick={() => setHistory(removeFromHistory(h.id))}>🗑</button>
            </div>
          ))}
        </section>
      )}

      {!data && !viewing && (
        <Upload
          onFiles={onFiles}
          onSample={() => load([{ name: 'sample.txt', text: SAMPLE_CHAT }], 'Maya & Leo (demo)')}
          error={error}
          parsing={parsing}
          threads={threads}
          onInstall={installEvt ? install : null}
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
            {data.stats.last - data.stats.first > 75 * 864e5 && (
              <div className="seg range" role="group" aria-label="Time range">
                {Object.entries(RANGES)
                  .filter(([, [, d]]) => !Number.isFinite(d) || (data.stats.last - data.stats.first) / 864e5 > d * 1.2)
                  .map(([k, [label]]) => (
                    <button key={k} className={range === k ? 'active' : ''} aria-pressed={range === k} onClick={() => { setRange(k); setReport(null) }}>{label}</button>
                  ))}
              </div>
            )}
          </section>

          <StatsView stats={stats} key={range} />

          <section className="card fade-in" id="verdict-form">
            <h2>Ready for the tea? ☕</h2>
            {!ownKey && keyReady && (
              <p className="note small">
                ✨ Free mode — no key needed. Heads up: your chat goes to Google's free Gemini, and Google may use it to improve its stuff. Keep "hide names" on, or{' '}
                <button className="link" onClick={() => setShowSettings(true)}>use your own key</button> for more privacy and no waiting.
              </p>
            )}
            <p className="muted small">
              The Judge reads your messages, sticks to the real numbers from {range === 'all' ? 'the whole chat' : 'this time range'}, and every quote gets fact-checked.
            </p>
            <div className="field-row">
              <label>
                Who's this chat with?
                <select value={chatType} onChange={(e) => setChatType(e.target.value)}>
                  {CHAT_TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <div className="label">
                Tone
                <div className="seg">
                  {Object.keys(TONES).map((t) => (
                    <button key={t} className={tone === t ? 'active' : ''} aria-pressed={tone === t} onClick={() => setTone(t)} type="button">
                      {t === 'savage' ? '🔥 Savage' : t === 'honest' ? '🎯 Honest' : '🫶 Wholesome'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <label>
              Which one is you?
              <select value={me} onChange={(e) => setMe(e.target.value)}>
                <option value="">Not in this chat / just looking</option>
                {stats.participants.slice(0, 30).map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
              </select>
            </label>
            <label>
              Spill it in
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {Object.keys(LANGUAGES).map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
            <label>
              Got a burning question? <span className="muted">(optional)</span>
              <input value={focus} onChange={(e) => setFocus(e.target.value)} maxLength={200}
                placeholder="does she actually like me?? who's the funniest one?" />
            </label>
            {stats.total > 3000 && ownKey && (
              <label className="check">
                <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} />
                <span>Deep read — the AI goes through literally every message. More detail, but it takes a few minutes and uses several requests. Leave it off for a quick one.</span>
              </label>
            )}
            {stats.total > 3000 && !ownKey && (
              <p className="muted small">🔍 Deep read (every single message) needs your own free key — free mode only allows a few requests a minute.</p>
            )}
            <label className="check">
              <input type="checkbox" checked={settings.anonymise} onChange={(e) => setSettings({ ...settings, anonymise: e.target.checked })} />
              <span>Hide real names from the AI (they become "Person A/B" and switch back in your report)</span>
            </label>

            {progress ? (
              <Loader progress={progress} onCancel={() => abortRef.current?.abort()} />
            ) : (
              <button className="primary big" onClick={generate}>
                {report ? '↻ Run it again' : keyReady ? '⚖️ Judge this chat' : '🔑 Add a free API key first'}
              </button>
            )}
            <ErrorBox error={error} onAction={onErrorAction} />
          </section>

          {report && <ReportView report={report} stats={stats} title={title} />}
          {report && lastRun.current && <AskJudge key={report._meta?.model + report.title} onAsk={onAsk} isGroup={stats.isGroup} onAction={onErrorAction} />}
        </main>
      )}

      {data && ctaVisible && !report && !progress && (
        <button className="primary fab" onClick={() => document.getElementById('verdict-form')?.scrollIntoView({ behavior: 'smooth' })}>
          ⚖️ Judge this chat
        </button>
      )}

      {showSettings && (
        <Settings
          settings={settings} onChange={setSettings} onClose={() => setShowSettings(false)}
          historyOn={historyOn}
          onHistory={(on) => { setHistoryEnabled(on); setHistoryOn(on); if (!on) setHistory([]) }}
        />
      )}

      <footer className="footer">
        Free &amp; open source · No servers, no tracking, no ads · Your chat only goes to the AI you pick ·{' '}
        <a href="https://github.com/anwin-kp/chatverdict" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
    </div>
  )
}
