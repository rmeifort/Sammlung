import { useCallback, useEffect, useState } from 'react';
import { Bug, ChevronDown, ChevronUp, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { AdminCard, AdminCardHeader, AdminEmptyState } from '@/components/Admin/AdminCard';

type ClientError = Tables<'client_errors'>;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Admin → Fehler: JavaScript-Fehler, die bei Besuchern im Browser aufgetreten sind */
export default function ErrorLog() {
  const [errors, setErrors] = useState<ClientError[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('client_errors').select('*').order('last_seen', { ascending: false }).limit(200);
    if (error) setMessage('Fehlerprotokoll konnte nicht geladen werden.');
    setErrors(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (ids: number[]) => {
    if (ids.length > 1 && !window.confirm(`Alle ${ids.length} Einträge löschen?`)) return;
    const { error } = await supabase.from('client_errors').delete().in('id', ids);
    if (error) setMessage('Löschen fehlgeschlagen.');
    else setErrors((prev) => prev.filter((e) => !ids.includes(e.id)));
  };

  return (
    <div id="tabpanel-errors" role="tabpanel" aria-labelledby="tab-errors">
      <AdminCard>
        <AdminCardHeader
          icon={<Bug className="w-5 h-5" />}
          title="Fehlerprotokoll"
          description="JavaScript-Fehler aus den Browsern der Besucher (ohne IP-Adresse, 90 Tage aufbewahrt). Gleiche Fehler werden zusammengefasst."
          action={
            <div className="flex gap-2">
              <button onClick={() => void load()} className="flex items-center gap-2 px-3 py-2 text-sm bg-muted hover:bg-muted/80 rounded-lg text-text">
                <RefreshCw className="w-4 h-4" /> Aktualisieren
              </button>
              {errors.length > 0 &&
              <button onClick={() => void remove(errors.map((e) => e.id))} className="flex items-center gap-2 px-3 py-2 text-sm bg-destructive/10 hover:bg-destructive/20 rounded-lg text-destructive-text">
                  <Trash2 className="w-4 h-4" /> Alle löschen
                </button>
              }
            </div>
          } />

        {message && <p className="mb-4 text-sm text-destructive-text">{message}</p>}

        {loading ?
        <div className="flex justify-center py-12 text-text-muted"><Loader2 className="w-6 h-6 animate-spin" aria-label="Wird geladen" /></div> :
        errors.length === 0 ?
        <AdminEmptyState icon={<Bug className="w-8 h-8" />} title="Keine Fehler" description="Bisher wurden keine Fehler aus dem Browser gemeldet." /> :

        <ul className="divide-y divide-border">
            {errors.map((e) => {
            const open = expanded === e.id;
            return (
              <li key={e.id} className="py-3">
                  <div className="flex items-start gap-3">
                    <button
                    onClick={() => setExpanded(open ? null : e.id)}
                    aria-expanded={open}
                    className="flex-1 min-w-0 text-left">
                      <p className="text-text font-medium break-words">{e.message}</p>
                      <p className="text-xs text-text-muted mt-1">
                        {e.occurrences}× · zuletzt {formatDate(e.last_seen)} · Seite {e.path ?? '–'}
                        {open ? <ChevronUp className="inline w-3 h-3 ml-1" /> : <ChevronDown className="inline w-3 h-3 ml-1" />}
                      </p>
                    </button>
                    <button onClick={() => void remove([e.id])} aria-label="Eintrag löschen" className="p-2 text-text-muted hover:text-destructive-text rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {open &&
                <div className="mt-2 space-y-1 text-xs text-text-muted">
                      <p>Erstmals: {formatDate(e.first_seen)}{e.user_id ? ' · angemeldeter Benutzer' : ' · Gast'}</p>
                      {e.source && <p className="break-all">Quelle: {e.source}</p>}
                      {e.user_agent && <p className="break-all">Browser: {e.user_agent}</p>}
                      {e.stack && <pre className="mt-2 p-3 bg-muted rounded-lg overflow-x-auto whitespace-pre-wrap break-all text-[11px]">{e.stack}</pre>}
                    </div>
                }
                </li>);

          })}
          </ul>
        }
      </AdminCard>
    </div>);

}
