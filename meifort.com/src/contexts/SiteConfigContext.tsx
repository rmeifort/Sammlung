import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** Einstellungen aus Admin → Konfiguration (Tabelle site_config, eine Zeile) */
export interface SiteConfig {
  password_min_length: number;
  password_require_uppercase: boolean;
  password_require_lowercase: boolean;
  password_require_numbers: boolean;
  password_require_symbols: boolean;
  session_timeout_minutes: number;
  site_name: string;
  maintenance_mode: boolean;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  password_min_length: 8,
  password_require_uppercase: true,
  password_require_lowercase: true,
  password_require_numbers: true,
  password_require_symbols: false,
  session_timeout_minutes: 60,
  site_name: 'Ralf Meifort',
  maintenance_mode: false
};

interface SiteConfigContextValue {
  config: SiteConfig;
  loaded: boolean;
  reload: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: DEFAULT_SITE_CONFIG,
  loaded: false,
  reload: async () => {}
});

export function SiteConfigProvider({ children }: {children: ReactNode;}) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!supabase) {
      setLoaded(true);
      return;
    }
    const { data } = await supabase.
    from('site_config').
    select('password_min_length, password_require_uppercase, password_require_lowercase, password_require_numbers, password_require_symbols, session_timeout_minutes, site_name, maintenance_mode').
    eq('id', 1).
    maybeSingle();
    if (data) setConfig({ ...DEFAULT_SITE_CONFIG, ...data });
    setLoaded(true);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return <SiteConfigContext.Provider value={{ config, loaded, reload }}>{children}</SiteConfigContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSiteConfig = () => useContext(SiteConfigContext);

/** Einzelne Passwortregeln (für Checklisten in Formularen) */
// eslint-disable-next-line react-refresh/only-export-components
export function passwordRules(config: SiteConfig): {label: string;ok: (pw: string) => boolean;}[] {
  const rules = [
  { label: `Mindestens ${config.password_min_length} Zeichen`, ok: (pw: string) => pw.length >= config.password_min_length }];

  if (config.password_require_uppercase) rules.push({ label: 'Ein Großbuchstabe', ok: (pw) => /[A-ZÄÖÜ]/.test(pw) });
  if (config.password_require_lowercase) rules.push({ label: 'Ein Kleinbuchstabe', ok: (pw) => /[a-zäöüß]/.test(pw) });
  if (config.password_require_numbers) rules.push({ label: 'Eine Ziffer', ok: (pw) => /\d/.test(pw) });
  if (config.password_require_symbols) rules.push({ label: 'Ein Sonderzeichen', ok: (pw) => /[^A-Za-z0-9ÄÖÜäöüß]/.test(pw) });
  return rules;
}

/** Fehlermeldung, wenn das Passwort die Regeln verletzt, sonst null */
// eslint-disable-next-line react-refresh/only-export-components
export function validatePassword(pw: string, config: SiteConfig): string | null {
  const missing = passwordRules(config).filter((r) => !r.ok(pw)).map((r) => r.label.toLowerCase());
  if (missing.length === 0) return null;
  return `Das Passwort erfüllt nicht alle Anforderungen: ${missing.join(', ')}.`;
}
