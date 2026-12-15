import { useEffect, useRef, useState } from 'react'
import { PROVIDERS, listModels, sharedAvailable } from '../lib/ai.js'

export default function Settings({ settings, onChange, onClose, historyOn, onHistory }) {
  const [models, setModels] = useState([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [msg, setMsg] = useState('')
  const p = settings.provider
  const info = PROVIDERS[p]

  const set = (patch) => onChange({ ...settings, ...patch })
  const dialog = useRef(null)

  // Escape closes, background doesn't scroll, focus moves into the dialog
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.querySelector('select, input, button')?.focus()
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [])

  const load = async () => {
    setLoadingModels(true)
    setMsg('')
    try {
      const list = await listModels({ provider: p, apiKey: settings.keys[p], baseUrl: settings.baseUrl })
      setModels(list)
      setMsg(`${list.length} models found — start typing in the Model box to pick one.`)
    } catch (e) {
      setMsg(e.message)
    } finally {
      setLoadingModels(false)
    }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div ref={dialog} className="modal card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="AI settings">
        <div className="modal-head">
          <h2>AI settings</h2>
          <button className="ghost" onClick={onClose} aria-label="Close settings">✕</button>
        </div>

        {sharedAvailable() && (
          <div className="note small">✨ ChatVerdict works without a key using a free shared key. Add your own below if the shared one is busy — your key always takes priority.</div>
        )}

        <label>
          Provider
          <select value={p} onChange={(e) => { set({ provider: e.target.value }); setModels([]); setMsg('') }}>
            {Object.entries(PROVIDERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <p className="muted small">{info.note}</p>

        {p === 'custom' && (
          <label>
            Base URL
            <input
              value={settings.baseUrl}
              placeholder="https://api.groq.com/openai/v1"
              onChange={(e) => set({ baseUrl: e.target.value })}
            />
          </label>
        )}

        <label>
          API key {p === 'custom' && <span className="muted">(optional)</span>}
          <input
            type="password"
            autoComplete="off"
            value={settings.keys[p] || ''}
            placeholder="Paste your key"
            onChange={(e) => set({ keys: { ...settings.keys, [p]: e.target.value.trim() } })}
          />
        </label>
        {info.keyUrl && (
          <p className="small"><a href={info.keyUrl} target="_blank" rel="noreferrer">Get a {info.label} key →</a></p>
        )}

        <label>
          Model
          <div className="inline">
            <input
              list="model-list"
              value={settings.models[p] || ''}
              placeholder={info.defaultModel}
              onChange={(e) => set({ models: { ...settings.models, [p]: e.target.value.trim() } })}
            />
            <button className="ghost" onClick={load} disabled={loadingModels}>{loadingModels ? 'Checking…' : 'Check key & load models'}</button>
          </div>
          <datalist id="model-list">{models.map((m) => <option key={m} value={m} />)}</datalist>
        </label>
        {msg && <p className="muted small">{msg}</p>}

        <label className="check">
          <input type="checkbox" checked={settings.remember} onChange={(e) => set({ remember: e.target.checked })} />
          Remember my key on this device (stored in this browser's local storage)
        </label>

        <label className="check">
          <input type="checkbox" checked={!!historyOn} onChange={(e) => onHistory?.(e.target.checked)} />
          Save my verdicts on this device so I can open them later (unticking deletes them)
        </label>

        <div className="note small">
          🔒 Your key and chat are sent only to {info.label}, directly from your browser. ChatVerdict has no server and never sees them.
          Don't use a key on a shared computer unless you untick “Remember”.
        </div>

        <button className="primary" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
