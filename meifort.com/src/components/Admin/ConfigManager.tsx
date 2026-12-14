import { useState, useEffect } from 'react';
import { Settings, Shield, Clock, Key, Save, Loader2, CheckCircle, AlertCircle, Info, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSiteConfig } from '@/contexts/SiteConfigContext';
import { SERVER_PASSWORD_BASELINE } from '@/lib/siteConfig';

interface SiteConfig {
  // Password Policy
  password_min_length: number;
  password_require_uppercase: boolean;
  password_require_lowercase: boolean;
  password_require_numbers: boolean;
  password_require_symbols: boolean;

  // Session Settings
  session_timeout_minutes: number;
  token_lifetime_hours: number;
  refresh_token_lifetime_days: number;

  // Site Settings
  site_name: string;
  maintenance_mode: boolean;
}

const DEFAULT_CONFIG: SiteConfig = {
  password_min_length: 8,
  password_require_uppercase: true,
  password_require_lowercase: true,
  password_require_numbers: true,
  password_require_symbols: false,
  session_timeout_minutes: 60,
  token_lifetime_hours: 1,
  refresh_token_lifetime_days: 7,
  site_name: 'Ralf Meifort',
  maintenance_mode: false
};

export default function ConfigManager() {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error' | 'info';text: string;} | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [originalConfig, setOriginalConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const { reload: reloadSiteConfig } = useSiteConfig();

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    if (!supabase) return;

    try {
      const { data, error } = await supabase.
      from('site_config').
      select('*').
      single();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }

      if (data) {
        const loadedConfig = { ...DEFAULT_CONFIG, ...data };
        setConfig(loadedConfig);
        setOriginalConfig(loadedConfig);
      }
    } catch (err) {
      console.error('Error fetching config:', err);
      setMessage({ type: 'info', text: 'Standardkonfiguration wird verwendet.' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!supabase) return;

    setSaving(true);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('site_config').
      upsert({
        id: 1,
        ...config,
        updated_at: new Date().toISOString()
      });

      if (error) throw error;

      setOriginalConfig(config);
      setHasChanges(false);
      await reloadSiteConfig();
      setMessage({ type: 'success', text: 'Konfiguration gespeichert und sofort aktiv.' });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      console.error('Error saving config:', err);
      setMessage({ type: 'error', text: 'Fehler beim Speichern der Konfiguration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setConfig(originalConfig);
    setHasChanges(false);
  };

  const updateConfig = <K extends keyof SiteConfig,>(key: K, value: SiteConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>);

  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
            <Settings className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-text">Website-Konfiguration</h2>
            <p className="text-sm text-text-muted">Sicherheits- und Session-Einstellungen</p>
          </div>
        </div>
        {hasChanges &&
        <div className="flex items-center gap-2">
            <button
          onClick={handleReset}
          className="px-3 py-1.5 text-sm text-text-muted hover:text-text transition-colors">

              Zurücksetzen
            </button>
            <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Speichern
            </button>
          </div>
        }
      </div>

      {/* Message */}
      {message &&
      <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
      message.type === 'success' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30' :
      message.type === 'error' ? 'bg-destructive/10 text-destructive-text border border-destructive/30' :
      'bg-primary/10 text-primary border border-primary/30'}`
      }>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4" /> :
        message.type === 'error' ? <AlertCircle className="w-4 h-4" /> :
        <Info className="w-4 h-4" />}
          {message.text}
        </div>
      }

      <div className="grid gap-6 md:grid-cols-2">
        {/* Password Policy */}
        <section className="bg-surface border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-text">Passwort-Richtlinie</h3>
          </div>
          
          <div className="flex flex-col gap-4">
            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Mindestlänge
              </label>
              <div className="flex items-center gap-3">
                <input
                type="range"
                min={SERVER_PASSWORD_BASELINE.minLength}
                max="32"
                value={Math.max(config.password_min_length, SERVER_PASSWORD_BASELINE.minLength)}
                onChange={(e) => updateConfig('password_min_length', parseInt(e.target.value))}
                className="flex-1 h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary" />

                <span className="w-8 text-center font-mono text-sm text-text bg-muted px-2 py-1 rounded">
                  {Math.max(config.password_min_length, SERVER_PASSWORD_BASELINE.minLength)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input
                type="checkbox"
                checked
                disabled
                readOnly
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span className="text-sm text-text group-hover:text-primary transition-colors">
                  Großbuchstaben (A-Z) <span className="text-xs text-text-muted">· vom Server vorgeschrieben</span>
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer group">
                <input
                type="checkbox"
                checked
                disabled
                readOnly
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span className="text-sm text-text group-hover:text-primary transition-colors">
                  Kleinbuchstaben (a-z) <span className="text-xs text-text-muted">· vom Server vorgeschrieben</span>
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer group">
                <input
                type="checkbox"
                checked
                disabled
                readOnly
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span className="text-sm text-text group-hover:text-primary transition-colors">
                  Zahlen (0-9) <span className="text-xs text-text-muted">· vom Server vorgeschrieben</span>
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer group">
                <input
                type="checkbox"
                checked={config.password_require_symbols}
                onChange={(e) => updateConfig('password_require_symbols', e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span className="text-sm text-text group-hover:text-primary transition-colors">
                  Sonderzeichen (!@#$...)
                </span>
              </label>
            </div>
            <p className="text-xs text-text-muted">
              Supabase erzwingt serverseitig mindestens {SERVER_PASSWORD_BASELINE.minLength} Zeichen mit Groß- und
              Kleinbuchstaben und Ziffer – auch bei Zugriffen an der Website vorbei. Strengere Einstellungen hier prüft
              zusätzlich die Website. Die Untergrenze lässt sich in supabase/config.toml ändern.
            </p>
          </div>
        </section>

        {/* Session Settings */}
        <section className="bg-surface border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-text">Session & Token</h3>
          </div>
          
          <div className="flex flex-col gap-4">
            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Session-Timeout (Minuten)
              </label>
              <input
              type="number"
              min="5"
              max="1440"
              value={config.session_timeout_minutes}
              onChange={(e) => updateConfig('session_timeout_minutes', parseInt(e.target.value) || 60)}
              className="w-full px-3 py-2 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

              <p className="text-xs text-text-muted mt-1">Inaktivität bis zur automatischen Abmeldung. Bei geöffneter Seite meldet die Website ab; zusätzlich beendet der Server alle 5 Minuten Sitzungen, die länger als diese Zeit (mindestens 65 Minuten) nicht mehr genutzt wurden.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Token-Lebensdauer (Stunden)
              </label>
              <input
              type="number"
              min="1"
              max="24"
              value={config.token_lifetime_hours}
              disabled
              readOnly
              className="w-full px-3 py-2 opacity-60 cursor-not-allowed bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

              <p className="text-xs text-text-muted mt-1">Wird serverseitig in Supabase festgelegt (aktuell 1 Stunde, automatische Verlängerung) – nur zur Information.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Refresh-Token (Tage)
              </label>
              <input
              type="number"
              min="1"
              max="30"
              value={config.refresh_token_lifetime_days}
              disabled
              readOnly
              className="w-full px-3 py-2 opacity-60 cursor-not-allowed bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

              <p className="text-xs text-text-muted mt-1">Wird serverseitig in Supabase festgelegt (Sitzungen laufen bis zur Abmeldung bzw. bis zum Session-Timeout) – nur zur Information.</p>
            </div>
          </div>
        </section>

        {/* Site Settings */}
        <section className="bg-surface border border-border rounded-xl p-5 md:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <Key className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-text">Website-Einstellungen</h3>
          </div>
          
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Website-Name
              </label>
              <input
              type="text"
              value={config.site_name}
              onChange={(e) => updateConfig('site_name', e.target.value)}
              className="w-full px-3 py-2 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

            </div>

            <div>
              <label className="block text-sm font-medium text-text mb-1.5">
                Wartungsmodus
              </label>
              <label className="flex items-center gap-3 cursor-pointer mt-2">
                <input
                type="checkbox"
                checked={config.maintenance_mode}
                onChange={(e) => updateConfig('maintenance_mode', e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span className="text-sm text-text">
                  {config.maintenance_mode ? 'Aktiv — Besucher sehen Wartungsseite' : 'Inaktiv'}
                </span>
              </label>
            </div>
          </div>
        </section>
      </div>

      {/* Info Box */}
      <div className="bg-muted/50 border border-border rounded-xl p-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-text-muted shrink-0 mt-0.5" />
          <div className="text-sm text-text-muted">
            <p className="font-medium text-text mb-1">Hinweis zur Konfiguration</p>
            <p>
              Änderungen an der Passwort-Richtlinie gelten nur für neue Passwörter. 
              Bestehende Passwörter sind nicht betroffen. Session-Einstellungen werden 
              bei der nächsten Anmeldung wirksam.
            </p>
          </div>
        </div>
      </div>
    </div>);

}