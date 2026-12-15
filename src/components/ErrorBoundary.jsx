import { Component } from 'react'

// Keeps a rendering bug from blanking the whole page.
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="app">
        <div className="card" style={{ marginTop: 40 }}>
          <h2>Something went wrong</h2>
          <p className="muted">Your chat never left this device. Reload and try again — if it keeps happening, please open an issue on GitHub.</p>
          <pre className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{String(this.state.error?.message || this.state.error)}</pre>
          <button className="primary" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
}
