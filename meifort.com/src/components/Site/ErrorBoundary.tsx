import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { reportError } from '@/lib/errorLog';

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Fängt Fehler beim Aufbau der Seite ab: statt einer weißen Seite erscheint ein Hinweis mit
 * "Neu laden", und der Fehler landet im Fehlerprotokoll (Admin → Fehler).
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(`Seitenfehler: ${error.message}`, info.componentStack?.trim().split('\n')[0]?.trim(), error.stack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-screen flex items-center justify-center px-6 bg-background text-text">
        <div className="max-w-md text-center">
          <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-destructive-text" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold mb-2">Da ist etwas schiefgelaufen</h1>
          <p className="text-text-muted mb-6">
            Die Seite konnte nicht angezeigt werden. Der Fehler wurde gemeldet. Bitte laden Sie die Seite neu.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary-muted">
              <RefreshCw className="w-4 h-4" aria-hidden="true" /> Neu laden
            </button>
            <a href="/" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-muted text-text font-medium hover:bg-muted/80">
              <Home className="w-4 h-4" aria-hidden="true" /> Zur Startseite
            </a>
          </div>
        </div>
      </main>);
  }
}
