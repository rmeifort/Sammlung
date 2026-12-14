import { useEffect, useState } from 'react';
import { CheckCircle, XCircle, Trash2, Loader2, Clock, Image, Music, Upload, Volume2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { type AccessRequest, type AdminPanelProps, type MusicAccessRequest } from '@/components/Admin/adminTypes';

/** Administration → Anfragen: Zugangsanfragen für Fotoalbum und Musikbox */
export default function RequestsPanel({ setMessage, refreshKey, onCountsChanged, currentUserId }: AdminPanelProps & {currentUserId?: string;}) {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [musicRequests, setMusicRequests] = useState<MusicAccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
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
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [refreshKey]);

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

      load();
      onCountsChanged();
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
      load();
      onCountsChanged();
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
        processed_by: currentUserId ?? null
      }).
      eq('id', request.id);
      if (statusError) throw statusError;

      setMessage({
        type: 'success',
        text: `Musikbox-Zugang für ${request.profile?.full_name || request.profile?.email || 'Benutzer'} wurde gewährt.`
      });

      load();
      onCountsChanged();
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
        processed_by: currentUserId ?? null
      }).
      eq('id', request.id);
      if (error) throw error;

      setMessage({
        type: 'success',
        text: `Musikbox-Anfrage von ${request.profile?.full_name || request.profile?.email || 'Benutzer'} wurde abgelehnt.`
      });

      load();
      onCountsChanged();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Ablehnen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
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
      load();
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
      load();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen der Anfragen.' });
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


  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>);
  }

  return (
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
					</div>
  );
}
