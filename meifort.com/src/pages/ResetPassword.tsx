import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router';
import { supabase } from '@/integrations/supabase/client';
import { useSiteConfig, validatePassword, effectivePasswordConfig } from '@/contexts/SiteConfigContext';
import { Key, ArrowLeft, Loader2, CheckCircle } from 'lucide-react';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { config } = useSiteConfig();

  useEffect(() => {
    // Check if we have a valid session from the reset link
    if (!supabase) return;

    supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        // User came from a password reset link
        console.log('Password recovery mode active');
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Datenbank nicht verfügbar');
      return;
    }

    if (password !== confirmPassword) {
      setError('Die Passwörter stimmen nicht überein.');
      return;
    }

    const pwError = validatePassword(password, config);
    if (pwError) {
      setError(pwError);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.updateUser({
        password: password
      });

      if (error) throw error;

      setSuccess(true);
      setTimeout(() => {
        navigate('/anmelden');
      }, 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Zurücksetzen des Passworts.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <main data-ev-id="ev_ab27efb522" className="min-h-screen pt-24 pb-16 flex items-center justify-center">
				<div data-ev-id="ev_6b277cb72a" className="w-full max-w-md px-6">
					<div data-ev-id="ev_d52787c652" className="bg-surface border border-primary/30 rounded-xl p-8 text-center">
						<CheckCircle className="w-16 h-16 text-primary mx-auto mb-4" />
						<h1 data-ev-id="ev_92b2eed237" className="font-serif text-2xl font-semibold text-text mb-2">Passwort geändert!</h1>
						<p data-ev-id="ev_49c32112fe" className="text-text-muted mb-4">
							Ihr Passwort wurde erfolgreich zurückgesetzt. Sie werden zur Anmeldeseite weitergeleitet...
						</p>
						<Link
              to="/anmelden"
              className="text-primary hover:text-primary-muted transition-colors">

							Jetzt anmelden
						</Link>
					</div>
				</div>
			</main>);

  }

  return (
    <main data-ev-id="ev_ee2962b170" className="min-h-screen pt-24 pb-16 flex items-center justify-center">
			<div data-ev-id="ev_0565d5be97" className="w-full max-w-md px-6">
				<Link
          to="/"
          className="inline-flex items-center gap-2 text-text-muted hover:text-primary transition-colors mb-8">

					<ArrowLeft className="w-4 h-4" />
					Zurück zur Startseite
				</Link>

				<div data-ev-id="ev_8485e69488" className="bg-surface border border-border rounded-xl p-8">
					<div data-ev-id="ev_2df34e72e0" className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
						<Key className="w-6 h-6 text-primary" />
					</div>
					<h1 data-ev-id="ev_92b7b34dbd" className="font-serif text-2xl font-semibold text-text mb-2 text-center">
						Neues Passwort festlegen
					</h1>
					<p data-ev-id="ev_0ba0c3fc95" className="text-text-muted text-center mb-6">
						Geben Sie Ihr neues Passwort ein.
					</p>

					{error &&
          <div data-ev-id="ev_4db2230a5d" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-4 text-sm">
							{error}
						</div>
          }

					<form data-ev-id="ev_b1ee62f08b" onSubmit={handleSubmit} className="flex flex-col gap-4">
						<div data-ev-id="ev_2f519acdb5">
							<label data-ev-id="ev_9d7b309720" htmlFor="password" className="block text-sm font-medium text-text mb-2">
								Neues Passwort
							</label>
							<input data-ev-id="ev_0c2357a641"
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder={`Mindestens ${effectivePasswordConfig(config).minLength} Zeichen`}
              required
              minLength={effectivePasswordConfig(config).minLength} />

						</div>

						<div data-ev-id="ev_74aecbf12f">
							<label data-ev-id="ev_a04d6ef448" htmlFor="confirmPassword" className="block text-sm font-medium text-text mb-2">
								Passwort bestätigen
							</label>
							<input data-ev-id="ev_ce8a858f01"
              type="password"
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder="Passwort wiederholen"
              required />

						</div>

						<button data-ev-id="ev_44ab175cbf"
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

							{loading && <Loader2 className="w-4 h-4 animate-spin" />}
							Passwort speichern
						</button>
					</form>
				</div>
			</div>
		</main>);

}