import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useSiteConfig } from '@/contexts/SiteConfigContext';

const SITE_URL = 'https://www.meifort.com';
const HOME_SUFFIX = 'IT-Führungskraft & Experte für Financial Markets';
const DEFAULT_DESCRIPTION =
  'Lebenslauf und persönliches Portfolio von Ralf Meifort – Abteilungsleiter Application Services Financial Markets mit über 25 Jahren Erfahrung in der Finanz-IT.';

/** Titel und Beschreibung je Seite (für Browser-Tab, Google und Link-Vorschauen). */
const PAGE_META: Record<string, { title: string; description?: string }> = {
  '/lebenslauf': {
    title: 'Lebenslauf',
    description: 'Beruflicher Werdegang von Ralf Meifort: über 25 Jahre Finanz-IT, heute Abteilungsleiter Application Services Financial Markets bei der Finanz Informatik.',
  },
  '/kontakt': {
    title: 'Kontakt',
    description: 'Kontakt zu Ralf Meifort – per E-Mail, Telefon, LinkedIn oder über das Kontaktformular.',
  },
  '/impressum': { title: 'Impressum', description: 'Impressum von www.meifort.com – Angaben gemäß § 5 DDG.' },
  '/datenschutz': { title: 'Datenschutzerklärung', description: 'Wie www.meifort.com mit personenbezogenen Daten umgeht.' },
  '/fotoalbum': { title: 'Fotoalbum' },
  '/musikbox': { title: 'Musikbox' },
  '/filebox': { title: 'Filebox' },
  '/anmelden': { title: 'Anmelden' },
  '/admin': { title: 'Administration' },
  '/passwort-zuruecksetzen': { title: 'Passwort zurücksetzen' },
  '/passwort-aendern': { title: 'Passwort ändern' },
};

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

/**
 * Setzt je Seite Titel, Beschreibung, kanonische Adresse und Open-Graph-Angaben.
 * Der Seitenname kommt aus der Konfiguration (Admin → Einstellungen).
 */
export function useSiteMeta() {
  const { pathname } = useLocation();
  const { config } = useSiteConfig();
  const siteName = config.site_name || 'Ralf Meifort';

  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    const isHome = path === '/';
    const page = PAGE_META[path] ?? (isHome ? undefined : { title: 'Seite nicht gefunden' });
    const title = page ? `${page.title} | ${siteName}` : `${siteName} | ${HOME_SUFFIX}`;
    const description = page?.description ?? DEFAULT_DESCRIPTION;
    const url = `${SITE_URL}${path}`;

    document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', url);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = url;
  }, [pathname, siteName]);
}
