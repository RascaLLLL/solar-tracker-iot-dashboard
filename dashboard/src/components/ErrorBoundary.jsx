import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI error:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card" style={{ maxWidth: 560, margin: '40px auto', textAlign: 'center' }}>
        <h3 style={{ margin: '0 0 8px' }}>Terjadi kesalahan tampilan</h3>
        <p className="muted" style={{ fontSize: 13 }}>{String(this.state.error?.message || this.state.error)}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 14 }}>
          <button className="btn light" onClick={() => this.setState({ error: null })}>
            Coba lagi
          </button>
          <button
            className="btn"
            onClick={() => {
              localStorage.removeItem('st_settings_v1');
              window.location.href = '/';
            }}
          >
            Reset setting & muat ulang
          </button>
        </div>
      </div>
    );
  }
}
