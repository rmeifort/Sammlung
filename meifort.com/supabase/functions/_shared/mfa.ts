// Prüft mit dem JWT des Aufrufers, ob seine Sitzung die 2FA-Anforderung erfüllt
// (Datenbankfunktion public.admin_mfa_satisfied: aal2 oder kein bestätigter zweiter Faktor).
import { createClient } from 'npm:@supabase/supabase-js@2';

export async function mfaSatisfied(token: string): Promise<boolean> {
  const asCaller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await asCaller.rpc('admin_mfa_satisfied');
  return !error && data === true;
}

export const MFA_REQUIRED_MESSAGE = 'Bitte mit dem Code aus der Authenticator-App bestätigen (Zwei-Faktor-Anmeldung).';
