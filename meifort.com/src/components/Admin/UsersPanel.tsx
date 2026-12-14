import { Fragment, useEffect, useState } from 'react';
import { Shield, Users, Trash2, Mail, Loader2, Bell, Clock, Folder, Image, Eye, Music, Upload, LayoutDashboard, TrendingUp, ArrowRight, AlertCircle, Activity, Download, Share2, FolderPlus, Pencil, Lock, ArrowLeft, File, Volume2, Check, X, ShieldOff, UserMinus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { type AdminPanelProps, type UserProfile, PROTECTED_ADMIN_EMAIL, isProtectedAccount } from '@/components/Admin/adminTypes';

/** Administration → Benutzer: Übersicht, Rechte, Namen, Aktivitäten, Löschen */
export default function UsersPanel({ setMessage, refreshKey, onCountsChanged, pendingCount, onOpenRequests, currentUserId }: AdminPanelProps & {pendingCount: number;onOpenRequests: () => void;currentUserId?: string;}) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState('');
  const [userQuery, setUserQuery] = useState('');
  // Sub-tab states for dashboard views
  const [usersSubTab, setUsersSubTab] = useState<'dashboard' | 'manage'>('dashboard');
  // Activity log state
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [userActivityLog, setUserActivityLog] = useState<{
    id: string;
    action: string;
    item_type: string;
    item_id: string;
    item_name: string;
    details: Record<string, unknown> | null;
    created_at: string;
  }[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityFilter, setActivityFilter] = useState<'today' | 'week' | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
      const { data } = await supabase.
    from('profiles').
    select('*').
    order('created_at', { ascending: false });

    if (data) {
      // Fetch music permissions for all users
      const userIds = data.map((u) => u.id);
      const { data: musicPerms } = await supabase.
      from('music_permissions').
      select('user_id, can_listen, can_upload').
      in('user_id', userIds);

      const musicPermMap = new Map(
        musicPerms?.map((p) => [p.user_id, { can_listen: p.can_listen, can_upload: p.can_upload }]) || []
      );

      setUsers(
        data.map((u) => ({
          ...u,
          music_can_listen: musicPermMap.get(u.id)?.can_listen || false,
          music_can_upload: musicPermMap.get(u.id)?.can_upload || false
        }))
      );
    } else {
      setUsers([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [refreshKey]);

  const handleToggleMusicAccess = async (
  userProfile: UserProfile,
  field: 'can_listen' | 'can_upload') =>
  {
    if (!supabase) return;
    setActionLoading(`music-user-${userProfile.id}-${field}`);
    setMessage(null);

    try {
      const currentListen = userProfile.music_can_listen || false;
      const currentUpload = userProfile.music_can_upload || false;

      let newListen = currentListen;
      let newUpload = currentUpload;

      if (field === 'can_listen') {
        newListen = !currentListen;
        // If disabling listen, also disable upload
        if (!newListen) newUpload = false;
      } else {
        newUpload = !currentUpload;
        // If enabling upload, also enable listen
        if (newUpload) newListen = true;
      }

      // Check if permission exists
      const { data: existingPerm } = await supabase.
      from('music_permissions').
      select('id').
      eq('user_id', userProfile.id).
      maybeSingle();

      const { error } = existingPerm ?
      await supabase.
      from('music_permissions').
      update({
        can_listen: newListen,
        can_upload: newUpload,
        updated_at: new Date().toISOString()
      }).
      eq('user_id', userProfile.id) :
      await supabase.from('music_permissions').insert({
        user_id: userProfile.id,
        can_listen: newListen,
        can_upload: newUpload
      });
      if (error) throw error;

      setMessage({
        type: 'success',
        text: `Musikbox-Berechtigung für ${userProfile.email} wurde aktualisiert.`
      });
      load();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Ändern der Musikbox-Berechtigung.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleAccess = async (userProfile: UserProfile) => {
    if (!supabase) return;
    setActionLoading(userProfile.id);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('profiles').
      update({ has_album_access: !userProfile.has_album_access }).
      eq('id', userProfile.id);
      if (error) throw error;

      setMessage({
        type: 'success',
        text: userProfile.has_album_access ?
        `Zugang für ${userProfile.email} wurde entzogen.` :
        `Zugang für ${userProfile.email} wurde gewährt.`
      });
      load();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Ändern des Zugangs.' });
    } finally {
      setActionLoading(null);
    }
  };

  /** Admin-Aktionen, die den Service-Role-Key brauchen (Edge Function admin-users) */
  const callAdminUsers = async (body: Record<string, unknown>) => {
    if (!supabase) throw new Error('Supabase nicht verfügbar');
    const { data, error } = await supabase.functions.invoke('admin-users', { body });
    if (error) {
      // Fehlermeldung der Funktion auslesen
      let detail = error.message;
      const ctx = (error as {context?: Response;}).context;
      if (ctx && typeof ctx.json === 'function') {
        const payload = await ctx.json().catch(() => null);
        if (payload?.error) detail = payload.error;
      }
      throw new Error(detail);
    }
    return data as {success: boolean;email?: string;fullName?: string | null;removedFiles?: number;};
  };

  const handleSendPasswordReset = async (userProfile: UserProfile) => {
    const key = `reset-${userProfile.id}`;
    setActionLoading(key);
    setMessage(null);

    try {
      const result = await callAdminUsers({
        action: 'reset-password',
        userId: userProfile.id,
        redirectTo: `${window.location.origin}/passwort-zuruecksetzen`
      });
      setMessage({ type: 'success', text: `Passwort-Reset-E-Mail an ${result.email} gesendet.` });
    } catch (err) {
      console.error('Error sending password reset:', err);
      setMessage({ type: 'error', text: `Passwort-Reset fehlgeschlagen: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleAdmin = async (userProfile: UserProfile) => {
    const makeAdmin = !userProfile.is_admin;
    const confirmed = window.confirm(makeAdmin ?
    `${userProfile.email} zum Admin ernennen?\n\nAdmins haben vollen Zugriff auf die Administration (Benutzer, Inhalte, Einstellungen).` :
    `${userProfile.email} die Admin-Rechte entziehen?`);
    if (!confirmed) return;
    setActionLoading(`admin-${userProfile.id}`);
    setMessage(null);
    try {
      await callAdminUsers({ action: 'set-admin', userId: userProfile.id, isAdmin: makeAdmin });
      setUsers((prev) => prev.map((u) => u.id === userProfile.id ? { ...u, is_admin: makeAdmin } : u));
      setMessage({ type: 'success', text: makeAdmin ? `${userProfile.email} ist jetzt Admin.` : `${userProfile.email} ist kein Admin mehr.` });
    } catch (err) {
      setMessage({ type: 'error', text: `Admin-Recht konnte nicht geändert werden: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}` });
    } finally {
      setActionLoading(null);
    }
  };

  const startEditName = (userProfile: UserProfile) => {
    setEditingNameId(userProfile.id);
    setEditingNameValue(userProfile.full_name ?? '');
  };

  const handleSaveName = async (userProfile: UserProfile) => {
    const newName = editingNameValue.trim();
    if (newName === (userProfile.full_name ?? '')) {
      setEditingNameId(null);
      return;
    }
    const key = `name-${userProfile.id}`;
    setActionLoading(key);
    setMessage(null);
    try {
      const result = await callAdminUsers({ action: 'update-name', userId: userProfile.id, fullName: newName });
      setUsers((prev) => prev.map((u) => u.id === userProfile.id ? { ...u, full_name: result.fullName ?? null } : u));
      setEditingNameId(null);
      setMessage({ type: 'success', text: `Name von ${userProfile.email} wurde gespeichert.` });
    } catch (err) {
      console.error('Error updating name:', err);
      setMessage({ type: 'error', text: `Name konnte nicht gespeichert werden: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteUser = async (userProfile: UserProfile) => {
    if (isProtectedAccount(userProfile)) {
      setMessage({ type: 'error', text: `Das Konto ${PROTECTED_ADMIN_EMAIL} kann nicht gelöscht werden.` });
      return;
    }
    if (userProfile.id === currentUserId) {
      setMessage({ type: 'error', text: 'Du kannst dein eigenes Konto nicht löschen.' });
      return;
    }

    const confirmed = window.confirm(
      `${userProfile.is_admin ? 'Admin' : 'Benutzer'} ${userProfile.email} endgültig löschen?\n\n` +
      'Gelöscht werden: das Konto, alle Filebox-Ordner und -Dateien, Freigaben, Playlists, Favoriten und Zugangsrechte.\n' +
      'Erhalten bleiben: hochgeladene Fotos sowie Musiktitel und Musik-Alben (gehen an dich über).\n\n' +
      'Dies kann nicht rückgängig gemacht werden.'
    );
    if (!confirmed) return;

    const key = `delete-${userProfile.id}`;
    setActionLoading(key);
    setMessage(null);
    try {
      const result = await callAdminUsers({ action: 'delete', userId: userProfile.id });
      setUsers((prev) => prev.filter((u) => u.id !== userProfile.id));
      if (expandedUserId === userProfile.id) setExpandedUserId(null);
      setMessage({
        type: 'success',
        text: `Benutzer ${userProfile.email} wurde gelöscht${result.removedFiles ? ` (${result.removedFiles} Dateien entfernt)` : ''}.`
      });
      load();
    } catch (err) {
      console.error('Error deleting user:', err);
      setMessage({ type: 'error', text: `Benutzer konnte nicht gelöscht werden: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeAllAccess = async (userProfile: UserProfile) => {
    if (!supabase) return;
    if (userProfile.is_admin) {
      setMessage({ type: 'error', text: 'Admin-Benutzer können nicht gelöscht werden.' });
      return;
    }

    const confirmed = window.confirm(
      `Alle Zugänge für ${userProfile.email} entziehen?\n\n` +
      'Fotoalbum, Musikbox und Filebox werden gesperrt. Das Konto und die Dateien des Benutzers bleiben erhalten.'
    );
    if (!confirmed) return;

    setActionLoading(userProfile.id);
    setMessage(null);

    try {
      const results = await Promise.all([
      supabase.from('profiles').update({ has_album_access: false }).eq('id', userProfile.id),
      supabase.from('music_permissions').delete().eq('user_id', userProfile.id),
      supabase.from('filebox_permissions').delete().eq('user_id', userProfile.id)]
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;

      setMessage({ type: 'success', text: `Alle Zugänge für ${userProfile.email} wurden entzogen.` });
      load();
    } catch (err) {
      console.error('Error revoking access:', err);
      setMessage({ type: 'error', text: 'Fehler beim Entziehen der Zugänge.' });
    } finally {
      setActionLoading(null);
    }
  };

  // Fetch activity log for a specific user
  const fetchUserActivity = async (userId: string, filter: 'today' | 'week' | 'all' = activityFilter) => {
    if (!supabase) return;

    // Toggle off if clicking same user with same filter
    if (expandedUserId === userId && filter === activityFilter) {
      setExpandedUserId(null);
      setUserActivityLog([]);
      return;
    }

    setExpandedUserId(userId);
    setActivityFilter(filter);
    setActivityLoading(true);

    try {
      // Calculate date filter
      const now = new Date();
      let dateFilter: string | null = null;

      if (filter === 'today') {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        dateFilter = today.toISOString();
      } else if (filter === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        dateFilter = weekAgo.toISOString();
      }

      let query = supabase.
      from('filebox_activity_log').
      select('*').
      eq('user_id', userId).
      order('created_at', { ascending: false }).
      limit(100);

      if (dateFilter) {
        query = query.gte('created_at', dateFilter);
      }

      const { data } = await query;

      setUserActivityLog((data || []) as typeof userActivityLog);
    } catch (err) {
      console.error('Error fetching activity log:', err);
      setUserActivityLog([]);
    } finally {
      setActivityLoading(false);
    }
  };

  // Format activity date
  const formatActivityDate = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Gerade eben';
    if (diffMins < 60) return `vor ${diffMins} Min.`;
    if (diffHours < 24) return `vor ${diffHours} Std.`;
    if (diffDays === 1) return 'Gestern';
    if (diffDays < 7) return `vor ${diffDays} Tagen`;
    return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>);
  }

  return (
        <div className="flex flex-col gap-6">
          {/* Sub-tabs */}
          <div className="flex gap-2 border-b border-border pb-4">
            <button
            onClick={() => setUsersSubTab('dashboard')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
            usersSubTab === 'dashboard' ?
            'bg-primary/10 text-primary' :
            'text-text-muted hover:text-text'}`
            }>

              <LayoutDashboard className="w-4 h-4" />
              Übersicht
            </button>
            <button
            onClick={() => setUsersSubTab('manage')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
            usersSubTab === 'manage' ?
            'bg-primary/10 text-primary' :
            'text-text-muted hover:text-text'}`
            }>

              <Users className="w-4 h-4" />
              Benutzer verwalten ({users.length})
            </button>
          </div>

          {usersSubTab === 'dashboard' ?
          <div className="flex flex-col gap-6">
              {/* Stats Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Users className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{users.length}</p>
                      <p className="text-text-muted text-sm">Benutzer gesamt</p>
                    </div>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Shield className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{users.filter((u) => u.is_admin).length}</p>
                      <p className="text-text-muted text-sm">Administratoren</p>
                    </div>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Image className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{users.filter((u) => u.has_album_access).length}</p>
                      <p className="text-text-muted text-sm">Mit Album-Zugang</p>
                    </div>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Music className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{users.filter((u) => u.music_can_listen).length}</p>
                      <p className="text-text-muted text-sm">Mit Musik-Zugang</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pending Requests Alert */}
              {pendingCount > 0 &&
            <div
            onClick={() => onOpenRequests()}
            className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors">

                  <div className="flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-500" />
                    <div>
                      <p className="text-text font-medium">{pendingCount} ausstehende Anfragen</p>
                      <p className="text-text-muted text-sm">Benutzer warten auf Zugang</p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-amber-500" />
                </div>
            }

              {/* Recent Users */}
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="flex items-center gap-2 text-lg font-semibold text-text">
                    <TrendingUp className="w-5 h-5 text-primary" />
                    Neueste Benutzer
                  </h3>
                  <button
                onClick={() => setUsersSubTab('manage')}
                className="text-primary text-sm hover:underline flex items-center gap-1">

                    Alle anzeigen <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                {users.length === 0 ?
              <div className="bg-surface border border-border rounded-xl p-6 text-center text-text-muted">
                    <Users className="w-10 h-10 mx-auto mb-2 opacity-50" />
                    <p>Noch keine Benutzer vorhanden</p>
                  </div> :

              <div className="bg-surface border border-border rounded-xl divide-y divide-border">
                    {users.slice(0, 5).map((userProfile) =>
                <div key={userProfile.id} className="flex items-center justify-between p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                            <span className="text-primary font-semibold">
                              {(userProfile.full_name || userProfile.email || 'U').charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <p className="text-text font-medium">{userProfile.full_name || 'Kein Name'}</p>
                            <p className="text-text-muted text-sm">{userProfile.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {userProfile.has_album_access &&
                    <span className="px-2 py-1 bg-primary/10 text-primary text-xs rounded-full">Album</span>
                    }
                          {userProfile.music_can_listen &&
                    <span className="px-2 py-1 bg-primary/10 text-primary text-xs rounded-full">Musik</span>
                    }
                          {userProfile.is_admin &&
                    <span className="px-2 py-1 bg-amber-500/10 text-amber-600 text-xs rounded-full">Admin</span>
                    }
                        </div>
                      </div>
                )}
                  </div>
              }
              </section>

              {/* Quick Actions */}
              <section>
                <h3 className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
                  Schnellaktionen
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button
                onClick={() => setUsersSubTab('manage')}
                className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Users className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-text font-medium">Benutzer verwalten</p>
                      <p className="text-text-muted text-sm">Namen, Rechte, Passwort-Reset & Löschen</p>
                    </div>
                  </button>
                  <button
                onClick={() => onOpenRequests()}
                className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <Bell className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-text font-medium">Anfragen bearbeiten</p>
                      <p className="text-text-muted text-sm">Zugangsanfragen prüfen</p>
                    </div>
                  </button>
                </div>
              </section>
            </div> :

          <div className="bg-surface border border-border rounded-xl overflow-hidden">
						{users.length === 0 ?
            <div className="p-8 text-center text-text-muted">
								Keine Benutzer vorhanden.
							</div> :

            <div className="overflow-x-auto">
								<div className="p-3 border-b border-border">
									<input
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder={`${users.length} Benutzer durchsuchen (Name oder E-Mail) …`}
                    className="w-full sm:w-80 px-3 py-2 bg-muted border border-border rounded-lg text-sm text-text focus:border-primary focus:outline-none" />
								</div>
								<table className="w-full">
									<thead className="bg-muted">
										<tr>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">E-Mail</th>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">Name</th>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">Album</th>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">Musik hören</th>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">Musik hochladen</th>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">Admin</th>
											<th className="px-4 py-3 text-left text-sm font-medium text-text">Registriert</th>
											<th className="px-4 py-3 text-right text-sm font-medium text-text">Aktionen</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-border">
										{users.filter((u) => {
                    const q = userQuery.trim().toLowerCase();
                    return !q || (u.email ?? '').toLowerCase().includes(q) || (u.full_name ?? '').toLowerCase().includes(q);
                  }).map((userProfile) =>
                  <Fragment key={userProfile.id}>
                  <tr className="hover:bg-muted/50">
												<td className="px-4 py-3 text-text">{userProfile.email}</td>
												<td className="px-4 py-3 text-text-muted">
													{editingNameId === userProfile.id ?
                        <div className="flex items-center gap-1">
                            <input
                            autoFocus
                            value={editingNameValue}
                            onChange={(e) => setEditingNameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveName(userProfile);
                              if (e.key === 'Escape') setEditingNameId(null);
                            }}
                            maxLength={200}
                            placeholder="Name"
                            className="w-36 px-2 py-1 bg-muted rounded border border-border focus:border-primary focus:outline-none text-sm text-text" />

                            <button
                            onClick={() => handleSaveName(userProfile)}
                            disabled={actionLoading === `name-${userProfile.id}`}
                            className="p-1.5 rounded hover:bg-primary/10 text-primary disabled:opacity-50"
                            title="Speichern">

                              {actionLoading === `name-${userProfile.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            </button>
                            <button
                            onClick={() => setEditingNameId(null)}
                            className="p-1.5 rounded hover:bg-muted text-text-muted"
                            title="Abbrechen">

                              <X className="w-4 h-4" />
                            </button>
                          </div> :

                        <button
                          onClick={() => startEditName(userProfile)}
                          className="group/name inline-flex items-center gap-1.5 hover:text-text transition-colors"
                          title="Name bearbeiten">

                            <span>{userProfile.full_name || '-'}</span>
                            <Pencil className="w-3.5 h-3.5 opacity-40 group-hover/name:opacity-100" />
                          </button>
                        }
												</td>
												<td className="px-4 py-3">
													<button
                        onClick={() => handleToggleAccess(userProfile)}
                        disabled={actionLoading === userProfile.id}
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                        userProfile.has_album_access ?
                        'bg-primary/20 text-primary hover:bg-primary/30' :
                        'bg-secondary text-text-muted hover:bg-surface-hover'}`
                        }>

														{userProfile.has_album_access ? 'Ja' : 'Nein'}
													</button>
												</td>
												<td className="px-4 py-3">
													<button
                        onClick={() => handleToggleMusicAccess(userProfile, 'can_listen')}
                        disabled={actionLoading === `music-user-${userProfile.id}-can_listen`}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                        userProfile.music_can_listen ?
                        'bg-primary/20 text-primary hover:bg-primary/30' :
                        'bg-secondary text-text-muted hover:bg-surface-hover'}`
                        }>
                    {actionLoading === `music-user-${userProfile.id}-can_listen` ?
                          <Loader2 className="w-3 h-3 animate-spin" /> :

                          <Volume2 className="w-3 h-3" />
                          }
														{userProfile.music_can_listen ? 'Ja' : 'Nein'}
													</button>
												</td>
												<td className="px-4 py-3">
													<button
                        onClick={() => handleToggleMusicAccess(userProfile, 'can_upload')}
                        disabled={actionLoading === `music-user-${userProfile.id}-can_upload` || !userProfile.music_can_listen}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                        userProfile.music_can_upload ?
                        'bg-primary/20 text-primary hover:bg-primary/30' :
                        'bg-secondary text-text-muted hover:bg-surface-hover'} ${
                        !userProfile.music_can_listen ? 'opacity-50 cursor-not-allowed' : ''}`
                        }>
                    {actionLoading === `music-user-${userProfile.id}-can_upload` ?
                          <Loader2 className="w-3 h-3 animate-spin" /> :

                          <Upload className="w-3 h-3" />
                          }
														{userProfile.music_can_upload ? 'Ja' : 'Nein'}
													</button>
												</td>
												<td className="px-4 py-3">
													<button
                        onClick={() => handleToggleAdmin(userProfile)}
                        disabled={actionLoading === `admin-${userProfile.id}` || !!userProfile.is_admin && (userProfile.id === currentUserId || isProtectedAccount(userProfile))}
                        title={userProfile.is_admin && (userProfile.id === currentUserId || isProtectedAccount(userProfile)) ? 'Admin-Recht kann hier nicht entzogen werden' : userProfile.is_admin ? 'Admin-Recht entziehen' : 'Zum Admin ernennen'}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-colors disabled:cursor-not-allowed ${
                        userProfile.is_admin ?
                        'bg-primary/20 text-primary hover:bg-primary/30' :
                        'bg-secondary text-text-muted hover:bg-surface-hover'}`
                        }>
														{actionLoading === `admin-${userProfile.id}` && <Loader2 className="w-3 h-3 animate-spin" />}
														{userProfile.is_admin ? 'Ja' : 'Nein'}
													</button>
												</td>
												<td className="px-4 py-3 text-text-muted text-sm">
													{new Date(userProfile.created_at).toLocaleDateString('de-DE')}
												</td>
												<td className="px-4 py-3">
													<div className="flex items-center justify-end gap-2">
														<button
                          onClick={() => fetchUserActivity(userProfile.id)}
                          className={`p-2 rounded-lg transition-colors ${expandedUserId === userProfile.id ? 'bg-primary/20 text-primary' : 'bg-surface-hover text-text-muted hover:text-primary'}`}
                          title="Aktivitätsprotokoll">
                          <Activity className="w-4 h-4" />
														</button>
														<button
                          onClick={() => handleSendPasswordReset(userProfile)}
                          disabled={actionLoading === `reset-${userProfile.id}`}
                          className="p-2 bg-surface-hover text-text-muted rounded-lg hover:text-primary transition-colors disabled:opacity-50"
                          title="Passwort-Reset an die E-Mail des Benutzers senden">

															{actionLoading === `reset-${userProfile.id}` ?
                            <Loader2 className="w-4 h-4 animate-spin" /> :

                            <Mail className="w-4 h-4" />
                            }
														</button>
														{!userProfile.is_admin &&
                          <button
                          onClick={() => handleRevokeAllAccess(userProfile)}
                          disabled={actionLoading === userProfile.id}
                          className="p-2 bg-surface-hover text-text-muted rounded-lg hover:text-amber-600 transition-colors disabled:opacity-50"
                          title="Alle Zugänge entziehen">

																<ShieldOff className="w-4 h-4" />
															</button>
                          }
                          {userProfile.id !== currentUserId && !isProtectedAccount(userProfile) &&
                            <button
                            onClick={() => handleDeleteUser(userProfile)}
                            disabled={actionLoading === `delete-${userProfile.id}`}
                            className="p-2 bg-destructive/10 text-destructive-text rounded-lg hover:bg-destructive/20 transition-colors disabled:opacity-50"
                            title="Benutzer löschen">

                              {actionLoading === `delete-${userProfile.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
                            </button>
                            }

													</div>
												</td>
											</tr>
                  {/* Activity Log Expandable Row */}
                  {expandedUserId === userProfile.id &&
                    <tr>
                      <td colSpan={8} className="px-4 py-4 bg-muted/30">
                        <div className="rounded-lg border border-border bg-surface p-4">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
                            <div className="flex items-center gap-2 flex-1">
                              <Activity className="w-5 h-5 text-primary" />
                              <h4 className="font-medium text-text">Aktivitätsprotokoll für {userProfile.email}</h4>
                            </div>
                            <div className="flex items-center gap-1 bg-muted rounded-lg p-1">
                              <button
                              onClick={() => fetchUserActivity(userProfile.id, 'today')}
                              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                              activityFilter === 'today' ?
                              'bg-primary text-primary-foreground' :
                              'text-text-muted hover:text-text hover:bg-surface'}`
                              }>

                                Heute
                              </button>
                              <button
                              onClick={() => fetchUserActivity(userProfile.id, 'week')}
                              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                              activityFilter === 'week' ?
                              'bg-primary text-primary-foreground' :
                              'text-text-muted hover:text-text hover:bg-surface'}`
                              }>

                                Letzte 7 Tage
                              </button>
                              <button
                              onClick={() => fetchUserActivity(userProfile.id, 'all')}
                              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                              activityFilter === 'all' ?
                              'bg-primary text-primary-foreground' :
                              'text-text-muted hover:text-text hover:bg-surface'}`
                              }>

                                Alle Zeit
                              </button>
                            </div>
                          </div>
                          
                          {activityLoading ?
                          <div className="flex items-center justify-center py-8">
                              <Loader2 className="w-6 h-6 animate-spin text-primary" />
                            </div> :
                          userActivityLog.length === 0 ?
                          <p className="text-text-muted text-center py-8">
                            {activityFilter === 'today' ? 'Keine Aktivitäten heute' :
                            activityFilter === 'week' ? 'Keine Aktivitäten in den letzten 7 Tagen' :
                            'Keine Aktivitäten vorhanden'}
                          </p> :

                          <div className="space-y-2 max-h-80 overflow-y-auto">
                              {userActivityLog.map((activity) => {
                              const actionLabels: Record<string, {label: string;icon: React.ReactNode;color: string;}> = {
                                upload: { label: 'Hochgeladen', icon: <Upload className="w-4 h-4" />, color: 'text-emerald-500' },
                                download: { label: 'Heruntergeladen', icon: <Download className="w-4 h-4" />, color: 'text-blue-500' },
                                delete: { label: 'Gelöscht', icon: <Trash2 className="w-4 h-4" />, color: 'text-destructive-text' },
                                restore: { label: 'Wiederhergestellt', icon: <ArrowLeft className="w-4 h-4" />, color: 'text-emerald-500' },
                                move: { label: 'Verschoben', icon: <ArrowRight className="w-4 h-4" />, color: 'text-amber-500' },
                                rename: { label: 'Umbenannt', icon: <Pencil className="w-4 h-4" />, color: 'text-primary' },
                                share: { label: 'Geteilt', icon: <Share2 className="w-4 h-4" />, color: 'text-primary' },
                                unshare: { label: 'Freigabe entfernt', icon: <Lock className="w-4 h-4" />, color: 'text-amber-500' },
                                create_folder: { label: 'Ordner erstellt', icon: <FolderPlus className="w-4 h-4" />, color: 'text-emerald-500' },
                                view: { label: 'Angesehen', icon: <Eye className="w-4 h-4" />, color: 'text-text-muted' }
                              };
                              const info = actionLabels[activity.action] || { label: activity.action, icon: <File className="w-4 h-4" />, color: 'text-text-muted' };

                              return (
                                <div key={activity.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
                                    <div className={`p-1.5 rounded-lg bg-muted ${info.color}`}>
                                      {info.icon}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2 text-sm">
                                        <span className="font-medium text-text">{info.label}</span>
                                        <span className="text-text-muted">•</span>
                                        <span className="text-text truncate flex items-center gap-1">
                                          {activity.item_type === 'folder' && <Folder className="w-3 h-3" />}
                                          {activity.item_name}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2 text-xs text-text-muted mt-0.5">
                                        <Clock className="w-3 h-3" />
                                        {formatActivityDate(activity.created_at)}
                                        {activity.details && typeof activity.details === 'object' &&
                                      <>
                                            {(activity.details as Record<string, unknown>).shared_with && ` • an ${(activity.details as Record<string, unknown>).shared_with}`}
                                            {(activity.details as Record<string, unknown>).to_folder && ` • nach ${(activity.details as Record<string, unknown>).to_folder}`}
                                          </>
                                      }
                                      </div>
                                    </div>
                                  </div>);

                            })}
                            </div>
                          }
                        </div>
                      </td>
                    </tr>
                    }
                  </Fragment>
                  )}
									</tbody>
								</table>
							</div>
            }
					</div>
          }
        </div>
  );
}
