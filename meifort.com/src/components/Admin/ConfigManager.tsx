import { useState, useEffect } from 'react';
import { Settings, Shield, Clock, Key, Save, Loader2, CheckCircle, AlertCircle, Info, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSiteConfig, SERVER_PASSWORD_BASELINE } from '@/contexts/SiteConfigContext';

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
      <div data-ev-id="ev_e5e3d6ba7a" className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>);

  }

  return (
    <div data-ev-id="ev_5325fa6fa2" className="flex flex-col gap-6">
      {/* Header */}
      <div data-ev-id="ev_7feaf9e13e" className="flex items-center justify-between">
        <div data-ev-id="ev_1741c391bc" className="flex items-center gap-3">
          <div data-ev-id="ev_2ec6d0ae9e" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
            <Settings className="w-5 h-5 text-primary" />
          </div>
          <div data-ev-id="ev_89cc6cd6a2">
            <h2 data-ev-id="ev_f5082345e8" className="text-lg font-semibold text-text">Website-Konfiguration</h2>
            <p data-ev-id="ev_3e5b286c93" className="text-sm text-text-muted">Sicherheits- und Session-Einstellungen</p>
          </div>
        </div>
        {hasChanges &&
        <div data-ev-id="ev_19052e0a05" className="flex items-center gap-2">
            <button data-ev-id="ev_b5870b779e"
          onClick={handleReset}
          className="px-3 py-1.5 text-sm text-text-muted hover:text-text transition-colors">

              Zurücksetzen
            </button>
            <button data-ev-id="ev_b9ea4b887e"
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
      <div data-ev-id="ev_bd9205d77a" className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
      message.type === 'success' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30' :
      message.type === 'error' ? 'bg-destructive/10 text-destructive border border-destructive/30' :
      'bg-primary/10 text-primary border border-primary/30'}`
      }>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4" /> :
        message.type === 'error' ? <AlertCircle className="w-4 h-4" /> :
        <Info className="w-4 h-4" />}
          {message.text}
        </div>
      }

      <div data-ev-id="ev_52b2ebff01" className="grid gap-6 md:grid-cols-2">
        {/* Password Policy */}
        <section data-ev-id="ev_1ea914ef88" className="bg-surface border border-border rounded-xl p-5">
          <div data-ev-id="ev_58dbd7cd9a" className="flex items-center gap-2 mb-4">
            <Shield className="w-5 h-5 text-primary" />
            <h3 data-ev-id="ev_1d95b7d543" className="font-semibold text-text">Passwort-Richtlinie</h3>
          </div>
          
          <div data-ev-id="ev_e3881d2c1a" className="flex flex-col gap-4">
            <div data-ev-id="ev_c1960659d0">
              <label data-ev-id="ev_42cfcd8f13" className="block text-sm font-medium text-text mb-1.5">
                Mindestlänge
              </label>
              <div data-ev-id="ev_efcc1bdba6" className="flex items-center gap-3">
                <input data-ev-id="ev_50c168caf8"
                type="range"
                min={SERVER_PASSWORD_BASELINE.minLength}
                max="32"
                value={Math.max(config.password_min_length, SERVER_PASSWORD_BASELINE.minLength)}
                onChange={(e) => updateConfig('password_min_length', parseInt(e.target.value))}
                className="flex-1 h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary" />

                <span data-ev-id="ev_9b97575bf4" className="w-8 text-center font-mono text-sm text-text bg-muted px-2 py-1 rounded">
                  {Math.max(config.password_min_length, SERVER_PASSWORD_BASELINE.minLength)}
                </span>
              </div>
            </div>

            <div data-ev-id="ev_3ae697b709" className="flex flex-col gap-2.5">
              <label data-ev-id="ev_b29428d817" className="flex items-center gap-3 cursor-pointer group">
                <input data-ev-id="ev_98a75fff85"
                type="checkbox"
                checked
                disabled
                readOnly
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span data-ev-id="ev_a652fca390" className="text-sm text-text group-hover:text-primary transition-colors">
                  Großbuchstaben (A-Z) <span className="text-xs text-text-muted">· vom Server vorgeschrieben</span>
                </span>
              </label>

              <label data-ev-id="ev_5ca4d25c8c" className="flex items-center gap-3 cursor-pointer group">
                <input data-ev-id="ev_0908ee4aa3"
                type="checkbox"
                checked
                disabled
                readOnly
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span data-ev-id="ev_3309b32c20" className="text-sm text-text group-hover:text-primary transition-colors">
                  Kleinbuchstaben (a-z) <span className="text-xs text-text-muted">· vom Server vorgeschrieben</span>
                </span>
              </label>

              <label data-ev-id="ev_6fda8820af" className="flex items-center gap-3 cursor-pointer group">
                <input data-ev-id="ev_0efd08675a"
                type="checkbox"
                checked
                disabled
                readOnly
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span data-ev-id="ev_5f0b0e1fb6" className="text-sm text-text group-hover:text-primary transition-colors">
                  Zahlen (0-9) <span className="text-xs text-text-muted">· vom Server vorgeschrieben</span>
                </span>
              </label>

              <label data-ev-id="ev_a79143dcec" className="flex items-center gap-3 cursor-pointer group">
                <input data-ev-id="ev_0d016fe558"
                type="checkbox"
                checked={config.password_require_symbols}
                onChange={(e) => updateConfig('password_require_symbols', e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span data-ev-id="ev_a7e984222b" className="text-sm text-text group-hover:text-primary transition-colors">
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
        <section data-ev-id="ev_5fa7f0d851" className="bg-surface border border-border rounded-xl p-5">
          <div data-ev-id="ev_b7bc647f22" className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-primary" />
            <h3 data-ev-id="ev_59063a9850" className="font-semibold text-text">Session & Token</h3>
          </div>
          
          <div data-ev-id="ev_bc227880ac" className="flex flex-col gap-4">
            <div data-ev-id="ev_ed8b575ab2">
              <label data-ev-id="ev_66dddb8718" className="block text-sm font-medium text-text mb-1.5">
                Session-Timeout (Minuten)
              </label>
              <input data-ev-id="ev_b503f05922"
              type="number"
              min="5"
              max="1440"
              value={config.session_timeout_minutes}
              onChange={(e) => updateConfig('session_timeout_minutes', parseInt(e.target.value) || 60)}
              className="w-full px-3 py-2 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

              <p data-ev-id="ev_6c7eaebc54" className="text-xs text-text-muted mt-1">Inaktivität bis zur automatischen Abmeldung. Bei geöffneter Seite meldet die Website ab; zusätzlich beendet der Server alle 5 Minuten Sitzungen, die länger als diese Zeit (mindestens 65 Minuten) nicht mehr genutzt wurden.</p>
            </div>

            <div data-ev-id="ev_398c70da00">
              <label data-ev-id="ev_0b9aa5bf04" className="block text-sm font-medium text-text mb-1.5">
                Token-Lebensdauer (Stunden)
              </label>
              <input data-ev-id="ev_5c09fe788e"
              type="number"
              min="1"
              max="24"
              value={config.token_lifetime_hours}
              disabled
              readOnly
              className="w-full px-3 py-2 opacity-60 cursor-not-allowed bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

              <p data-ev-id="ev_d23ecd1385" className="text-xs text-text-muted mt-1">Wird serverseitig in Supabase festgelegt (aktuell 1 Stunde, automatische Verlängerung) – nur zur Information.</p>
            </div>

            <div data-ev-id="ev_ff0b024b09">
              <label data-ev-id="ev_e7d232049d" className="block text-sm font-medium text-text mb-1.5">
                Refresh-Token (Tage)
              </label>
              <input data-ev-id="ev_32845482fa"
              type="number"
              min="1"
              max="30"
              value={config.refresh_token_lifetime_days}
              disabled
              readOnly
              className="w-full px-3 py-2 opacity-60 cursor-not-allowed bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

              <p data-ev-id="ev_fb5822f5dd" className="text-xs text-text-muted mt-1">Wird serverseitig in Supabase festgelegt (Sitzungen laufen bis zur Abmeldung bzw. bis zum Session-Timeout) – nur zur Information.</p>
            </div>
          </div>
        </section>

        {/* Site Settings */}
        <section data-ev-id="ev_01a148b205" className="bg-surface border border-border rounded-xl p-5 md:col-span-2">
          <div data-ev-id="ev_36e9181d63" className="flex items-center gap-2 mb-4">
            <Key className="w-5 h-5 text-primary" />
            <h3 data-ev-id="ev_74a115b44e" className="font-semibold text-text">Website-Einstellungen</h3>
          </div>
          
          <div data-ev-id="ev_7d8c5921f1" className="grid gap-4 md:grid-cols-2">
            <div data-ev-id="ev_dd1a1d0376">
              <label data-ev-id="ev_3cdcb52277" className="block text-sm font-medium text-text mb-1.5">
                Website-Name
              </label>
              <input data-ev-id="ev_d362faff72"
              type="text"
              value={config.site_name}
              onChange={(e) => updateConfig('site_name', e.target.value)}
              className="w-full px-3 py-2 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />

            </div>

            <div data-ev-id="ev_fad0aa54b9">
              <label data-ev-id="ev_be603e111e" className="block text-sm font-medium text-text mb-1.5">
                Wartungsmodus
              </label>
              <label data-ev-id="ev_5d3c73874a" className="flex items-center gap-3 cursor-pointer mt-2">
                <input data-ev-id="ev_a414d39807"
                type="checkbox"
                checked={config.maintenance_mode}
                onChange={(e) => updateConfig('maintenance_mode', e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/50" />

                <span data-ev-id="ev_1af3dd6721" className="text-sm text-text">
                  {config.maintenance_mode ? 'Aktiv — Besucher sehen Wartungsseite' : 'Inaktiv'}
                </span>
              </label>
            </div>
          </div>
        </section>
      </div>

      {/* Info Box */}
      <div data-ev-id="ev_9c0f2512f5" className="bg-muted/50 border border-border rounded-xl p-4">
        <div data-ev-id="ev_214eb45926" className="flex items-start gap-3">
          <Info className="w-5 h-5 text-text-muted shrink-0 mt-0.5" />
          <div data-ev-id="ev_6eb7d10e2f" className="text-sm text-text-muted">
            <p data-ev-id="ev_6fab392a73" className="font-medium text-text mb-1">Hinweis zur Konfiguration</p>
            <p data-ev-id="ev_6f932811e3">
              Änderungen an der Passwort-Richtlinie gelten nur für neue Passwörter. 
              Bestehende Passwörter sind nicht betroffen. Session-Einstellungen werden 
              bei der nächsten Anmeldung wirksam.
            </p>
          </div>
        </div>
      </div>
    </div>);

}