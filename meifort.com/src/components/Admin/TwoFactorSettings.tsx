import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, ShieldCheck, ShieldAlert, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Factor { id: string; friendly_name?: string; created_at: string }
interface Enrollment { factorId: string; qr: string; secret: string }

/** Einrichtung der Zwei-Faktor-Anmeldung (Authenticator-App, TOTP) für das eigene Konto. */
export default function TwoFactorSettings() {
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) { setError(listError.message); return; }
    setFactors((data?.totp ?? []) as Factor[]);
    // Abgebrochene Einrichtungen (unbestätigte Faktoren) aufräumen
    for (const f of data?.all ?? []) {
      if (f.factor_type === 'totp' && f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const startEnroll = async () => {
    setBusy(true); setError(null); setMessage(null);
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Authenticator ${new Date().toLocaleDateString('de-DE')}`,
      issuer: 'meifort.com',
    });
    setBusy(false);
    if (enrollError || !data) { setError(enrollError?.message ?? 'Einrichtung fehlgeschlagen'); return; }
    setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode('');
  };

  const confirmEnroll = async (e: FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    setBusy(true); setError(null);
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.factorId, code: code.trim() });
    setBusy(false);
    if (verifyError) { setError('Code ungültig – bitte den aktuellen Code aus der App eingeben.'); setCode(''); return; }
    setEnrollment(null);
    setMessage('Zwei-Faktor-Anmeldung ist aktiv. Ab der nächsten Anmeldung wird der Code abgefragt.');
    load();
  };

  const cancelEnroll = async () => {
    if (enrollment) await supabase.auth.mfa.unenroll({ factorId: enrollment.factorId });
    setEnrollment(null);
    setCode('');
  };

  const remove = async (factorId: string) => {
    if (!window.confirm('Zwei-Faktor-Anmeldung wirklich deaktivieren? Admin-Rechte sind dann wieder nur durch das Passwort geschützt.')) return;
    setBusy(true); setError(null); setMessage(null);
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (unenrollError) { setError(unenrollError.message); return; }
    await supabase.auth.refreshSession();
    setMessage('Zwei-Faktor-Anmeldung wurde deaktiviert.');
    load();
  };

  const active = (factors ?? []).length > 0;

  return (
    <div className="bg-surface border border-border rounded-xl p-6 space-y-4 mt-6">
      <div className="flex items-center gap-3">
        {active ? <ShieldCheck className="w-5 h-5 text-emerald-500" /> : <ShieldAlert className="w-5 h-5 text-amber-500" />}
        <h3 className="text-lg font-semibold text-text">Zwei-Faktor-Anmeldung</h3>
        <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${active ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
          {factors === null ? '…' : active ? 'aktiv' : 'nicht eingerichtet'}
        </span>
      </div>
      <p className="text-sm text-text-muted">
        Mit einer Authenticator-App (z. B. Microsoft/Google Authenticator, 1Password) wird nach dem Passwort zusätzlich ein
        6-stelliger Code abgefragt. Ist sie eingerichtet, gibt der Server Admin-Rechte nur nach Eingabe des Codes frei.
      </p>

      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      {message && <p className="text-sm text-emerald-500">{message}</p>}

      {factors === null && <Loader2 className="w-5 h-5 animate-spin text-primary" />}

      {active && !enrollment && (
        <ul className="space-y-2">
          {factors!.map((f) => (
            <li key={f.id} className="flex items-center gap-3 text-sm bg-background border border-border rounded-lg px-3 py-2">
              <span className="text-text">{f.friendly_name || 'Authenticator'}</span>
              <span className="text-text-subtle">seit {new Date(f.created_at).toLocaleDateString('de-DE')}</span>
              <button
                type="button"
                onClick={() => remove(f.id)}
                disabled={busy}
                className="ml-auto inline-flex items-center gap-1 text-red-400 hover:text-red-300 disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" /> Entfernen
              </button>
            </li>
          ))}
        </ul>
      )}

      {factors !== null && !active && !enrollment && (
        <button
          type="button"
          onClick={startEnroll}
          disabled={busy}
          className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:bg-primary-muted disabled:opacity-50 inline-flex items-center gap-2"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          Jetzt einrichten
        </button>
      )}

      {enrollment && (
        <form onSubmit={confirmEnroll} className="space-y-4">
          <ol className="text-sm text-text-muted list-decimal pl-5 space-y-1">
            <li>QR-Code mit der Authenticator-App scannen (oder den Schlüssel von Hand eingeben).</li>
            <li>Den angezeigten 6-stelligen Code unten eingeben.</li>
          </ol>
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <img src={enrollment.qr} alt="QR-Code für die Authenticator-App" className="w-44 h-44 bg-white rounded-lg p-2" />
            <div className="text-sm space-y-1 min-w-0">
              <p className="text-text-muted">Schlüssel:</p>
              <code className="block text-text break-all select-all bg-background border border-border rounded px-2 py-1">{enrollment.secret}</code>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-36 text-center tracking-widest py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary"
              aria-label="Code aus der Authenticator-App"
            />
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-lg hover:bg-primary-muted disabled:opacity-50 inline-flex items-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              Bestätigen und aktivieren
            </button>
            <button type="button" onClick={cancelEnroll} className="text-sm text-text-muted hover:text-text">Abbrechen</button>
          </div>
        </form>
      )}
    </div>
  );
}
