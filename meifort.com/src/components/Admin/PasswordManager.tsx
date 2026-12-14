import { useState } from 'react';
import { Key, Mail, Lock, Eye, EyeOff, Loader2, CheckCircle, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSiteConfig, validatePassword, effectivePasswordConfig } from '@/contexts/SiteConfigContext';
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
      <div data-ev-id="ev_045fe66573" className="max-w-md mx-auto">
        <div data-ev-id="ev_24a2c4c045" className="bg-surface border border-border rounded-2xl p-8 text-center shadow-lg">
          <div data-ev-id="ev_205d295f82" className="w-16 h-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Mail className="w-8 h-8 text-emerald-500" />
          </div>
          <h2 data-ev-id="ev_61d3eb382b" className="text-xl font-semibold text-text mb-2">E-Mail gesendet!</h2>
          <p data-ev-id="ev_0e47d40859" className="text-text-muted mb-6">
            Falls ein Konto mit <strong data-ev-id="ev_1c4a0c3e5d" className="text-text">{resetEmail}</strong> existiert,
            erhalten Sie in Kürze eine E-Mail mit einem Link zum Zurücksetzen.
          </p>
          <p data-ev-id="ev_7b85d1a4f3" className="text-sm text-text-muted bg-muted/50 rounded-lg p-3">
            Bitte prüfen Sie auch Ihren Spam-Ordner.
          </p>
          <button data-ev-id="ev_2f4ca5354d"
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
      <div data-ev-id="ev_5f8803e656" className="max-w-md mx-auto">
        <div data-ev-id="ev_058b58d336" className="bg-surface border border-border rounded-2xl p-8 shadow-lg">
          <div data-ev-id="ev_4a3e22ae2b" className="text-center mb-6">
            <div data-ev-id="ev_e4b3755f3b" className="w-14 h-14 bg-gradient-to-br from-primary/20 to-primary/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Key className="w-7 h-7 text-primary" />
            </div>
            <h2 data-ev-id="ev_9f5d436d4f" className="text-xl font-semibold text-text">Passwort zurücksetzen</h2>
            <p data-ev-id="ev_487803ae1a" className="text-text-muted text-sm mt-2">
              Geben Sie Ihre E-Mail-Adresse ein, um einen Reset-Link zu erhalten.
            </p>
          </div>

          {resetError &&
          <div data-ev-id="ev_6b582f4581" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {resetError}
            </div>
          }

          <form data-ev-id="ev_2cff49d59c" onSubmit={handleResetPassword} className="flex flex-col gap-4">
            <div data-ev-id="ev_cb21cb7ec5">
              <label data-ev-id="ev_2194fe33ce" htmlFor="reset-email" className="block text-sm font-medium text-text mb-2">
                E-Mail-Adresse
              </label>
              <div data-ev-id="ev_2301d38be3" className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input data-ev-id="ev_47fbe3b3b6"
                type="email"
                id="reset-email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-input border border-border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                placeholder="ihre@email.de"
                required />

              </div>
            </div>

            <button data-ev-id="ev_7752aa69b1"
            type="submit"
            disabled={resetLoading}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-xl hover:bg-primary-muted transition-all hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

              {resetLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Link senden
            </button>
          </form>

          <div data-ev-id="ev_7058364ee7" className="mt-6 pt-4 border-t border-border/50 text-center">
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
      <div data-ev-id="ev_938bdb890e" className="bg-muted/50 rounded-xl p-1 flex gap-1 mb-6">
        <button data-ev-id="ev_8e801f5bab"
        onClick={() => setActiveTab('change')}
        className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-all ${
        activeTab === 'change' ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text'}`
        }>

          Passwort ändern
        </button>
        <button data-ev-id="ev_baeb2fadc0"
        onClick={() => setActiveTab('reset')}
        className={`flex-1 px-4 py-2.5 rounded-lg font-medium text-sm transition-all ${
        activeTab === 'reset' ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text'}`
        }>

          Per E-Mail zurücksetzen
        </button>
      </div>

      {/* Change Password Tab */}
      {activeTab === 'change' &&
      <div data-ev-id="ev_31c4f10e78">
          {changeSuccess &&
        <div data-ev-id="ev_2ed91769d6" className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              Passwort erfolgreich geändert!
            </div>
        }

          {changeError &&
        <div data-ev-id="ev_ef9f5c4e19" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {changeError}
            </div>
        }

          <form data-ev-id="ev_0224a915b5" onSubmit={handleChangePassword} className="flex flex-col gap-4">
            <div data-ev-id="ev_4dded51043">
              <label data-ev-id="ev_d76f047b0b" htmlFor="current-password" className="block text-sm font-medium text-text mb-2">
                Aktuelles Passwort
              </label>
              <div data-ev-id="ev_2e3a8c83ca" className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input data-ev-id="ev_fc58bad3a6"
              type={showCurrentPassword ? 'text' : 'password'}
              id="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full pl-10 pr-12 py-3 bg-input border border-border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder="••••••••"
              required />

                <button data-ev-id="ev_c3cbcae815"
              type="button"
              onClick={() => setShowCurrentPassword(!showCurrentPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text transition-colors">

                  {showCurrentPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div data-ev-id="ev_551dd74a59">
              <label data-ev-id="ev_21a8d2e45c" htmlFor="new-password" className="block text-sm font-medium text-text mb-2">
                Neues Passwort
              </label>
              <div data-ev-id="ev_53fde4aef5" className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input data-ev-id="ev_28384a41b6"
              type={showNewPassword ? 'text' : 'password'}
              id="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full pl-10 pr-12 py-3 bg-input border border-border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              placeholder={`Mindestens ${effectivePasswordConfig(config).minLength} Zeichen`}
              required
              minLength={effectivePasswordConfig(config).minLength} />

                <button data-ev-id="ev_1aa98eebbf"
              type="button"
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text transition-colors">

                  {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {newPassword &&
            <div data-ev-id="ev_17d0c45169" className="mt-2">
                  <div data-ev-id="ev_b6c3bbf1a2" className="flex gap-1 mb-1">
                    {[...Array(5)].map((_, i) =>
                <div data-ev-id="ev_bf16547820"
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                i < passwordStrength ? strengthColors[passwordStrength - 1] : 'bg-muted'}`
                } />

                )}
                  </div>
                  <p data-ev-id="ev_7a50a7505d" className="text-xs text-text-muted">
                    Stärke: {strengthLabels[passwordStrength - 1] || 'Sehr schwach'}
                  </p>
                </div>
            }
            </div>

            <div data-ev-id="ev_b0ed93b678">
              <label data-ev-id="ev_39919ac6b2" htmlFor="confirm-password" className="block text-sm font-medium text-text mb-2">
                Neues Passwort bestätigen
              </label>
              <div data-ev-id="ev_6849f5f825" className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input data-ev-id="ev_454a478485"
              type={showConfirmPassword ? 'text' : 'password'}
              id="confirm-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={`w-full pl-10 pr-12 py-3 bg-input border rounded-xl text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 transition-colors ${
              confirmPassword && confirmPassword !== newPassword ? 'border-destructive' : 'border-border focus:border-primary'}`
              }
              placeholder="Passwort wiederholen"
              required />

                <button data-ev-id="ev_9437968a7a"
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text transition-colors">

                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== newPassword &&
            <p data-ev-id="ev_4a47d24370" className="text-xs text-destructive mt-1">Die Passwörter stimmen nicht überein</p>
            }
            </div>

            <button data-ev-id="ev_d657537d40"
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
      <div data-ev-id="ev_14df0ae67b">
          {resetSuccess ?
        <div data-ev-id="ev_0c65b4de69" className="text-center py-6">
              <div data-ev-id="ev_18a9a63427" className="w-14 h-14 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Mail className="w-7 h-7 text-emerald-500" />
              </div>
              <p data-ev-id="ev_6b9363111a" className="text-text font-medium mb-1">E-Mail gesendet!</p>
              <p data-ev-id="ev_b452932b19" className="text-sm text-text-muted mb-4">
                Prüfen Sie Ihr Postfach für den Reset-Link.
              </p>
              <button data-ev-id="ev_f27833d19c"
          onClick={() => setResetSuccess(false)}
          className="text-sm text-primary hover:text-primary-muted transition-colors font-medium">

                Erneut senden
              </button>
            </div> :

        <>
              <p data-ev-id="ev_1d0fc006b8" className="text-text-muted text-sm mb-4">
                Wir senden Ihnen eine E-Mail mit einem Link zum Zurücksetzen Ihres Passworts:
              </p>

              <div data-ev-id="ev_8d3a4ed092" className="bg-muted/50 rounded-xl p-4 mb-4 flex items-center gap-3">
                <Mail className="w-5 h-5 text-text-muted" />
                <span data-ev-id="ev_23a6659710" className="text-text font-medium">{userEmail}</span>
              </div>

              {resetError &&
          <div data-ev-id="ev_fdd414176d" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-3 mb-4 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {resetError}
                </div>
          }

              <button data-ev-id="ev_4826d2e416"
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