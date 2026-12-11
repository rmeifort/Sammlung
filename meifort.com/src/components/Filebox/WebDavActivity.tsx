import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  File,
  RefreshCw,
  Loader2,
  Upload,
  HelpCircle,
  FileWarning,
  ArrowRight } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FILEBOX_MAX_FILE_LABEL } from './fileboxOps';

interface RecentUpload {
  id: string;
  name: string;
  file_size: number;
  created_at: string;
  status: 'success' | 'recent';
}

interface WebDavActivityProps {
  userId: string;
  onOpenHelp: () => void;
}

export default function WebDavActivity({ userId, onOpenHelp }: WebDavActivityProps) {
  const [recentUploads, setRecentUploads] = useState<RecentUpload[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchRecentUploads = useCallback(async () => {
    if (!supabase) return;

    setLoading(true);
    try {
      // Fetch files created in the last 30 minutes
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();

      const { data, error } = await supabase.
      from('filebox_files').
      select('id, name, file_size, created_at').
      eq('owner_id', userId).
      gte('created_at', thirtyMinutesAgo).
      order('created_at', { ascending: false }).
      limit(10);

      if (error) throw error;

      const uploads: RecentUpload[] = (data || []).map((file) => {
        const createdAt = new Date(file.created_at);
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

        return {
          id: file.id,
          name: file.name,
          file_size: file.file_size,
          created_at: file.created_at,
          status: createdAt > fiveMinutesAgo ? 'recent' : 'success'
        };
      });

      setRecentUploads(uploads);
      setLastRefresh(new Date());
    } catch (err) {
      console.error('Failed to fetch recent uploads:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // Initial fetch and auto-refresh
  useEffect(() => {
    fetchRecentUploads();

    if (autoRefresh) {
      const interval = setInterval(fetchRecentUploads, 10000); // Every 10 seconds
      return () => clearInterval(interval);
    }
  }, [fetchRecentUploads, autoRefresh]);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };

  const formatTimeAgo = (dateStr: string): string => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return 'gerade eben';
    if (diffMin < 60) return `vor ${diffMin} Min.`;
    return `vor ${Math.floor(diffMin / 60)} Std.`;
  };

  return (
    <div data-ev-id="ev_86b5da92b2" className="border-t border-border pt-4 mt-4">
      {/* Header */}
      <div data-ev-id="ev_786432d9fd" className="flex items-center justify-between mb-3">
        <div data-ev-id="ev_0dc57bacfa" className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-primary" />
          <h4 data-ev-id="ev_2fc36d470a" className="text-sm font-medium text-text">Aktuelle Uploads</h4>
          {autoRefresh &&
          <span data-ev-id="ev_0927a269b2" className="text-xs text-text-muted">(Auto-Aktualisierung)</span>
          }
        </div>
        <button data-ev-id="ev_8a7ff43f9f"
        onClick={fetchRecentUploads}
        disabled={loading}
        className="p-1.5 hover:bg-muted rounded-lg transition-colors"
        title="Aktualisieren">

          {loading ?
          <Loader2 className="w-4 h-4 text-text-muted animate-spin" /> :

          <RefreshCw className="w-4 h-4 text-text-muted" />
          }
        </button>
      </div>

      {/* Upload List */}
      {recentUploads.length > 0 ?
      <div data-ev-id="ev_e66fb81447" className="space-y-2 max-h-48 overflow-y-auto">
          {recentUploads.map((upload) =>
        <div data-ev-id="ev_299d51e725"
        key={upload.id}
        className="flex items-center gap-3 p-2 bg-muted/50 rounded-lg">

              <div data-ev-id="ev_e14a79f0f4" className="shrink-0">
                {upload.status === 'recent' ?
            <div data-ev-id="ev_9f399f37a0" className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center">
                    <CheckCircle className="w-4 h-4 text-emerald-500" />
                  </div> :

            <div data-ev-id="ev_2041bdfbc4" className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                    <File className="w-4 h-4 text-primary" />
                  </div>
            }
              </div>
              <div data-ev-id="ev_50a551a799" className="flex-1 min-w-0">
                <p data-ev-id="ev_ce6849d9b5" className="text-sm text-text truncate">{upload.name}</p>
                <p data-ev-id="ev_bcad076499" className="text-xs text-text-muted">
                  {formatFileSize(upload.file_size)} • {formatTimeAgo(upload.created_at)}
                </p>
              </div>
              {upload.status === 'recent' &&
          <span data-ev-id="ev_ab22f34a44" className="text-xs text-emerald-500 font-medium shrink-0">
                  Neu
                </span>
          }
            </div>
        )}
        </div> :

      <div data-ev-id="ev_8bd2b7c869" className="text-center py-4">
          <Clock className="w-8 h-8 text-text-muted mx-auto mb-2 opacity-50" />
          <p data-ev-id="ev_c5b5b2cb71" className="text-sm text-text-muted">Keine kürzlichen Uploads</p>
          <p data-ev-id="ev_2cba6d8814" className="text-xs text-text-muted mt-1">
            Kopieren Sie Dateien über Ihren WebDAV-Client
          </p>
        </div>
      }

      {/* Status Info */}
      <div data-ev-id="ev_823fe5ec8a" className="mt-3 pt-3 border-t border-border">
        <p data-ev-id="ev_766bd3060c" className="text-xs text-text-muted flex items-center gap-1">
          <Clock className="w-3 h-3" />
          Zuletzt aktualisiert: {lastRefresh.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>

      {/* Error Guidance Section */}
      <div data-ev-id="ev_38bdd5e1fa" className="mt-4 p-3 bg-muted/50 rounded-lg">
        <h5 data-ev-id="ev_e38a06ddba" className="text-xs font-medium text-text flex items-center gap-2 mb-2">
          <HelpCircle className="w-3.5 h-3.5" />
          Datei nicht angekommen?
        </h5>
        <div data-ev-id="ev_ab4b487e27" className="space-y-2 text-xs text-text-muted">
          <div data-ev-id="ev_c3e954e69e" className="flex items-start gap-2">
            <FileWarning className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <div data-ev-id="ev_22350563b7">
              <p data-ev-id="ev_e0d6ac406d" className="font-medium text-text">Datei größer als {FILEBOX_MAX_FILE_LABEL}?</p>
              <p data-ev-id="ev_aa758e10a4">Die Filebox nimmt max. {FILEBOX_MAX_FILE_LABEL} pro Datei an – über WebDAV wie über die Web-Oberfläche. Größere Dateien vorher verkleinern oder aufteilen.</p>
            </div>
          </div>
          <div data-ev-id="ev_6c885521b3" className="flex items-start gap-2">
            <XCircle className="w-3.5 h-3.5 text-destructive shrink-0 mt-0.5" />
            <div data-ev-id="ev_96f28fa988">
              <p data-ev-id="ev_f626e0c1c6" className="font-medium text-text">Verbindung abgebrochen?</p>
              <p data-ev-id="ev_0d6f8297cb">Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.</p>
            </div>
          </div>
          <div data-ev-id="ev_93cc33de54" className="flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <div data-ev-id="ev_d706f24e11">
              <p data-ev-id="ev_349ebceca0" className="font-medium text-text">Timeout-Fehler?</p>
              <p data-ev-id="ev_5be349b538">Große Dateien können zu Timeouts führen. Teilen Sie diese in kleinere Teile auf.</p>
            </div>
          </div>
        </div>
        <button data-ev-id="ev_2eae4d35b6"
        onClick={onOpenHelp}
        className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-xs text-text hover:border-primary/30 transition-colors">

          Ausführliche Hilfe
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>);

}