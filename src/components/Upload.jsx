import { useRef, useState } from 'react'

const GUIDES = {
  android: {
    label: 'WhatsApp · Android',
    steps: [
      <>Open the chat → tap <b>⋮</b> (top right)</>,
      <><b>More</b> → <b>Export chat</b> → <b>Without media</b></>,
      <>Save the .txt (or send it to yourself), then upload it here</>,
    ],
  },
  ios: {
    label: 'WhatsApp · iPhone',
    steps: [
      <>Open the chat → tap the contact or group name</>,
      <>Scroll down → <b>Export Chat</b> → <b>Without Media</b></>,
      <><b>Save to Files</b>, then upload the .zip — no need to unzip</>,
    ],
  },
  telegram: {
    label: 'Telegram',
    steps: [
      <>On <b>Telegram Desktop</b>, open the chat → <b>⋮</b> → <b>Export chat history</b></>,
      <>Untick photos/videos, set format to <b>Machine-readable JSON</b></>,
      <>Upload the <b>result.json</b> file</>,
    ],
  },
  instagram: {
    label: 'Instagram',
    steps: [
      <>Accounts Centre → <b>Your information and permissions</b> → <b>Download your information</b></>,
      <>Choose <b>Messages</b> only, format <b>JSON</b>, then download when it's ready</>,
      <>Open <b>messages/inbox/&lt;chat&gt;</b> and upload all its <b>message_N.json</b> files</>,
    ],
  },
}

export default function Upload({ onFiles, onSample, error, parsing, threads, onPickThread, onInstall }) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)
  const [guide, setGuide] = useState('android')

  const onDrop = (e) => {
    e.preventDefault()
    setDrag(false)
    if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files)
  }

  return (
    <main className="content">
      <section className="hero fade-in">
        <div className="eyebrow">Free · Private · Open source</div>
        <h1>Who cares more?<br /><span className="grad">Let the Judge decide.</span></h1>
        <p className="lead">
          Upload a chat and get the real numbers, how things changed, and an honest AI verdict on everyone in it — with every quote fact-checked.
        </p>
      </section>

      <div
        className={`card drop fade-in ${drag ? 'drag' : ''} ${parsing ? 'busy' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => !parsing && input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
      >
        {parsing ? (
          <>
            <div className="spinner" />
            <strong>{parsing}</strong>
            <span className="muted small">Everything happens on your device</span>
          </>
        ) : (
          <>
            <div className="drop-icon">📂</div>
            <strong>Drop your chat export here</strong>
            <span className="muted">or tap to choose · WhatsApp .txt/.zip · Telegram/Instagram .json</span>
          </>
        )}
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept=".txt,.zip,.json,text/plain,application/zip,application/json"
        hidden
        aria-label="Chat export file"
        onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = '' }}
      />
      {error && <p className="error center fade-in">{error}</p>}

      {threads && (
        <section className="card fade-in">
          <h2>Which conversation?</h2>
          <p className="muted small">Your download has {threads.length} chats. Pick one — it's only read on this device.</p>
          <div className="thread-list">
            {threads.slice(0, 50).map((t, i) => (
              <button key={i} className="thread" onClick={() => onPickThread(t)}>
                <span>{t.title}</span><span className="muted small">{t.count.toLocaleString()} msgs</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="center row-btns">
        <button className="ghost" onClick={onSample} disabled={!!parsing}>✨ Try it with a demo chat</button>
        {onInstall && <button className="ghost" onClick={onInstall}>📲 Install app</button>}
      </div>
      {onInstall && (
        <p className="muted small center">Install it, then in WhatsApp tap <b>Export chat → Without media → ChatVerdict</b> — no file hunting.</p>
      )}

      <section className="card fade-in">
        <h2>How to export your chat</h2>
        <div className="tabs scroll-x">
          {Object.entries(GUIDES).map(([k, g]) => (
            <button key={k} className={guide === k ? 'active' : ''} aria-pressed={guide === k} onClick={() => setGuide(k)}>{g.label}</button>
          ))}
        </div>
        <ol className="steps">
          {GUIDES[guide].steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      </section>

      <section className="grid3">
        <div className="card mini fade-in"><b>🔒 Private by design</b><p className="muted">Reading and stats run on your device. There's no server — nothing is uploaded to us.</p></div>
        <div className="card mini fade-in"><b>🎯 Built for accuracy</b><p className="muted">The AI reads the entire chat, must agree with the real numbers, and made-up quotes are removed.</p></div>
        <div className="card mini fade-in"><b>🫶 Be kind</b><p className="muted">Chats include other people's messages. Ask before you analyse a chat you share with someone.</p></div>
      </section>
    </main>
  )
}
