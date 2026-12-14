import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router';
import { Mail, Phone, MapPin, Send, CheckCircle, Loader2, Linkedin, ShieldCheck, Home, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import SiteFooter from '@/components/Site/SiteFooter';

// Define trackable sections
const TRACKED_SECTIONS = [
  { id: 'contact-header', name: 'Kontakt Kopfbereich' },
  { id: 'contact-info', name: 'Kontaktdaten' },
  { id: 'contact-form', name: 'Kontaktformular' },
];

// Cloudflare Turnstile site key – per VITE_TURNSTILE_SITE_KEY überschreibbar
// (lokal: Cloudflare-Test-Key, da der Produktions-Key nur auf meifort.com gilt)
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAEW2_XdcNphGTBW6';

declare global {
  interface Window {
    turnstile?: {
      render: (container: string | HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        'error-callback'?: () => void;
        'expired-callback'?: () => void;
        theme?: 'light' | 'dark' | 'auto';
      }) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export default function Contact() {
  // Track which sections users actually read
  useSectionTracking(TRACKED_SECTIONS);

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaLoaded, setCaptchaLoaded] = useState(false);
  const captchaRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  const handleCaptchaSuccess = useCallback((token: string) => {
    setCaptchaToken(token);
  }, []);

  const handleCaptchaError = useCallback(() => {
    setCaptchaToken(null);
    setError('Captcha-Fehler. Bitte laden Sie die Seite neu.');
  }, []);

  const handleCaptchaExpired = useCallback(() => {
    setCaptchaToken(null);
  }, []);

  useEffect(() => {
    // Initialize Turnstile when script is loaded
    const initTurnstile = () => {
      if (window.turnstile && captchaRef.current && !widgetIdRef.current) {
        widgetIdRef.current = window.turnstile.render(captchaRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: handleCaptchaSuccess,
          'error-callback': handleCaptchaError,
          'expired-callback': handleCaptchaExpired,
          theme: 'dark'
        });
        setCaptchaLoaded(true);
      }
    };

    // Turnstile-Skript nur auf dieser Seite nachladen (nicht auf jeder Seite der Website)
    if (!window.turnstile && !document.querySelector('script[data-turnstile]')) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.dataset.turnstile = 'true';
      document.head.appendChild(script);
    }

    // Check if script is already loaded
    if (window.turnstile) {
      initTurnstile();
    } else {
      // Wait for script to load
      const checkInterval = setInterval(() => {
        if (window.turnstile) {
          clearInterval(checkInterval);
          initTurnstile();
        }
      }, 100);

      // Cleanup interval after 20 seconds
      setTimeout(() => clearInterval(checkInterval), 20000);

      return () => clearInterval(checkInterval);
    }

    return () => {
      // Cleanup widget on unmount
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [handleCaptchaSuccess, handleCaptchaError, handleCaptchaExpired]);

  const resetCaptcha = () => {
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      setCaptchaToken(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Datenbank nicht verfügbar');
      return;
    }

    if (!captchaToken) {
      setError('Bitte bestätigen Sie das Captcha.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      // Save to database
      const { error: insertError } = await supabase.
      from('contact_messages').
      insert({
        name,
        email,
        subject,
        message
      });

      if (insertError) throw insertError;

      // Send email notification with captcha token
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        if (supabaseUrl) {
          const response = await fetch(`${supabaseUrl}/functions/v1/send-contact-email`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name, email, subject, message, captchaToken })
          });

          if (!response.ok) {
            const data = await response.json();
            if (data.error?.includes('Captcha')) {
              resetCaptcha();
              throw new Error(data.error);
            }
          }
        }
      } catch (emailErr) {
        if (emailErr instanceof Error && emailErr.message.includes('Captcha')) {
          throw emailErr;
        }
        console.error('Email notification failed:', emailErr);
        // Continue anyway - message is saved in database
      }

      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ein Fehler ist aufgetreten');
      resetCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main data-ev-id="ev_9627ba3020" className="min-h-screen pt-24 pb-16">
      <div data-ev-id="ev_6861680f48" className="max-w-4xl mx-auto px-6">
        <Link data-ev-id="ev_1c33519046" to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <header id="contact-header" data-ev-id="ev_0ec721169d" className="text-center mb-10">
          <div data-ev-id="ev_0215c5066e" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mx-auto mb-4">
            <Mail className="w-5 h-5 text-primary" />
          </div>
          <h1 data-ev-id="ev_7be4e92d8d" className="text-2xl font-semibold text-text mb-2">Kontakt</h1>
          <p data-ev-id="ev_eaf106a977" className="text-text-muted text-sm max-w-md mx-auto">
            Haben Sie Fragen oder möchten Sie in Kontakt treten? Ich freue mich auf Ihre Nachricht.
          </p>
        </header>

        <div data-ev-id="ev_769b76612f" className="grid md:grid-cols-3 gap-6">
          {/* Contact Info */}
          <div id="contact-info" data-ev-id="ev_81c291709f" className="flex flex-col gap-5">
            {/* Digital Contact Group */}
            <div data-ev-id="ev_24cee757b4">
              <p data-ev-id="ev_01ebde43f9" className="text-[10px] font-medium text-text-subtle uppercase tracking-wider mb-2 px-1">
                Digital
              </p>
              <div data-ev-id="ev_53de795741" className="grid grid-cols-2 md:grid-cols-1 gap-2">
                <a data-ev-id="ev_0a3a2adfa5"
                href="mailto:ralf@meifort.com"
                className="group bg-surface border border-border hover:border-primary/30 rounded-lg p-4 transition-colors">
                  <div data-ev-id="ev_df90b69bf6" className="flex items-center gap-3">
                    <div data-ev-id="ev_406e79f6e1" className="w-9 h-9 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4 text-primary" />
                    </div>
                    <div data-ev-id="ev_4eb0eeb9b6" className="min-w-0">
                      <h3 data-ev-id="ev_f673334dd2" className="font-medium text-text text-sm">E-Mail</h3>
                      <p data-ev-id="ev_621d2d2352" className="text-text-muted text-xs truncate group-hover:text-primary transition-colors">
                        ralf@meifort.com
                      </p>
                    </div>
                  </div>
                </a>

                <a data-ev-id="ev_b88449a0f2"
                href="https://www.linkedin.com/in/ralf-meifort-610089152"
                target="_blank"
                rel="noopener noreferrer"
                className="group bg-surface border border-border hover:border-primary/30 rounded-lg p-4 transition-colors">
                  <div data-ev-id="ev_c0dc0f6046" className="flex items-center gap-3">
                    <div data-ev-id="ev_03b104ca7c" className="w-9 h-9 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <Linkedin className="w-4 h-4 text-primary" />
                    </div>
                    <div data-ev-id="ev_0c7f9a024d" className="min-w-0">
                      <h3 data-ev-id="ev_fa6efb9188" className="font-medium text-text text-sm">LinkedIn</h3>
                      <p data-ev-id="ev_203fccf609" className="text-text-muted text-xs truncate group-hover:text-primary transition-colors">
                        Profil ansehen
                      </p>
                    </div>
                  </div>
                </a>
              </div>
            </div>

            {/* Personal Contact Group */}
            <div data-ev-id="ev_b494730f8a">
              <p data-ev-id="ev_d4cf438612" className="text-[10px] font-medium text-text-subtle uppercase tracking-wider mb-2 px-1">
                Persönlich
              </p>
              <div data-ev-id="ev_4296e395ca" className="grid grid-cols-2 md:grid-cols-1 gap-2">
                <a data-ev-id="ev_c85730ffb7"
                href="tel:+491736500755"
                className="group bg-surface border border-border hover:border-primary/30 rounded-lg p-4 transition-colors">
                  <div data-ev-id="ev_604c947530" className="flex items-center gap-3">
                    <div data-ev-id="ev_09d8627935" className="w-9 h-9 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4 text-primary" />
                    </div>
                    <div data-ev-id="ev_905402cc97" className="min-w-0">
                      <h3 data-ev-id="ev_4dd0598b24" className="font-medium text-text text-sm">Telefon</h3>
                      <p data-ev-id="ev_e5132c7ab7" className="text-text-muted text-xs truncate group-hover:text-primary transition-colors">
                        0173 / 6500755
                      </p>
                    </div>
                  </div>
                </a>

                <div data-ev-id="ev_2f4fb30415" className="bg-surface border border-border rounded-lg p-4">
                  <div data-ev-id="ev_c7be0c58e9" className="flex items-center gap-3">
                    <div data-ev-id="ev_877f197d94" className="w-9 h-9 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4 text-primary" />
                    </div>
                    <div data-ev-id="ev_360ddf3d7e" className="min-w-0">
                      <h3 data-ev-id="ev_ed28d5aa89" className="font-medium text-text text-sm">Adresse</h3>
                      <p data-ev-id="ev_175af4a091" className="text-text-muted text-xs">
                        Mozartstr. 9, 71732 Tamm
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div id="contact-form" data-ev-id="ev_93aa90e6a3" className="md:col-span-2">
            {submitted ?
            <div data-ev-id="ev_314f628aab" className="bg-surface border border-border rounded-xl p-8 h-full flex flex-col items-center justify-center text-center">
                {/* Animated Success Icon */}
                <div data-ev-id="ev_f802bf30c8" className="relative mb-6">
                  <div data-ev-id="ev_baa37f3105" className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center animate-[pulse_2s_ease-in-out_1]">
                    <div data-ev-id="ev_8a7ea6c378" className="w-14 h-14 bg-emerald-500/20 rounded-full flex items-center justify-center">
                      <CheckCircle className="w-8 h-8 text-emerald-500" />
                    </div>
                  </div>
                </div>
                
                <h2 data-ev-id="ev_8c8c972975" className="text-2xl font-semibold text-text mb-2">Nachricht gesendet!</h2>
                <p data-ev-id="ev_568fbdafa3" className="text-text-muted mb-6 max-w-sm">
                  Vielen Dank für Ihre Nachricht. Ich werde mich so schnell wie möglich bei Ihnen melden.
                </p>
                
                {/* Message Summary */}
                <div data-ev-id="ev_2acfe6c4bd" className="bg-muted/50 rounded-lg p-4 mb-6 w-full max-w-sm text-left">
                  <p data-ev-id="ev_3a332fc135" className="text-xs text-text-muted uppercase tracking-wider mb-2">Ihre Nachricht</p>
                  <p data-ev-id="ev_ed009f9f33" className="text-sm text-text font-medium mb-1">{subject}</p>
                  <p data-ev-id="ev_d1dd9e7829" className="text-xs text-text-muted">Von: {name} ({email})</p>
                </div>
                
                {/* Actions */}
                <div data-ev-id="ev_f15eabe290" className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
                  <button data-ev-id="ev_726927c583"
                onClick={() => {
                  setSubmitted(false);
                  setName('');
                  setEmail('');
                  setSubject('');
                  setMessage('');
                  setCaptchaToken(null);
                  resetCaptcha();
                }}
                className="flex-1 px-4 py-2.5 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors flex items-center justify-center gap-2">

                    <Send className="w-4 h-4" />
                    Weitere Nachricht
                  </button>
                  <a data-ev-id="ev_749a829b3a"
                href="/"
                className="flex-1 px-4 py-2.5 bg-muted text-text font-medium rounded-lg hover:bg-muted/80 transition-colors flex items-center justify-center gap-2">

                    <Home className="w-4 h-4" />
                    Zur Startseite
                  </a>
                </div>
              </div> :

            <div data-ev-id="ev_3f7015f830" className="bg-surface border border-border rounded-xl p-8">
                <h2 data-ev-id="ev_c7e19ca3cc" className="text-xl font-semibold text-text mb-6">Nachricht senden</h2>

                {error &&
              <div data-ev-id="ev_3ec1fed967" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-4 text-sm">
                    {error}
                  </div>
              }

                <form data-ev-id="ev_3b7f17b3ea" onSubmit={handleSubmit} className="flex flex-col gap-4">
                  <div data-ev-id="ev_0732b583be" className="grid sm:grid-cols-2 gap-4">
                    <div data-ev-id="ev_f912f5bc41">
                      <label data-ev-id="ev_419967718f" htmlFor="name" className="block text-sm font-medium text-text mb-2">
                        Name
                      </label>
                      <input
                      data-ev-id="ev_b790078b44"
                      type="text"
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                      placeholder="Ihr Name"
                      required />

                    </div>
                    <div data-ev-id="ev_37ac86fbd0">
                      <label data-ev-id="ev_3507525fc0" htmlFor="email" className="block text-sm font-medium text-text mb-2">
                        E-Mail
                      </label>
                      <input
                      data-ev-id="ev_4b893e078f"
                      type="email"
                      id="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                      placeholder="ihre@email.de"
                      required />

                    </div>
                  </div>

                  <div data-ev-id="ev_17bd88d712">
                    <label data-ev-id="ev_451b55afbf" htmlFor="subject" className="block text-sm font-medium text-text mb-2">
                      Betreff
                    </label>
                    <input
                    data-ev-id="ev_974c0508d0"
                    type="text"
                    id="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                    placeholder="Worum geht es?"
                    required />

                  </div>

                  <div data-ev-id="ev_cfe080267f">
                    <label data-ev-id="ev_5d1cac3245" htmlFor="message" className="block text-sm font-medium text-text mb-2">
                      Nachricht
                    </label>
                    <textarea
                    data-ev-id="ev_a24f5c31a1"
                    id="message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors resize-none"
                    placeholder="Ihre Nachricht..."
                    required />

                  </div>

                  {/* Turnstile Captcha */}
                  <div data-ev-id="ev_5e8b003c71" className="flex flex-col gap-2">
                    <div data-ev-id="ev_6ac478d3b2" className="flex items-center gap-2 text-text-muted text-xs">
                      <ShieldCheck className="w-4 h-4" />
                      <span data-ev-id="ev_1fe278843c">Spam-Schutz</span>
                    </div>
                    <div data-ev-id="ev_873bd43976"
                  ref={captchaRef}
                  className="cf-turnstile"
                  data-sitekey={TURNSTILE_SITE_KEY}
                  data-theme="dark" />

                    {!captchaLoaded &&
                  <div data-ev-id="ev_ce695f06db" className="flex items-center gap-2 text-text-subtle text-sm py-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span data-ev-id="ev_c3e0424769">Captcha wird geladen...</span>
                      </div>
                  }
                  </div>

                  <button
                  data-ev-id="ev_6514813b2e"
                  type="submit"
                  disabled={submitting || !captchaToken}
                  className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    Nachricht senden
                  </button>
                  <p className="text-xs text-text-subtle text-center">
                    Ihre Angaben werden nur zur Bearbeitung der Anfrage verwendet – siehe{' '}
                    <Link to="/datenschutz" className="text-primary hover:underline">Datenschutzerklärung</Link>.
                  </p>
                </form>
              </div>
            }
          </div>
        </div>
      </div>

      <SiteFooter />
    </main>);

}