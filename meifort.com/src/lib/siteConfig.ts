// Website-Einstellungen (Tabelle site_config) und die daraus abgeleiteten Passwortregeln.
// Der React-Kontext dazu liegt in src/contexts/SiteConfigContext.tsx.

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

/**
 * Untergrenze, die Supabase serverseitig erzwingt (supabase/config.toml:
 * minimum_password_length = 8, password_requirements = "lower_upper_letters_digits").
 * Die Admin-Konfiguration kann strenger sein, aber nicht lockerer.
 */
export const SERVER_PASSWORD_BASELINE = {
  minLength: 8,
  uppercase: true,
  lowercase: true,
  numbers: true
} as const;

/** Wirksame Regeln: Admin-Konfiguration, mindestens aber die Server-Untergrenze */
export function effectivePasswordConfig(config: SiteConfig) {
  return {
    minLength: Math.max(config.password_min_length, SERVER_PASSWORD_BASELINE.minLength),
    uppercase: config.password_require_uppercase || SERVER_PASSWORD_BASELINE.uppercase,
    lowercase: config.password_require_lowercase || SERVER_PASSWORD_BASELINE.lowercase,
    numbers: config.password_require_numbers || SERVER_PASSWORD_BASELINE.numbers,
    symbols: config.password_require_symbols
  };
}

/** Einzelne Passwortregeln (für Checklisten in Formularen) */
export function passwordRules(config: SiteConfig): {label: string;ok: (pw: string) => boolean;}[] {
  const eff = effectivePasswordConfig(config);
  const rules = [
  { label: `Mindestens ${eff.minLength} Zeichen`, ok: (pw: string) => pw.length >= eff.minLength }];

  // Gleiche Zeichenklassen wie der Supabase-Server (nur A-Z, a-z, 0-9)
  if (eff.uppercase) rules.push({ label: 'Ein Großbuchstabe (A–Z)', ok: (pw) => /[A-Z]/.test(pw) });
  if (eff.lowercase) rules.push({ label: 'Ein Kleinbuchstabe (a–z)', ok: (pw) => /[a-z]/.test(pw) });
  if (eff.numbers) rules.push({ label: 'Eine Ziffer', ok: (pw) => /[0-9]/.test(pw) });
  if (eff.symbols) rules.push({ label: 'Ein Sonderzeichen', ok: (pw) => /[^A-Za-z0-9]/.test(pw) });
  return rules;
}

/** Fehlermeldung, wenn das Passwort die Regeln verletzt, sonst null */
export function validatePassword(pw: string, config: SiteConfig): string | null {
  const missing = passwordRules(config).filter((r) => !r.ok(pw)).map((r) => r.label.toLowerCase());
  if (missing.length === 0) return null;
  return `Das Passwort erfüllt nicht alle Anforderungen: ${missing.join(', ')}.`;
}
