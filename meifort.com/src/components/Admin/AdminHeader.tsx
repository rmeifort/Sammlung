import { Shield, RefreshCw, Loader2 } from 'lucide-react';

interface AdminHeaderProps {
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export default function AdminHeader({ onRefresh, isRefreshing }: AdminHeaderProps) {
  return (
    <header data-ev-id="ev_16b2d8b4ce" className="mb-8">
      <div data-ev-id="ev_0c80a5e9e3" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div data-ev-id="ev_f8a46dcb66" className="flex items-center gap-3">
          <div data-ev-id="ev_ed60f77e2a" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary" />
          </div>
          <div data-ev-id="ev_9d7b3a9a4c">
            <h1 data-ev-id="ev_636828bb5c" className="text-2xl font-semibold text-text">Administration</h1>
            <p data-ev-id="ev_bbc300dc13" className="text-sm text-text-muted">Benutzer, Inhalte und Einstellungen verwalten</p>
          </div>
        </div>
        
        <button data-ev-id="ev_78a0d74d01"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="flex items-center gap-2 px-4 py-2 bg-surface border border-border rounded-lg hover:border-primary/30 transition-colors text-text disabled:opacity-50 self-start sm:self-auto"
        aria-label="Daten aktualisieren">

          {isRefreshing ?
          <Loader2 className="w-4 h-4 animate-spin" /> :

          <RefreshCw className="w-4 h-4" />
          }
          <span data-ev-id="ev_8df7a6998b" className="text-sm font-medium">Aktualisieren</span>
        </button>
      </div>
    </header>);

}