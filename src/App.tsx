import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Bell,
  CircleDashed,
  MessageSquare,
  Phone,
  Search,
  Settings,
  Shield,
} from 'lucide-react';
import { auth, SUPER_ADMIN_EMAIL, testConnection } from './lib/firebase';
import { TRANSLATIONS } from './i18n/translations';
import type {
  AnnouncementDoc,
  AppView,
  CallRecord,
  CallType,
  Conversation,
  GroupDoc,
  NotificationDoc,
  ReportTargetType,
  SupportedLang,
  ThemeMode,
  UserPrivate,
  UserPublic,
} from './types/sowchat';
import {
  checkIsAdminRole,
  createCallRecord,
  createOrEnsureUserProfile,
  deleteConversationAndMessages,
  getGroupDetails,
  getOrCreateDirectConversation,
  getUserPrivate,
  getUserPublic,
  joinGroupViaLink,
  sendMessage,
  subscribeAdminAlertsCount,
  subscribeAnnouncements,
  subscribeCalls,
  subscribeConversations,
  subscribeDirectoryUsers,
  subscribeNotifications,
  updateCallRecord,
  updateUserPresence,
  updateUserPrivateSettings,
} from './services/firestoreService';
import { isRtlLanguage } from './utils/validation';
import { applyWallpaperToDocument, loadWallpaperPreference } from './utils/wallpapers';
import { shouldShowChatFloatingControls, loadChatPrefs } from './utils/contactsAndCalls';
import { countUnreadConversations } from './utils/chatFeatures';
import { resolveBackAction } from './utils/navigationHistory';
import {
  parseNotificationDeepLink,
  requestNotificationPermissionSafely,
  shouldNotifyItem,
  showAppNotification,
} from './utils/notificationsHelper';
import { playMessageChime } from './utils/ringtone';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SowChatLogo } from './components/SowChatLogo';
import { Avatar } from './components/Avatar';
import { AuthViews, VerifyEmailView } from './components/AuthViews';
import { ChatList } from './components/ChatList';
import { ChatView } from './components/ChatView';
import { DirectoryView } from './components/DirectoryView';
import { GroupCreateModal } from './components/GroupCreateModal';
import { StatusesView } from './components/StatusesView';
import { ActiveCallOverlay, CallsHistoryView } from './components/CallsView';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import { AdminDashboard } from './components/AdminDashboard';
import { ReportModal } from './components/ReportModal';
import { FloatingPlusMenu } from './components/FloatingPlusMenu';
import { AiAssistantModal } from './components/AiAssistantModal';
import { OfflineIndicator } from './components/OfflineIndicator';

const EMPTY_CHAT_ART = '/src/assets/images/sowchat_empty_chat_1798578332010.jpg';

