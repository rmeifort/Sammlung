import { useState, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useSiteConfig } from '@/contexts/SiteConfigContext';
import { passwordRules, validatePassword, effectivePasswordConfig } from '@/lib/siteConfig';
import { supabase } from '@/integrations/supabase/client';
import { Mail, Lock, User, ArrowLeft, Loader2, Eye, EyeOff, Check, X } from 'lucide-react';

function getPasswordStrength(password: string): {score: number;label: string;color: string;} {
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { score, label: 'Schwach', color: 'bg-red-500' };
  if (score <= 2) return { score, label: 'Mäßig', color: 'bg-orange-500' };
  if (score <= 3) return { score, label: 'Gut', color: 'bg-yellow-500' };
  return { score, label: 'Stark', color: 'bg-green-500' };
}

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { config } = useSiteConfig();
  const rules = useMemo(() => passwordRules(config), [config]);
  const [message, setMessage] = useState<string | null>(() =>
  searchParams.get('grund') === 'timeout' ?
  'Sie wurden wegen Inaktivität automatisch abgemeldet. Bitte melden Sie sich erneut an.' :
  null
  );

  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Datenbank nicht verfügbar');
      return;
    }

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password
        });
        if (error) throw error;
        navigate('/');
      } else {
        const pwError = validatePassword(password, config);
        if (pwError) {
          setError(pwError);
          return;
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`
          }
        });
        if (error) throw error;
        setMessage('Registrierung erfolgreich! Bitte bestätigen Sie Ihre E-Mail-Adresse.');
        setIsLogin(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ein Fehler ist aufgetreten');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Datenbank nicht verfügbar');
      return;
    }

    setResetLoading(true);
    setError(null);
    setMessage(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: `${window.location.origin}/passwort-zuruecksetzen`
      });
      if (error) throw error;
      setMessage('Falls ein Konto existiert, erhalten Sie eine E-Mail mit einem Link zum Zurücksetzen.');
      setShowResetForm(false);
      setResetEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ein Fehler ist aufgetreten');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <main className="min-h-screen pt-24 pb-16 flex items-center justify-center">
      <div className="w-full max-w-md px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-text-muted hover:text-primary transition-colors mb-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Zurück zur Startseite
        </Link>

        <div className="bg-surface border border-border rounded-xl p-8">
          <h1 className="font-serif text-2xl font-semibold text-text mb-2 text-center">
            {showResetForm ? 'Passwort zurücksetzen' : isLogin ? 'Anmelden' : 'Registrieren'}
          </h1>
          <p className="text-text-muted text-center mb-6">
            {showResetForm ?
            'Geben Sie Ihre E-Mail-Adresse ein' :
            isLogin ?
            'Melden Sie sich an, um auf das Fotoalbum zuzugreifen' :
            'Erstellen Sie ein Konto, um Zugang anzufordern'}
          </p>

          {/* Error Message with aria-live */}
          <div aria-live="polite" aria-atomic="true">
            {error &&
            <div
            role="alert"
            className="bg-destructive/10 border border-destructive/30 text-destructive-text rounded-lg p-3 mb-4 text-sm flex items-start gap-2">
                <X className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                {error}
              </div>
            }
          </div>

          {/* Success Message with aria-live */}
          <div aria-live="polite" aria-atomic="true">
            {message &&
            <div
            role="status"
            className="bg-primary/10 border border-primary/30 text-primary rounded-lg p-3 mb-4 text-sm flex items-start gap-2">
                <Check className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                {message}
              </div>
            }
          </div>

          {showResetForm ?
          <form onSubmit={handleResetPassword} className="flex flex-col gap-4">
              <div>
                <label htmlFor="resetEmail" className="block text-sm font-medium text-text mb-2">
                  E-Mail
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                  <input
                type="email"
                id="resetEmail"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                placeholder="ihre@email.de"
                required
                autoComplete="email" />

                </div>
              </div>

              <button
            type="submit"
            disabled={resetLoading}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {resetLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Link senden
              </button>

              <button
            type="button"
            onClick={() => {
              setShowResetForm(false);
              setError(null);
            }}
            className="text-text-muted hover:text-primary transition-colors text-sm text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded py-1">
                Zurück zur Anmeldung
              </button>
            </form> :

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {!isLogin &&
            <div>
                  <label htmlFor="fullName" className="block text-sm font-medium text-text mb-2">
                    Vollständiger Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                    <input
                  type="text"
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  placeholder="Max Mustermann"
                  required={!isLogin}
                  autoComplete="name" />

                  </div>
                </div>
            }

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-text mb-2">
                  E-Mail
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                  <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  placeholder="ihre@email.de"
                  required
                  autoComplete="email" />

                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-text mb-2">
                  Passwort
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                  <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-12 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  placeholder="••••••••"
                  required
                  minLength={isLogin ? undefined : effectivePasswordConfig(config).minLength}
                  autoComplete={isLogin ? 'current-password' : 'new-password'} />

                  <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-subtle hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}>
                    {showPassword ?
                  <EyeOff className="w-5 h-5" aria-hidden="true" /> :

                  <Eye className="w-5 h-5" aria-hidden="true" />
                  }
                  </button>
                </div>

                {/* Password Strength Indicator (only for registration) */}
                {!isLogin && password.length > 0 &&
              <div className="mt-3">
                    <div className="flex gap-1 mb-1">
                      {[1, 2, 3, 4, 5].map((level) =>
                  <div
                  key={level}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                  level <= passwordStrength.score ? passwordStrength.color : 'bg-border'}`
                  } />

                  )}
                    </div>
                    <p className="text-xs text-text-muted">
                      Passwortstärke: <span className="font-medium">{passwordStrength.label}</span>
                    </p>
                    <ul className="mt-2 text-xs text-text-muted flex flex-col gap-1">
                      {rules.map((rule) => {
                    const ok = rule.ok(password);
                    return (
                      <li key={rule.label} className={`flex items-center gap-1 ${ok ? 'text-green-600' : ''}`}>
                            {ok ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                            {rule.label}
                          </li>);

                  })}
                    </ul>
                  </div>
              }
              </div>

              {/* Forgot Password Link (only for login) */}
              {isLogin &&
            <div className="text-right">
                  <button
              type="button"
              onClick={() => {
                setShowResetForm(true);
                setError(null);
                setMessage(null);
              }}
              className="text-sm text-primary hover:text-primary-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded">
                    Passwort vergessen?
                  </button>
                </div>
            }

              <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isLogin ? 'Anmelden' : 'Registrieren'}
              </button>
              {!isLogin &&
              <p className="text-xs text-text-subtle text-center">
                  Mit der Registrierung werden Ihre Angaben gemäß der{' '}
                  <Link to="/datenschutz" className="text-primary underline underline-offset-2 hover:text-primary-muted">Datenschutzerklärung</Link> verarbeitet.
                </p>
              }
            </form>
          }

          {!showResetForm &&
          <div className="mt-6 pt-6 border-t border-border text-center">
              <p className="text-text-muted text-sm">
                {isLogin ? 'Noch kein Konto?' : 'Bereits registriert?'}{' '}
                <button
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError(null);
                  setMessage(null);
                  setPassword('');
                }}
                className="text-primary hover:text-primary-muted transition-colors font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded">
                  {isLogin ? 'Jetzt registrieren' : 'Jetzt anmelden'}
                </button>
              </p>
            </div>
          }
        </div>
      </div>
    </main>);

}