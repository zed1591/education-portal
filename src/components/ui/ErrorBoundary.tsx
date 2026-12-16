import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw, Home } from 'lucide-react'

interface Props {
  children: ReactNode
  fallback?: ReactNode
  fullPage?: boolean
}

interface State {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null, errorInfo: null }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('ErrorBoundary caught an error:', error, errorInfo)
    }
    this.setState({ error, errorInfo })
  }

  handleReset = () => {
    const message = this.state.error?.message ?? ''
    if (/dynamically imported module|importing a module script|chunkloaderror|loading chunk/i.test(message)) {
      window.location.reload()
      return
    }
    this.setState({ hasError: false, error: null, errorInfo: null })
  }

  handleGoHome = () => {
    window.location.href = '/'
  }

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback
      }

      const content = (
        <div className="empty-state" role="alert">
          <AlertTriangle size={40} />
          <h3>Something went wrong</h3>
          <p>{this.state.error?.message ?? 'An unexpected error occurred.'}</p>

          {import.meta.env.DEV && this.state.errorInfo && (
            <details style={{ textAlign: 'left', maxWidth: '600px' }}>
              <summary style={{ cursor: 'pointer', fontSize: '0.8rem' }}>Component stack</summary>
              <pre style={{ fontSize: '0.75rem', overflow: 'auto', maxHeight: '200px' }}>
                {this.state.errorInfo.componentStack}
              </pre>
            </details>
          )}

          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button className="btn btn-primary" onClick={this.handleReset} type="button">
              <RefreshCw size={14} />
              Try again
            </button>
            <button className="btn btn-secondary" onClick={this.handleGoHome} type="button">
              <Home size={14} />
              Go home
            </button>
          </div>
        </div>
      )

      if (this.props.fullPage) {
        return (
          <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
            {content}
          </div>
        )
      }

      return content
    }

    return this.props.children
  }
}
