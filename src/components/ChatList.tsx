import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronRight,
  Lock,
  Mail,
  MessageSquarePlus,
  MoreVertical,
  Pin,
  PinOff,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { AnnouncementDoc, Conversation, SupportedLang, UserPublic } from '../types/sowchat';
import { formatPresenceLabel } from '../utils/presence';
import { isConversationUnread } from '../utils/chatFeatures';
import { markConversationRead } from '../services/firestoreService';
import {
  filterActiveConversations,
  loadChatPrefs,
  partitionPinnedAndArchived,
  saveChatPrefs,
  toggleListId,
  type ChatListPrefs,
} from '../utils/contactsAndCalls';
import { requestNotificationPermissionSafely } from '../utils/notificationsHelper';
import { formatMessageTime, sortConversationsByRecent } from '../utils/validation';
import { Avatar } from './Avatar';
import { SowChatLogo } from './SowChatLogo';

interface ChatListProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  isAdmin: boolean;
  adminBadgeCount: number;
  conversations: Conversation[];
  directoryUsers: UserPublic[];
  usersById: Record<string, UserPublic>;
  announcements: AnnouncementDoc[];
  activeConversationId: string | null;
  onSelectConversation: (conv: Conversation) => void;
  onDeleteConversation: (conv: Conversation) => Promise<void>;
  onNewChat: () => void;
  onOpenAdmin: () => void;
  onOpenSettings: () => void;
}

