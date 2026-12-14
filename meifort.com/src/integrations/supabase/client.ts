import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  // Fehlkonfiguration beim Build (.env / .env.prod) – lieber sofort und deutlich scheitern
  throw new Error('VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY müssen gesetzt sein');
}

/** Supabase-Client der Website (lokal bzw. Produktivprojekt, je nach Build-Modus). */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);
