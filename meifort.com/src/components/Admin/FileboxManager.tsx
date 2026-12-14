import { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Loader2,
  Shield,
  HardDrive,
  Search,
  Check,
  AlertCircle,
  Calendar } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAllRows } from '@/lib/fetchAllRows';

interface FileboxUser {
  id: string;
  user_id: string;
  granted_by: string | null;
  storage_limit_mb: number;
  created_at: string;
  email?: string;
  full_name?: string | null;
  used_storage?: number;
}

interface AvailableUser {
  id: string;
  email: string | null;
  full_name: string | null;
}

/** Auswahl für das Speicherlimit (MB). Hinweis: Supabase Free hat insgesamt 1 GB Speicher. */
const LIMIT_PRESETS_MB = [1024, 5120, 51200, 512000, 1048576];

export default function FileboxManager() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<FileboxUser[]>([]);
  const [availableUsers, setAvailableUsers] = useState<AvailableUser[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState<string>('');
  const [storageLimit, setStorageLimit] = useState(1024); // Standard: 1 GB
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const fetchUsers = async () => {
    if (!supabase) return;
    setLoading(true);

    // Fetch filebox permissions
    const { data: permissions } = await supabase.
    from('filebox_permissions').
    select('*').
    order('created_at', { ascending: false });

    // Fetch profiles for user details
    const { data: profiles } = await supabase.
    from('profiles').
    select('id, email, full_name');

    // Fetch file sizes for each user
    const { data: fileSizes } = await fetchAllRows((from, to) =>
    supabase!.from('filebox_files').select('owner_id, file_size').order('id').range(from, to)
    );

    const sizeByUser: Record<string, number> = {};
    fileSizes?.forEach((f) => {
      sizeByUser[f.owner_id] = (sizeByUser[f.owner_id] || 0) + f.file_size;
    });

    if (permissions && profiles) {
      const enrichedUsers = permissions.map((p) => {
        const profile = profiles.find((prof) => prof.id === p.user_id);
        return {
          ...p,
          email: profile?.email || 'Unbekannt',
          full_name: profile?.full_name,
          used_storage: sizeByUser[p.user_id] || 0
        };
      });
      setUsers(enrichedUsers);

      // Find users not yet in filebox
      const existingUserIds = new Set(permissions.map((p) => p.user_id));
      const available = profiles.filter((p) => !existingUserIds.has(p.id));
      setAvailableUsers(available);
    }

    setLoading(false);
  };

  const handleAddUser = async () => {
    if (!supabase || !user || !selectedUser) return;

    setActionLoading('add');

    const { error } = await supabase.
    from('filebox_permissions').
    insert({
      user_id: selectedUser,
      granted_by: user.id,
      storage_limit_mb: storageLimit
    });

    if (error) {
      setMessage({ type: 'error', text: 'Fehler beim Hinzufügen' });
    } else {
      setMessage({ type: 'success', text: 'Benutzer hinzugefügt' });
      setShowAddDialog(false);
      setSelectedUser('');
      setStorageLimit(1024);
      fetchUsers();
    }

    setActionLoading(null);
  };

  const handleRemoveUser = async (permissionId: string) => {
    if (!supabase) return;

    setActionLoading(`remove-${permissionId}`);

    const { error } = await supabase.
    from('filebox_permissions').
    delete().
    eq('id', permissionId);

    if (error) {
      setMessage({ type: 'error', text: 'Fehler beim Entfernen' });
    } else {
      setMessage({ type: 'success', text: 'Zugang entzogen' });
      fetchUsers();
    }

    setActionLoading(null);
  };

  const handleUpdateLimit = async (permissionId: string, newLimit: number) => {
    if (!supabase) return;

    setActionLoading(`update-${permissionId}`);

    const { error } = await supabase.
    from('filebox_permissions').
    update({ storage_limit_mb: newLimit }).
    eq('id', permissionId);

    if (error) {
      setMessage({ type: 'error', text: 'Fehler beim Aktualisieren' });
    } else {
      setMessage({ type: 'success', text: 'Speicherlimit aktualisiert' });
      fetchUsers();
    }

    setActionLoading(null);
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb < 1) return `${(bytes / 1024).toFixed(1)} KB`;
    if (mb < 1024) return `${mb.toFixed(1)} MB`;
    const gb = mb / 1024;
    if (gb < 1024) return `${gb.toFixed(2)} GB`;
    return `${(gb / 1024).toFixed(2)} TB`;
  };

  const formatStorageLimit = (limitMb: number): string => {
    if (limitMb < 1024) return `${limitMb} MB`;
    const gb = limitMb / 1024;
    if (gb < 1024) return `${gb.toFixed(0)} GB`;
    return `${(gb / 1024).toFixed(0)} TB`;
  };

  const filteredUsers = users.filter((u) =>
  u.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
  u.full_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-text flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            Filebox-Benutzerverwaltung
          </h2>
          <p className="text-text-muted text-sm mt-1">
            Verwalten Sie, wer Zugang zur Filebox hat
          </p>
        </div>

        <button
        onClick={() => setShowAddDialog(true)}
        disabled={availableUsers.length === 0}
        className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

          <UserPlus className="w-4 h-4" />
          Benutzer hinzufügen
        </button>
      </div>

      {/* Message */}
      {message &&
      <div className={`p-3 rounded-lg flex items-center gap-2 ${
      message.type === 'success' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-destructive/10 text-destructive-text border border-destructive/20'}`
      }>
          {message.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {message.text}
        </div>
      }

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
        <input
        type="text"
        placeholder="Benutzer suchen..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="w-full pl-10 pr-4 py-2 bg-input border border-border rounded-lg text-text text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />

      </div>

      {/* Users List */}
      {loading ?
      <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div> :
      filteredUsers.length === 0 ?
      <div className="text-center py-8 text-text-muted">
          <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p>Noch keine Benutzer mit Filebox-Zugang</p>
        </div> :

      <div className="grid gap-4">
          {filteredUsers.map((fbUser) => {
          const usagePercent = (fbUser.used_storage || 0) / (fbUser.storage_limit_mb * 1024 * 1024) * 100;
          const freeSpace = fbUser.storage_limit_mb * 1024 * 1024 - (fbUser.used_storage || 0);
          const isWarning = usagePercent > 70 && usagePercent <= 90;
          const isCritical = usagePercent > 90;

          // Determine storage tier for badge color
          const storageTier = fbUser.storage_limit_mb >= 5242880 ? '5tb' :
          fbUser.storage_limit_mb >= 1048576 ? '1tb' : '500gb';
          const tierColors = {
            '500gb': 'bg-blue-500/10 text-blue-600 border-blue-500/20',
            '1tb': 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
            '5tb': 'bg-purple-500/10 text-purple-600 border-purple-500/20'
          };

          return (
            <div
            key={fbUser.id}
            className="bg-surface border border-border rounded-xl p-4 hover:border-primary/30 transition-colors">

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                      <Users className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-text font-medium">{fbUser.email}</p>
                        {/* Storage Tier Badge */}
                        <span className={`px-2 py-0.5 text-xs font-bold rounded-full border ${tierColors[storageTier]}`}>
                          {formatStorageLimit(fbUser.storage_limit_mb)}
                        </span>
                      </div>
                      {fbUser.full_name &&
                    <p className="text-text-muted text-sm">{fbUser.full_name}</p>
                    }
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-text-muted" />
                      <span className="text-text-muted text-sm">
                        Seit {new Date(fbUser.created_at).toLocaleDateString('de-DE')}
                      </span>
                    </div>

                    <button
                  onClick={() => handleRemoveUser(fbUser.id)}
                  disabled={actionLoading === `remove-${fbUser.id}`}
                  className="p-2 text-destructive-text hover:bg-destructive/10 rounded-lg transition-colors"
                  title="Zugang entziehen">

                      {actionLoading === `remove-${fbUser.id}` ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <Trash2 className="w-4 h-4" />
                    }
                    </button>
                  </div>
                </div>

                {/* Storage usage - Enhanced display */}
                <div className="mt-4 pt-4 border-t border-border">
                  {/* Storage Header with Details */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${isCritical ? 'bg-destructive/10' : isWarning ? 'bg-amber-500/10' : 'bg-primary/10'}`}>
                        <HardDrive className={`w-5 h-5 ${isCritical ? 'text-destructive-text' : isWarning ? 'text-amber-500' : 'text-primary'}`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-text font-medium">
                            {formatBytes(fbUser.used_storage || 0)}
                          </span>
                          <span className="text-text-muted">von</span>
                          <span className="text-text font-medium">
                            {formatStorageLimit(fbUser.storage_limit_mb)}
                          </span>
                          <span className={`text-sm font-medium ${isCritical ? 'text-destructive-text' : isWarning ? 'text-amber-500' : 'text-text-muted'}`}>
                            ({usagePercent.toFixed(1)}%)
                          </span>
                        </div>
                        <p className="text-xs text-text-muted">
                          {freeSpace > 0 ? `${formatBytes(freeSpace)} frei` : 'Kein Speicherplatz mehr frei'}
                        </p>
                      </div>
                    </div>
                    
                    {/* Warning indicator */}
                    {(isWarning || isCritical) &&
                  <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${isCritical ? 'bg-destructive/10 text-destructive-text' : 'bg-amber-500/10 text-amber-600'}`}>
                        <AlertCircle className="w-3.5 h-3.5" />
                        {isCritical ? 'Kritisch' : 'Warnung'}
                      </div>
                  }
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="h-3 bg-muted rounded-full overflow-hidden mb-4">
                    <div
                  className={`h-full rounded-full transition-all ${
                  isCritical ? 'bg-destructive' : isWarning ? 'bg-amber-500' : 'bg-primary'}`
                  }
                  style={{ width: `${Math.min(usagePercent, 100)}%` }} />
                  </div>

                  {/* Quick limit adjustments - Enhanced */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-text-muted text-sm font-medium">Limit ändern:</span>
                    <div className="flex gap-1">
                    {LIMIT_PRESETS_MB.map((limit) => {
                      const isActive = fbUser.storage_limit_mb === limit;
                      const limitTier = limit >= 5242880 ? '5tb' : limit >= 1048576 ? '1tb' : '500gb';
                      const buttonColors = {
                        '500gb': isActive ? 'bg-blue-500 text-white' : 'bg-blue-500/10 text-blue-600 hover:bg-blue-500/20',
                        '1tb': isActive ? 'bg-emerald-500 text-white' : 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20',
                        '5tb': isActive ? 'bg-purple-500 text-white' : 'bg-purple-500/10 text-purple-600 hover:bg-purple-500/20'
                      };
                      return (
                        <button
                        key={limit}
                        onClick={() => handleUpdateLimit(fbUser.id, limit)}
                        disabled={actionLoading === `update-${fbUser.id}` || isActive}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${buttonColors[limitTier]} ${isActive ? 'cursor-default' : ''}`}>
                          {formatStorageLimit(limit)}
                          {isActive && <Check className="w-3 h-3 ml-1 inline" />}
                        </button>);

                    })}
                    </div>
                    <form
                    className="flex items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const input = (e.currentTarget.elements.namedItem('gb') as HTMLInputElement);
                      const gb = parseFloat(input.value.replace(',', '.'));
                      if (!Number.isFinite(gb) || gb <= 0) {
                        setMessage({ type: 'error', text: 'Bitte ein Limit größer 0 GB eingeben.' });
                        return;
                      }
                      handleUpdateLimit(fbUser.id, Math.round(gb * 1024));
                      input.value = '';
                    }}>
                      <input name="gb" inputMode="decimal" placeholder="eigenes GB" className="w-24 px-2 py-1.5 bg-muted border border-border rounded-lg text-sm text-text focus:border-primary focus:outline-none" />
                      <button type="submit" disabled={actionLoading === `update-${fbUser.id}`} className="px-2 py-1.5 rounded-lg bg-muted text-sm text-text hover:bg-muted/80">Setzen</button>
                    </form>
                  </div>
                </div>
              </div>);

        })}
        </div>
      }

      {/* Add User Dialog */}
      {showAddDialog &&
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-text mb-4 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-primary" />
              Benutzer zur Filebox hinzufügen
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text mb-2">Benutzer auswählen</label>
                <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50">

                  <option value="">Bitte wählen...</option>
                  {availableUsers.map((u) =>
                <option key={u.id} value={u.id}>
                      {u.email} {u.full_name ? `(${u.full_name})` : ''}
                    </option>
                )}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-text mb-2">Speicherlimit</label>
                <div className="flex flex-wrap gap-2">
                  {LIMIT_PRESETS_MB.map((limit) =>
                <button
                key={limit}
                onClick={() => setStorageLimit(limit)}
                className={`flex-1 px-3 py-2 rounded-lg text-sm transition-colors ${
                storageLimit === limit ?
                'bg-primary text-primary-foreground' :
                'bg-muted text-text hover:bg-muted/80'}`
                }>

                      {formatStorageLimit(limit)}
                    </button>
                )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
            onClick={() => setShowAddDialog(false)}
            className="px-4 py-2 text-text-muted hover:text-text transition-colors">

                Abbrechen
              </button>
              <button
            onClick={handleAddUser}
            disabled={!selectedUser || actionLoading === 'add'}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 flex items-center gap-2">

                {actionLoading === 'add' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                Hinzufügen
              </button>
            </div>
          </div>
        </div>
      }
    </div>);

}