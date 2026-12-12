import { Component } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button, Card, CardContent } from './index.js';

/**
 * Top-level React error boundary preventing unexpected render exceptions
 * from leaving users on a blank page.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Error details are intentionally omitted from client UI to avoid exposing internals.
  }

  handleReload = () => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface-canvas flex items-center justify-center p-4">
          <Card className="w-full max-w-md">
            <CardContent className="space-y-4 py-8 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h1 className="text-lg font-semibold text-ink-primary">
                  Something went wrong
                </h1>
                <p className="text-sm text-ink-secondary">
                  ApplyTrack encountered an unexpected display error. Reload to restore your workspace.
                </p>
              </div>
              <Button type="button" variant="primary" onClick={this.handleReload}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Reload ApplyTrack
              </Button>
            </CardContent>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
