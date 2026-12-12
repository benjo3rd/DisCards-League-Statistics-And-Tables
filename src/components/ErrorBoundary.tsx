import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let readable = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed && typeof parsed.error === 'string') {
        readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType} ${parsed.path})` : ''}`;
      }
    } catch {
      // plain string error
    }

    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="sw-panel-elevated max-w-lg w-full p-6 space-y-4">
          <h1 className="font-display text-2xl uppercase tracking-wider text-white">
            FIA Motorsport Archives Interrupted
          </h1>
          <p className="font-mono-tech text-xs leading-relaxed" style={{ color: 'var(--sw-muted)' }}>
            {readable}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="sw-btn-primary px-4 py-2 text-xs"
          >
            Reload Archives
          </button>
        </div>
      </div>
    );
  }
}
