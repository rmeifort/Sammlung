import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Shield, Users, CheckCircle, XCircle, Trash2, Mail, Loader2, Key, Bell, Clock, Folder, Image, MessageSquare, Eye, EyeOff, BarChart3, Music, Upload, LayoutDashboard, TrendingUp, ArrowRight, UserCheck, UserX, AlertCircle, Activity, ChevronDown, ChevronUp, Download, Share2, FolderPlus, Pencil, Lock, ArrowLeft, File, Settings, Volume2, Copy, Check, X, ShieldOff, UserMinus, Bug } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import PhotoAlbumManager from '@/components/Admin/PhotoAlbumManager';
import Statistics from '@/components/Admin/Statistics';
import MusicManager from '@/components/Admin/MusicManager';
import FileboxManager from '@/components/Admin/FileboxManager';
import PasswordManager from '@/components/Admin/PasswordManager';
import ConfigManager from '@/components/Admin/ConfigManager';
import ErrorLog from '@/components/Admin/ErrorLog';
import AdminHeader from '@/components/Admin/AdminHeader';
import AdminTabs from '@/components/Admin/AdminTabs';
import { AdminCard, AdminCardHeader, AdminEmptyState, AdminStatCard } from '@/components/Admin/AdminCard';
import SiteFooter from '@/components/Site/SiteFooter';
import TwoFactorSettings from '@/components/Admin/TwoFactorSettings';

interface AccessRequest {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  message: string | null;
  status: string;
  created_at: string;
}

interface MusicAccessRequest {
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
const PROTECTED_ADMIN_EMAIL = 'ralf@meifort.com';
const isProtectedAccount = (profile: {email: string | null;}) =>
(profile.email ?? '').toLowerCase() === PROTECTED_ADMIN_EMAIL;

interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
  has_album_access: boolean | null;
  is_admin: boolean | null;
  created_at: string;
  music_can_listen?: boolean;
  music_can_upload?: boolean;
}

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  created_at: string;
}

