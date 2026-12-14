import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { supabase } from '@/integrations/supabase/client';
import { getVisitorId } from '@/lib/visitorId';
import { isPrerendering } from '@/lib/tracking';
import { useAuth } from '@/contexts/AuthContext';


// Land datenschutzfreundlich schätzen – ohne externen Dienst und ohne IP-Adresse:
// zuerst über die Zeitzone, sonst über die Region der Browsersprache (z. B. de-AT → Österreich).
const TIMEZONE_COUNTRY: Record<string, string> = {
  'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH',
  'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE', 'Europe/Luxembourg': 'LU', 'Europe/Paris': 'FR',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Madrid': 'ES', 'Europe/Lisbon': 'PT',
  'Europe/Rome': 'IT', 'Europe/Copenhagen': 'DK', 'Europe/Stockholm': 'SE', 'Europe/Oslo': 'NO',
  'Europe/Helsinki': 'FI', 'Europe/Warsaw': 'PL', 'Europe/Prague': 'CZ', 'Europe/Budapest': 'HU',
  'Europe/Athens': 'GR', 'Europe/Istanbul': 'TR', 'Europe/Kyiv': 'UA', 'Europe/Kiev': 'UA',
  'Europe/Moscow': 'RU', 'Europe/Bucharest': 'RO', 'Europe/Sofia': 'BG', 'Europe/Zagreb': 'HR',
  'Europe/Belgrade': 'RS', 'Europe/Ljubljana': 'SI', 'Europe/Bratislava': 'SK', 'Atlantic/Canary': 'ES',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
  'America/Phoenix': 'US', 'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Toronto': 'CA',
  'America/Vancouver': 'CA', 'America/Mexico_City': 'MX', 'America/Sao_Paulo': 'BR',
  'America/Argentina/Buenos_Aires': 'AR', 'Asia/Tokyo': 'JP', 'Asia/Shanghai': 'CN', 'Asia/Hong_Kong': 'HK',
  'Asia/Singapore': 'SG', 'Asia/Kolkata': 'IN', 'Asia/Dubai': 'AE', 'Asia/Bangkok': 'TH',
  'Asia/Seoul': 'KR', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Pacific/Auckland': 'NZ',
  'Africa/Johannesburg': 'ZA', 'Africa/Cairo': 'EG',
};

function getCountry(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let code: string | undefined = TIMEZONE_COUNTRY[tz];
    if (!code) {
      const lang = navigator.languages?.[0] || navigator.language || '';
      code = lang.split('-')[1]?.toUpperCase();
    }
    if (!code || !/^[A-Z]{2}$/.test(code)) return null;
    return new Intl.DisplayNames(['de'], { type: 'region' }).of(code) ?? null;
  } catch {
    return null;
  }
}

export function usePageTracking() {
  const location = useLocation();
  const lastPath = useRef<string>('');
  // Erster Aufruf übernimmt die externe Herkunft, Seitenwechsel in der SPA gelten als intern
  const isFirstView = useRef(true);

  const { isAdmin, loading: authLoading } = useAuth();

  useEffect(() => {
    // Erst entscheiden, wenn feststeht, wer angemeldet ist
    if (authLoading) return;

    // Avoid tracking the same page twice in a row
    if (location.pathname === lastPath.current) return;
    const previousPath = lastPath.current;
    lastPath.current = location.pathname;

    // Nicht zählen: Admin-Seiten, eigene Besuche als Admin und das Vorrendern beim Build
    if (location.pathname.startsWith('/admin') || isAdmin || isPrerendering()) return;

    let referrer: string | null;
    if (isFirstView.current) {
      isFirstView.current = false;
      let external: string | null = null;
      try {
        if (document.referrer && new URL(document.referrer).host !== window.location.host) external = document.referrer;
      } catch {/* ungültige Referrer ignorieren */}
      referrer = external;
    } else {
      referrer = `${window.location.origin}${previousPath}`;
    }

    const trackVisit = async () => {
      try {
        const country = getCountry();
        
        await supabase.from('page_visits').insert({
          page_path: location.pathname,
          visitor_id: getVisitorId(),
          user_agent: navigator.userAgent,
          referrer,
          country: country,
        });
      } catch (err) {
        // Silently fail - don't break the app for tracking issues
        console.debug('Failed to track page visit:', err);
      }
    };

    trackVisit();
  }, [location.pathname, authLoading, isAdmin]);
}
