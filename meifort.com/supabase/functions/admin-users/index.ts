// Benutzerverwaltung für Admins (braucht den Service-Role-Key, daher serverseitig):
//   { action: 'update-name',    userId, fullName }
//   { action: 'reset-password', userId, redirectTo }  -> Mail an die E-Mail-Adresse des Kontos
//   { action: 'delete',         userId }
// Aufrufer muss angemeldet und Admin sein (profiles.is_admin oder Eintrag in admin_users).
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Nur POST erlaubt' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // --- Aufrufer prüfen
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Nicht angemeldet' }, 401);
  const { data: callerData, error: callerError } = await admin.auth.getUser(token);
  const caller = callerData?.user;
  if (callerError || !caller) return json({ error: 'Nicht angemeldet' }, 401);

  const [{ data: callerProfile }, { data: adminRow }] = await Promise.all([
    admin.from('profiles').select('is_admin').eq('id', caller.id).maybeSingle(),
    admin.from('admin_users').select('user_id').eq('user_id', caller.id).maybeSingle(),
  ]);
  if (!callerProfile?.is_admin && !adminRow) return json({ error: 'Nur für Admins' }, 403);

  // --- Eingaben
  let body: { action?: string; userId?: string; fullName?: string; redirectTo?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Ungültige Anfrage' }, 400);
  }
  const { action, userId } = body;
  if (!userId || !UUID.test(userId)) return json({ error: 'Ungültige Benutzer-ID' }, 400);

  const { data: targetData, error: targetError } = await admin.auth.admin.getUserById(userId);
  const target = targetData?.user;
  if (targetError || !target) return json({ error: 'Benutzer nicht gefunden' }, 404);

  try {
    switch (action) {
      case 'update-name': {
        const fullName = (body.fullName ?? '').trim().slice(0, 200);
        const { error: profileError } = await admin.from('profiles')
          .update({ full_name: fullName || null, updated_at: new Date().toISOString() })
          .eq('id', userId);
        if (profileError) throw profileError;
        const { error: metaError } = await admin.auth.admin.updateUserById(userId, {
          user_metadata: { ...(target.user_metadata ?? {}), full_name: fullName || null },
        });
        if (metaError) throw metaError;
        return json({ success: true, fullName: fullName || null });
      }

      case 'reset-password': {
        if (!target.email) return json({ error: 'Der Benutzer hat keine E-Mail-Adresse' }, 400);
        // Supabase Auth verschickt die Mail an die E-Mail-Adresse des Kontos (SMTP aus config.toml).
        const { error } = await admin.auth.resetPasswordForEmail(target.email, {
          redirectTo: body.redirectTo,
        });
        if (error) throw error;
        return json({ success: true, email: target.email });
      }

      case 'delete': {
        if (userId === caller.id) return json({ error: 'Du kannst dein eigenes Konto nicht löschen' }, 400);
        const [{ data: targetProfile }, { data: targetAdmin }] = await Promise.all([
          admin.from('profiles').select('is_admin').eq('id', userId).maybeSingle(),
          admin.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle(),
        ]);
        if (targetProfile?.is_admin || targetAdmin) {
          return json({ error: 'Admin-Konten können nicht gelöscht werden' }, 400);
        }

        // 1. Daten aufräumen, Musikbibliothek übertragen, Dateiliste holen
        const { data: files, error: prepError } = await admin.rpc('admin_prepare_user_deletion', {
          target: userId,
          successor: caller.id,
        });
        if (prepError) throw prepError;

        // 2. Speicherdateien entfernen (in Blöcken)
        const byBucket = new Map<string, string[]>();
        for (const f of (files ?? []) as { bucket: string; path: string }[]) {
          if (!f.path) continue;
          byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
        }
        let removedFiles = 0;
        for (const [bucket, paths] of byBucket) {
          for (let i = 0; i < paths.length; i += 100) {
            const { data: removed, error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
            if (error) console.error(`Speicher ${bucket}:`, error.message);
            removedFiles += removed?.length ?? 0;
          }
        }

        // 3. Konto löschen (Profil, Filebox-Einträge usw. folgen per ON DELETE CASCADE)
        const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
        if (deleteError) throw deleteError;

        return json({ success: true, email: target.email, removedFiles });
      }

      default:
        return json({ error: 'Unbekannte Aktion' }, 400);
    }
  } catch (error) {
    console.error(`admin-users ${action}:`, error);
    return json({ error: error instanceof Error ? error.message : 'Unbekannter Fehler' }, 500);
  }
});
