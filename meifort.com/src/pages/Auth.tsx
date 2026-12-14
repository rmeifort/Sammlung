import { useState, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useSiteConfig, passwordRules, validatePassword, effectivePasswordConfig } from '@/contexts/SiteConfigContext';
import { supabase } from '@/integrations/supabase/client';
import { Mail, Lock, User, ArrowLeft, Loader2, Eye, EyeOff, Check, X } from 'lucide-react';
import { Link } from 'react-router';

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
    <main data-ev-id="ev_44407149b4" className="min-h-screen pt-24 pb-16 flex items-center justify-center">
      <div data-ev-id="ev_afc0c9375a" className="w-full max-w-md px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-text-muted hover:text-primary transition-colors mb-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Zurück zur Startseite
        </Link>

        <div data-ev-id="ev_e308a503cc" className="bg-surface border border-border rounded-xl p-8">
          <h1 data-ev-id="ev_7bfd29c7cf" className="font-serif text-2xl font-semibold text-text mb-2 text-center">
            {showResetForm ? 'Passwort zurücksetzen' : isLogin ? 'Anmelden' : 'Registrieren'}
          </h1>
          <p data-ev-id="ev_c2d993fca0" className="text-text-muted text-center mb-6">
            {showResetForm ?
            'Geben Sie Ihre E-Mail-Adresse ein' :
            isLogin ?
            'Melden Sie sich an, um auf das Fotoalbum zuzugreifen' :
            'Erstellen Sie ein Konto, um Zugang anzufordern'}
          </p>

          {/* Error Message with aria-live */}
          <div data-ev-id="ev_4452d3ba67" aria-live="polite" aria-atomic="true">
            {error &&
            <div data-ev-id="ev_fdbf7d9204"
            role="alert"
            className="bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-4 text-sm flex items-start gap-2">
                <X className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                {error}
              </div>
            }
          </div>

          {/* Success Message with aria-live */}
          <div data-ev-id="ev_c539293d8e" aria-live="polite" aria-atomic="true">
            {message &&
            <div data-ev-id="ev_2b30145444"
            role="status"
            className="bg-primary/10 border border-primary/30 text-primary rounded-lg p-3 mb-4 text-sm flex items-start gap-2">
                <Check className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                {message}
              </div>
            }
          </div>

          {showResetForm ?
          <form data-ev-id="ev_279a1477d3" onSubmit={handleResetPassword} className="flex flex-col gap-4">
              <div data-ev-id="ev_1c29d06e2e">
                <label data-ev-id="ev_30dd58f8ec" htmlFor="resetEmail" className="block text-sm font-medium text-text mb-2">
                  E-Mail
                </label>
                <div data-ev-id="ev_00bbb7b40a" className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                  <input data-ev-id="ev_9404f783bd"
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

              <button data-ev-id="ev_1b952106b5"
            type="submit"
            disabled={resetLoading}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {resetLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Link senden
              </button>

              <button data-ev-id="ev_5f3b98b5c2"
            type="button"
            onClick={() => {
              setShowResetForm(false);
              setError(null);
            }}
            className="text-text-muted hover:text-primary transition-colors text-sm text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded py-1">
                Zurück zur Anmeldung
              </button>
            </form> :

          <form data-ev-id="ev_f161e653b9" onSubmit={handleSubmit} className="flex flex-col gap-4">
              {!isLogin &&
            <div data-ev-id="ev_721987b473">
                  <label data-ev-id="ev_fc133c37d5" htmlFor="fullName" className="block text-sm font-medium text-text mb-2">
                    Vollständiger Name
                  </label>
                  <div data-ev-id="ev_33f8ff898c" className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                    <input
                  data-ev-id="ev_7ca4bfe09a"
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

              <div data-ev-id="ev_ecfafb3e47">
                <label data-ev-id="ev_7ae1cc05ff" htmlFor="email" className="block text-sm font-medium text-text mb-2">
                  E-Mail
                </label>
                <div data-ev-id="ev_590cb55855" className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                  <input
                  data-ev-id="ev_34726e64cd"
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

              <div data-ev-id="ev_41c437e773">
                <label data-ev-id="ev_f10167ebc2" htmlFor="password" className="block text-sm font-medium text-text mb-2">
                  Passwort
                </label>
                <div data-ev-id="ev_0b4a854cb5" className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-subtle" aria-hidden="true" />
                  <input
                  data-ev-id="ev_14c2912a96"
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-12 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  placeholder="••••••••"
                  required
                  minLength={isLogin ? undefined : effectivePasswordConfig(config).minLength}
                  autoComplete={isLogin ? 'current-password' : 'new-password'} />

                  <button data-ev-id="ev_629ef4472c"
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
              <div data-ev-id="ev_24b33beae8" className="mt-3">
                    <div data-ev-id="ev_eea0ef09e1" className="flex gap-1 mb-1">
                      {[1, 2, 3, 4, 5].map((level) =>
                  <div data-ev-id="ev_a517b39e72"
                  key={level}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                  level <= passwordStrength.score ? passwordStrength.color : 'bg-border'}`
                  } />

                  )}
                    </div>
                    <p data-ev-id="ev_5e54e138db" className="text-xs text-text-muted">
                      Passwortstärke: <span data-ev-id="ev_5c064d666d" className="font-medium">{passwordStrength.label}</span>
                    </p>
                    <ul data-ev-id="ev_cb232ff519" className="mt-2 text-xs text-text-muted flex flex-col gap-1">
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
            <div data-ev-id="ev_8148a44ac8" className="text-right">
                  <button data-ev-id="ev_1eb8cc21a6"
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
              data-ev-id="ev_c251784d80"
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isLogin ? 'Anmelden' : 'Registrieren'}
              </button>
              {!isLogin &&
              <p className="text-xs text-text-subtle text-center">
                  Mit der Registrierung werden Ihre Angaben gemäß der{' '}
                  <Link to="/datenschutz" className="text-primary hover:underline">Datenschutzerklärung</Link> verarbeitet.
                </p>
              }
            </form>
          }

          {!showResetForm &&
          <div data-ev-id="ev_5f63d19e40" className="mt-6 pt-6 border-t border-border text-center">
              <p data-ev-id="ev_58b1e8680f" className="text-text-muted text-sm">
                {isLogin ? 'Noch kein Konto?' : 'Bereits registriert?'}{' '}
                <button
                data-ev-id="ev_e407502600"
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