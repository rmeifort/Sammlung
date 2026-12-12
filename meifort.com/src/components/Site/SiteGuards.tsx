import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Wrench } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useSiteConfig } from '@/contexts/SiteConfigContext';

/** Seitenname aus der Konfiguration im Browser-Tab */
export function useDocumentTitle() {
  const { config, loaded } = useSiteConfig();
  useEffect(() => {
    if (!loaded || !config.site_name) return;
    const rest = document.title.includes('|') ? document.title.slice(document.title.indexOf('|')) : '';
    document.title = `${config.site_name}${rest ? ` ${rest}` : ''}`;
  }, [config.site_name, loaded]);
}

/**
 * Automatische Abmeldung nach Inaktivität (Admin → Konfiguration → Session-Timeout).
 * 0 = deaktiviert. Aktivität in einem Tab gilt für alle Tabs (localStorage).
 */
export function SessionTimeout() {
  const { user, signOut } = useAuth();
  const { config } = useSiteConfig();
  const navigate = useNavigate();
  const minutes = config.session_timeout_minutes;
  const lastWrite = useRef(0);
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;

  useEffect(() => {
    if (!user?.id || !minutes || minutes <= 0) return;
    const KEY = 'last_activity_at';
    const touch = () => {
      const now = Date.now();
      if (now - lastWrite.current < 15_000) return; // nicht bei jeder Mausbewegung schreiben
      lastWrite.current = now;
      localStorage.setItem(KEY, String(now));
    };
    lastWrite.current = 0;
    touch();
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(async () => {
      const last = Number(localStorage.getItem(KEY)) || Date.now();
      if (Date.now() - last > minutes * 60_000) {
        window.clearInterval(timer);
        await signOutRef.current();
        navigate('/anmelden?grund=timeout');
      }
    }, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      window.clearInterval(timer);
    };
  }, [user?.id, minutes, navigate]);

  return null;
}

const MAINTENANCE_ALLOWED = ['/anmelden', '/admin', '/passwort-zuruecksetzen', '/passwort-aendern'];

/** Wartungsmodus: Besucher sehen eine Hinweisseite, Admins und Anmeldung bleiben erreichbar */
export function MaintenanceGate({ children }: {children: ReactNode;}) {
  const { config } = useSiteConfig();
  const { isAdmin, loading } = useAuth();
  const { pathname } = useLocation();

  if (!config.maintenance_mode || isAdmin || loading || MAINTENANCE_ALLOWED.some((p) => pathname.startsWith(p))) {
    return (
      <>
        {config.maintenance_mode && isAdmin &&
        <div className="bg-amber-500 text-white text-sm text-center py-1.5 px-4">
            Wartungsmodus ist aktiv – Besucher sehen nur die Wartungsseite.
          </div>
        }
        {children}
      </>);

  }

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="max-w-md text-center">
        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-5">
          <Wrench className="w-8 h-8 text-primary" />
        </div>
        <h1 className="text-2xl font-semibold text-text mb-2">Wartungsarbeiten</h1>
        <p className="text-text-muted">
          {config.site_name} wird gerade überarbeitet und ist in Kürze wieder erreichbar. Vielen Dank für Ihre Geduld.
        </p>
      </div>
    </main>);

}
