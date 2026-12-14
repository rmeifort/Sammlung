import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Private Kontaktdaten (Adresse, Telefon, Geburtsdatum) – nur für angemeldete Besucher.
 * Die Werte liegen in der Tabelle private_contact (RLS: nur "authenticated" darf lesen)
 * und stehen bewusst nicht im Quellcode, damit sie weder im öffentlichen Repository noch
 * im ausgelieferten JavaScript oder im vorgerenderten HTML auftauchen.
 */
export interface PrivateContact {
  street: string | null;
  postal_code: string | null;
  city: string | null;
  phone_display: string | null;
  phone_intl: string | null;
  birth_date: string | null;
}

/** Öffentlich sichtbare Angaben */
export const PUBLIC_CONTACT = {
  name: 'Ralf Meifort',
  email: 'ralf@meifort.com',
  city: 'Tamm',
  linkedin: 'https://www.linkedin.com/in/ralf-meifort-610089152',
  position: 'Abteilungsleiter Application Services Financial Markets',
  company: 'Finanz Informatik Technologie Service',
} as const;

export function usePrivateContact() {
  const { user, loading: authLoading } = useAuth();
  const [contact, setContact] = useState<PrivateContact | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user || !supabase) {
      setContact(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    supabase
      .from('private_contact')
      .select('street, postal_code, city, phone_display, phone_intl, birth_date')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setContact(data ?? null);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [user]);

  return { contact, loading: authLoading || loading, isLoggedIn: Boolean(user) };
}

/** Adresse in einer Zeile, z. B. "Musterstr. 1, 12345 Ort" */
export function formatAddress(c: PrivateContact | null): string | null {
  if (!c?.street) return null;
  return `${c.street}, ${[c.postal_code, c.city].filter(Boolean).join(' ')}`;
}

/** Link zur Kartenansicht der Adresse */
export function mapsUrl(c: PrivateContact | null): string | null {
  const address = formatAddress(c);
  return address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null;
}

/** Lädt ein Dokument aus dem privaten Bucket "documents" herunter (nur angemeldet). */
export async function downloadPrivateDocument(path: string, downloadName: string): Promise<void> {
  if (!supabase) throw new Error('Datenbank nicht verfügbar');
  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(path, 60, { download: downloadName });
  if (error || !data) throw error ?? new Error('Dokument nicht verfügbar');
  window.location.href = data.signedUrl;
}

/** Erzeugt eine Visitenkarte (vCard 3.0) und lädt sie herunter. */
export function downloadVCard(c: PrivateContact | null): void {
  const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:Meifort;Ralf;;;',
    `FN:${PUBLIC_CONTACT.name}`,
    `TITLE:${esc(PUBLIC_CONTACT.position)}`,
    `ORG:${esc(PUBLIC_CONTACT.company)}`,
    `EMAIL;TYPE=INTERNET,PREF:${PUBLIC_CONTACT.email}`,
    `URL:https://www.meifort.com`,
    `X-SOCIALPROFILE;TYPE=linkedin:${PUBLIC_CONTACT.linkedin}`,
  ];
  if (c?.phone_intl) lines.push(`TEL;TYPE=CELL:${c.phone_intl}`);
  if (c?.street) {
    lines.push(`ADR;TYPE=HOME:;;${esc(c.street)};${esc(c.city ?? '')};;${esc(c.postal_code ?? '')};Deutschland`);
  } else {
    lines.push(`ADR;TYPE=HOME:;;;${PUBLIC_CONTACT.city};;;Deutschland`);
  }
  lines.push('END:VCARD');

  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Ralf_Meifort.vcf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
