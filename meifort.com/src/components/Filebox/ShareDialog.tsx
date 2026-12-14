import { useEffect, useState } from 'react';
import { Eye, Loader2, Pencil, Share2, Shield, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { FileboxShare, UserProfile } from './types';

type ShareItem = {type: 'file' | 'folder';id: string;name: string;};
type LogActivity = (action: 'share' | 'unshare', itemType: 'file' | 'folder', itemId: string, itemName: string, details?: Record<string, unknown>) => Promise<void>;

/** Filebox → Teilen: Freigaben eines Ordners oder einer Datei anlegen und entfernen */
export default function ShareDialog({ item, userId, onClose, setMessage, logActivity }: {
  item: ShareItem;
  userId: string;
  onClose: () => void;
  setMessage: (message: {type: 'success' | 'error';text: string;} | null) => void;
  logActivity: LogActivity;
}) {
  const [shareEmail, setShareEmail] = useState('');
  const [sharePermission, setSharePermission] = useState<'read' | 'write' | 'admin'>('read');
  const [shareCanReshare, setShareCanReshare] = useState(false);
  const [shareExpiresAt] = useState<string>('');
  const [existingShares, setExistingShares] = useState<FileboxShare[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const loadShares = async () => {
    const { type, id } = item;

    // Fetch existing shares
    const { data: shares } = await supabase.
    from('filebox_shares').
    select('*').
    eq('item_type', type).
    eq('item_id', id);

    // Fetch users for email lookup
    const { data: profiles } = await supabase.
    from('profiles').
    select('id, email, full_name');

    setUsers(profiles || []);

    if (shares && profiles) {
      const sharesWithEmail = shares.map((share) => ({
        ...share,
        shared_with_email: profiles.find((p) => p.id === share.shared_with_id)?.email || 'Unbekannt'
      }));
      setExistingShares(sharesWithEmail as FileboxShare[]);
    } else {
      setExistingShares([]);
    }

  };

  const handleShare = async () => {
    if (!shareEmail.trim()) return;

    const targetUser = users.find((u) => u.email?.toLowerCase() === shareEmail.toLowerCase().trim());
    if (!targetUser) {
      setMessage({ type: 'error', text: 'Benutzer nicht gefunden' });
      return;
    }

    if (targetUser.id === userId) {
      setMessage({ type: 'error', text: 'Sie können nicht mit sich selbst teilen' });
      return;
    }

    setActionLoading('share');

    const { error } = await supabase.
    from('filebox_shares').
    insert({
      item_type: item.type,
      item_id: item.id,
      owner_id: userId,
      shared_with_id: targetUser.id,
      permission: sharePermission,
      can_reshare: shareCanReshare,
      expires_at: shareExpiresAt || null
    });

    if (error) {
      if (error.code === '23505') {
        setMessage({ type: 'error', text: 'Bereits mit diesem Benutzer geteilt' });
      } else {
        setMessage({ type: 'error', text: 'Fehler beim Teilen' });
      }
    } else {
      await logActivity('share', item.type, item.id, item.name, { shared_with: targetUser.email });
      setMessage({ type: 'success', text: 'Erfolgreich geteilt' });
      setShareEmail('');
      void loadShares();
    }

    setActionLoading(null);
  };

  const handleRemoveShare = async (shareId: string) => {
    

    setActionLoading(`remove-share-${shareId}`);

    const shareToRemove = existingShares.find((s) => s.id === shareId);
    const { error } = await supabase
      .from('filebox_shares')
      .delete()
      .eq('id', shareId)
      .eq('owner_id', userId);

    if (error) {
      setMessage({ type: 'error', text: 'Fehler beim Entfernen der Freigabe' });
    } else {
      if (shareToRemove) {
        await logActivity('unshare', item.type, item.id, item.name, { removed_user: shareToRemove.shared_with_email });
      }
      setExistingShares((prev) => prev.filter((s) => s.id !== shareId));
    }

    setActionLoading(null);
  };

  useEffect(() => {
    void loadShares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.type, item.id]);

  return (
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-2xl p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-text flex items-center gap-2">
                <Share2 className="w-5 h-5 text-primary" />
                "{item.name}" teilen
              </h3>
              <button onClick={onClose} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5 text-text-muted" />
              </button>
            </div>

            {/* Add new share */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-text mb-2">E-Mail des Empfängers</label>
              <input
            type="email"
            value={shareEmail}
            onChange={(e) => setShareEmail(e.target.value)}
            placeholder="beispiel@email.de"
            className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text mb-3 focus:outline-none focus:ring-2 focus:ring-primary/50" />


              <label className="block text-sm font-medium text-text mb-2">Berechtigung</label>
              <div className="flex flex-wrap gap-2 mb-3">
                {[
              { value: 'read', label: 'Lesen', icon: Eye },
              { value: 'write', label: 'Bearbeiten', icon: Pencil },
              { value: 'admin', label: 'Verwalten', icon: Shield }].
              map(({ value, label, icon: Icon }) =>
              <button
              key={value}
              onClick={() => setSharePermission(value as 'read' | 'write' | 'admin')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
              sharePermission === value ?
              'bg-primary text-primary-foreground' :
              'bg-muted text-text hover:bg-muted/80'}`
              }>

                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
              )}
              </div>

              <label className="flex items-center gap-2 text-sm text-text cursor-pointer mb-4">
                <input
              type="checkbox"
              checked={shareCanReshare}
              onChange={(e) => setShareCanReshare(e.target.checked)}
              className="rounded border-border" />

                Weitergabe erlauben
              </label>

              <button
            onClick={handleShare}
            disabled={!shareEmail.trim() || actionLoading === 'share'}
            className="w-full px-4 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 flex items-center justify-center gap-2">

                {actionLoading === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                Teilen
              </button>
            </div>

            {/* Existing shares */}
            {existingShares.length > 0 &&
          <div>
                <h4 className="text-sm font-medium text-text mb-3">Bereits geteilt mit</h4>
                <div className="flex flex-col gap-2">
                  {existingShares.map((share) =>
              <div key={share.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div>
                        <p className="text-text text-sm font-medium">{share.shared_with_email}</p>
                        <p className="text-text-muted text-xs capitalize">
                          {share.permission === 'read' ? 'Lesen' : share.permission === 'write' ? 'Bearbeiten' : 'Verwalten'}
                          {share.can_reshare && ' • Kann weitergeben'}
                        </p>
                      </div>
                      <button
                onClick={() => handleRemoveShare(share.id)}
                disabled={actionLoading === `remove-share-${share.id}`}
                className="p-2 text-destructive-text hover:bg-destructive/10 rounded-lg transition-colors">

                        {actionLoading === `remove-share-${share.id}` ?
                  <Loader2 className="w-4 h-4 animate-spin" /> :

                  <Trash2 className="w-4 h-4" />
                  }
                      </button>
                    </div>
              )}
                </div>
              </div>
          }
          </div>
        </div>
  );
}
