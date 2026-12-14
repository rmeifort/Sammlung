// Gemeinsame Typen der Administration (Anfragen, Benutzer, Nachrichten)

export interface AccessRequest {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  message: string | null;
  status: string;
  created_at: string;
}

export interface MusicAccessRequest {
  id: string;
  user_id: string;
  request_type: string;
  message: string | null;
  status: string;
  created_at: string;
  processed_at: string | null;
  profile?: {
    full_name: string | null;
    email: string | null;
  };
}

/** Dieses Admin-Konto kann nie gelöscht werden (wird auch serverseitig geprüft). */
export const PROTECTED_ADMIN_EMAIL = 'ralf@meifort.com';
export const isProtectedAccount = (profile: {email: string | null;}) =>
(profile.email ?? '').toLowerCase() === PROTECTED_ADMIN_EMAIL;

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
  has_album_access: boolean | null;
  is_admin: boolean | null;
  created_at: string;
  music_can_listen?: boolean;
  music_can_upload?: boolean;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  created_at: string;
}

/** Rückmeldung oben in der Administration (Erfolg/Fehler) */
export type AdminMessage = {type: 'success' | 'error';text: string;} | null;

/** Gemeinsame Eigenschaften der Reiter-Komponenten */
export interface AdminPanelProps {
  setMessage: (message: AdminMessage) => void;
  /** Ändert sich, wenn oben "Aktualisieren" gedrückt wird */
  refreshKey: number;
  /** Zähler in den Reitern (offene Anfragen, ungelesene Nachrichten) neu laden */
  onCountsChanged: () => void;
}
