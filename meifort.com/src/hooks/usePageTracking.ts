import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { supabase } from '@/integrations/supabase/client';

// Generate or retrieve a persistent visitor ID
function getVisitorId(): string {
  const key = 'visitor_id';
  let visitorId = localStorage.getItem(key);
  
  if (!visitorId) {
    visitorId = crypto.randomUUID();
    localStorage.setItem(key, visitorId);
  }
  
  return visitorId;
}

// Fetch country from IP geolocation (cached for session)
let cachedCountry: string | null = null;

async function getCountry(): Promise<string | null> {
  if (cachedCountry !== null) return cachedCountry;
  
  try {
    const response = await fetch('https://ip-api.com/json/?fields=country', {
      signal: AbortSignal.timeout(3000), // 3 second timeout
    });
    if (response.ok) {
      const data = await response.json();
      cachedCountry = data.country || null;
      return cachedCountry;
    }
  } catch {
    // Silently fail - geolocation is optional
  }
  return null;
}

export function usePageTracking() {
  const location = useLocation();
  const lastPath = useRef<string>('');

  useEffect(() => {
    if (!supabase) return;
    
    // Avoid tracking the same page twice in a row
    if (location.pathname === lastPath.current) return;
    lastPath.current = location.pathname;

    // Don't track admin pages
    if (location.pathname.startsWith('/admin')) return;

    const trackVisit = async () => {
      try {
        const country = await getCountry();
        
        await supabase.from('page_visits').insert({
          page_path: location.pathname,
          visitor_id: getVisitorId(),
          user_agent: navigator.userAgent,
          referrer: document.referrer || null,
          country: country,
        });
      } catch (err) {
        // Silently fail - don't break the app for tracking issues
        console.debug('Failed to track page visit:', err);
      }
    };

    trackVisit();
  }, [location.pathname]);
}
