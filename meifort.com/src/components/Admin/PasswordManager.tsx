import { useState } from 'react';
import { Key, Mail, Lock, Eye, EyeOff, Loader2, CheckCircle, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSiteConfig } from '@/contexts/SiteConfigContext';
import { validatePassword, effectivePasswordConfig } from '@/lib/siteConfig';
import { Link } from 'react-router';
import { AdminCard, AdminCardHeader } from './AdminCard';

interface PasswordManagerProps {
  isLoggedIn: boolean;
  userEmail?: string;
}

export default function PasswordManager({ isLoggedIn, userEmail }: PasswordManagerProps) {
  const { config } = useSiteConfig();
  const [resetEmail, setResetEmail] = useState(userEmail || '');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changeLoading, setChangeLoading] = useState(false);
  const [changeSuccess, setChangeSuccess] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [activeTab, setActiveTab] = useState<'change' | 'reset'>('change');

  const getPasswordStrength = (password: string) => {
    let strength = 0;
    if (password.length >= 8) strength++;
    if (password.length >= 12) strength++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength++;
    if (/\d/.test(password)) strength++;
    if (/[^a-zA-Z0-9]/.test(password)) strength++;
    return strength;
  };

  const strengthLabels = ['Sehr schwach', 'Schwach', 'Mittel', 'Stark', 'Sehr stark'];
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-lime-500', 'bg-emerald-500'];

  const handleResetPassword = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!supabase) {
      setResetError('Datenbank nicht verfügbar');
      return;
    }

    setResetLoading(true);
    setResetError(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(isLoggedIn ? userEmail || '' : resetEmail, {
        redirectTo: `${window.location.origin}/passwort-zuruecksetzen`
      });
      if (error) throw error;
      setResetSuccess(true);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Ein Fehler ist aufgetreten');
    } finally {
      setResetLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setChangeError('Datenbank nicht verfügbar');
      return;
    }

    if (newPassword !== confirmPassword) {
      setChangeError('Die neuen Passwörter stimmen nicht überein.');
      return;
    }

    const pwError = validatePassword(newPassword, config);
    if (pwError) {
      setChangeError(pwError);
      return;
    }

    setChangeLoading(true);
    setChangeError(null);

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: userEmail || '',
        password: currentPassword
      });
      if (signInError) throw new Error('Das aktuelle Passwort ist falsch.');

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      setChangeSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setChangeSuccess(false), 5000);
    } catch (err) {
      setChangeError(err instanceof Error ? err.message : 'Ein Fehler ist aufgetreten');
    } finally {
      setChangeLoading(false);
    }
  };

  // Non-logged-in reset success
  if (resetSuccess && !isLoggedIn) {
    return (
      <div className="max-w-md mx-auto">
        <div className="bg-surface border border-border rounded-2xl p-8 text-center shadow-lg">
          <div className="w-16 h-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Mail className="w-8 h-8 text-emerald-500" />
          </div>
          <h2 className="text-xl font-semibold text-text mb-2">E-Mail gesendet!</h2>
          <p className="text-text-muted mb-6">
            Falls ein Konto mit <strong className="text-text">{resetEmail}</strong> existiert,
            erhalten Sie in Kürze eine E-Mail mit einem Link zum Zurücksetzen.
          </p>
          <p className="text-sm text-text-muted bg-muted/50 rounded-lg p-3">
            Bitte prüfen Sie auch Ihren Spam-Ordner.
          </p>
          <button
          onClick={() => {setResetSuccess(false);setResetEmail('');}}
          className="mt-6 px-5 py-2.5 bg-muted text-text rounded-xl hover:bg-muted/80 transition-colors font-medium">

            Andere E-Mail verwenden
          </button>
        </div>
      </div>);

  }

  // Non-logged-in reset form
  if (!isLoggedIn) {
    return (
      <div className="max-w-md mx-auto">
        <div className="bg-surface border border-border rounded-2xl p-8 shadow-lg">
          <div className="text-center mb-6">
            <div className="w-14 h-14 bg-gradient-to-br from-primary/20 to-primary/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Key className="w-7 h-7 text-primary" />
            </div>
            <h2 className="text-xl font-semibold text-text">Passwort zurücksetzen</h2>
            <p className="text-text-muted text-sm mt-2">
              Geben Sie Ihre E-Mail-Adresse ein, um einen Reset-Link zu erhalten.
            </p>
          </div>

          {resetError &&
          <div className="bg-destructive/10 border border-destructive/30 text-destructive-text rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {resetError}
            </div>
          }

          <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
            <div>
              <label htmlFor="reset-email" className="block text-sm font-medium text-text mb-2">
                E-Mail-Adresse
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input
                type="email"
                id="reset-email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-input border border-border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                placeholder="ihre@email.de"
                required />

              </div>
            </div>

            <button
            type="submit"
            disabled={resetLoading}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-xl hover:bg-primary-muted transition-all hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

              {resetLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Link senden
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-border/50 text-center">
            <Link
              to="/anmelden"
              className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary-muted transition-colors font-medium">

              <ArrowLeft className="w-4 h-4" />
              Zurück zur Anmeldung
            </Link>
          </div>
        </div>
      </div>);

  }

  // Logged-in view
  const passwordStrength = getPasswordStrength(newPassword);

  return (
    <AdminCard>
      <AdminCardHeader
        icon={<Key className="w-5 h-5" />}
        title="Passwort-Verwaltung"
        description="Ändern oder zurücksetzen Sie Ihr Passwort" />


      {/* Tabs */}
      <div className="bg-muted/50 rounded-xl p-1 flex gap-1 mb-6">
        <button
        onClick={() => setActiveTab('change')}
        className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-all ${
        activeTab === 'change' ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text'}`
        }>

          Passwort ändern
        </button>
        <button
        onClick={() => setActiveTab('reset')}
        className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-all ${
        activeTab === 'reset' ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text'}`
        }>

          Per E-Mail zurücksetzen
        </button>
      </div>

      {/* Change Password Tab */}
      {activeTab === 'change' &&
      <div>
          {changeSuccess &&
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              Passwort erfolgreich geändert!
            </div>
        }

          {changeError &&
        <div className="bg-destructive/10 border border-destructive/30 text-destructive-text rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {changeError}
            </div>
        }

          <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
            <div>
              <label htmlFor="current-password" className="block text-sm font-medium text-text mb-2">
                Aktuelles Passwort
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input
              type={showCurrentPassword ? 'text' : 'password'}
              id="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full pl-10 pr-12 py-3 bg-input border border-border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder="••••••••"
              required />

                <button
              type="button"
              onClick={() => setShowCurrentPassword(!showCurrentPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text transition-colors">

                  {showCurrentPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="new-password" className="block text-sm font-medium text-text mb-2">
                Neues Passwort
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input
              type={showNewPassword ? 'text' : 'password'}
              id="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full pl-10 pr-12 py-3 bg-input border border-border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder={`Mindestens ${effectivePasswordConfig(config).minLength} Zeichen`}
              required
              minLength={effectivePasswordConfig(config).minLength} />

                <button
              type="button"
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text transition-colors">

                  {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {newPassword &&
            <div className="mt-2">
                  <div className="flex gap-1 mb-1">
                    {[...Array(5)].map((_, i) =>
                <div
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                i < passwordStrength ? strengthColors[passwordStrength - 1] : 'bg-muted'}`
                } />

                )}
                  </div>
                  <p className="text-xs text-text-muted">
                    Stärke: {strengthLabels[passwordStrength - 1] || 'Sehr schwach'}
                  </p>
                </div>
            }
            </div>

            <div>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-text mb-2">
                Neues Passwort bestätigen
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input
              type={showConfirmPassword ? 'text' : 'password'}
              id="confirm-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={`w-full pl-10 pr-12 py-3 bg-input border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 transition-colors ${
              confirmPassword && confirmPassword !== newPassword ? 'border-destructive' : 'border-border focus:border-primary'}`
              }
              placeholder="Passwort wiederholen"
              required />

                <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text transition-colors">

                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== newPassword &&
            <p className="text-xs text-destructive-text mt-1">Die Passwörter stimmen nicht überein</p>
            }
            </div>

            <button
          type="submit"
          disabled={changeLoading || !currentPassword || !newPassword || newPassword !== confirmPassword}
          className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-xl hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

              {changeLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
              Passwort ändern
            </button>
          </form>
        </div>
      }

      {/* Reset Password Tab */}
      {activeTab === 'reset' &&
      <div>
          {resetSuccess ?
        <div className="text-center py-6">
              <div className="w-14 h-14 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Mail className="w-7 h-7 text-emerald-500" />
              </div>
              <p className="text-text font-medium mb-1">E-Mail gesendet!</p>
              <p className="text-sm text-text-muted mb-4">
                Prüfen Sie Ihr Postfach für den Reset-Link.
              </p>
              <button
          onClick={() => setResetSuccess(false)}
          className="text-sm text-primary hover:text-primary-muted transition-colors font-medium">

                Erneut senden
              </button>
            </div> :

        <>
              <p className="text-text-muted text-sm mb-4">
                Wir senden Ihnen eine E-Mail mit einem Link zum Zurücksetzen Ihres Passworts:
              </p>

              <div className="bg-muted/50 rounded-xl p-4 mb-4 flex items-center gap-3">
                <Mail className="w-5 h-5 text-text-muted" />
                <span className="text-text font-medium">{userEmail}</span>
              </div>

              {resetError &&
          <div className="bg-destructive/10 border border-destructive/30 text-destructive-text rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {resetError}
                </div>
          }

              <button
          onClick={() => handleResetPassword()}
          disabled={resetLoading}
          className="w-full py-3 bg-muted text-text font-medium rounded-xl hover:bg-muted/80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

                {resetLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Reset-Link senden
              </button>
            </>
        }
        </div>
      }
    </AdminCard>);

}