function SowChatApp() {
  const [lang, setLang] = useState<SupportedLang>(() => {
    const saved = localStorage.getItem('sowchat_lang') as SupportedLang | null;
    return saved && TRANSLATIONS[saved] ? saved : 'fr';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('sowchat_theme') as ThemeMode | null;
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [splashDone, setSplashDone] = useState(() => {
    if (typeof window === 'undefined') return true;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivate | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCounts, setAdminCounts] = useState({ newAlerts: 0, openTickets: 0 });

  const [view, setView] = useState<AppView>('chats');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<UserPublic[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [usersById, setUsersById] = useState<Record<string, UserPublic>>({});
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [activeCall, setActiveCall] = useState<CallRecord | null>(null);
  const [callMinimized, setCallMinimized] = useState(false);
  const [exitToast, setExitToast] = useState(false);
  const lastBackAtRef = useRef(0);
  const exitToastTimerRef = useRef<number | null>(null);
  const allowExitRef = useRef(false);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementDoc[]>([]);

  // Groups MUST always start from a specific friend's Info (min 2 members)
  const [groupModalMember, setGroupModalMember] = useState<UserPublic | null>(null);
  const [showAiAssistant, setShowAiAssistant] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('ai') === '1';
  });
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [liveSecurityNotice, setLiveSecurityNotice] = useState(false);
  const prevNewAlertsRef = useRef<number | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: ReportTargetType;
    id: string;
    label: string;
  } | null>(null);

  const pendingRegMeta = useRef<{
    fullName?: string;
    firstName?: string;
    lastName?: string;
    birthDate?: string;
    phone?: string;
    country?: string;
    countryCode?: string;
  } | null>(null);
  const dismissedCallIds = useRef<Set<string>>(new Set());
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const seenCallIdsRef = useRef<Set<string>>(new Set());
  const notifInitDoneRef = useRef(false);
  const callInitDoneRef = useRef(false);
  const deepLinkHandledRef = useRef(false);
  const pendingCallDeepLinkRef = useRef<{ callId: string; action: 'accept' | 'decline' } | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);
  const callsRef = useRef<CallRecord[]>([]);
  const usersByIdRef = useRef<Record<string, UserPublic>>({});
  const convInitDoneRef = useRef(false);
  const lastConvNotifKeyRef = useRef<Record<string, string>>({});
  const currentUserRef = useRef<UserPublic | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const viewRef = useRef<AppView>('chats');

  conversationsRef.current = conversations;
  callsRef.current = calls;
  usersByIdRef.current = usersById;
  currentUserRef.current = currentUser;
  activeConvIdRef.current = activeConvId;
  viewRef.current = view;

  const [inviteGroupModal, setInviteGroupModal] = useState<{
    groupId: string;
    group: GroupDoc;
  } | null>(null);
  const [joiningGroup, setJoiningGroup] = useState(false);

  const t = TRANSLATIONS[lang];
  const adminBadgeCount = adminCounts.newAlerts + adminCounts.openTickets;

  // Apply language direction (RTL for Arabic) and dark theme class on <html>
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
    localStorage.setItem('sowchat_lang', lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('sowchat_theme', theme);
  }, [theme]);

  useEffect(() => {
    const pref = loadWallpaperPreference(currentUser?.uid);
    applyWallpaperToDocument(pref.id, pref.customUrl);
  }, [currentUser?.uid]);

  // Request browser Notification permission on first user gesture (required by mobile browsers)
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'default') {
      return;
    }
    const askOnce = () => {
      void requestNotificationPermissionSafely();
      window.removeEventListener('pointerdown', askOnce);
    };
    window.addEventListener('pointerdown', askOnce, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', askOnce);
  }, []);

  // Show Service Worker notification with sender profile photo for NEW unread messages / voice notes / groups / announcements
  useEffect(() => {
    if (!currentUser) return;
    if (!notifInitDoneRef.current) {
      notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
      notifInitDoneRef.current = true;
      return;
    }
    for (const item of notifications) {
      if (!shouldNotifyItem(item.id, item.read, seenNotifIdsRef.current, true)) continue;
      seenNotifIdsRef.current.add(item.id);
      // Incoming calls are notified directly from subscribeCalls with Accept/Decline actions
      if (item.type === 'call') continue;
      if (item.linkConversationId) {
        const chatPrefs = loadChatPrefs(currentUser.uid);
        if (chatPrefs.mutedIds.includes(item.linkConversationId)) continue;
      }
      const viewingSameChat =
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        viewRef.current === 'chats' &&
        Boolean(item.linkConversationId) &&
        activeConvIdRef.current === item.linkConversationId;
      if (viewingSameChat) continue;

      let iconUrl: string | undefined;
      if (item.linkConversationId) {
        const conv = conversationsRef.current.find((c) => c.id === item.linkConversationId);
        if (conv) {
          if (conv.type === 'group') {
            iconUrl = conv.photoUrl || (conv.lastSenderId ? usersByIdRef.current[conv.lastSenderId]?.photoUrl : undefined);
          } else {
            const peerId = conv.participantIds.find((id) => id !== currentUser.uid) || conv.lastSenderId;
            if (peerId) iconUrl = usersByIdRef.current[peerId]?.photoUrl;
          }
        }
      }

      playMessageChime();
      void showAppNotification({
        type: item.type === 'group' ? 'group' : item.type === 'announcement' ? 'announcement' : 'message',
        title: item.title || 'NEXILYA',
        body: item.body || 'Nouveau message sur NEXILYA',
        conversationId: item.linkConversationId || undefined,
        iconUrl,
        tag: item.linkConversationId ? `nexilya-conv-${item.linkConversationId}` : `nexilya-notif-${item.id}`,
      });
    }
  }, [notifications, currentUser?.uid]);

  // Reliable conversation-level fallback notification watcher (ensures messages & voice notes ALWAYS notify with sender photo)
  useEffect(() => {
    if (!currentUser) return;
    const getConvTimeKey = (c: Conversation) => {
      const t0 = c.lastMessageAt;
      const ms =
        t0 && typeof (t0 as { toMillis?: () => number }).toMillis === 'function'
          ? (t0 as { toMillis: () => number }).toMillis()
          : t0
            ? Date.parse(String(t0)) || 0
            : 0;
      return `${ms}|${c.lastSenderId || ''}|${c.lastMessageText || ''}`;
    };

    if (!convInitDoneRef.current) {
      conversations.forEach((c) => {
        lastConvNotifKeyRef.current[c.id] = getConvTimeKey(c);
      });
      convInitDoneRef.current = true;
      return;
    }

    const chatPrefs = loadChatPrefs(currentUser.uid);
    for (const conv of conversations) {
      const key = getConvTimeKey(conv);
      const prevKey = lastConvNotifKeyRef.current[conv.id];
      lastConvNotifKeyRef.current[conv.id] = key;
      if (key === prevKey || !conv.lastMessageText) continue;
      if (!conv.lastSenderId || conv.lastSenderId === currentUser.uid) continue;
      if (chatPrefs.mutedIds.includes(conv.id)) continue;

      const viewingSameChat =
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        viewRef.current === 'chats' &&
        activeConvIdRef.current === conv.id;
      if (viewingSameChat) continue;

      const sender = usersByIdRef.current[conv.lastSenderId];
      const title =
        conv.type === 'group'
          ? conv.title || 'Groupe NEXILYA'
          : sender?.fullName || conv.title || 'NEXILYA';
      const body =
        conv.type === 'group' && sender?.fullName
          ? `${sender.fullName} : ${conv.lastMessageText}`
          : conv.lastMessageText;
      const iconUrl =
        conv.type === 'group'
          ? conv.photoUrl || sender?.photoUrl
          : sender?.photoUrl || conv.photoUrl;

      playMessageChime();
      void showAppNotification({
        type: conv.type === 'group' ? 'group' : 'message',
        title,
        body,
        conversationId: conv.id,
        iconUrl,
        tag: `nexilya-conv-${conv.id}`,
      });
    }
  }, [conversations, currentUser?.uid]);

  // Listen to notification clicks, inline quick-reply, call actions, and URL deep-links
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;

    const sendQuickReply = async (conversationId: string, text: string) => {
      const user = currentUserRef.current;
      const clean = text.trim();
      if (!user || !conversationId || !clean) return;
      const conv = conversationsRef.current.find((c) => c.id === conversationId);
      const recipientIds = conv ? conv.participantIds.filter((id) => id !== user.uid) : undefined;
      try {
        await sendMessage({
          conversationId,
          senderId: user.uid,
          senderName: user.fullName,
          type: 'text',
          text: clean,
          recipientIds,
        });
      } catch (err) {
        console.error('Quick reply failed:', err);
      }
      setActiveConvId(conversationId);
      setView('chats');
    };

    const handleCallAction = (callId: string, action: 'accept' | 'decline') => {
      if (!callId) return;
      if (action === 'decline') {
        dismissedCallIds.current.add(callId);
        pendingCallDeepLinkRef.current = null;
        setActiveCall((prev) => (prev?.id === callId ? null : prev));
        void updateCallRecord(callId, { status: 'declined' });
        return;
      }
      const match = callsRef.current.find((c) => c.id === callId && c.status === 'ringing');
      if (match) {
        pendingCallDeepLinkRef.current = null;
        setActiveCall(match);
        setCallMinimized(false);
      } else {
        pendingCallDeepLinkRef.current = { callId, action };
      }
    };

    const handlePayload = (payload: {
      type?: string;
      conversationId?: string | null;
      callId?: string | null;
      action?: 'accept' | 'decline';
      text?: string;
    } | null | undefined) => {
      if (!payload) return;
      if (payload.type === 'SOWCHAT_QUICK_REPLY' && payload.conversationId && payload.text) {
        void sendQuickReply(payload.conversationId, payload.text);
      } else if (payload.type === 'SOWCHAT_OPEN_CONVERSATION' && payload.conversationId) {
        setActiveConvId(payload.conversationId);
        setView('chats');
      } else if (payload.type === 'SOWCHAT_CALL_ACTION' && payload.callId) {
        handleCallAction(payload.callId, payload.action === 'decline' ? 'decline' : 'accept');
      }
    };

    if (!deepLinkHandledRef.current) {
      const link = parseNotificationDeepLink(window.location.search);
      if (link.conversationId || link.callId) {
        deepLinkHandledRef.current = true;
        if (link.conversationId) {
          if (link.replyText) {
            void sendQuickReply(link.conversationId, link.replyText);
          } else {
            setActiveConvId(link.conversationId);
            setView('chats');
          }
        }
        if (link.callId) {
          handleCallAction(link.callId, link.callAction === 'decline' ? 'decline' : 'accept');
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    }

    const onSwMessage = (ev: MessageEvent) => handlePayload(ev.data);
    const onCustomOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<{ conversationId?: string | null; callId?: string | null }>).detail;
      if (detail?.conversationId) {
        setActiveConvId(detail.conversationId);
        setView('chats');
      } else if (detail?.callId) {
        handleCallAction(detail.callId, 'accept');
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('sowchat-notif');
        bc.onmessage = (ev) => handlePayload(ev.data);
      }
    } catch {
      bc = null;
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    window.addEventListener('sowchat:notification-open', onCustomOpen);

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.removeEventListener('sowchat:notification-open', onCustomOpen);
      bc?.close();
    };
  }, [currentUser?.uid]);

  // Alert Super-Admin immediately whenever a new virus/hacker/scam alert arrives
  useEffect(() => {
    if (!isAdmin || !currentUser) {
      prevNewAlertsRef.current = null;
      setLiveSecurityNotice(false);
      return;
    }
    const prev = prevNewAlertsRef.current;
    const current = adminCounts.newAlerts;
    prevNewAlertsRef.current = current;

    if (prev !== null && current > prev) {
      setLiveSecurityNotice(true);
      void showAppNotification({
        type: 'announcement',
        title: 'Alerte Sécurité NEXILYA',
        body: `${current} menace(s) active(s) détectée(s). Ouvrez Meta AI pour les solutions rapides.`,
        tag: 'sowchat-security-alert',
      });
    }
  }, [adminCounts.newAlerts, isAdmin, currentUser]);

  // Check URL for group invite link (?joinGroup=<groupId>)
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const joinGroupId = params.get('joinGroup');
    if (!joinGroupId) return;

    void (async () => {
      try {
        const { group } = await getGroupDetails(joinGroupId);
        if (group && !group.closed) {
          const existingConv = conversations.find((c) => c.groupId === joinGroupId);
          if (existingConv) {
            setActiveConvId(existingConv.id);
            setView('chats');
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, '', cleanUrl);
            return;
          }
          setInviteGroupModal({ groupId: joinGroupId, group });
        }
      } catch {
        // Ignore invalid group
      }
    })();
  }, [currentUser?.uid, conversations.length]);

  const handleJoinInvitedGroup = async () => {
    if (!inviteGroupModal || !currentUser || joiningGroup) return;
    setJoiningGroup(true);
    try {
      const conv = await joinGroupViaLink(inviteGroupModal.groupId, currentUser);
      setInviteGroupModal(null);
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
      if (conv) {
        setActiveConvId(conv.id);
        setView('chats');
      }
    } catch (err) {
      console.error('Failed to join group via link:', err);
    } finally {
      setJoiningGroup(false);
    }
  };

  // Brief splash screen timer
  useEffect(() => {
    if (splashDone) return;
    const id = window.setTimeout(() => setSplashDone(true), 500);
    return () => window.clearTimeout(id);
  }, [splashDone]);

  // Test Firestore connectivity & subscribe to auth state
  useEffect(() => {
    void testConnection();
    let retryTimer: number | null = null;
    let active = true;

    const buildFallbackProfile = (user: User, meta: typeof pendingRegMeta.current): UserPublic => {
      const fullName = meta?.fullName || user.displayName || user.email?.split('@')[0] || 'Utilisateur NEXILYA';
      const handle = fullName.toLowerCase().replace(/[^a-z0-9_.]/g, '_').slice(0, 24) || 'user';
      return {
        uid: user.uid,
        fullName,
        firstName: meta?.firstName || fullName.split(/\s+/)[0] || '',
        lastName: meta?.lastName || fullName.split(/\s+/).slice(1).join(' '),
        username: handle,
        usernameLower: handle,
        phoneVisible: false,
        publicPhone: meta?.phone || user.phoneNumber || '',
        country: meta?.country || '',
        countryCode: meta?.countryCode || '',
        photoUrl: user.photoURL || '',
        isVerified: Boolean(user.emailVerified),
        isSuspended: false,
        language: lang,
        theme,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    };

    const syncUserProfile = async (user: User, isVerifiedSuperAdmin: boolean) => {
      const cacheKey = `sowchat_cached_profile_${user.uid}`;
      const meta = pendingRegMeta.current;
      try {
        const profile = await createOrEnsureUserProfile({
          uid: user.uid,
          fullName: meta?.fullName || user.displayName || 'Utilisateur NEXILYA',
          firstName: meta?.firstName,
          lastName: meta?.lastName,
          birthDate: meta?.birthDate,
          email: user.email || '',
          phone: meta?.phone || user.phoneNumber || '',
          country: meta?.country || '',
          countryCode: meta?.countryCode || '',
          photoUrl: user.photoURL || '',
          language: lang,
          theme,
          emailVerified: user.emailVerified,
          phoneVerified: Boolean(user.phoneNumber),
        });
        if (!active) return;
        pendingRegMeta.current = null;
        setCurrentUser(profile);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(profile));
        } catch {
          // ignore storage quota errors
        }
        const priv = await getUserPrivate(user.uid).catch(() => null);
        if (!active) return;
        setPrivateInfo(priv);
        const roleMatch = isVerifiedSuperAdmin || (await checkIsAdminRole(user.uid));
        if (!active) return;
        setIsAdmin(roleMatch);
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        const isOffline = msg.includes('offline') || msg.includes('unavailable') || msg.includes('could not reach');
        if (isOffline) {
          console.warn('Firestore offline at startup; using cached profile and retrying sync.');
          try {
            const cachedRaw = localStorage.getItem(cacheKey);
            const cached = cachedRaw ? (JSON.parse(cachedRaw) as UserPublic) : null;
            if (active) {
              setCurrentUser((prev) => prev || cached || buildFallbackProfile(user, meta));
            }
          } catch {
            if (active) {
              setCurrentUser((prev) => prev || buildFallbackProfile(user, meta));
            }
          }
          if (active && retryTimer === null) {
            retryTimer = window.setTimeout(() => {
              retryTimer = null;
              if (active && auth.currentUser?.uid === user.uid) {
                void syncUserProfile(user, isVerifiedSuperAdmin);
              }
            }, 4000);
          }
        } else {
          console.error('Profile sync error:', err);
          if (!isVerifiedSuperAdmin) setIsAdmin(false);
        }
      }
    };

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (user && (user.emailVerified || user.providerData.some((p) => p.providerId === 'phone'))) {
        const verifiedEmail = (
          user.emailVerified
            ? user.email || user.providerData.find((p) => p.email)?.email || ''
            : ''
        ).toLowerCase();
        const isVerifiedSuperAdmin = verifiedEmail === SUPER_ADMIN_EMAIL.toLowerCase();
        if (isVerifiedSuperAdmin) {
          setIsAdmin(true);
        }
        // Optimistically restore cached profile immediately while live Firestore sync runs
        try {
          const cachedRaw = localStorage.getItem(`sowchat_cached_profile_${user.uid}`);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as UserPublic;
            if (cached?.uid === user.uid) setCurrentUser(cached);
          }
        } catch {
          // ignore
        }
        setAuthReady(true);
        await syncUserProfile(user, isVerifiedSuperAdmin);
      } else {
        setCurrentUser(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setAdminCounts({ newAlerts: 0, openTickets: 0 });
        setAuthReady(true);
      }
    });
    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      unsub();
    };
  }, []);

  // Subscribe to real-time collections once authenticated
  useEffect(() => {
    if (!currentUser) return;
    const uid = currentUser.uid;
    notifInitDoneRef.current = false;
    convInitDoneRef.current = false;
    callInitDoneRef.current = false;
    seenNotifIdsRef.current.clear();
    lastConvNotifKeyRef.current = {};
    seenCallIdsRef.current.clear();
    const u1 = subscribeConversations(uid, setConversations);
    const u2 = subscribeCalls(uid, (list) => {
      setCalls(list);
      if (!callInitDoneRef.current) {
        list.forEach((c) => seenCallIdsRef.current.add(c.id));
        callInitDoneRef.current = true;
      }
      const pending = pendingCallDeepLinkRef.current;
      if (pending) {
        const pendingMatch = list.find((c) => c.id === pending.callId && c.status === 'ringing');
        if (pendingMatch) {
          pendingCallDeepLinkRef.current = null;
          if (pending.action === 'accept') {
            setActiveCall(pendingMatch);
            setCallMinimized(false);
          }
        }
      }
      const ringingIncoming = list.find(
        (c) =>
          c.status === 'ringing' &&
          c.calleeIds.includes(uid) &&
          !dismissedCallIds.current.has(c.id)
      );
      if (ringingIncoming) {
        setActiveCall((prev) => prev ?? ringingIncoming);
        if (!seenCallIdsRef.current.has(ringingIncoming.id)) {
          seenCallIdsRef.current.add(ringingIncoming.id);
          void showAppNotification({
            type: 'call',
            callId: ringingIncoming.id,
            title: ringingIncoming.callerName || 'NEXILYA',
            body:
              ringingIncoming.type === 'video'
                ? 'Appel vidéo entrant sur NEXILYA'
                : 'Appel audio entrant sur NEXILYA',
            conversationId: ringingIncoming.conversationId,
            iconUrl: ringingIncoming.callerPhoto || usersByIdRef.current[ringingIncoming.callerId]?.photoUrl,
          });
        }
      }
    });
    const u3 = subscribeNotifications(uid, setNotifications);
    const u4 = subscribeAnnouncements(isAdmin, setAnnouncements);
    const u5 = subscribeDirectoryUsers((list) => {
      setDirectoryUsers(list);
      setUsersById((prev) => {
        const next = { ...prev };
        list.forEach((u) => {
          next[u.uid] = u;
        });
        return next;
      });
    }, isAdmin);
    const u6 = isAdmin ? subscribeAdminAlertsCount(setAdminCounts) : () => undefined;

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [currentUser?.uid, isAdmin]);

  // Live online presence lifecycle (instant online on entry/focus, instant offline timestamp on exit)
  useEffect(() => {
    if (!currentUser) return;
    const uid = currentUser.uid;
    const presenceHidden = privateInfo?.showOnlineStatus === false;
    let lastOnlinePingAt = 0;

    const goOnline = (force = false) => {
      if (presenceHidden) {
        void updateUserPresence(uid, false, true);
        return;
      }
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (!force && now - lastOnlinePingAt < 12_000) return;
      lastOnlinePingAt = now;
      void updateUserPresence(uid, true, false);
    };

    const goOffline = () => {
      lastOnlinePingAt = 0;
      void updateUserPresence(uid, false, presenceHidden);
    };

    goOnline(true);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        goOffline();
      } else {
        goOnline(true);
      }
    };
    const onFocus = () => goOnline(true);
    const onPageHide = () => goOffline();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !presenceHidden) {
        lastOnlinePingAt = Date.now();
        void updateUserPresence(uid, true, false);
      }
    }, 45_000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      window.clearInterval(heartbeatId);
    };
  }, [currentUser?.uid, privateInfo?.showOnlineStatus]);

  // Cache participant public profiles missing from directory snapshot
  useEffect(() => {
    if (!currentUser) return;
    const needed = new Set<string>();
    conversations.forEach((c) => c.participantIds.forEach((id) => {
      if (id !== currentUser.uid && !usersById[id]) needed.add(id);
    }));
    calls.forEach((c) => {
      if (c.callerId !== currentUser.uid && !usersById[c.callerId]) needed.add(c.callerId);
      c.calleeIds.forEach((id) => {
        if (id !== currentUser.uid && !usersById[id]) needed.add(id);
      });
    });
    if (needed.size === 0) return;
    void Promise.all(
      Array.from(needed).slice(0, 20).map(async (id) => {
        const u = await getUserPublic(id).catch(() => null);
        return u ? ([id, u] as const) : null;
      })
    ).then((entries) => {
      const next: Record<string, UserPublic> = {};
      entries.forEach((e) => {
        if (e) next[e[0]] = e[1];
      });
      if (Object.keys(next).length > 0) {
        setUsersById((prev) => ({ ...prev, ...next }));
      }
    });
  }, [conversations, calls, currentUser?.uid]);

  const refreshProfile = async () => {
    if (!currentUser) return;
    const [pub, priv] = await Promise.all([
      getUserPublic(currentUser.uid),
      getUserPrivate(currentUser.uid),
    ]);
    if (pub) setCurrentUser(pub);
    if (priv) setPrivateInfo(priv);
  };

  const handleLogout = async () => {
    if (currentUser) {
      await updateUserPresence(
        currentUser.uid,
        false,
        privateInfo?.showOnlineStatus === false
      ).catch(() => undefined);
    }
    await signOut(auth);
    setActiveConvId(null);
    setView('chats');
    setConversations([]);
  };

  const handleStartDirectChat = async (target: UserPublic) => {
    if (!currentUser) return;
    const conv = await getOrCreateDirectConversation(currentUser.uid, target);
    setUsersById((prev) => ({ ...prev, [target.uid]: target }));
    setActiveConvId(conv.id);
    setView('chats');
  };

  const handleDeleteConversation = async (conv: Conversation) => {
    await deleteConversationAndMessages(conv.id);
    setActiveConvId((prev) => (prev === conv.id ? null : prev));
    setConversations((prev) => prev.filter((c) => c.id !== conv.id));
  };

  const handleStartCall = async (
    type: CallType,
    calleeIds: string[],
    isGroup: boolean,
    convId?: string
  ) => {
    if (!currentUser || calleeIds.length === 0) return;
    const rec = await createCallRecord({
      caller: currentUser,
      calleeIds,
      conversationId: convId,
      type,
      isGroup,
    });
    setActiveCall(rec);
    setCallMinimized(false);
  };

  const handleToggleBlock = async (targetUid: string) => {
    if (!currentUser) return;
    const current = privateInfo?.blockedUserIds || [];
    const next = current.includes(targetUid)
      ? current.filter((id) => id !== targetUid)
      : [...current, targetUid];
    await updateUserPrivateSettings(currentUser.uid, { blockedUserIds: next });
    setPrivateInfo((prev) => (prev ? { ...prev, blockedUserIds: next } : null));
  };

  // Two-step phone Back button navigation (overlay -> minimize call -> close chat -> chats tab -> warn -> exit)
  const navStateRef = useRef({
    hasOverlay: false,
    hasActiveCall: false,
    callMinimized: false,
    hasActiveConversation: false,
    currentView: 'chats' as AppView,
  });

  navStateRef.current = {
    hasOverlay: Boolean(showAiAssistant || groupModalMember || reportTarget || inviteGroupModal),
    hasActiveCall: Boolean(activeCall),
    callMinimized,
    hasActiveConversation: Boolean(activeConvId && view === 'chats'),
    currentView: view,
  };

  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;
    const GUARD_KEY = { sowchatBackGuard: true };
    if (!window.history.state?.sowchatBackGuard) {
      window.history.pushState(GUARD_KEY, '', window.location.href);
    }

    const onPopState = () => {
      if (allowExitRef.current) return;
      const now = Date.now();
      const s = navStateRef.current;
      const action = resolveBackAction({
        hasOverlay: s.hasOverlay,
        hasActiveCall: s.hasActiveCall,
        callMinimized: s.callMinimized,
        hasActiveConversation: s.hasActiveConversation,
        currentView: s.currentView,
        lastBackAtMs: lastBackAtRef.current,
        nowMs: now,
      });

      if (action === 'allow_exit') {
        allowExitRef.current = true;
        window.history.back();
        return;
      }

      window.history.pushState(GUARD_KEY, '', window.location.href);

      if (action === 'close_overlay') {
        setShowAiAssistant(false);
        setGroupModalMember(null);
        setReportTarget(null);
        setInviteGroupModal(null);
      } else if (action === 'minimize_call') {
        setCallMinimized(true);
      } else if (action === 'close_conversation') {
        setActiveConvId(null);
      } else if (action === 'go_chats') {
        setView('chats');
      } else if (action === 'warn_exit') {
        lastBackAtRef.current = now;
        setExitToast(true);
        if (exitToastTimerRef.current !== null) window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = window.setTimeout(() => {
          setExitToast(false);
          exitToastTimerRef.current = null;
        }, 2000);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = null;
      }
    };
  }, [currentUser?.uid]);

  const currentUid = currentUser?.uid || '';
  const unreadChatsCount = useMemo(() => {
    if (!currentUid) return 0;
    const manualUnreadIds = loadChatPrefs(currentUid).unreadIds;
    return countUnreadConversations(conversations, currentUid, manualUnreadIds);
  }, [conversations, currentUid, activeConvId]);

  const contactUids = useMemo(() => {
    if (!currentUid) return [];
    const ids = new Set<string>();
    conversations.forEach((c) => {
      c.participantIds.forEach((id) => {
        if (id && id !== currentUid) ids.add(id);
      });
    });
    return Array.from(ids);
  }, [conversations, currentUid]);

  // 1. Splash screen
  if (!splashDone || !authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center sow-app-bg text-slate-900 dark:text-white gap-4">
        <SowChatLogo size={58} />
        <p className="font-display font-bold text-xl tracking-tight">NEXILYA</p>
      </div>
    );
  }

  // 2. Unauthenticated flow
  if (!firebaseUser) {
    return (
      <AuthViews
        t={t}
        lang={lang}
        theme={theme}
        onChangeLang={setLang}
        onChangeTheme={setTheme}
        onAuthComplete={(meta) => {
          if (meta) pendingRegMeta.current = meta;
        }}
      />
    );
  }

  // 3. Email verification gate
  const isPhoneUser = firebaseUser.providerData.some((p) => p.providerId === 'phone');
  if (!firebaseUser.emailVerified && !isPhoneUser) {
    return (
      <VerifyEmailView
        user={firebaseUser}
        t={t}
        onVerified={() => window.location.reload()}
        onLogout={() => void handleLogout()}
      />
    );
  }

  // 4. Waiting for profile doc creation
  if (!currentUser) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center sow-app-bg gap-3">
        <SowChatLogo size={46} />
        <p className="text-sm text-slate-600 dark:text-slate-300">{t.loading}</p>
      </div>
    );
  }

  // 5. Suspended account gate
  if (currentUser.isSuspended && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center sow-app-bg p-6">
        <div className="max-w-md w-full bg-white/90 dark:bg-[#0f1730]/90 border border-indigo-200 dark:border-indigo-800 rounded-3xl p-8 text-center shadow-xl">
          <SowChatLogo size={44} className="mb-4" />
          <h1 className="font-display font-bold text-xl mb-2">Compte temporairement suspendu</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
            Votre compte a été suspendu après examen par l’administration NEXILYA.
          </p>
          <button type="button" onClick={() => void handleLogout()} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 text-white text-sm font-semibold">
            {t.logout}
          </button>
        </div>
      </div>
    );
  }

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const navItems: {
    id: AppView;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'chats', label: t.chats, shortLabel: 'Chats', icon: MessageSquare, badge: unreadChatsCount },
    { id: 'statuses', label: t.statuses, shortLabel: 'Statuts', icon: CircleDashed },
    { id: 'calls', label: t.calls, shortLabel: 'Appels', icon: Phone },
    { id: 'settings', label: t.settings, shortLabel: 'Plus', icon: Settings },
  ];
  if (isAdmin) {
    navItems.splice(1, 0, { id: 'search', label: t.search, shortLabel: 'Membres', icon: Search });
    navItems.push({ id: 'admin', label: t.admin, shortLabel: 'Admin', icon: Shield, badge: adminBadgeCount });
  }

  return (
    <div className="h-screen w-full flex flex-col lg:flex-row overflow-hidden sow-app-bg text-slate-900 dark:text-slate-100">
      {/* Desktop Icon Rail */}
      <aside className="hidden lg:flex flex-col items-center justify-between w-[74px] shrink-0 py-4 sow-rail border-r border-indigo-200/70 dark:border-indigo-900/60">
        <div className="flex flex-col items-center gap-5">
          <button
            type="button"
            onClick={() => setView('chats')}
            aria-label="NEXILYA"
            className="rounded-xl"
          >
            <SowChatLogo size={36} />
          </button>
          <nav className="flex flex-col items-center gap-1.5" aria-label="Navigation principale">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-all ${
                    active
                      ? 'bg-gradient-to-br from-blue-800 to-violet-700 text-white shadow-md'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-white/70 dark:hover:bg-slate-800 hover:text-blue-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>
        <button
          type="button"
          onClick={() => setView('settings')}
          aria-label={t.profile}
          title={currentUser.fullName}
          className="rounded-full"
        >
          <Avatar name={currentUser.fullName} src={currentUser.photoUrl} size="sm" />
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
        {view === 'chats' && (
          <>
            <div className={`${activeConv ? 'hidden lg:block' : 'block'} w-full lg:w-[350px] shrink-0 h-full`}>
              <ChatList
                t={t}
                lang={lang}
                currentUser={currentUser}
                isAdmin={isAdmin}
                adminBadgeCount={adminBadgeCount}
                conversations={conversations}
                directoryUsers={directoryUsers}
                usersById={usersById}
                announcements={announcements}
                activeConversationId={activeConvId}
                onSelectConversation={(conv) => setActiveConvId(conv.id)}
                onDeleteConversation={handleDeleteConversation}
                onNewChat={() => setView('search')}
                onOpenAdmin={() => setView('admin')}
                onOpenSettings={() => setView('settings')}
              />
            </div>
            <div className={`${activeConv ? 'block' : 'hidden lg:flex'} flex-1 min-w-0 h-full`}>
              {activeConv ? (
                <div className="w-full h-full">
                  <ChatView
                    t={t}
                    lang={lang}
                    currentUser={currentUser}
                    conversation={activeConv}
                    conversations={conversations}
                    usersById={usersById}
                    blockedUserIds={privateInfo?.blockedUserIds || []}
                    showReadReceipts={privateInfo?.showReadReceipts !== false}
                    onBack={() => setActiveConvId(null)}
                    onStartCall={(type, ids, grp, convId) => void handleStartCall(type, ids, grp, convId)}
                    onReport={(targetType, targetId, targetLabel) =>
                      setReportTarget({ type: targetType, id: targetId, label: targetLabel })
                    }
                    onViewProfile={() => setView('search')}
                    onCreateGroupWith={(friend) => setGroupModalMember(friend)}
                    onToggleBlock={(uid) => void handleToggleBlock(uid)}
                    onOpenMetaAiWithPrompt={(prompt) => {
                      setAiInitialPrompt(prompt);
                      setShowAiAssistant(true);
                    }}
                  />
                </div>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center sow-chat-canvas">
                  <img
                    src={EMPTY_CHAT_ART}
                    alt="NEXILYA"
                    referrerPolicy="no-referrer"
                    className="w-44 h-44 rounded-3xl object-cover mb-6 border border-indigo-200/80 dark:border-indigo-800/60 shadow-lg"
                  />
                  <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mb-5">
                    NEXILYA
                  </h2>
                  <button
                    type="button"
                    onClick={() => setView('search')}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-sm font-semibold shadow-md"
                  >
                    {t.membersOnSowChat}
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {view === 'search' && (
          <div className="w-full h-full">
            <DirectoryView
              t={t}
              currentUser={currentUser}
              blockedUserIds={privateInfo?.blockedUserIds || []}
              onStartChat={(u) => void handleStartDirectChat(u)}
              onCreateGroupWith={(friend) => setGroupModalMember(friend)}
              onStartCall={(type, ids, grp) => void handleStartCall(type, ids, grp)}
              onToggleBlock={(uid) => void handleToggleBlock(uid)}
              onReport={(u) => setReportTarget({ type: 'user', id: u.uid, label: u.fullName })}
            />
          </div>
        )}

        {view === 'statuses' && (
          <div className="w-full h-full">
            <StatusesView
              t={t}
              lang={lang}
              currentUser={currentUser}
              usersById={usersById}
              contactIds={contactUids}
              isAdmin={isAdmin}
            />
          </div>
        )}

        {view === 'calls' && (
          <div className="w-full h-full">
            <CallsHistoryView
              t={t}
              lang={lang}
              currentUser={currentUser}
              calls={calls}
              usersById={usersById}
              onStartCall={(type, ids, grp, convId) => void handleStartCall(type, ids, grp, convId)}
            />
          </div>
        )}

        {view === 'notifications' && (
          <div className="w-full h-full">
            <NotificationsView
              t={t}
              lang={lang}
              notifications={notifications}
              announcements={announcements}
              onOpenConversation={(convId) => {
                setActiveConvId(convId);
                setView('chats');
              }}
            />
          </div>
        )}

        {view === 'settings' && (
          <div className="w-full h-full">
            <SettingsView
              t={t}
              lang={lang}
              theme={theme}
              currentUser={currentUser}
              privateInfo={privateInfo}
              usersById={usersById}
              isAdmin={isAdmin}
              adminBadgeCount={adminBadgeCount}
              onChangeLang={setLang}
              onChangeTheme={setTheme}
              onProfileUpdated={() => void refreshProfile()}
              onUnblock={(uid) => void handleToggleBlock(uid)}
              onOpenAdmin={() => setView('admin')}
              onLogout={() => void handleLogout()}
            />
          </div>
        )}

        {view === 'admin' && isAdmin && (
          <div className="w-full h-full">
            <AdminDashboard t={t} lang={lang} currentUser={currentUser} />
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar — NEVER slices off Admin! */}
      {!(view === 'chats' && activeConv) && (
        <nav
          aria-label="Navigation mobile"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 sow-rail border-t border-indigo-200/70 dark:border-indigo-900/60 pb-safe"
        >
          <div className="flex items-center justify-around h-16 px-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`relative flex-1 min-w-0 flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium transition-colors ${
                    active ? 'text-blue-800 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span className="relative">
                    <Icon className="w-5 h-5 mb-0.5" />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1 -right-2 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Floating AI Assistant + Square Plus Stack (only on Chats list screen) */}
      {shouldShowChatFloatingControls(view, Boolean(activeConv)) && (
        <FloatingPlusMenu
          t={t}
          lang={lang}
          currentUser={currentUser}
          directoryUsers={directoryUsers}
          onStartDirectChat={(u) => void handleStartDirectChat(u)}
          onOpenAiAssistant={() => setShowAiAssistant(true)}
        />
      )}

      {/* Live Security Alert Banner for Admin when a new threat arrives */}
      {isAdmin && liveSecurityNotice && adminCounts.newAlerts > 0 && !showAiAssistant && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md bg-rose-700 text-white px-3.5 py-2.5 rounded-2xl shadow-2xl border border-rose-400/50 flex items-center justify-between gap-2 animate-sow-in">
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">
              Alerte sécurité ({adminCounts.newAlerts}) : menace détectée
            </p>
            <p className="text-[11px] text-rose-100 truncate">
              Meta AI a préparé des solutions rapides pour la stopper.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLiveSecurityNotice(false);
                setShowAiAssistant(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white text-rose-800 text-[11px] font-bold hover:bg-rose-50"
            >
              Meta AI
            </button>
            <button
              type="button"
              onClick={() => setLiveSecurityNotice(false)}
              aria-label={t.close}
              className="px-1.5 py-1 rounded-lg hover:bg-rose-600 text-xs font-bold"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {showAiAssistant && (
        <AiAssistantModal
          t={t}
          lang={lang}
          currentUser={currentUser}
          isAdmin={isAdmin}
          conversations={conversations}
          usersById={usersById}
          initialPrompt={aiInitialPrompt}
          onConsumeInitialPrompt={() => setAiInitialPrompt(null)}
          onClose={() => setShowAiAssistant(false)}
          onSelectConversation={(convId) => {
            setActiveConvId(convId);
            setView('chats');
          }}
        />
      )}

      {groupModalMember && (
        <GroupCreateModal
          t={t}
          currentUser={currentUser}
          initialMember={groupModalMember}
          onClose={() => setGroupModalMember(null)}
          onCreated={(conv) => {
            setActiveConvId(conv.id);
            setView('chats');
          }}
        />
      )}

      {reportTarget && (
        <ReportModal
          t={t}
          reporter={currentUser}
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetLabel={reportTarget.label}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => undefined}
        />
      )}

      {activeCall && (
        <ActiveCallOverlay
          t={t}
          call={activeCall}
          currentUser={currentUser}
          peerName={
            activeCall.callerId === currentUser.uid
              ? usersById[activeCall.calleeIds[0] || '']?.fullName || 'Contact'
              : activeCall.callerName
          }
          peerPhoto={
            activeCall.callerId === currentUser.uid
              ? usersById[activeCall.calleeIds[0] || '']?.photoUrl
              : activeCall.callerPhoto
          }
          minimized={callMinimized}
          onToggleMinimize={setCallMinimized}
          onClose={() => {
            dismissedCallIds.current.add(activeCall.id);
            setActiveCall(null);
            setCallMinimized(false);
          }}
        />
      )}

      {/* Group Invite Link Modal */}
      {inviteGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-800/70 rounded-3xl p-6 shadow-2xl text-center space-y-4 animate-sow-in">
            <div className="flex justify-center">
              <Avatar name={inviteGroupModal.group.name} src={inviteGroupModal.group.photoUrl} size="xl" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Invitation au groupe
              </h3>
              <p className="font-semibold text-base text-blue-900 dark:text-violet-300 mt-0.5">
                {inviteGroupModal.group.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {inviteGroupModal.group.memberCount} membre{inviteGroupModal.group.memberCount > 1 ? 's' : ''}
              </p>
              {inviteGroupModal.group.description && (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 bg-indigo-50/70 dark:bg-slate-800/60 p-2.5 rounded-xl text-start">
                  {inviteGroupModal.group.description}
                </p>
              )}
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setInviteGroupModal(null);
                  const cleanUrl = window.location.pathname;
                  window.history.replaceState({}, '', cleanUrl);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={joiningGroup}
                onClick={() => void handleJoinInvitedGroup()}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-xs font-semibold shadow-md disabled:opacity-60"
              >
                {joiningGroup ? 'Connexion…' : 'Rejoindre'}
              </button>
            </div>
          </div>
        </div>
      )}
      {exitToast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900/95 text-white text-xs font-medium shadow-2xl border border-white/10 whitespace-nowrap pointer-events-none animate-sow-in"
        >
          Appuyez encore une fois pour quitter NEXILYA
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SowChatApp />
    </ErrorBoundary>
  );
}
