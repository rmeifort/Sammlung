import { useEffect } from 'react';
import { useLocation } from 'react-router';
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

/** Setzt <link rel="canonical"> auf die kanonische Adresse der aktuellen Seite (www.meifort.com). */
export function useCanonicalUrl() {
  const { pathname } = useLocation();
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = `https://www.meifort.com${pathname === '/' ? '/' : pathname.replace(/\/+$/, '')}`;
  }, [pathname]);
}
