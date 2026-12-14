import { useEffect, useState } from 'react';
import { CheckCircle, Trash2, Mail, Loader2, MessageSquare, Eye, EyeOff, LayoutDashboard, TrendingUp, ArrowRight, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { type AdminPanelProps, type ContactMessage } from '@/components/Admin/adminTypes';

/** Administration → Nachrichten: Kontaktformular-Nachrichten lesen, markieren, löschen */
export default function MessagesPanel({ setMessage, refreshKey, onCountsChanged, unreadCount }: AdminPanelProps & {unreadCount: number;}) {
  const [messageQuery, setMessageQuery] = useState('');
  const [messageFilter, setMessageFilter] = useState<'all' | 'unread'>('all');
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(null);
  const [messagesSubTab, setMessagesSubTab] = useState<'dashboard' | 'manage'>('dashboard');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
      const { data } = await supabase.
    from('contact_messages').
    select('*').
    order('created_at', { ascending: false });
    setContactMessages(data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [refreshKey]);

  const handleToggleMessageRead = async (msg: ContactMessage) => {
    if (!supabase) return;
    setActionLoading(msg.id);

    try {
      const { error } = await supabase.
      from('contact_messages').
      update({ read: !msg.read }).
      eq('id', msg.id);

      if (error) throw error;
      load();
      onCountsChanged();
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
      load();
      onCountsChanged();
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
      load();
      onCountsChanged();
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
      load();
      onCountsChanged();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Aktualisieren.' });
    } finally {
      setActionLoading(null);
    }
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
              {unreadCount > 0 &&
              <span className="px-1.5 py-0.5 bg-destructive text-white text-xs font-bold rounded-full">
                  {unreadCount}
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
                      <p className="text-2xl font-bold text-text">{unreadCount}</p>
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
                      <p className="text-2xl font-bold text-text">{contactMessages.length - unreadCount}</p>
                      <p className="text-text-muted text-sm">Gelesen</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Unread Alert */}
              {unreadCount > 0 &&
            <div
            onClick={() => setMessagesSubTab('manage')}
            className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors">

                  <div className="flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-500" />
                    <div>
                      <p className="text-text font-medium">{unreadCount} ungelesene {unreadCount === 1 ? 'Nachricht' : 'Nachrichten'}</p>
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
                  {unreadCount > 0 &&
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
                        <p className="text-text-muted text-sm">{unreadCount} ungelesene Nachrichten</p>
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
                  {unreadCount > 0 && ` (${unreadCount} ungelesen)`}
                </p>
              </div>
              {contactMessages.length > 0 &&
              <div className="flex gap-2">
                  {unreadCount > 0 &&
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
                      {f === 'all' ? 'Alle' : `Ungelesen (${unreadCount})`}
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
  );
}
