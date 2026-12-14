import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { Home, SearchX } from 'lucide-react';
import SiteFooter from '@/components/Site/SiteFooter';

export default function NotFound() {
  const { pathname } = useLocation();

  // Suchmaschinen sollen die Fehlerseite nicht aufnehmen
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-xl mx-auto px-6 text-center">
        <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center mx-auto mb-6">
          <SearchX className="w-6 h-6 text-primary" />
        </div>
        <h1 className="text-2xl font-semibold text-text mb-3">Seite nicht gefunden</h1>
        <p className="text-text-muted text-sm mb-8">
          Die Adresse <code className="text-text break-all">{pathname}</code> gibt es auf dieser Website nicht.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <Home className="w-4 h-4" />
          Zur Startseite
        </Link>
      </div>
      <SiteFooter />
    </main>
  );
}
