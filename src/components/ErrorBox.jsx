// A friendly error with what went wrong, the provider's raw reason (tucked away), and next steps.
const LABELS = {
  retry: '↻ Try again',
  ownKey: '🔑 Add my own free key',
  settings: '⚙️ Open settings',
  shorter: '✂️ Use the last 6 months',
  quick: '⚡ Turn off deep read',
}

export default function ErrorBox({ error, onAction, className = '' }) {
  if (!error) return null
  const e = typeof error === 'string' ? { message: error } : error
  return (
    <div className={`error errbox ${className}`} role="alert">
      <div className="err-msg">{e.message}</div>
      {e.actions?.length > 0 && onAction && (
        <div className="err-actions">
          {e.actions.map((a) => <button key={a} className="ghost small-btn" onClick={() => onAction(a)}>{LABELS[a] || a}</button>)}
        </div>
      )}
      {e.detail && (
        <details className="err-detail">
          <summary>Details</summary>
          <div>{e.detail}</div>
        </details>
      )}
    </div>
  )
}