export default function Admin() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'requests' | 'users' | 'fotoalbum' | 'messages' | 'statistics' | 'music' | 'filebox' | 'password' | 'config' | 'errors'>('requests');
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState('');
  const [messageQuery, setMessageQuery] = useState('');
  const [messageFilter, setMessageFilter] = useState<'all' | 'unread'>('all');
  const [userQuery, setUserQuery] = useState('');
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(null);
  const [musicRequests, setMusicRequests] = useState<MusicAccessRequest[]>([]);
  const [pendingMusicCount, setPendingMusicCount] = useState(0);

  // Sub-tab states for dashboard views
  const [usersSubTab, setUsersSubTab] = useState<'dashboard' | 'manage'>('dashboard');
  const [messagesSubTab, setMessagesSubTab] = useState<'dashboard' | 'manage'>('dashboard');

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

  // Only redirect if user is logged in but not admin
  useEffect(() => {
    if (!authLoading && user && !isAdmin) {
      navigate('/');
    }
  }, [user, isAdmin, authLoading, navigate]);

  useEffect(() => {
    if (isAdmin) {
      fetchData();
      fetchPendingCount();
      fetchUnreadMessageCount();
      fetchPendingMusicCount();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, activeTab]);

  const fetchPendingCount = async () => {
    if (!supabase) return;
    const { count } = await supabase.
    from('album_access_requests').
    select('*', { count: 'exact', head: true }).
    eq('status', 'pending');
    setPendingCount(count || 0);
  };

  const fetchPendingMusicCount = async () => {
    if (!supabase) return;
    const { count } = await supabase.
    from('music_access_requests').
    select('*', { count: 'exact', head: true }).
    eq('status', 'pending');
    setPendingMusicCount(count || 0);
  };

  const fetchUnreadMessageCount = async () => {
    if (!supabase) return;
    const { count } = await supabase.
    from('contact_messages').
    select('*', { count: 'exact', head: true }).
    eq('read', false);
    setUnreadMessageCount(count || 0);
  };

  const fetchData = async () => {
    if (!supabase) return;
    setLoading(true);

    if (activeTab === 'requests') {
      // Fetch album access requests
      const { data } = await supabase.
      from('album_access_requests').
      select('*').
      order('created_at', { ascending: false });
      setRequests(data ?? []);

      // Fetch music access requests with profiles
      const { data: musicData } = await supabase.
      from('music_access_requests').
      select('*').
      order('created_at', { ascending: false });

      if (musicData) {
        const userIds = [...new Set(musicData.map((r) => r.user_id))];
        const { data: profiles } = await supabase.
        from('profiles').
        select('id, full_name, email').
        in('id', userIds);

        const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);
        setMusicRequests(
          musicData.map((r) => ({
            ...r,
            profile: profileMap.get(r.user_id)
          }))
        );
      }
    } else if (activeTab === 'users') {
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
    } else if (activeTab === 'messages') {
      const { data } = await supabase.
      from('contact_messages').
      select('*').
      order('created_at', { ascending: false });
      setContactMessages(data ?? []);
    }

    setLoading(false);
  };

  const sendAccessNotification = async (email: string, name: string) => {
    if (!supabase) return { success: false };

    try {
      const { data, error } = await supabase.functions.invoke('send-access-notification', {
        body: { email, name }
      });

      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.error('Error sending notification:', err);
      return { success: false, error: err };
    }
  };

  const handleApproveRequest = async (request: AccessRequest) => {
    if (!supabase) return;
    setActionLoading(request.id);
    setMessage(null);

    try {
      // Grant album access to user (fall back to e-mail if request has no user id)
      let targetUserId = request.user_id;
      if (!targetUserId) {
        const { data: profileByEmail } = await supabase.
        from('profiles').
        select('id').
        ilike('email', request.email).
        maybeSingle();
        targetUserId = profileByEmail?.id ?? null;
      }
      if (!targetUserId) {
        setMessage({ type: 'error', text: `Zu ${request.email} existiert kein Benutzerkonto. Der Benutzer muss sich zuerst registrieren.` });
        return;
      }

      const { error: accessError } = await supabase.
      from('profiles').
      update({ has_album_access: true }).
      eq('id', targetUserId);
      if (accessError) throw accessError;

      // Update request status
      const { error: statusError } = await supabase.
      from('album_access_requests').
      update({ status: 'approved' }).
      eq('id', request.id);
      if (statusError) throw statusError;

      // Send notification email
      const emailResult = await sendAccessNotification(request.email, request.name);

      if (emailResult.success) {
        setMessage({ type: 'success', text: `Zugang für ${request.name} wurde gewährt und Benachrichtigung per E-Mail gesendet.` });
      } else {
        setMessage({ type: 'success', text: `Zugang für ${request.name} wurde gewährt. E-Mail-Benachrichtigung konnte nicht gesendet werden.` });
      }

      fetchData();
      fetchPendingCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Genehmigen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDenyRequest = async (request: AccessRequest) => {
    if (!supabase) return;
    setActionLoading(request.id);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('album_access_requests').
      update({ status: 'denied' }).
      eq('id', request.id);
      if (error) throw error;

      setMessage({ type: 'success', text: `Anfrage von ${request.name} wurde abgelehnt.` });
      fetchData();
      fetchPendingCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Ablehnen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveMusicRequest = async (request: MusicAccessRequest) => {
    if (!supabase) return;
    setActionLoading(`music-${request.id}`);
    setMessage(null);

    try {
      // Check if permission exists
      const { data: existingPerm } = await supabase.
      from('music_permissions').
      select('id, can_listen, can_upload').
      eq('user_id', request.user_id).
      maybeSingle();

      const canListen = true;
      const canUpload = request.request_type === 'upload';

      const { error: permError } = existingPerm ?
      await supabase.
      from('music_permissions').
      update({
        can_listen: canListen,
        can_upload: existingPerm.can_upload || canUpload,
        updated_at: new Date().toISOString()
      }).
      eq('id', existingPerm.id) :
      await supabase.from('music_permissions').insert({
        user_id: request.user_id,
        can_listen: canListen,
        can_upload: canUpload
      });
      if (permError) throw permError;

      // Update request status
      const { error: statusError } = await supabase.
      from('music_access_requests').
      update({
        status: 'approved',
        processed_at: new Date().toISOString(),
        processed_by: user?.id ?? null
      }).
      eq('id', request.id);
      if (statusError) throw statusError;

      setMessage({
        type: 'success',
        text: `Musikbox-Zugang für ${request.profile?.full_name || request.profile?.email || 'Benutzer'} wurde gewährt.`
      });

      fetchData();
      fetchPendingMusicCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Genehmigen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDenyMusicRequest = async (request: MusicAccessRequest) => {
    if (!supabase) return;
    setActionLoading(`music-${request.id}`);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('music_access_requests').
      update({
        status: 'rejected',
        processed_at: new Date().toISOString(),
        processed_by: user?.id ?? null
      }).
      eq('id', request.id);
      if (error) throw error;

      setMessage({
        type: 'success',
        text: `Musikbox-Anfrage von ${request.profile?.full_name || request.profile?.email || 'Benutzer'} wurde abgelehnt.`
      });

      fetchData();
      fetchPendingMusicCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Ablehnen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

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
      fetchData();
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
      fetchData();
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
    if (userProfile.id === user?.id) {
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
      fetchData();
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
      fetchData();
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

  const handleDeleteRequest = async (requestId: string, requestType: 'album' | 'music') => {
    if (!supabase) return;
    setActionLoading(requestId);
    setMessage(null);

    try {
      const table = requestType === 'album' ? 'album_access_requests' : 'music_access_requests';
      const { error } = await supabase.
      from(table).
      delete().
      eq('id', requestId);

      if (error) throw error;

      setMessage({ type: 'success', text: 'Anfrage wurde gelöscht.' });
      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAllProcessedRequests = async () => {
    if (!supabase) return;

    const confirmed = window.confirm(`Möchten Sie wirklich alle ${allProcessedRequests.length} bearbeiteten Anfragen löschen?`);
    if (!confirmed) return;

    setActionLoading('delete-all');
    setMessage(null);

    try {
      // Delete album access requests
      const { error: albumError } = await supabase.
      from('album_access_requests').
      delete().
      neq('status', 'pending');

      if (albumError) throw albumError;

      // Delete music access requests
      const { error: musicError } = await supabase.
      from('music_access_requests').
      delete().
      neq('status', 'pending');

      if (musicError) throw musicError;

      setMessage({ type: 'success', text: 'Alle bearbeiteten Anfragen wurden gelöscht.' });
      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen der Anfragen.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleMessageRead = async (msg: ContactMessage) => {
    if (!supabase) return;
    setActionLoading(msg.id);

    try {
      const { error } = await supabase.
      from('contact_messages').
      update({ read: !msg.read }).
      eq('id', msg.id);

      if (error) throw error;
      fetchData();
      fetchUnreadMessageCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Aktualisieren.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!supabase) return;
    setActionLoading(msgId);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('contact_messages').
      delete().
      eq('id', msgId);

      if (error) throw error;

      setMessage({ type: 'success', text: 'Nachricht wurde gelöscht.' });
      fetchData();
      fetchUnreadMessageCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen der Nachricht.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAllMessages = async () => {
    if (!supabase) return;

    const confirmed = window.confirm(`Möchten Sie wirklich alle ${contactMessages.length} Nachrichten löschen?`);
    if (!confirmed) return;

    setActionLoading('delete-all-messages');
    setMessage(null);

    try {
      const { error } = await supabase.
      from('contact_messages').
      delete().
      neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all

      if (error) throw error;

      setMessage({ type: 'success', text: 'Alle Nachrichten wurden gelöscht.' });
      fetchData();
      fetchUnreadMessageCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen der Nachrichten.' });
    } finally {
      setActionLoading(null);
    }
  };

  const visibleMessages = contactMessages.filter((m) => {
    if (messageFilter === 'unread' && m.read) return false;
    const q = messageQuery.trim().toLowerCase();
    if (!q) return true;
    return [m.name, m.email, m.subject, m.message].some((v) => (v ?? '').toLowerCase().includes(q));
  });

  const handleMarkAllAsRead = async () => {
    if (!supabase) return;
    setActionLoading('mark-all-read');

    try {
      const { error } = await supabase.
      from('contact_messages').
      update({ read: true }).
      eq('read', false);

      if (error) throw error;

      setMessage({ type: 'success', text: 'Alle Nachrichten als gelesen markiert.' });
      fetchData();
      fetchUnreadMessageCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Aktualisieren.' });
    } finally {
      setActionLoading(null);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const processedAlbumRequests = requests.filter((r) => r.status !== 'pending');
  const processedMusicRequests = musicRequests.filter((r) => r.status !== 'pending');

  // Combined processed requests for display
  type CombinedProcessedRequest = {
    id: string;
    name: string;
    email: string;
    status: string;
    created_at: string;
    type: 'album' | 'music';
    musicRequestType?: string;
  };

  const allProcessedRequests: CombinedProcessedRequest[] = [
  ...processedAlbumRequests.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    status: r.status,
    created_at: r.created_at,
    type: 'album' as const
  })),
  ...processedMusicRequests.map((r) => ({
    id: r.id,
    name: r.profile?.full_name || 'Unbekannt',
    email: r.profile?.email || 'Unbekannt',
    status: r.status,
    created_at: r.created_at,
    type: 'music' as const,
    musicRequestType: r.request_type
  }))].
  sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  if (authLoading) {
    return (
      <main className="min-h-screen pt-24 pb-16 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 bg-gradient-to-br from-primary to-primary-muted rounded-2xl flex items-center justify-center shadow-lg shadow-primary/20">
            <Loader2 className="w-8 h-8 text-white animate-spin" />
          </div>
          <p className="text-text-muted">Lade Administration...</p>
        </div>
      </main>);


  }

  // Show password reset for non-logged-in users
  if (!user) {
    return (
      <main className="min-h-screen pt-24 pb-16">
        {/* Decorative gradient background */}
        <div className="absolute inset-x-0 top-0 h-96 bg-gradient-to-b from-primary/5 via-primary/3 to-transparent pointer-events-none" />
        
        <div className="relative max-w-6xl mx-auto px-6">
          <header className="text-center mb-10">
            <div className="w-16 h-16 bg-gradient-to-br from-primary to-primary-muted rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-lg shadow-primary/20">
              <Shield className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-semibold text-text mb-2">Administration</h1>
            <p className="text-text-muted">Melden Sie sich an oder setzen Sie Ihr Passwort zurück</p>
          </header>
          
          <PasswordManager isLoggedIn={false} />
        </div>
      </main>);

  }

  if (!isAdmin) {
    return null;
  }

  const adminTabs = [
  // Main row - primary actions
  { id: 'requests', label: 'Anfragen', icon: <Bell className="w-4 h-4" />, badge: pendingCount + pendingMusicCount, group: 'main' as const },
  { id: 'users', label: 'Benutzer', icon: <Users className="w-4 h-4" />, group: 'main' as const },
  { id: 'messages', label: 'Nachrichten', icon: <MessageSquare className="w-4 h-4" />, badge: unreadMessageCount, group: 'main' as const },
  // Content row
  { id: 'fotoalbum', label: 'Fotoalbum', icon: <Image className="w-4 h-4" />, group: 'content' as const },
  { id: 'music', label: 'Musikbox', icon: <Music className="w-4 h-4" />, group: 'content' as const },
  { id: 'filebox', label: 'Filebox', icon: <Folder className="w-4 h-4" />, group: 'content' as const },
  // System row
  { id: 'statistics', label: 'Statistik', icon: <BarChart3 className="w-4 h-4" />, group: 'system' as const },
  { id: 'errors', label: 'Fehler', icon: <Bug className="w-4 h-4" />, group: 'system' as const },
  { id: 'password', label: 'Passwort', icon: <Key className="w-4 h-4" />, group: 'system' as const },
  { id: 'config', label: 'Einstellungen', icon: <Settings className="w-4 h-4" />, group: 'system' as const }];



  const handleRefresh = () => {
    fetchData();
    fetchPendingCount();
    fetchUnreadMessageCount();
  };

  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-6xl mx-auto px-6">
        <AdminHeader onRefresh={handleRefresh} isRefreshing={loading} />

        {/* Message */}
        {message &&
        <div className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${
        message.type === 'success' ?
        'bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400' :
        'bg-destructive/10 border border-destructive/30 text-destructive-text'}`
        }>
            {message.type === 'success' ?
          <CheckCircle className="w-5 h-5 shrink-0" /> :

          <AlertCircle className="w-5 h-5 shrink-0" />
          }
            <span>{message.text}</span>
          </div>
        }

        {/* Tabs */}
        <div className="mb-8">
          <AdminTabs
            tabs={adminTabs}
            activeTab={activeTab}
            onTabChange={(id) => setActiveTab(id as typeof activeTab)} />

        </div>

				{/* Content */}
				{loading && (activeTab === 'requests' || activeTab === 'users' || activeTab === 'messages') ?
        <div className="flex items-center justify-center py-16">
						<Loader2 className="w-8 h-8 text-primary animate-spin" />
					</div> :
        activeTab === 'requests' ?
        <div className="flex flex-col gap-8">
						{/* Pending Requests */}
						<section>
							<h2 className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
								<Clock className="w-5 h-5 text-primary" />
								Ausstehende Anfragen
								{pendingRequests.length > 0 &&
              <span className="text-text-muted font-normal">({pendingRequests.length})</span>
              }
							</h2>

							{pendingRequests.length === 0 ?
            <div className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
									<CheckCircle className="w-12 h-12 mx-auto mb-3 text-primary/50" />
									Keine ausstehenden Anfragen.
								</div> :

            <div className="grid gap-4">
									{pendingRequests.map((request) =>
              <div
              key={request.id}
              className="bg-surface border border-border rounded-xl p-6 hover:border-primary/30 transition-colors">

											<div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
												<div className="flex-1">
													<div className="flex items-center gap-3 mb-2">
														<div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
															<span className="text-primary font-semibold">
																{request.name.charAt(0).toUpperCase()}
															</span>
														</div>
														<div>
															<h3 className="font-medium text-text">{request.name}</h3>
															<p className="text-text-muted text-sm">{request.email}</p>
														</div>
													</div>
													{request.message &&
                    <p className="text-text-muted text-sm bg-muted rounded-lg p-3 mt-2">
															"{request.message}"
														</p>
                    }
													<p className="text-text-subtle text-xs mt-2">
														Angefragt am {new Date(request.created_at).toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
													</p>
												</div>

												<div className="flex items-center gap-3">
													<button
                    onClick={() => handleApproveRequest(request)}
                    disabled={actionLoading === request.id}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

														{actionLoading === request.id ?
                      <Loader2 className="w-4 h-4 animate-spin" /> :

                      <CheckCircle className="w-4 h-4" />
                      }
														Genehmigen
													</button>
													<button
                    onClick={() => handleDenyRequest(request)}
                    disabled={actionLoading === request.id}
                    className="flex items-center gap-2 px-4 py-2 bg-surface border border-border text-text-muted rounded-lg hover:border-destructive hover:text-destructive-text transition-colors disabled:opacity-50">

														<XCircle className="w-4 h-4" />
														Ablehnen
													</button>
												</div>
											</div>
										</div>
              )}
								</div>
            }
						</section>

						{/* Pending Music Requests */}
						{musicRequests.filter((r) => r.status === 'pending').length > 0 &&
          <section>
								<h2 className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
									<Music className="w-5 h-5 text-primary" />
									Musikbox-Anfragen
									<span className="text-text-muted font-normal">({musicRequests.filter((r) => r.status === 'pending').length})</span>
								</h2>

								<div className="grid gap-4">
									{musicRequests.filter((r) => r.status === 'pending').map((request) =>
              <div
              key={request.id}
              className="bg-surface border border-border rounded-xl p-6 hover:border-primary/30 transition-colors">

											<div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
												<div className="flex-1">
													<div className="flex items-center gap-3 mb-2">
														<div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
															<span className="text-primary font-semibold">
																{(request.profile?.full_name || request.profile?.email || 'U').charAt(0).toUpperCase()}
															</span>
														</div>
														<div>
															<h3 className="font-medium text-text">
																{request.profile?.full_name || 'Unbekannt'}
															</h3>
															<p className="text-text-muted text-sm">{request.profile?.email}</p>
														</div>
													</div>
													<div className="flex items-center gap-2 mt-2">
														<span
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
                      request.request_type === 'upload' ?
                      'bg-primary/10 text-primary' :
                      'bg-muted text-text-muted'}`
                      }>

															{request.request_type === 'upload' ?
                        <><Upload className="w-3 h-3" /> Anhören & Hochladen</> :

                        <><Volume2 className="w-3 h-3" /> Nur anhören</>
                        }
														</span>
													</div>
													{request.message &&
                    <p className="text-text-muted text-sm bg-muted rounded-lg p-3 mt-2">
															"{request.message}"
														</p>
                    }
													<p className="text-text-subtle text-xs mt-2">
														Angefragt am {new Date(request.created_at).toLocaleDateString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
													</p>
												</div>

												<div className="flex items-center gap-3">
													<button
                    onClick={() => handleApproveMusicRequest(request)}
                    disabled={actionLoading === `music-${request.id}`}
                    className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

														{actionLoading === `music-${request.id}` ?
                      <Loader2 className="w-4 h-4 animate-spin" /> :

                      <CheckCircle className="w-4 h-4" />
                      }
														Genehmigen
													</button>
													<button
                    onClick={() => handleDenyMusicRequest(request)}
                    disabled={actionLoading === `music-${request.id}`}
                    className="flex items-center gap-2 px-4 py-2 bg-surface border border-border text-text-muted rounded-lg hover:border-destructive hover:text-destructive-text transition-colors disabled:opacity-50">

														<XCircle className="w-4 h-4" />
														Ablehnen
													</button>
												</div>
											</div>
										</div>
              )}
								</div>
							</section>
          }

						{/* Processed Requests */}
						{allProcessedRequests.length > 0 &&
          <section>
								<div className="flex items-center justify-between mb-4">
									<h2 className="text-lg font-semibold text-text">
										Bearbeitete Anfragen
										<span className="text-text-muted font-normal ml-2">({allProcessedRequests.length})</span>
									</h2>
									<button
              onClick={handleDeleteAllProcessedRequests}
              disabled={actionLoading === 'delete-all'}
              className="flex items-center gap-2 px-3 py-1.5 text-sm bg-destructive/10 text-destructive-text rounded-lg hover:bg-destructive/20 transition-colors disabled:opacity-50">

										{actionLoading === 'delete-all' ?
                <Loader2 className="w-4 h-4 animate-spin" /> :

                <Trash2 className="w-4 h-4" />
                }
										Alle löschen
									</button>
								</div>
								<div className="bg-surface border border-border rounded-xl overflow-hidden">
									<div className="overflow-x-auto">
										<table className="w-full">
											<thead className="bg-muted">
												<tr>
													<th className="px-4 py-3 text-left text-sm font-medium text-text">Typ</th>
													<th className="px-4 py-3 text-left text-sm font-medium text-text">Name</th>
													<th className="px-4 py-3 text-left text-sm font-medium text-text">E-Mail</th>
													<th className="px-4 py-3 text-left text-sm font-medium text-text">Status</th>
													<th className="px-4 py-3 text-left text-sm font-medium text-text">Datum</th>
													<th className="px-4 py-3 text-right text-sm font-medium text-text">Aktionen</th>
												</tr>
											</thead>
											<tbody className="divide-y divide-border">
												{allProcessedRequests.map((request) =>
                    <tr key={`${request.type}-${request.id}`} className="hover:bg-muted/50">
														<td className="px-4 py-3">
															<span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                        request.type === 'album' ?
                        'bg-blue-500/20 text-blue-400' :
                        'bg-purple-500/20 text-purple-400'}`
                        }>
																{request.type === 'album' ?
                          <><Image className="w-3 h-3" /> Fotoalbum</> :

                          <><Music className="w-3 h-3" /> {request.musicRequestType === 'upload' ? 'Musik Upload' : 'Musik Hören'}</>
                          }
															</span>
														</td>
														<td className="px-4 py-3 text-text">{request.name}</td>
														<td className="px-4 py-3 text-text-muted">{request.email}</td>
														<td className="px-4 py-3">
															<span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        request.status === 'approved' ?
                        'bg-primary/20 text-primary' :
                        'bg-destructive/20 text-destructive-text'}`
                        }>

																{request.status === 'approved' ? 'Genehmigt' : 'Abgelehnt'}
															</span>
														</td>
														<td className="px-4 py-3 text-text-muted text-sm">
															{new Date(request.created_at).toLocaleDateString('de-DE')}
														</td>
														<td className="px-4 py-3 text-right">
															<button
                        onClick={() => handleDeleteRequest(request.id, request.type)}
                        disabled={actionLoading === request.id}
                        className="p-1.5 text-text-muted hover:text-destructive-text hover:bg-destructive/10 rounded-lg transition-colors disabled:opacity-50"
                        title="Anfrage löschen">

																{actionLoading === request.id ?
                          <Loader2 className="w-4 h-4 animate-spin" /> :

                          <Trash2 className="w-4 h-4" />
                          }
															</button>
														</td>
													</tr>
                    )}
											</tbody>
										</table>
									</div>
								</div>
							</section>
          }
					</div> :
        activeTab === 'users' ?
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
              {(pendingCount > 0 || pendingMusicCount > 0) &&
            <div
            onClick={() => setActiveTab('requests')}
            className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors">

                  <div className="flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-500" />
                    <div>
                      <p className="text-text font-medium">{pendingCount + pendingMusicCount} ausstehende Anfragen</p>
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
                onClick={() => setActiveTab('requests')}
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
                  <React.Fragment key={userProfile.id}>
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
                        disabled={actionLoading === `admin-${userProfile.id}` || !!userProfile.is_admin && (userProfile.id === user?.id || isProtectedAccount(userProfile))}
                        title={userProfile.is_admin && (userProfile.id === user?.id || isProtectedAccount(userProfile)) ? 'Admin-Recht kann hier nicht entzogen werden' : userProfile.is_admin ? 'Admin-Recht entziehen' : 'Zum Admin ernennen'}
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
                          {userProfile.id !== user?.id && !isProtectedAccount(userProfile) &&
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
                  </React.Fragment>
                  )}
									</tbody>
								</table>
							</div>
            }
					</div>
          }
        </div> :
        null
        }
        {activeTab === 'fotoalbum' && <PhotoAlbumManager />}
        {activeTab === 'messages' &&
        <div className="flex flex-col gap-6">
          {/* Sub-tabs */}
          <div className="flex gap-2 border-b border-border pb-4">
            <button
            onClick={() => setMessagesSubTab('dashboard')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
            messagesSubTab === 'dashboard' ?
            'bg-primary/10 text-primary' :
            'text-text-muted hover:text-text'}`
            }>

              <LayoutDashboard className="w-4 h-4" />
              Übersicht
            </button>
            <button
            onClick={() => setMessagesSubTab('manage')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
            messagesSubTab === 'manage' ?
            'bg-primary/10 text-primary' :
            'text-text-muted hover:text-text'}`
            }>

              <MessageSquare className="w-4 h-4" />
              Nachrichten ({contactMessages.length})
              {unreadMessageCount > 0 &&
              <span className="px-1.5 py-0.5 bg-destructive text-white text-xs font-bold rounded-full">
                  {unreadMessageCount}
                </span>
              }
            </button>
          </div>

          {messagesSubTab === 'dashboard' ?
          <div className="flex flex-col gap-6">
              {/* Stats Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <MessageSquare className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{contactMessages.length}</p>
                      <p className="text-text-muted text-sm">Nachrichten gesamt</p>
                    </div>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-500/10 rounded-lg flex items-center justify-center">
                      <Mail className="w-5 h-5 text-amber-500" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{unreadMessageCount}</p>
                      <p className="text-text-muted text-sm">Ungelesen</p>
                    </div>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-xl p-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <CheckCircle className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-text">{contactMessages.length - unreadMessageCount}</p>
                      <p className="text-text-muted text-sm">Gelesen</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Unread Alert */}
              {unreadMessageCount > 0 &&
            <div
            onClick={() => setMessagesSubTab('manage')}
            className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors">

                  <div className="flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-500" />
                    <div>
                      <p className="text-text font-medium">{unreadMessageCount} ungelesene {unreadMessageCount === 1 ? 'Nachricht' : 'Nachrichten'}</p>
                      <p className="text-text-muted text-sm">Klicken Sie hier, um sie anzuzeigen</p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-amber-500" />
                </div>
            }

              {/* Recent Messages */}
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="flex items-center gap-2 text-lg font-semibold text-text">
                    <TrendingUp className="w-5 h-5 text-primary" />
                    Neueste Nachrichten
                  </h3>
                  <button
                onClick={() => setMessagesSubTab('manage')}
                className="text-primary text-sm hover:underline flex items-center gap-1">

                    Alle anzeigen <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                {contactMessages.length === 0 ?
              <div className="bg-surface border border-border rounded-xl p-6 text-center text-text-muted">
                    <MessageSquare className="w-10 h-10 mx-auto mb-2 opacity-50" />
                    <p>Noch keine Nachrichten vorhanden</p>
                  </div> :

              <div className="bg-surface border border-border rounded-xl divide-y divide-border">
                    {contactMessages.slice(0, 5).map((msg) =>
                <div
                key={msg.id}
                className={`p-4 cursor-pointer hover:bg-muted/50 transition-colors ${
                !msg.read ? 'bg-primary/5' : ''}`
                }
                onClick={() => setMessagesSubTab('manage')}>

                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <p className="text-text font-medium truncate">{msg.subject}</p>
                              {!msg.read &&
                        <span className="px-2 py-0.5 bg-primary/20 text-primary text-xs rounded-full">Neu</span>
                        }
                            </div>
                            <p className="text-text-muted text-sm truncate">{msg.name} &lt;{msg.email}&gt;</p>
                          </div>
                          <p className="text-text-subtle text-xs whitespace-nowrap">
                            {new Date(msg.created_at).toLocaleDateString('de-DE')}
                          </p>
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
                onClick={() => setMessagesSubTab('manage')}
                className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                      <MessageSquare className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-text font-medium">Nachrichten ansehen</p>
                      <p className="text-text-muted text-sm">Alle Nachrichten anzeigen</p>
                    </div>
                  </button>
                  {unreadMessageCount > 0 &&
                <button
                onClick={handleMarkAllAsRead}
                disabled={actionLoading === 'mark-all-read'}
                className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left disabled:opacity-50">

                      <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                        {actionLoading === 'mark-all-read' ?
                    <Loader2 className="w-5 h-5 text-primary animate-spin" /> :

                    <Eye className="w-5 h-5 text-primary" />
                    }
                      </div>
                      <div>
                        <p className="text-text font-medium">Alle als gelesen markieren</p>
                        <p className="text-text-muted text-sm">{unreadMessageCount} ungelesene Nachrichten</p>
                      </div>
                    </button>
                }
                </div>
              </section>
            </div> :

          <>
            {/* Header with actions */}
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-text">Kontaktnachrichten</h2>
                <p className="text-text-muted text-sm mt-1">
                  {contactMessages.length} {contactMessages.length === 1 ? 'Nachricht' : 'Nachrichten'}
                  {unreadMessageCount > 0 && ` (${unreadMessageCount} ungelesen)`}
                </p>
              </div>
              {contactMessages.length > 0 &&
              <div className="flex gap-2">
                  {unreadMessageCount > 0 &&
                <button
                onClick={handleMarkAllAsRead}
                disabled={actionLoading === 'mark-all-read'}
                className="flex items-center gap-2 px-3 py-1.5 text-sm bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors disabled:opacity-50">

                      {actionLoading === 'mark-all-read' ?
                  <Loader2 className="w-4 h-4 animate-spin" /> :

                  <Eye className="w-4 h-4" />
                  }
                      Alle gelesen
                    </button>
                }
                  <button
                onClick={handleDeleteAllMessages}
                disabled={actionLoading === 'delete-all-messages'}
                className="flex items-center gap-2 px-3 py-1.5 text-sm bg-destructive/10 text-destructive-text rounded-lg hover:bg-destructive/20 transition-colors disabled:opacity-50">

                    {actionLoading === 'delete-all-messages' ?
                  <Loader2 className="w-4 h-4 animate-spin" /> :

                  <Trash2 className="w-4 h-4" />
                  }
                    Alle löschen
                  </button>
                </div>
              }
            </div>

            {contactMessages.length > 0 &&
            <div className="flex flex-col sm:flex-row gap-2">
                <input
                value={messageQuery}
                onChange={(e) => setMessageQuery(e.target.value)}
                placeholder="Nachrichten durchsuchen (Name, E-Mail, Betreff, Text) …"
                className="flex-1 px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text focus:border-primary focus:outline-none" />
                <div className="flex gap-1 bg-muted rounded-lg p-1">
                  {(['all', 'unread'] as const).map((f) =>
                <button
                  key={f}
                  onClick={() => setMessageFilter(f)}
                  className={`px-3 py-1 rounded-md text-sm ${messageFilter === f ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text'}`}>
                      {f === 'all' ? 'Alle' : `Ungelesen (${unreadMessageCount})`}
                    </button>
                )}
                </div>
              </div>
            }

            {/* Messages list */}
            {contactMessages.length > 0 && visibleMessages.length === 0 &&
            <p className="text-sm text-text-muted text-center py-6">Keine Nachrichten passen zur Suche bzw. zum Filter.</p>
            }
            {contactMessages.length === 0 ?
            <div className="bg-surface border border-border rounded-xl p-12 text-center">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-lg font-medium text-text mb-2">Keine Nachrichten</h3>
                <p className="text-text-muted">Kontaktanfragen über das Formular erscheinen hier.</p>
              </div> :

            <div className="flex flex-col gap-4">
                {visibleMessages.map((msg) =>
              <div
              key={msg.id}
              className={`bg-surface border rounded-xl overflow-hidden transition-all ${
              !msg.read ? 'border-primary/50 ring-1 ring-primary/20' : 'border-border'}`
              }>

                    {/* Message header */}
                    <div
                className="p-4 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => {
                  setExpandedMessageId(expandedMessageId === msg.id ? null : msg.id);
                  if (!msg.read) handleToggleMessageRead(msg);
                }}>

                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                      !msg.read ? 'bg-primary/20' : 'bg-muted'}`
                      }>
                            <span className={`font-semibold ${!msg.read ? 'text-primary' : 'text-text-muted'}`}>
                              {msg.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className={`font-medium truncate ${!msg.read ? 'text-text' : 'text-text-muted'}`}>
                                {msg.name}
                              </h3>
                              {!msg.read &&
                          <span className="px-2 py-0.5 bg-primary/20 text-primary text-xs font-medium rounded-full">
                                  Neu
                                </span>
                          }
                            </div>
                            <p className="text-text-muted text-sm truncate">{msg.email}</p>
                            <p className={`text-sm mt-1 truncate ${!msg.read ? 'text-text font-medium' : 'text-text-muted'}`}>
                              {msg.subject}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <span className="text-text-subtle text-xs">
                            {new Date(msg.created_at).toLocaleDateString('de-DE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                          </span>
                          <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMessage(msg.id);
                      }}
                      disabled={actionLoading === msg.id}
                      className="p-1.5 text-text-muted hover:text-destructive-text hover:bg-destructive/10 rounded-lg transition-colors disabled:opacity-50"
                      title="Nachricht löschen">

                            {actionLoading === msg.id ?
                        <Loader2 className="w-4 h-4 animate-spin" /> :

                        <Trash2 className="w-4 h-4" />
                        }
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expanded content */}
                    {expandedMessageId === msg.id &&
                <div className="border-t border-border">
                        <div className="p-4 bg-muted/30">
                          <p className="text-text whitespace-pre-wrap">{msg.message}</p>
                        </div>
                        <div className="p-3 bg-surface border-t border-border flex items-center justify-between">
                          <a
                    href={`mailto:${msg.email}?subject=Re: ${msg.subject}`}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors">

                            <Mail className="w-4 h-4" />
                            Antworten
                          </a>
                          <div className="flex items-center gap-2">
                            <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMessageRead(msg);
                      }}
                      disabled={actionLoading === msg.id}
                      className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-50"
                      title={msg.read ? 'Als ungelesen markieren' : 'Als gelesen markieren'}>

                              {msg.read ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                            <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMessage(msg.id);
                      }}
                      disabled={actionLoading === msg.id}
                      className="p-2 text-text-muted hover:text-destructive-text hover:bg-destructive/10 rounded-lg transition-colors disabled:opacity-50"
                      title="Löschen">

                              {actionLoading === msg.id ?
                        <Loader2 className="w-4 h-4 animate-spin" /> :

                        <Trash2 className="w-4 h-4" />
                        }
                            </button>
                          </div>
                        </div>
                      </div>
                }
                  </div>
              )}
              </div>
            }
            </>
          }
          </div>
        }
        {activeTab === 'statistics' && <Statistics />}
        {activeTab === 'errors' && <ErrorLog />}
        {activeTab === 'music' && <MusicManager />}
        {activeTab === 'filebox' && <FileboxManager />}
        {activeTab === 'password' &&
        <div id="tabpanel-password" role="tabpanel" aria-labelledby="tab-password">
            <PasswordManager isLoggedIn={true} userEmail={user?.email || ''} />
            <TwoFactorSettings />
          </div>
        }
        {activeTab === 'config' &&
        <div id="tabpanel-config" role="tabpanel" aria-labelledby="tab-config">
            <ConfigManager />
          </div>
        }
      </div>

      <SiteFooter className="border-border/50" />
		</main>);

}