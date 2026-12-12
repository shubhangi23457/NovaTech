import { Component } from 'react';

/**
 * Catches errors thrown while rendering its children, so one broken component shows a friendly
 * message instead of a blank white page. Changing `resetKey` (e.g. the current URL) clears the error,
 * so navigating to another page recovers automatically.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('NovaTech caught a rendering error:', error, info?.componentStack); // eslint-disable-line no-console
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="section-wrap product-page-wrap">
        <div className="state-box state-error" role="alert">
          <h3>Something went wrong</h3>
          <p className="muted">This part of NovaTech hit an unexpected problem. Your cart and account are safe.</p>
          <div className="state-actions">
            <button type="button" className="button button-lime" onClick={() => this.setState({ error: null })}>Try again</button>
            <a className="button button-outline" href={import.meta.env?.BASE_URL || '/'}>Go to homepage</a>
          </div>
        </div>
      </div>
    );
  }
}