export const ChatList: React.FC<ChatListProps> = ({
  t,
  lang,
  currentUser,
  isAdmin,
  adminBadgeCount,
  conversations,
  directoryUsers,
  usersById,
  announcements,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onNewChat,
  onOpenAdmin,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [prefs, setPrefs] = useState<ChatListPrefs>(() => loadChatPrefs(currentUser.uid));
  const [showArchived, setShowArchived] = useState(false);

  // Full action menu on long-press (Pin, Archive, Unread, Mute, Delete)
  const [actionConv, setActionConv] = useState<Conversation | null>(null);
  const [deletingConv, setDeletingConv] = useState<Conversation | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  useEffect(() => {
    setPrefs(loadChatPrefs(currentUser.uid));
  }, [currentUser.uid]);

  const updatePrefs = (updater: (prev: ChatListPrefs) => ChatListPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      saveChatPrefs(currentUser.uid, next);
      return next;
    });
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const openActionMenu = (conv: Conversation) => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
    setDeleteError('');
    setActionConv(conv);
  };

  const handlePointerDown = (conv: Conversation, e: React.PointerEvent) => {
    longPressedRef.current = false;
    clearLongPress();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      openActionMenu(conv);
    }, 430);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 10 || dy > 10) clearLongPress();
  };

  const confirmDelete = async () => {
    if (!deletingConv || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await onDeleteConversation(deletingConv);
      updatePrefs((p) => ({
        pinnedIds: p.pinnedIds.filter((id) => id !== deletingConv.id),
        archivedIds: p.archivedIds.filter((id) => id !== deletingConv.id),
        mutedIds: p.mutedIds.filter((id) => id !== deletingConv.id),
        unreadIds: p.unreadIds.filter((id) => id !== deletingConv.id),
      }));
      setDeletingConv(null);
    } catch {
      setDeleteError('Impossible de supprimer cette conversation pour le moment.');
    } finally {
      setDeleteBusy(false);
    }
  };

  // ONLY show conversations that actually contain at least one message.
  // App users remain strictly inside the "+" Contacts menu.
  const { main: mainConversations, archived: archivedConversations } = useMemo(() => {
    const active = filterActiveConversations(conversations);
    const base = sortConversationsByRecent(active);
    const needle = query.trim().toLowerCase();
    const filtered = !needle
      ? base
      : base.filter((c) => {
          const otherUid = c.participantIds.find((id) => id !== currentUser.uid) || '';
          const other = usersById[otherUid];
          const title = c.type === 'group' ? c.title || '' : other?.fullName || '';
          const preview = c.lastMessageText || '';
          return title.toLowerCase().includes(needle) || preview.toLowerCase().includes(needle);
        });
    return partitionPinnedAndArchived(filtered, prefs);
  }, [conversations, query, currentUser.uid, usersById, prefs]);

  const latestAnnouncement = announcements.find((a) => a.published);

  const getConvLabel = (conv: Conversation | null): string => {
    if (!conv) return '';
    return conv.type === 'group'
      ? conv.title || 'ce groupe'
      : usersById[conv.participantIds.find((id) => id !== currentUser.uid) || '']?.fullName || 'ce contact';
  };

  const renderConversationRow = (conv: Conversation) => {
    const isGroup = conv.type === 'group';
    const otherUid = conv.participantIds.find((id) => id !== currentUser.uid) || '';
    const other = usersById[otherUid];
    const displayName = isGroup ? conv.title || 'Groupe' : other?.fullName || 'Utilisateur NEXILYA';
    const displayPhoto = isGroup ? conv.photoUrl : other?.photoUrl;
    const isActive = conv.id === activeConversationId;
    const timeStr = formatMessageTime(conv.lastMessageAt || conv.updatedAt, lang);
    const presence = !isGroup ? formatPresenceLabel(other, lang) : null;

    const isPinned = prefs.pinnedIds.includes(conv.id);
    const isMuted = prefs.mutedIds.includes(conv.id);
    const isUnread = isConversationUnread(conv, currentUser.uid, prefs.unreadIds);

    return (
      <li
        key={conv.id}
        onPointerDown={(e) => handlePointerDown(conv, e)}
        onPointerMove={handlePointerMove}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearLongPress();
          openActionMenu(conv);
        }}
        className="group relative sow-no-callout touch-pan-y"
      >
        <button
          type="button"
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={() => {
            if (longPressedRef.current) {
              longPressedRef.current = false;
              return;
            }
            if (prefs.unreadIds.includes(conv.id)) {
              updatePrefs((p) => ({ ...p, unreadIds: p.unreadIds.filter((id) => id !== conv.id) }));
            }
            if (Array.isArray(conv.unreadBy) && conv.unreadBy.includes(currentUser.uid)) {
              void markConversationRead(conv.id, currentUser.uid);
            }
            onSelectConversation(conv);
          }}
          className={`w-full px-3 py-3 rounded-xl flex items-center gap-3 text-start transition-colors min-h-[64px] sow-no-callout ${
            isActive
              ? 'bg-gradient-to-r from-blue-600/15 to-violet-600/15 dark:from-blue-500/20 dark:to-violet-500/25 border border-indigo-200/80 dark:border-indigo-700/50'
              : 'hover:bg-white/70 dark:hover:bg-slate-800/60 border border-transparent'
          }`}
        >
          <Avatar name={displayName} src={displayPhoto} size="md" online={Boolean(presence?.online)} />
          <div className="flex-1 min-w-0 pr-7">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold text-sm text-slate-900 dark:text-white truncate inline-flex items-center gap-1.5">
                {displayName}
                {conv.closed ? (
                  <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                ) : isGroup && conv.adminOnlySend ? (
                  <Shield className="w-3 h-3 text-violet-500 shrink-0" />
                ) : null}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0 inline-flex items-center gap-1">
                {isPinned && <Pin className="w-3 h-3 text-violet-500" />}
                {isMuted && <BellOff className="w-3 h-3 text-slate-400" />}
                {timeStr}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 mt-0.5">
              <p
                className={`text-xs truncate ${
                  isUnread ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {conv.lastMessageText || presence?.text || ''}
              </p>
              {isUnread && (
                <span className="w-2.5 h-2.5 rounded-full bg-violet-600 shrink-0" aria-label="Non lu" />
              )}
            </div>
          </div>
        </button>
        <button
          type="button"
          aria-label="Options de la conversation"
          title="Options de la conversation"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            openActionMenu(conv);
          }}
          className="absolute right-2 bottom-2.5 p-1.5 rounded-lg text-slate-400 hover:text-blue-700 dark:hover:text-violet-300 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </li>
    );
  };

  const actionIsPinned = actionConv ? prefs.pinnedIds.includes(actionConv.id) : false;
  const actionIsArchived = actionConv ? prefs.archivedIds.includes(actionConv.id) : false;
  const actionIsMuted = actionConv ? prefs.mutedIds.includes(actionConv.id) : false;
  const [notifPerm, setNotifPerm] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [notifBannerDismissed, setNotifBannerDismissed] = useState(false);

  const actionIsUnread = actionConv
    ? isConversationUnread(actionConv, currentUser.uid, prefs.unreadIds)
    : false;

  return (
    <div className="flex flex-col h-full sow-panel border-r border-indigo-200/70 dark:border-indigo-900/60">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <SowChatLogo size={28} showWordmark />
        <div className="flex items-center gap-1">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label={t.admin}
              title={t.admin}
              className="relative px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold flex items-center gap-1.5 min-h-[38px] shadow-sm whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>Admin</span>
              {adminBadgeCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums leading-none">
                  {adminBadgeCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onNewChat}
            aria-label={t.newChat}
            title={t.newChat}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-100/80 dark:hover:bg-slate-800 min-h-[40px] min-w-[40px] flex items-center justify-center transition-colors"
          >
            <MessageSquarePlus className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t.settings}
            className="lg:hidden rounded-full overflow-hidden min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <Avatar name={currentUser.fullName} src={currentUser.photoUrl} size="xs" />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="px-4 pb-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-indigo-200/70 dark:border-slate-700/70 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700/25 dark:focus:ring-violet-500/35"
          />
        </div>
        {notifPerm === 'default' && !notifBannerDismissed && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200/80 dark:border-violet-800/60 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                void requestNotificationPermissionSafely().then((res) => setNotifPerm(res));
              }}
              className="flex items-center gap-2 text-xs font-semibold text-violet-900 dark:text-violet-200 text-left min-w-0 flex-1"
            >
              <Bell className="w-3.5 h-3.5 shrink-0 text-violet-700 dark:text-violet-300" />
              <span className="truncate">Activer les notifications (messages & appels)</span>
            </button>
            <button
              type="button"
              aria-label={t.close}
              onClick={() => setNotifBannerDismissed(true)}
              className="p-1 rounded-lg text-violet-500 hover:bg-violet-100 dark:hover:bg-violet-900/50 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Admin quick-access card (strictly visible to admin only) */}
      {isAdmin && (
        <button
          type="button"
          onClick={onOpenAdmin}
          className="mx-4 mb-2.5 px-3.5 py-3 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-800 to-violet-700 text-white flex items-center justify-between gap-2.5 text-start shadow-md hover:opacity-95 transition-opacity"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">Tableau de bord</p>
              <p className="text-[11px] text-indigo-100 truncate tabular-nums">
                {directoryUsers.length} inscrit{directoryUsers.length > 1 ? 's' : ''} · Support & sécurité
              </p>
            </div>
          </div>
          {adminBadgeCount > 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums shrink-0">
              {adminBadgeCount}
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-indigo-100 shrink-0">Ouvrir →</span>
          )}
        </button>
      )}

      {/* Official announcement banner when present */}
      {latestAnnouncement && (
        <div className="mx-4 mb-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600/10 to-violet-600/10 dark:from-blue-500/15 dark:to-violet-500/20 border border-indigo-200/80 dark:border-indigo-700/60">
          <p className="text-[11px] font-semibold text-blue-900 dark:text-indigo-200 truncate">
            {t.officialAnnouncements} · {latestAnnouncement.title}
          </p>
          <p className="text-xs text-slate-700 dark:text-slate-300 truncate mt-0.5">
            {latestAnnouncement.body}
          </p>
        </div>
      )}

      {/* Active Conversations + Archived drawer */}
      <div className="flex-1 overflow-y-auto px-2 pb-40 lg:pb-32 sow-no-callout">
        {archivedConversations.length > 0 && (
          <div className="mb-1.5">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold text-indigo-800 dark:text-violet-300 hover:bg-indigo-50/70 dark:hover:bg-slate-800/60"
            >
              <span className="inline-flex items-center gap-2">
                <Archive className="w-4 h-4" />
                <span>Discussions archivées ({archivedConversations.length})</span>
              </span>
              {showArchived ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            {showArchived && (
              <ul className="space-y-0.5 pl-1 border-l-2 border-indigo-200/70 dark:border-indigo-800/60 ml-3 mt-1">
                {archivedConversations.map(renderConversationRow)}
              </ul>
            )}
          </div>
        )}

        {mainConversations.length === 0 && archivedConversations.length === 0 ? (
          <div className="px-6 pt-12 pb-6 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.noConversations}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
              Appuyez sur le bouton <span className="font-bold text-blue-800 dark:text-violet-300">+</span> en bas à droite pour choisir un contact et démarrer une discussion.
            </p>
          </div>
        ) : (
          <ul className="space-y-0.5">{mainConversations.map(renderConversationRow)}</ul>
        )}
      </div>

      {/* Long-press Conversation Action Sheet (Pin / Archive / Unread / Mute / Delete) */}
      {actionConv && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 sow-no-callout"
          onClick={() => setActionConv(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-800 rounded-3xl p-4 shadow-2xl space-y-1.5 sow-no-callout animate-sow-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                  {getConvLabel(actionConv)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Options de la discussion
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionConv(null)}
                aria-label={t.close}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const target = actionConv;
                updatePrefs((p) => ({
                  ...p,
                  pinnedIds: toggleListId(p.pinnedIds, target.id),
                  archivedIds: p.archivedIds.filter((id) => id !== target.id),
                }));
                setActionConv(null);
              }}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-indigo-50/80 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {actionIsPinned ? (
                <PinOff className="w-4 h-4 text-violet-600" />
              ) : (
                <Pin className="w-4 h-4 text-violet-600" />
              )}
              <span>{actionIsPinned ? 'Désépingler la discussion' : 'Épingler en haut'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const target = actionConv;
                updatePrefs((p) => ({
                  ...p,
                  archivedIds: toggleListId(p.archivedIds, target.id),
                  pinnedIds: p.pinnedIds.filter((id) => id !== target.id),
                }));
                setActionConv(null);
              }}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-indigo-50/80 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {actionIsArchived ? (
                <ArchiveRestore className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              ) : (
                <Archive className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              )}
              <span>{actionIsArchived ? 'Sortir des archives' : 'Archiver la discussion'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const target = actionConv;
                if (actionIsUnread) {
                  updatePrefs((p) => ({ ...p, unreadIds: p.unreadIds.filter((id) => id !== target.id) }));
                  if (Array.isArray(target.unreadBy) && target.unreadBy.includes(currentUser.uid)) {
                    void markConversationRead(target.id, currentUser.uid);
                  }
                } else {
                  updatePrefs((p) => ({ ...p, unreadIds: toggleListId(p.unreadIds, target.id) }));
                }
                setActionConv(null);
              }}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-indigo-50/80 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {actionIsUnread ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Mail className="w-4 h-4 text-emerald-600" />
              )}
              <span>{actionIsUnread ? 'Marquer comme lu' : 'Marquer comme non lu'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const target = actionConv;
                updatePrefs((p) => ({ ...p, mutedIds: toggleListId(p.mutedIds, target.id) }));
                setActionConv(null);
              }}
              className="w-full px-3.5 py-3 rounded-xl hover:bg-indigo-50/80 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              {actionIsMuted ? (
                <Bell className="w-4 h-4 text-amber-600" />
              ) : (
                <BellOff className="w-4 h-4 text-amber-600" />
              )}
              <span>{actionIsMuted ? 'Réactiver les notifications' : 'Mettre en silencieux'}</span>
            </button>

            <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const target = actionConv;
                  setActionConv(null);
                  setDeleteError('');
                  setDeletingConv(target);
                }}
                className="w-full px-3.5 py-3 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-3 text-sm font-semibold text-rose-600 dark:text-rose-400"
              >
                <Trash2 className="w-4 h-4" />
                <span>Supprimer la conversation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Conversation Modal */}
      {deletingConv && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 sow-no-callout"
          onClick={() => !deleteBusy && setDeletingConv(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3 sow-no-callout animate-sow-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
              Supprimer la conversation ?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tous les messages avec <strong className="text-slate-800 dark:text-slate-200">{getConvLabel(deletingConv)}</strong> seront supprimés définitivement. Ce contact restera disponible dans <strong className="text-slate-800 dark:text-slate-200">+ Contacts</strong>.
            </p>
            {deleteError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{deleteError}</p>
            )}
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void confirmDelete()}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleteBusy ? 'Suppression…' : 'Supprimer tout'}</span>
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeletingConv(null)}
                className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
