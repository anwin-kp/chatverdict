import { useRef, useState } from 'react'

export default function Upload({ onFile, onSample, error }) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)
  const [os, setOs] = useState('android')

  const onDrop = (e) => {
    e.preventDefault()
    setDrag(false)
    const f = e.dataTransfer.files?.[0]
    if (f) onFile(f)
  }

  return (
    <main className="content">
      <section className="hero">
        <h1>Who cares more?<br /><span className="grad">Let the Judge decide.</span></h1>
        <p className="lead">
          Upload a WhatsApp chat and get the stats, what changed over time, and a brutally honest AI verdict on everyone in it.
          Free, open source, and private — it all runs in your browser.
        </p>
      </section>

      <section
        className={`card drop ${drag ? 'drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
      >
        <div className="drop-icon">📂</div>
        <strong>Drop your chat export here</strong>
        <span className="muted">or tap to choose a .txt or .zip file</span>
        <input
          ref={input}
          type="file"
          accept=".txt,.zip,text/plain,application/zip"
          hidden
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />
      </section>
      {error && <p className="error center">{error}</p>}

      <div className="center">
        <button className="ghost" onClick={onSample}>✨ Try it with a demo chat</button>
      </div>

      <section className="card">
        <h2>How to export a WhatsApp chat</h2>
        <div className="tabs">
          <button className={os === 'android' ? 'active' : ''} onClick={() => setOs('android')}>Android</button>
          <button className={os === 'ios' ? 'active' : ''} onClick={() => setOs('ios')}>iPhone</button>
        </div>
        {os === 'android' ? (
          <ol>
            <li>Open the chat → tap <b>⋮</b> (top right)</li>
            <li><b>More</b> → <b>Export chat</b> → <b>Without media</b></li>
            <li>Save the .txt file (or send it to yourself), then upload it here</li>
          </ol>
        ) : (
          <ol>
            <li>Open the chat → tap the contact or group name</li>
            <li>Scroll down → <b>Export Chat</b> → <b>Without Media</b></li>
            <li>Save to Files, then upload the .zip here — no need to unzip</li>
          </ol>
        )}
      </section>

      <section className="grid3">
        <div className="card mini"><b>🔒 Private</b><p className="muted">Parsing and stats run on your device. Nothing is uploaded to us — there's no backend.</p></div>
        <div className="card mini"><b>🔑 Your own key</b><p className="muted">The AI verdict uses your Gemini, OpenRouter, OpenAI or Claude key. Gemini has a free tier.</p></div>
        <div className="card mini"><b>🫶 Be kind</b><p className="muted">Chats include other people's messages. Ask before you analyse a chat you share with someone.</p></div>
      </section>
    </main>
  )
}
