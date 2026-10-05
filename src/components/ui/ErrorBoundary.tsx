import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error?: Error
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="empty-state" role="alert">
            <AlertTriangle size={40} />
            <h3>Something went wrong</h3>
            <p>{this.state.error?.message ?? 'An unexpected error occurred.'}</p>
            <button
              className="btn btn-primary"
              onClick={() => this.setState({ hasError: false })}
              type="button"
            >
              Try again
            </button>
          </div>
        )
      )
    }
    return this.props.children
  }
}
