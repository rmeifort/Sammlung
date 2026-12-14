import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Shield, Users, CheckCircle, Loader2, Key, Bell, Folder, Image, MessageSquare, BarChart3, Music, AlertCircle, Settings, Bug } from 'lucide-react';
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
import SiteFooter from '@/components/Site/SiteFooter';
import TwoFactorSettings from '@/components/Admin/TwoFactorSettings';
import RequestsPanel from '@/components/Admin/RequestsPanel';
import UsersPanel from '@/components/Admin/UsersPanel';
import MessagesPanel from '@/components/Admin/MessagesPanel';
import type { AdminMessage } from '@/components/Admin/adminTypes';

export default function Admin() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'requests' | 'users' | 'fotoalbum' | 'messages' | 'statistics' | 'music' | 'filebox' | 'password' | 'config' | 'errors'>('requests');
  const [pendingCount, setPendingCount] = useState(0);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [pendingMusicCount, setPendingMusicCount] = useState(0);
  const [message, setMessage] = useState<AdminMessage>(null);
  // Wird bei "Aktualisieren" erhöht – die Reiter laden dann neu
  const [refreshKey, setRefreshKey] = useState(0);

  // Only redirect if user is logged in but not admin
  useEffect(() => {
    if (!authLoading && user && !isAdmin) {
      navigate('/');
    }
  }, [user, isAdmin, authLoading, navigate]);

  useEffect(() => {
    if (isAdmin) fetchCounts();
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

  const fetchCounts = () => {
    void fetchPendingCount();
    void fetchPendingMusicCount();
    void fetchUnreadMessageCount();
  };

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
    setRefreshKey((k) => k + 1);
    fetchCounts();
  };

  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-6xl mx-auto px-6">
        <AdminHeader onRefresh={handleRefresh} isRefreshing={false} />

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
				{activeTab === 'requests' &&
        <RequestsPanel setMessage={setMessage} refreshKey={refreshKey} onCountsChanged={fetchCounts} currentUserId={user?.id} />
        }
				{activeTab === 'users' &&
        <UsersPanel
          setMessage={setMessage}
          refreshKey={refreshKey}
          onCountsChanged={fetchCounts}
          pendingCount={pendingCount + pendingMusicCount}
          onOpenRequests={() => setActiveTab('requests')}
          currentUserId={user?.id} />
        }
        {activeTab === 'fotoalbum' && <PhotoAlbumManager />}
        {activeTab === 'messages' &&
        <MessagesPanel setMessage={setMessage} refreshKey={refreshKey} onCountsChanged={fetchCounts} unreadCount={unreadMessageCount} />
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