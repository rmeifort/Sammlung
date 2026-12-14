import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { KeyRound, Loader2, LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Zwei-Faktor-Anmeldung: Hat das Konto einen eingerichteten Authenticator (TOTP), wird nach der
 * Passwort-Anmeldung der 6-stellige Code abgefragt, bevor die Website weiter genutzt werden kann.
 * Ohne Code bleibt die Sitzung auf Stufe aal1 – Admin-Rechte gibt der Server dann nicht frei.
 */
export function MfaGate({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth();
  const [needsCode, setNeedsCode] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!session) {
      setNeedsCode(false);
      return;
    }
    (async () => {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (cancelled) return;
      const required = data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
      setNeedsCode(required);
      if (required) {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        if (!cancelled) setFactorId(factors?.totp[0]?.id ?? null);
      }
    })();
    return () => { cancelled = true; };
  }, [session]);

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (verifyError) {
      setError('Der Code ist ungültig oder abgelaufen. Bitte den aktuellen Code eingeben.');
      setCode('');
    }
    // Bei Erfolg liefert onAuthStateChange eine neue Sitzung (aal2) → Gate öffnet sich.
  };

  if (!needsCode) return <>{children}</>;

  return (
    <main className="min-h-[80vh] flex items-center justify-center px-4 pt-20">
      <form onSubmit={verify} className="w-full max-w-sm bg-surface border border-border rounded-xl p-6 space-y-5">
        <div className="text-center">
          <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <KeyRound className="w-6 h-6 text-primary" />
          </div>
          <h1 className="text-xl font-semibold text-text mb-1">Zwei-Faktor-Anmeldung</h1>
          <p className="text-sm text-text-muted">Bitte den 6-stelligen Code aus Ihrer Authenticator-App eingeben.</p>
        </div>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="w-full text-center text-2xl tracking-[0.5em] py-3 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary"
          aria-label="Code aus der Authenticator-App"
        />
        {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={busy || code.length !== 6 || !factorId}
          className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          Bestätigen
        </button>
        <button
          type="button"
          onClick={() => signOut()}
          className="w-full text-sm text-text-muted hover:text-text flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          Abmelden
        </button>
      </form>
    </main>
  );
}
