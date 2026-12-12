import { useState, useEffect } from 'react';
import {
  HardDrive,
  Folder,
  File,
  Users,
  Share2,
  TrendingUp,
  Loader2,
  BarChart3 } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';

interface FileboxStats {
  totalUsers: number;
  totalFiles: number;
  trashedFiles: number;
  totalFolders: number;
  totalShares: number;
  totalStorage: number;
  topUsers: {email: string;fileCount: number;storage: number;}[];
  fileTypes: {type: string;count: number;}[];
}

export default function FileboxStatistics() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<FileboxStats | null>(null);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    if (!supabase) return;

    // Fetch all data in parallel
    const [permissionsRes, filesRes, foldersRes, sharesRes, profilesRes] = await Promise.all([
    fetchAllRows((from, to) => supabase!.from('filebox_permissions').select('*').order('id').range(from, to)),
    fetchAllRows((from, to) => supabase!.from('filebox_files').select('*').order('id').range(from, to)),
    fetchAllRows((from, to) => supabase!.from('filebox_folders').select('*').order('id').range(from, to)),
    fetchAllRows((from, to) => supabase!.from('filebox_shares').select('*').order('id').range(from, to)),
    fetchAllRows((from, to) => supabase!.from('profiles').select('id, email').order('id').range(from, to))]
    );

    // Belegter Speicher inkl. Papierkorb (die Dateien liegen dort noch im Speicher),
    // Anzahlen und Dateitypen nur für aktive Dateien/Ordner.
    const allFiles = filesRes.data || [];
    const files = allFiles.filter((f) => !f.deleted_at);
    const trashedFiles = allFiles.length - files.length;
    const activeFolders = (foldersRes.data || []).filter((f) => !f.deleted_at);
    const profiles = profilesRes.data || [];

    // Calculate stats
    const totalStorage = allFiles.reduce((sum, f) => sum + (f.file_size || 0), 0);

    // Files per user
    const userFileCount: Record<string, {count: number;storage: number;}> = {};
    allFiles.forEach((f) => {
      if (!userFileCount[f.owner_id]) {
        userFileCount[f.owner_id] = { count: 0, storage: 0 };
      }
      userFileCount[f.owner_id].count++;
      userFileCount[f.owner_id].storage += f.file_size || 0;
    });

    const topUsers = Object.entries(userFileCount).
    map(([userId, data]) => ({
      email: profiles.find((p) => p.id === userId)?.email || 'Unbekannt',
      fileCount: data.count,
      storage: data.storage
    })).
    sort((a, b) => b.storage - a.storage).
    slice(0, 5);

    // File types
    const typeCount: Record<string, number> = {};
    files.forEach((f) => {
      const type = f.mime_type?.split('/')[0] || 'other';
      typeCount[type] = (typeCount[type] || 0) + 1;
    });

    const fileTypes = Object.entries(typeCount).
    map(([type, count]) => ({ type, count })).
    sort((a, b) => b.count - a.count);

    setStats({
      totalUsers: permissionsRes.data?.length || 0,
      totalFiles: files.length,
      trashedFiles,
      totalFolders: activeFolders.length,
      totalShares: sharesRes.data?.length || 0,
      totalStorage,
      topUsers,
      fileTypes
    });

    setLoading(false);
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getTypeLabel = (type: string): string => {
    const labels: Record<string, string> = {
      image: 'Bilder',
      video: 'Videos',
      audio: 'Audio',
      application: 'Dokumente',
      text: 'Texte',
      other: 'Sonstige'
    };
    return labels[type] || type;
  };

  const getTypeColor = (type: string): string => {
    const colors: Record<string, string> = {
      image: 'bg-blue-500',
      video: 'bg-purple-500',
      audio: 'bg-pink-500',
      application: 'bg-amber-500',
      text: 'bg-emerald-500',
      other: 'bg-gray-500'
    };
    return colors[type] || 'bg-gray-500';
  };

  if (loading) {
    return (
      <div data-ev-id="ev_c27fad5ca7" className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>);

  }

  if (!stats) return null;

  const totalTypeCount = stats.fileTypes.reduce((sum, t) => sum + t.count, 0);

  return (
    <div data-ev-id="ev_652fcea200" className="space-y-6">
      {/* Header */}
      <div data-ev-id="ev_9074926723" className="flex items-center gap-2">
        <BarChart3 className="w-5 h-5 text-primary" />
        <h3 data-ev-id="ev_192c3a5c1d" className="text-lg font-semibold text-text">Filebox-Statistiken</h3>
      </div>

      {/* KPI Cards */}
      <div data-ev-id="ev_394e7f4e3e" className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div data-ev-id="ev_244f04042b" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_fabdc34dcb" className="flex items-center gap-3 mb-2">
            <div data-ev-id="ev_8be416da67" className="w-10 h-10 bg-blue-500/10 rounded-lg flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-500" />
            </div>
            <span data-ev-id="ev_df18e835e3" className="text-text-muted text-sm">Benutzer</span>
          </div>
          <p data-ev-id="ev_4cab1f170e" className="text-2xl font-bold text-text">{stats.totalUsers}</p>
        </div>

        <div data-ev-id="ev_10a625fc20" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_15e5f154ed" className="flex items-center gap-3 mb-2">
            <div data-ev-id="ev_a78e128bc1" className="w-10 h-10 bg-emerald-500/10 rounded-lg flex items-center justify-center">
              <File className="w-5 h-5 text-emerald-500" />
            </div>
            <span data-ev-id="ev_17022e8f42" className="text-text-muted text-sm">Dateien</span>
          </div>
          <p data-ev-id="ev_e948b605fa" className="text-2xl font-bold text-text">{stats.totalFiles}</p>
          {stats.trashedFiles > 0 && <p className="text-xs text-text-muted mt-1">+ {stats.trashedFiles} im Papierkorb</p>}
        </div>

        <div data-ev-id="ev_9c50cd336d" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_9b5933a586" className="flex items-center gap-3 mb-2">
            <div data-ev-id="ev_9a93051187" className="w-10 h-10 bg-amber-500/10 rounded-lg flex items-center justify-center">
              <Folder className="w-5 h-5 text-amber-500" />
            </div>
            <span data-ev-id="ev_0319bbf63b" className="text-text-muted text-sm">Ordner</span>
          </div>
          <p data-ev-id="ev_6ecfe07108" className="text-2xl font-bold text-text">{stats.totalFolders}</p>
        </div>

        <div data-ev-id="ev_7852feb162" className="bg-surface border border-border rounded-xl p-4">
          <div data-ev-id="ev_466b93bfcf" className="flex items-center gap-3 mb-2">
            <div data-ev-id="ev_8c822c958c" className="w-10 h-10 bg-purple-500/10 rounded-lg flex items-center justify-center">
              <HardDrive className="w-5 h-5 text-purple-500" />
            </div>
            <span data-ev-id="ev_2bdc7ea029" className="text-text-muted text-sm">Speicher</span>
          </div>
          <p data-ev-id="ev_0ff2adb0ec" className="text-2xl font-bold text-text">{formatBytes(stats.totalStorage)}</p>
        </div>
      </div>

      {/* Additional Stats */}
      <div data-ev-id="ev_f83c949aab" className="grid md:grid-cols-2 gap-6">
        {/* Top Users */}
        <div data-ev-id="ev_46da4ef97a" className="bg-surface border border-border rounded-xl p-5">
          <h4 data-ev-id="ev_09b22a99fb" className="text-text font-medium mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            Top-Benutzer nach Speicher
          </h4>
          {stats.topUsers.length === 0 ?
          <p data-ev-id="ev_41bc3e7f06" className="text-text-muted text-sm">Noch keine Daten</p> :

          <div data-ev-id="ev_3a8f36c188" className="space-y-3">
              {stats.topUsers.map((user, index) =>
            <div data-ev-id="ev_b32f6ffee7" key={index} className="flex items-center justify-between">
                  <div data-ev-id="ev_49d233fdf3" className="flex items-center gap-3">
                    <span data-ev-id="ev_c0bcee8863" className="w-6 h-6 bg-primary/10 rounded-full flex items-center justify-center text-xs font-medium text-primary">
                      {index + 1}
                    </span>
                    <span data-ev-id="ev_aa7615dbe8" className="text-text text-sm truncate max-w-32">{user.email}</span>
                  </div>
                  <div data-ev-id="ev_c84b89bec3" className="text-right">
                    <p data-ev-id="ev_fd325ee00f" className="text-text text-sm font-medium">{formatBytes(user.storage)}</p>
                    <p data-ev-id="ev_3ef0be1279" className="text-text-muted text-xs">{user.fileCount} Dateien</p>
                  </div>
                </div>
            )}
            </div>
          }
        </div>

        {/* File Types */}
        <div data-ev-id="ev_14565729b2" className="bg-surface border border-border rounded-xl p-5">
          <h4 data-ev-id="ev_a51485621c" className="text-text font-medium mb-4 flex items-center gap-2">
            <File className="w-4 h-4 text-primary" />
            Dateitypen
          </h4>
          {stats.fileTypes.length === 0 ?
          <p data-ev-id="ev_30005a8d6a" className="text-text-muted text-sm">Noch keine Daten</p> :

          <div data-ev-id="ev_79d5f2b456" className="space-y-3">
              {stats.fileTypes.map((ft, index) =>
            <div data-ev-id="ev_f03436fe5f" key={index}>
                  <div data-ev-id="ev_0b0c8b26c8" className="flex items-center justify-between mb-1">
                    <span data-ev-id="ev_182be3e6cb" className="text-text text-sm">{getTypeLabel(ft.type)}</span>
                    <span data-ev-id="ev_677984c739" className="text-text-muted text-sm">{ft.count}</span>
                  </div>
                  <div data-ev-id="ev_bc1745263b" className="h-2 bg-muted rounded-full overflow-hidden">
                    <div data-ev-id="ev_237a391ff8"
                className={`h-full ${getTypeColor(ft.type)} rounded-full`}
                style={{ width: `${ft.count / totalTypeCount * 100}%` }} />

                  </div>
                </div>
            )}
            </div>
          }
        </div>
      </div>

      {/* Shares stat */}
      <div data-ev-id="ev_189d059cc7" className="bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20 rounded-xl p-5">
        <div data-ev-id="ev_0ff6570711" className="flex items-center justify-between">
          <div data-ev-id="ev_f2830aaff8" className="flex items-center gap-3">
            <Share2 className="w-6 h-6 text-primary" />
            <div data-ev-id="ev_b29893a34a">
              <p data-ev-id="ev_59728294cc" className="text-text font-medium">Aktive Freigaben</p>
              <p data-ev-id="ev_57fc9cf7ec" className="text-text-muted text-sm">Dateien und Ordner, die geteilt werden</p>
            </div>
          </div>
          <p data-ev-id="ev_408e0ee55e" className="text-3xl font-bold text-primary">{stats.totalShares}</p>
        </div>
      </div>
    </div>);

}