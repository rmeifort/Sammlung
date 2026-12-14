import { useEffect, useState } from 'react';
import { Loader2, X, Shield, Check, AlertTriangle, HardDrive, Link as LinkIcon, Copy, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import WebDavHelp from '@/components/Filebox/WebDavHelp';
import WebDavActivity from '@/components/Filebox/WebDavActivity';
import { FILEBOX_MAX_FILE_LABEL } from '@/components/Filebox/fileboxOps';

// WebDAV-Endpunkt der Filebox:
//  - Webserver (nginx, Port 8080): <Website>/webdav – nginx leitet an die Edge Function weiter
//  - Vite-Entwicklungsserver: direkt die Edge Function der Supabase-Instanz
//  - VITE_WEBDAV_URL überschreibt beides (z. B. für eine eigene Domain)
const WEBDAV_URL: string =
import.meta.env.VITE_WEBDAV_URL || (
import.meta.env.DEV ?
`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/webdav` :
`${window.location.origin}/webdav`);

/** Filebox → WebDAV-Verbindung: Zugangsdaten (Token) anzeigen, erzeugen, widerrufen */
export default function WebDavDialog({ userId, userEmail, onClose }: {userId: string;userEmail: string;onClose: () => void;}) {
  const [webdavToken, setWebdavToken] = useState<string | null>(null);
  const [webdavTokenLoading, setWebdavTokenLoading] = useState(false);
  const [webdavCopied, setWebdavCopied] = useState<string | null>(null);
  const [showWebDavHelp, setShowWebDavHelp] = useState(false);

  // WebDAV Token Management
  const fetchWebDavToken = async () => {
    if (!userId) return;

    const { data } = await supabase.
    from('webdav_tokens').
    select('token, is_active').
    eq('user_id', userId).
    single();

    if (data && data.is_active) {
      setWebdavToken(data.token);
    } else {
      setWebdavToken(null);
    }
  };

  const generateWebDavToken = async () => {
    if (!userId) return;
    setWebdavTokenLoading(true);

    // Generate a secure random token
    const tokenArray = new Uint8Array(32);
    crypto.getRandomValues(tokenArray);
    const newToken = Array.from(tokenArray).
    map((b) => b.toString(16).padStart(2, '0')).
    join('');

    // Check if token exists
    const { data: existing } = await supabase.
    from('webdav_tokens').
    select('id').
    eq('user_id', userId).
    single();

    if (existing) {
      await supabase.
      from('webdav_tokens').
      update({ token: newToken, is_active: true, created_at: new Date().toISOString() }).
      eq('user_id', userId);
    } else {
      await supabase.
      from('webdav_tokens').
      insert({ user_id: userId, token: newToken });
    }

    setWebdavToken(newToken);
    setWebdavTokenLoading(false);
  };

  const revokeWebDavToken = async () => {
    if (!userId) return;
    setWebdavTokenLoading(true);

    await supabase.
    from('webdav_tokens').
    update({ is_active: false }).
    eq('user_id', userId);

    setWebdavToken(null);
    setWebdavTokenLoading(false);
  };

  const copyToClipboard = (text: string, field: string) => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    setWebdavCopied(field);
    setTimeout(() => setWebdavCopied(null), 2000);
  };

  useEffect(() => {
    void fetchWebDavToken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-text flex items-center gap-2">
                <LinkIcon className="w-5 h-5 text-primary" />
                WebDAV-Verbindung
              </h3>
              <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors">
                <X className="w-5 h-5 text-text-muted" />
              </button>
            </div>

            <p className="text-text-muted text-sm mb-6">
              Verbinden Sie sich mit Ihrer Filebox über WebDAV. Unterstützt von Windows Explorer, macOS Finder, Cyberduck und anderen WebDAV-Clients.
            </p>

            {webdavToken ?
          <div className="space-y-4">
                {/* Server URL */}
                <div>
                  <label className="block text-sm font-medium text-text mb-2">Server-URL</label>
                  <div className="flex gap-2">
                    <input
                type="text"
                readOnly
                value={WEBDAV_URL}
                className="flex-1 px-3 py-2 bg-muted border border-border rounded-lg text-text text-sm font-mono" />

                    <button
                onClick={() => copyToClipboard(WEBDAV_URL, 'url')}
                className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors">
                      {webdavCopied === 'url' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                </div>

                {/* Username */}
                <div>
                  <label className="block text-sm font-medium text-text mb-2">Benutzername</label>
                  <div className="flex gap-2">
                    <input
                type="text"
                readOnly
                value={userEmail}
                className="flex-1 px-3 py-2 bg-muted border border-border rounded-lg text-text text-sm font-mono" />

                    <button
                onClick={() => copyToClipboard(userEmail, 'username')}
                className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors">
                      {webdavCopied === 'username' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                </div>

                {/* Password (Token) */}
                <div>
                  <label className="block text-sm font-medium text-text mb-2">Passwort (Token)</label>
                  <div className="flex gap-2">
                    <input
                type="password"
                readOnly
                value={webdavToken}
                className="flex-1 px-3 py-2 bg-muted border border-border rounded-lg text-text text-sm font-mono" />

                    <button
                onClick={() => copyToClipboard(webdavToken, 'token')}
                className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors">
                      {webdavCopied === 'token' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    Kopieren Sie dieses Token als Passwort für Ihren WebDAV-Client.
                  </p>
                </div>

                {/* Token Actions */}
                <div className="flex gap-3 pt-4 border-t border-border">
                  <button
              onClick={generateWebDavToken}
              disabled={webdavTokenLoading}
              className="flex items-center gap-2 px-4 py-2 bg-muted text-text rounded-lg hover:bg-muted/80 transition-colors text-sm">

                    {webdavTokenLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    Neues Token
                  </button>
                  <button
              onClick={revokeWebDavToken}
              disabled={webdavTokenLoading}
              className="flex items-center gap-2 px-4 py-2 bg-destructive/10 text-destructive-text rounded-lg hover:bg-destructive/20 transition-colors text-sm">

                    <X className="w-4 h-4" />
                    Zugang widerrufen
                  </button>
                </div>

                {/* Größenhinweis - immer sichtbar */}
                <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-amber-600 dark:text-amber-400">Max. {FILEBOX_MAX_FILE_LABEL} pro Datei</p>
                      <p className="text-xs text-text-muted mt-1">
                        Gilt für WebDAV und die Web-Oberfläche gleichermaßen. Größere Dateien vorher verkleinern (z. B. Videos in geringerer Auflösung) oder aufteilen.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Windows Help Button */}
                <button
            onClick={() => setShowWebDavHelp(true)}
            className="w-full mt-3 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors text-sm font-medium">

                  <HardDrive className="w-4 h-4" />
                  Anleitung: Windows, macOS, Linux
                </button>

                {/* WebDAV Activity */}
                {userId &&
            <WebDavActivity
              userId={userId}
              onOpenHelp={() => setShowWebDavHelp(true)} />

            }
              </div> :

          <div className="text-center py-8">
                <LinkIcon className="w-12 h-12 text-text-muted mx-auto mb-4 opacity-50" />
                <p className="text-text-muted mb-4">Kein WebDAV-Token aktiv</p>
                <button
            onClick={generateWebDavToken}
            disabled={webdavTokenLoading}
            className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors mx-auto">
                  {webdavTokenLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  WebDAV-Zugang aktivieren
                </button>
              </div>
          }

            {/* Quick Instructions */}
            <div className="mt-6 pt-4 border-t border-border">
              <h4 className="text-sm font-medium text-text mb-3">Schnellanleitung</h4>
              <div className="space-y-2 text-xs text-text-muted">
                <p><strong className="text-text">Windows:</strong> Explorer → Rechtsklick auf „Dieser PC“ → „Netzlaufwerk verbinden“ → Server-URL eingeben{WEBDAV_URL.startsWith('http:') ? ' (vorher einmalig Registry anpassen, siehe Anleitung)' : ''}</p>
                <p><strong className="text-text">macOS:</strong> Finder → Gehe zu → Mit Server verbinden (⌘K) → Server-URL eingeben</p>
                <p><strong className="text-text">Linux:</strong> Dateimanager → Mit Server verbinden → <code className="font-mono">{WEBDAV_URL.replace(/^https:/, 'davs:').replace(/^http:/, 'dav:')}</code></p>
                <p><strong className="text-text">Anmeldung:</strong> Benutzername = Ihre E-Mail, Passwort = WebDAV-Token (nicht Ihr Login-Passwort)</p>
                {/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(WEBDAV_URL) &&
                <p><strong className="text-text">Lokal:</strong> „localhost“ gilt nur auf diesem Computer – andere Geräte im Heimnetz nutzen die IP-Adresse dieses Rechners (siehe Anleitung).</p>
                }
              </div>
              <button
                onClick={() => setShowWebDavHelp(true)}
                className="mt-3 text-xs text-primary hover:underline">

                Ausführliche Anleitung für Windows, macOS und Linux
              </button>
              <p className="text-xs text-text-muted mt-3 pt-3 border-t border-border">
                <strong>Alternative Clients:</strong>{' '}
                <a href="https://cyberduck.io" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-muted">Cyberduck</a>,{' '}
                <a href="https://winscp.net" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-muted">WinSCP</a>
              </p>
            </div>
          </div>
        </div>

      {/* WebDAV Help Modal */}
      {showWebDavHelp &&
      <WebDavHelp
        onClose={() => setShowWebDavHelp(false)}
        webdavUrl={WEBDAV_URL} />

      }
    </>);
}
