import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { supabase } from '@/integrations/supabase/client';
import { useSiteConfig } from '@/contexts/SiteConfigContext';
import { validatePassword, effectivePasswordConfig } from '@/lib/siteConfig';
import { useAuth } from '@/contexts/AuthContext';
import { Key, ArrowLeft, Loader2, CheckCircle } from 'lucide-react';

export default function ChangePassword() {
  const { user, loading: authLoading } = useAuth();
  const { config } = useSiteConfig();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>);

  }

  if (!user) {
    return <Navigate to="/anmelden" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Datenbank nicht verfügbar');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Die neuen Passwörter stimmen nicht überein.');
      return;
    }

    const pwError = validatePassword(newPassword, config);
    if (pwError) {
      setError(pwError);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // First verify current password by re-authenticating
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email || '',
        password: currentPassword
      });

      if (signInError) {
        throw new Error('Das aktuelle Passwort ist nicht korrekt.');
      }

      // Update password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (updateError) throw updateError;

      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Ändern des Passworts.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen pt-24 pb-16 flex items-center justify-center">
			<div className="w-full max-w-md px-6">
				<Link
          to="/admin"
          className="inline-flex items-center gap-2 text-text-muted hover:text-primary transition-colors mb-8">

					<ArrowLeft className="w-4 h-4" />
					Zurück zur Administration
				</Link>

				<div className="bg-surface border border-border rounded-xl p-8">
					<div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-4">
						<Key className="w-6 h-6 text-primary" />
					</div>
					<h1 className="font-serif text-2xl font-semibold text-text mb-2 text-center">
						Passwort ändern
					</h1>
					<p className="text-text-muted text-center mb-6">
						Ändern Sie Ihr aktuelles Passwort.
					</p>

					{error &&
          <div className="bg-destructive/10 border border-destructive/30 text-destructive-text rounded-lg p-3 mb-4 text-sm">
							{error}
						</div>
          }

					{success &&
          <div className="bg-primary/10 border border-primary/30 text-primary rounded-lg p-3 mb-4 text-sm flex items-center gap-2">
							<CheckCircle className="w-4 h-4" />
							Passwort wurde erfolgreich geändert.
						</div>
          }

					<form onSubmit={handleSubmit} className="flex flex-col gap-4">
						<div>
							<label htmlFor="currentPassword" className="block text-sm font-medium text-text mb-2">
								Aktuelles Passwort
							</label>
							<input
              type="password"
              id="currentPassword"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder="Ihr aktuelles Passwort"
              required />

						</div>

						<div>
							<label htmlFor="newPassword" className="block text-sm font-medium text-text mb-2">
								Neues Passwort
							</label>
							<input
              type="password"
              id="newPassword"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder={`Mindestens ${effectivePasswordConfig(config).minLength} Zeichen`}
              required
              minLength={effectivePasswordConfig(config).minLength} />

						</div>

						<div>
							<label htmlFor="confirmPassword" className="block text-sm font-medium text-text mb-2">
								Neues Passwort bestätigen
							</label>
							<input
              type="password"
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder="Passwort wiederholen"
              required />

						</div>

						<button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

							{loading && <Loader2 className="w-4 h-4 animate-spin" />}
							Passwort ändern
						</button>
					</form>
				</div>
			</div>
		</main>);

}