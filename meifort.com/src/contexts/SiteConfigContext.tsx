import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { DEFAULT_SITE_CONFIG, type SiteConfig } from '@/lib/siteConfig';

interface SiteConfigContextValue {
  config: SiteConfig;
  loaded: boolean;
  reload: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: DEFAULT_SITE_CONFIG,
  loaded: false,
  reload: async () => {}
});

export function SiteConfigProvider({ children }: {children: ReactNode;}) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!supabase) {
      setLoaded(true);
      return;
    }
    const { data } = await supabase.
    from('site_config').
    select('password_min_length, password_require_uppercase, password_require_lowercase, password_require_numbers, password_require_symbols, session_timeout_minutes, site_name, maintenance_mode').
    eq('id', 1).
    maybeSingle();
    if (data) setConfig({ ...DEFAULT_SITE_CONFIG, ...data });
    setLoaded(true);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return <SiteConfigContext.Provider value={{ config, loaded, reload }}>{children}</SiteConfigContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSiteConfig = () => useContext(SiteConfigContext);
