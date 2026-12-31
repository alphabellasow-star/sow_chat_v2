import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Camera,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileText,
  Flag,
  Forward,
  Info,
  Lock,
  LogOut,
  Mic,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  Pin,
  PinOff,
  Play,
  Plus,
  Reply,
  Search,
  Send,
  Share2,
  Shield,
  ShieldAlert,
  ShieldOff,
  Smile,
  SmilePlus,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type {
  CallType,
  ChatMessage,
  Conversation,
  GroupDoc,
  GroupMember,
  SupportedLang,
  TypingState,
  UserPublic,
} from '../types/sowchat';
import {
  addGroupMember,
  closeGroup,
  deleteMessage,
  editMessage,
  getGroupDetails,
  logSecurityAlert,
  markConversationRead,
  markMessageRead,
  pinConversationMessage,
  removeOrLeaveGroupMember,
  searchUsersDirectory,
  sendMessage,
  setGroupMemberRole,
  setGroupSendPermission,
  setTypingState,
  subscribeGroupDetails,
  subscribeMessages,
  subscribeTyping,
  subscribeUserPublic,
  toggleMessageReaction,
  unpinConversationMessage,
  updateGroupInfo,
} from '../services/firestoreService';
import { uploadSowChatMedia } from '../services/storageService';
import { compressImageToDataUrl } from '../utils/media';
import { formatPresenceLabel, getMessageReadStatus } from '../utils/presence';
import { buildThreatAnalysisPrompt, scanTextForThreats } from '../utils/securityScanner';
import {
  REACTION_EMOJIS,
  extractMentionQuery,
  findMentionedUsers,
  insertMentionAtCursor,
  loadStarredMessageIds,
  splitTextByMentions,
  toggleStarredMessageId,
  type MentionQueryMatch,
} from '../utils/chatFeatures';
import {
  detectNetworkProfile,
  enqueuePendingMessage,
  estimateStringBytes,
  formatDataBytes,
  getImageCompressionForSettings,
  listPendingMessages,
  loadTurboSettings,
  recordDataUsage,
  removePendingMessage,
  shouldAutoLoadMedia,
} from '../utils/turboAndData';
import { formatDuration, formatMessageTime, getSafeMediaUrl, validateAttachmentFile } from '../utils/validation';
import {
  ALL_STICKERS,
  formatReplyPreview,
  isEmojiOnlyText,
  recordRecentEmoji,
  resolveStickerFromMessage,
  saveCustomSticker,
  type SowSticker,
} from '../data/emojisAndStickers';
import { Avatar } from './Avatar';
import { EmojiStickerPicker } from './EmojiStickerPicker';
import { StickerGraphic } from './StickerGraphic';

interface ChatViewProps {
  t: Translations;
  lang: SupportedLang;
  currentUser: UserPublic;
  conversation: Conversation;
  conversations: Conversation[];
  usersById: Record<string, UserPublic>;
  blockedUserIds: string[];
  showReadReceipts?: boolean;
  onBack: () => void;
  onStartCall: (type: CallType, calleeIds: string[], isGroup: boolean, convId: string) => void;
  onReport: (targetType: 'user' | 'message' | 'group', targetId: string, targetLabel: string) => void;
  onViewProfile: (user: UserPublic) => void;
  onCreateGroupWith: (user: UserPublic) => void;
  onToggleBlock: (targetUid: string) => void;
  onOpenMetaAiWithPrompt?: (prompt: string) => void;
}

const WAVE_BARS = [38, 66, 48, 86, 58, 94, 42, 74, 90, 52, 68, 84, 46, 78, 60, 92, 50, 72, 64, 40, 56, 36];

const VoiceBubblePlayer: React.FC<{
  src: string;
  durationSec?: number;
  isOwn: boolean;
  onDownload?: () => void;
  shouldIgnoreTap?: () => boolean;
}> = ({
  src,
  durationSec = 0,
  isOwn,
  onDownload,
  shouldIgnoreTap,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDur, setTotalDur] = useState(durationSec);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (shouldIgnoreTap?.()) return;
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.playbackRate = playbackRate;
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (shouldIgnoreTap?.()) return;
    const el = audioRef.current;
    const dur = el?.duration || totalDur;
    if (!el || !Number.isFinite(dur) || dur <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * dur;
    setCurrentTime(el.currentTime);
    setProgress(ratio * 100);
  };

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (shouldIgnoreTap?.()) return;
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  return (
    <div className="flex items-center gap-3 min-w-[248px] sm:min-w-[300px] py-1">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setTotalDur(d);
        }}
        onTimeUpdate={(e) => {
          const cur = e.currentTarget.currentTime;
          const dur = e.currentTarget.duration || totalDur || 1;
          setCurrentTime(cur);
          setProgress(Math.min(100, (cur / dur) * 100));
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentTime(0);
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause' : 'Play'}
        className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 shadow-sm ${
          isOwn ? 'bg-white/25 hover:bg-white/35 text-white' : 'bg-blue-900 text-white hover:bg-blue-800'
        }`}
      >
        {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Progression du message vocal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          className="h-8 flex items-center gap-[3px] cursor-pointer"
        >
          {WAVE_BARS.map((heightPct, idx) => {
            const barPct = ((idx + 1) / WAVE_BARS.length) * 100;
            const active = barPct <= progress;
            return (
              <span
                key={idx}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  active
                    ? isOwn
                      ? 'bg-white'
                      : 'bg-blue-900 dark:bg-violet-400'
                    : isOwn
                      ? 'bg-white/35'
                      : 'bg-slate-300 dark:bg-slate-600'
                }`}
              />
            );
          })}
        </div>
        <div className={`flex justify-between text-xs font-mono tabular-nums font-medium mt-0.5 ${isOwn ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'}`}>
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(totalDur)}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={cycleSpeed}
        aria-label="Vitesse de lecture"
        className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums shrink-0 min-h-[30px] transition-colors ${
          isOwn
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
        }`}
      >
        {playbackRate}×
      </button>
      {onDownload && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (shouldIgnoreTap?.()) return;
            onDownload();
          }}
          aria-label="Télécharger le message vocal"
          title="Télécharger"
          className={`p-2 rounded-full transition-colors shrink-0 ${
            isOwn ? 'hover:bg-white/20 text-white/90' : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Download className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({
  t,
  lang,
  currentUser,
  conversation,
  conversations,
  usersById,
  blockedUserIds,
  showReadReceipts = true,
  onBack,
  onStartCall,
  onReport,
  onViewProfile,
  onCreateGroupWith,
  onToggleBlock,
  onOpenMetaAiWithPrompt,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [liveOtherUser, setLiveOtherUser] = useState<UserPublic | null>(null);
  const [presenceNowMs, setPresenceNowMs] = useState(() => Date.now());
  const [typingStates, setTypingStates] = useState<TypingState[]>([]);
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fileError, setFileError] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Message delete modal & deleted for me persistence
  const [deleteConfirmMsg, setDeleteConfirmMsg] = useState<ChatMessage | null>(null);
  const [deletedForMeIds, setDeletedForMeIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(`sowchat_del_me_${currentUser.uid}_${conversation.id}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Group share & leave confirmation
  const [confirmLeaveGroup, setConfirmLeaveGroup] = useState(false);
  const [copiedLinkNotice, setCopiedLinkNotice] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recCancelRef = useRef(false);
  const recStartAtRef = useRef<number>(0);

  // Group / Contact Info drawers
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showContactInfo, setShowContactInfo] = useState(false);
  const [confirmCloseGroup, setConfirmCloseGroup] = useState(false);
  const [groupDoc, setGroupDoc] = useState<GroupDoc | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberResults, setMemberResults] = useState<UserPublic[]>([]);

  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const typingTimeoutRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const latestMessagesRef = useRef<ChatMessage[]>([]);
  const [starredIds, setStarredIds] = useState<string[]>(() =>
    loadStarredMessageIds(currentUser.uid, conversation.id)
  );
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [fullReactionPickerMsgId, setFullReactionPickerMsgId] = useState<string | null>(null);
  const [showSheetEmojiPicker, setShowSheetEmojiPicker] = useState(false);
  const [mentionMatch, setMentionMatch] = useState<MentionQueryMatch | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; name: string } | null>(null);
  const [actionMsg, setActionMsg] = useState<ChatMessage | null>(null);
  const [turboSettings, setTurboSettings] = useState(() => loadTurboSettings(currentUser.uid));
  const [networkProfile, setNetworkProfile] = useState(() => detectNetworkProfile());
  const [loadedMediaIds, setLoadedMediaIds] = useState<Record<string, boolean>>({});
  const [swipingMsg, setSwipingMsg] = useState<{ id: string; dx: number } | null>(null);
  const msgLongPressTimerRef = useRef<number | null>(null);
  const msgPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const msgLongPressedRef = useRef(false);
  const msgSwipedRef = useRef(false);
  const swipeDragRef = useRef<{
    msg: ChatMessage;
    startX: number;
    startY: number;
    dx: number;
    mode: 'pending' | 'swipe' | 'scroll';
  } | null>(null);

  const [pendingOfflineCount, setPendingOfflineCount] = useState(
    () => listPendingMessages(currentUser.uid).filter((m) => m.conversationId === conversation.id).length
  );

  const clearMsgLongPress = () => {
    if (msgLongPressTimerRef.current !== null) {
      window.clearTimeout(msgLongPressTimerRef.current);
      msgLongPressTimerRef.current = null;
    }
    msgPressOriginRef.current = null;
  };

  const openMsgActionMenu = (msg: ChatMessage) => {
    if (msg.deleted || msg.type === 'system') return;
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore selection clearing errors
    }
    try {
      navigator.vibrate?.(18);
    } catch {
      // ignore
    }
    setReactionPickerMsgId(null);
    setFullReactionPickerMsgId(null);
    setShowSheetEmojiPicker(false);
    setActionMsg(msg);
  };

  const handleMsgPointerDown = (msg: ChatMessage, e: React.PointerEvent) => {
    if (msg.deleted || msg.type === 'system') return;
    if (e.button === 2) return;
    msgLongPressedRef.current = false;
    msgSwipedRef.current = false;
    clearMsgLongPress();
    msgPressOriginRef.current = { x: e.clientX, y: e.clientY };
    swipeDragRef.current = {
      msg,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      mode: 'pending',
    };
    msgLongPressTimerRef.current = window.setTimeout(() => {
      msgLongPressedRef.current = true;
      swipeDragRef.current = null;
      setSwipingMsg(null);
      openMsgActionMenu(msg);
    }, 430);
  };

  const handleMsgPointerMove = (e: React.PointerEvent) => {
    const origin = msgPressOriginRef.current;
    if (origin) {
      const movedX = Math.abs(e.clientX - origin.x);
      const movedY = Math.abs(e.clientY - origin.y);
      if (movedX > 8 || movedY > 8) {
        clearMsgLongPress();
      }
    }

    const drag = swipeDragRef.current;
    if (!drag || drag.mode === 'scroll') return;

    const rawDx = e.clientX - drag.startX;
    const rawDy = e.clientY - drag.startY;

    if (drag.mode === 'pending') {
      if (Math.abs(rawDy) > 10 && Math.abs(rawDy) >= Math.abs(rawDx)) {
        drag.mode = 'scroll';
        return;
      }
      if (rawDx > 12 && rawDx > Math.abs(rawDy) * 1.25) {
        drag.mode = 'swipe';
      } else {
        return;
      }
    }

    if (drag.mode === 'swipe') {
      const clampedDx = Math.min(72, Math.max(0, rawDx));
      drag.dx = clampedDx;
      setSwipingMsg({ id: drag.msg.id, dx: clampedDx });
    }
  };

  const handleMsgPointerEnd = () => {
    clearMsgLongPress();
    const drag = swipeDragRef.current;
    swipeDragRef.current = null;
    if (drag && drag.mode === 'swipe' && drag.dx >= 46) {
      msgSwipedRef.current = true;
      window.setTimeout(() => {
        msgSwipedRef.current = false;
      }, 220);
      try {
        navigator.vibrate?.(14);
      } catch {
        // ignore
      }
      setReplyTo(drag.msg);
      setEditingMsg(null);
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
    setSwipingMsg(null);
  };

  useEffect(() => {
    setStarredIds(loadStarredMessageIds(currentUser.uid, conversation.id));
    setShowStarredOnly(false);
    setReactionPickerMsgId(null);
    setFullReactionPickerMsgId(null);
    setShowSheetEmojiPicker(false);
    setMentionMatch(null);
    setZoomPhoto(null);
    setActionMsg(null);
    setSwipingMsg(null);
    setTurboSettings(loadTurboSettings(currentUser.uid));
  }, [conversation.id, currentUser.uid]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onTurbo = () => setTurboSettings(loadTurboSettings(currentUser.uid));
    const onNet = () => setNetworkProfile(detectNetworkProfile());
    window.addEventListener('sowchat:turbo-changed', onTurbo);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener?.('change', onNet);
    return () => {
      clearMsgLongPress();
      window.removeEventListener('sowchat:turbo-changed', onTurbo);
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
      conn?.removeEventListener?.('change', onNet);
    };
  }, [currentUser.uid]);

  // Auto-flush SowChat Low Network offline message queue whenever connection returns
  useEffect(() => {
    const flushQueue = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const queued = listPendingMessages(currentUser.uid).filter(
        (m) => m.conversationId === conversation.id
      );
      if (queued.length === 0) {
        setPendingOfflineCount(0);
        return;
      }
      for (const qm of queued) {
        try {
          await sendMessage({
            conversationId: qm.conversationId,
            senderId: qm.senderId,
            senderName: qm.senderName,
            type: 'text',
            text: qm.text,
            replyTo: qm.replyTo,
            recipientIds: qm.recipientIds,
          });
          recordDataUsage('messages', estimateStringBytes(qm.text) + 180);
          removePendingMessage(currentUser.uid, qm.localId);
        } catch {
          break;
        }
      }
      setPendingOfflineCount(
        listPendingMessages(currentUser.uid).filter((m) => m.conversationId === conversation.id).length
      );
    };
    void flushQueue();
    window.addEventListener('online', flushQueue);
    return () => window.removeEventListener('online', flushQueue);
  }, [conversation.id, currentUser.uid]);

  const isGroup = conversation.type === 'group';
  const otherUid = !isGroup ? conversation.participantIds.find((id) => id !== currentUser.uid) || '' : '';
  const otherUser = liveOtherUser || (otherUid ? usersById[otherUid] : undefined);
  const isBlocked = !isGroup && Boolean(otherUid) && blockedUserIds.includes(otherUid);
  const displayName = isGroup ? groupDoc?.name || conversation.title || 'Groupe' : otherUser?.fullName || 'Utilisateur NEXILYA';
  const displayPhoto = isGroup ? groupDoc?.photoUrl || conversation.photoUrl : otherUser?.photoUrl;
  const presence = useMemo(
    () => formatPresenceLabel(otherUser, lang, presenceNowMs),
    [otherUser, lang, presenceNowMs]
  );

  const myMemberRole = groupMembers.find((m) => m.uid === currentUser.uid)?.role;
  const isCurrentGroupAdmin = myMemberRole === 'admin';
  const isGroupClosed = isGroup && (Boolean(groupDoc?.closed) || Boolean(conversation.closed));
  const effectiveAdminOnlySend = isGroup && (groupDoc ? Boolean(groupDoc.adminOnlySend) : Boolean(conversation.adminOnlySend));
  const cannotSendBecauseAdminOnly = isGroup && effectiveAdminOnlySend && !isCurrentGroupAdmin;

  const chatParticipants = useMemo(() => {
    const map = new Map<string, UserPublic>();
    for (const id of conversation.participantIds) {
      if (id === currentUser.uid) continue;
      if (usersById[id]) {
        map.set(id, usersById[id]);
      } else if (!isGroup && liveOtherUser && liveOtherUser.uid === id) {
        map.set(id, liveOtherUser);
      }
    }
    for (const m of groupMembers) {
      if (m.uid === currentUser.uid) continue;
      if (!map.has(m.uid)) {
        map.set(
          m.uid,
          usersById[m.uid] || {
            uid: m.uid,
            fullName: m.fullName || 'Membre',
            username: (m.fullName || 'membre').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
            usernameLower: (m.fullName || 'membre').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
            phoneVisible: false,
            isVerified: false,
            isSuspended: false,
            language: lang,
            theme: 'light',
            createdAt: '',
            updatedAt: '',
          }
        );
      }
    }
    return Array.from(map.values());
  }, [conversation.participantIds, currentUser.uid, usersById, isGroup, liveOtherUser, groupMembers, lang]);

  const mentionSuggestions = useMemo(() => {
    if (!mentionMatch) return [];
    const q = mentionMatch.query;
    return chatParticipants
      .filter((u) => {
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          (u.firstName && u.firstName.toLowerCase().includes(q))
        );
      })
      .slice(0, 6);
  }, [mentionMatch, chatParticipants]);

  // Direct live subscription to contact's presence (En ligne / En ligne à HH:MM)
  useEffect(() => {
    if (isGroup || !otherUid) {
      setLiveOtherUser(null);
      return;
    }
    const unsubUser = subscribeUserPublic(otherUid, (u) => {
      if (u) setLiveOtherUser(u);
    });
    const clockId = window.setInterval(() => setPresenceNowMs(Date.now()), 30_000);
    return () => {
      unsubUser();
      window.clearInterval(clockId);
    };
  }, [isGroup, otherUid]);

  useEffect(() => {
    const markVisibleUnread = (items: ChatMessage[]) => {
      if (document.visibilityState === 'hidden') return;
      void markConversationRead(conversation.id, currentUser.uid);
      if (!showReadReceipts) return;
      items.slice(-25).forEach((m) => {
        if (m.senderId !== currentUser.uid && !m.readBy.includes(currentUser.uid)) {
          void markMessageRead(conversation.id, m.id, currentUser.uid);
        }
      });
    };

    const unsubMsgs = subscribeMessages(conversation.id, (items) => {
      latestMessagesRef.current = items;
      setMessages(items);
      markVisibleUnread(items);
    });
    const unsubTyping = subscribeTyping(conversation.id, setTypingStates);

    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        markVisibleUnread(latestMessagesRef.current);
      }
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);

    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
      unsubMsgs();
      unsubTyping();
      void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, false);
    };
  }, [conversation.id, currentUser.uid, currentUser.fullName, showReadReceipts]);

  useEffect(() => {
    if (isGroup && conversation.groupId) {
      const unsubGroup = subscribeGroupDetails(conversation.groupId, (liveGroup) => {
        if (liveGroup) {
          setGroupDoc(liveGroup);
        }
      });
      void getGroupDetails(conversation.groupId).then(({ group, members }) => {
        setGroupDoc(group);
        setGroupMembers(members);
        if (group) {
          setEditGroupName(group.name);
          setEditGroupDesc(group.description || '');
        }
      });
      return () => unsubGroup();
    } else {
      setGroupDoc(null);
      setGroupMembers([]);
    }
  }, [isGroup, conversation.groupId, showGroupInfo]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const activeTypers = typingStates.filter((s) => s.uid !== currentUser.uid && s.isTyping);

  const visibleMessages = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    let list = messages.filter((m) => !deletedForMeIds.includes(m.id));
    if (showStarredOnly) {
      list = list.filter((m) => !m.deleted && starredIds.includes(m.id));
    }
    if (!needle) return list;
    return list.filter((m) => !m.deleted && m.text.toLowerCase().includes(needle));
  }, [messages, searchQuery, deletedForMeIds, showStarredOnly, starredIds]);

  const jumpToMessage = (msgId: string) => {
    setShowStarredOnly(false);
    setShowSearch(false);
    setSearchQuery('');
    window.setTimeout(() => {
      const target = msgRefs.current[msgId];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedMsgId(msgId);
        window.setTimeout(() => {
          setHighlightedMsgId((prev) => (prev === msgId ? null : prev));
        }, 2000);
      }
    }, 60);
  };

  const handleDownloadMedia = (mediaUrl: string, filename: string) => {
    try {
      const a = document.createElement('a');
      a.href = mediaUrl;
      a.download = filename || 'fichier_sowchat';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      window.open(mediaUrl, '_blank');
    }
  };

  const handleDeleteForMe = (msgId: string) => {
    const updated = [...deletedForMeIds, msgId];
    setDeletedForMeIds(updated);
    try {
      localStorage.setItem(`sowchat_del_me_${currentUser.uid}_${conversation.id}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
    setDeleteConfirmMsg(null);
  };

  const handleDeleteForEveryone = async (msg: ChatMessage) => {
    await deleteMessage(conversation.id, msg.id);
    setDeleteConfirmMsg(null);
  };

  const handleShareGroupLink = async () => {
    if (!groupDoc) return;
    const joinUrl = `${window.location.origin}/?joinGroup=${groupDoc.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Rejoindre ${groupDoc.name} sur NEXILYA`,
          text: `Rejoignez notre groupe "${groupDoc.name}" sur NEXILYA :`,
          url: joinUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedLinkNotice(true);
      window.setTimeout(() => setCopiedLinkNotice(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleInputChange = (val: string, cursorPos?: number) => {
    setText(val);
    const pos = typeof cursorPos === 'number' ? cursorPos : val.length;
    setMentionMatch(extractMentionQuery(val, pos));
    void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, false);
    }, 3000);
  };

  const handleSelectMention = (user: UserPublic) => {
    if (!mentionMatch) return;
    const { nextText, nextCursor } = insertMentionAtCursor(text, mentionMatch, user.fullName);
    setText(nextText);
    setMentionMatch(null);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || isBlocked || cannotSendBecauseAdminOnly || isGroupClosed) return;
    setSending(true);
    try {
      if (editingMsg) {
        await editMessage(conversation.id, editingMsg.id, trimmed);
        setEditingMsg(null);
      } else {
        const threat = scanTextForThreats(trimmed);
        if (threat.riskLevel !== 'safe') {
          void logSecurityAlert({
            actorId: currentUser.uid,
            actorName: currentUser.fullName,
            type: 'suspicious_activity',
            severity: threat.riskLevel === 'danger' ? 'high' : 'medium',
            detail: `${threat.title} dans ${isGroup ? displayName : 'discussion privée'} : "${trimmed.slice(0, 180)}"`,
          });
        }
        const msgReply = replyTo
          ? { id: replyTo.id, text: formatReplyPreview(replyTo), sender: replyTo.senderName }
          : undefined;
        const mentionedUids = findMentionedUsers(trimmed, chatParticipants).map((u) => u.uid);

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          enqueuePendingMessage(currentUser.uid, {
            localId: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            conversationId: conversation.id,
            senderId: currentUser.uid,
            senderName: currentUser.fullName,
            text: trimmed,
            replyTo: msgReply,
            recipientIds: conversation.participantIds,
            createdAtMs: Date.now(),
          });
          setPendingOfflineCount(
            listPendingMessages(currentUser.uid).filter((m) => m.conversationId === conversation.id).length
          );
          setReplyTo(null);
          setText('');
          setMentionMatch(null);
          setShowEmoji(false);
          return;
        }

        try {
          await sendMessage({
            conversationId: conversation.id,
            senderId: currentUser.uid,
            senderName: currentUser.fullName,
            type: 'text',
            text: trimmed,
            replyTo: msgReply,
            recipientIds: conversation.participantIds,
            mentionedUids,
          });
          recordDataUsage('messages', estimateStringBytes(trimmed) + 180);
        } catch {
          // Never lose a message if network drops mid-send
          enqueuePendingMessage(currentUser.uid, {
            localId: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            conversationId: conversation.id,
            senderId: currentUser.uid,
            senderName: currentUser.fullName,
            text: trimmed,
            replyTo: msgReply,
            recipientIds: conversation.participantIds,
            createdAtMs: Date.now(),
          });
          setPendingOfflineCount(
            listPendingMessages(currentUser.uid).filter((m) => m.conversationId === conversation.id).length
          );
        }
        setReplyTo(null);
      }
      setText('');
      setMentionMatch(null);
      setShowEmoji(false);
      void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, false);
    } finally {
      setSending(false);
    }
  };

  const handleSendSticker = async (sticker: SowSticker) => {
    if (sending || isBlocked || cannotSendBecauseAdminOnly || isGroupClosed) return;
    setSending(true);
    setShowEmoji(false);
    const msgReply = replyTo
      ? { id: replyTo.id, text: formatReplyPreview(replyTo), sender: replyTo.senderName }
      : undefined;
    try {
      await sendMessage({
        conversationId: conversation.id,
        senderId: currentUser.uid,
        senderName: currentUser.fullName,
        type: 'sticker',
        text: sticker.label,
        mediaName: sticker.id,
        replyTo: msgReply,
        recipientIds: conversation.participantIds,
      });
      recordDataUsage('messages', 220);
      setReplyTo(null);
    } catch {
      setFileError('Impossible d’envoyer ce sticker.');
    } finally {
      setSending(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError('');
    const check = validateAttachmentFile(file.name, file.size);
    if (!check.ok) {
      if (check.error === 'file_blocked') {
        void logSecurityAlert({
          actorId: currentUser.uid,
          actorName: currentUser.fullName,
          type: 'blocked_file',
          severity: 'high',
          detail: `Tentative d’envoi de fichier potentiellement dangereux bloquée : "${file.name}" (${Math.round(file.size / 1024)} Ko) dans ${isGroup ? displayName : 'une discussion privée'}.`,
        });
      }
      setFileError(
        check.error === 'file_blocked'
          ? 'Ce type de fichier est bloqué pour votre sécurité et signalé à l’administrateur.'
          : 'Fichier trop volumineux (maximum 80 Mo).'
      );
      return;
    }

    setSending(true);
    setUploadPct(0);
    try {
      let mediaUrl = '';
      let sentBytes = file.size;
      if (check.category === 'image') {
        const comp = getImageCompressionForSettings(loadTurboSettings(currentUser.uid));
        mediaUrl = await compressImageToDataUrl(file, comp.maxDimension, comp.quality);
        sentBytes = Math.round(mediaUrl.length * 0.75);
        setUploadPct(100);
      } else {
        mediaUrl = await uploadSowChatMedia({
          file,
          fileName: file.name,
          contentType: file.type,
          folder: 'chat',
          userId: currentUser.uid,
          onProgress: (pct) => setUploadPct(pct),
        });
      }
      const msgReply = replyTo
        ? { id: replyTo.id, text: formatReplyPreview(replyTo), sender: replyTo.senderName }
        : undefined;
      await sendMessage({
        conversationId: conversation.id,
        senderId: currentUser.uid,
        senderName: currentUser.fullName,
        type: check.category === 'image' ? 'image' : check.category === 'video' ? 'video' : 'file',
        text: check.category === 'file' ? file.name : '',
        replyTo: msgReply,
        mediaUrl,
        mediaName: file.name,
        mediaMime: file.type,
        mediaSize: file.size,
        recipientIds: conversation.participantIds,
      });
      setReplyTo(null);
      recordDataUsage(
        check.category === 'image' ? 'images' : check.category === 'video' ? 'videos' : 'documents',
        sentBytes
      );
    } catch {
      setFileError('Impossible d’envoyer ce fichier.');
    } finally {
      setSending(false);
      setUploadPct(null);
    }
  };

  useEffect(() => {
    return () => {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      recCancelRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const startRecording = async () => {
    setFileError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setFileError('Microphone non disponible sur ce navigateur.');
      return;
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
        ? candidates.find((c) => MediaRecorder.isTypeSupported(c))
        : undefined;
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 16000 } : undefined);
      const activeStream = stream;
      chunksRef.current = [];
      recCancelRef.current = false;
      recStartAtRef.current = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        activeStream.getTracks().forEach((tr) => tr.stop());
        if (recTimerRef.current) window.clearInterval(recTimerRef.current);
        const duration = Math.max(1, Math.round((Date.now() - recStartAtRef.current) / 1000));
        setIsRecording(false);
        setRecSec(0);
        if (recCancelRef.current || chunksRef.current.length === 0) return;
        const resolvedMime = mimeType || chunksRef.current[0]?.type || 'audio/webm';
        const ext = resolvedMime.includes('mp4') ? 'mp4' : resolvedMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        setSending(true);
        setUploadPct(blob.size > 300 * 1024 ? 5 : null);
        try {
          const mediaUrl = await uploadSowChatMedia({
            file: blob,
            fileName: `voice_${Date.now()}.${ext}`,
            contentType: resolvedMime,
            folder: 'chat',
            userId: currentUser.uid,
            onProgress: (pct) => {
              if (blob.size > 300 * 1024) setUploadPct(pct);
            },
          });
          const msgReply = replyTo
            ? { id: replyTo.id, text: formatReplyPreview(replyTo), sender: replyTo.senderName }
            : undefined;
          await sendMessage({
            conversationId: conversation.id,
            senderId: currentUser.uid,
            senderName: currentUser.fullName,
            type: 'voice',
            text: '',
            replyTo: msgReply,
            mediaUrl,
            mediaName: `voice.${ext}`,
            mediaMime: resolvedMime,
            mediaSize: blob.size,
            durationSec: duration,
            recipientIds: conversation.participantIds,
          });
          setReplyTo(null);
          recordDataUsage('messages', blob.size);
        } catch {
          setFileError('Impossible d’envoyer ce message vocal. Réessayez.');
        } finally {
          setSending(false);
          setUploadPct(null);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecSec(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSec((prev) => prev + 1);
      }, 1000);
    } catch {
      stream?.getTracks().forEach((tr) => tr.stop());
      setFileError("Autorisation du microphone refusée ou non accordée.");
    }
  };

  const stopRecording = (cancel: boolean) => {
    recCancelRef.current = cancel;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleCopy = (msg: ChatMessage) => {
    void navigator.clipboard.writeText(msg.text || msg.mediaName || '').then(() => {
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    });
  };

  const handleForwardTo = async (targetConv: Conversation) => {
    if (!forwardingMsg) return;
    await sendMessage({
      conversationId: targetConv.id,
      senderId: currentUser.uid,
      senderName: currentUser.fullName,
      type: forwardingMsg.type,
      text: forwardingMsg.text,
      forwardedFrom: forwardingMsg.senderName,
      mediaUrl: forwardingMsg.mediaUrl,
      mediaName: forwardingMsg.mediaName,
      mediaMime: forwardingMsg.mediaMime,
      mediaSize: forwardingMsg.mediaSize,
      durationSec: forwardingMsg.durationSec,
      recipientIds: targetConv.participantIds,
    });
    setForwardingMsg(null);
  };

  const handleSearchMembers = async (q: string) => {
    setMemberSearch(q);
    if (q.trim().length < 2) {
      setMemberResults([]);
      return;
    }
    const found = await searchUsersDirectory(q);
    const existingIds = new Set(groupMembers.map((m) => m.uid));
    setMemberResults(found.filter((u) => !existingIds.has(u.uid)));
  };

  const handleSaveGroupMeta = async () => {
    if (!groupDoc || !editGroupName.trim()) return;
    await updateGroupInfo(groupDoc.id, conversation.id, {
      name: editGroupName.trim(),
      description: editGroupDesc.trim(),
    });
    const refreshed = await getGroupDetails(groupDoc.id);
    setGroupDoc(refreshed.group);
  };

  const handleSetAdminOnlySend = async (nextAdminOnly: boolean) => {
    if (!groupDoc || groupDoc.adminOnlySend === nextAdminOnly) return;
    await setGroupSendPermission(
      groupDoc.id,
      conversation.id,
      nextAdminOnly,
      currentUser.uid,
      currentUser.fullName
    );
    setGroupDoc({ ...groupDoc, adminOnlySend: nextAdminOnly });
  };

  const handleGroupPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !groupDoc) return;
    try {
      const url = await compressImageToDataUrl(file, 320, 0.72);
      await updateGroupInfo(groupDoc.id, conversation.id, { photoUrl: url });
      setGroupDoc({ ...groupDoc, photoUrl: url });
    } catch {
      setFileError('Impossible de mettre à jour la photo du groupe.');
    }
  };

  return (
    <div className="flex h-full sow-chat-canvas relative">
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Conversation header */}
        <header className="h-16 px-2.5 sm:px-4 sow-panel border-b border-indigo-200/70 dark:border-indigo-900/60 flex items-center justify-between gap-1.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label={t.back}
              className="lg:hidden p-1.5 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-slate-800 min-h-[38px] min-w-[34px] flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isGroup) setShowGroupInfo(true);
                else if (otherUser) setShowContactInfo(true);
                else if (otherUser) onViewProfile(otherUser);
              }}
              className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 text-start"
            >
              <Avatar name={displayName} src={displayPhoto} size="sm" online={!isGroup && presence.online} />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0">
                  <span className="truncate">{displayName}</span>
                  {isGroupClosed ? (
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  ) : effectiveAdminOnlySend ? (
                    <Shield className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                  ) : null}
                </h2>
                <p
                  className={`text-xs truncate flex items-center gap-1.5 ${
                    activeTypers.length > 0
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : !isGroup && presence.online
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {activeTypers.length > 0 ? (
                    `${activeTypers[0].name} ${t.typing}`
                  ) : isGroup ? (
                    isGroupClosed ? (
                      'Groupe fermé'
                    ) : effectiveAdminOnlySend ? (
                      `Admins uniquement · ${groupMembers.length || conversation.participantIds.length} ${t.members.toLowerCase()}`
                    ) : (
                      `${groupMembers.length || conversation.participantIds.length} ${t.members.toLowerCase()}`
                    )
                  ) : (
                    <>
                      {presence.online && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />}
                      <span className="truncate">{presence.text}</span>
                    </>
                  )}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {(starredIds.length > 0 || showStarredOnly) && (
              <button
                type="button"
                onClick={() => setShowStarredOnly((v) => !v)}
                aria-label="Messages importants"
                title="Messages importants"
                className={`p-1.5 sm:p-2 rounded-xl min-h-[38px] min-w-[34px] sm:min-w-[40px] flex items-center justify-center transition-colors ${
                  showStarredOnly
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Star className={`w-4 h-4 ${showStarredOnly ? 'fill-amber-500 text-amber-500' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSearch((v) => !v)}
              aria-label={t.search}
              className="p-1.5 sm:p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] min-w-[34px] sm:min-w-[40px] flex items-center justify-center"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={t.audioCall}
              onClick={() =>
                onStartCall(
                  'audio',
                  conversation.participantIds.filter((id) => id !== currentUser.uid),
                  isGroup,
                  conversation.id
                )
              }
              className="p-1.5 sm:p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] min-w-[34px] sm:min-w-[40px] flex items-center justify-center"
            >
              <Phone className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={t.videoCall}
              onClick={() =>
                onStartCall(
                  'video',
                  conversation.participantIds.filter((id) => id !== currentUser.uid),
                  isGroup,
                  conversation.id
                )
              }
              className="p-1.5 sm:p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] min-w-[34px] sm:min-w-[40px] flex items-center justify-center"
            >
              <Video className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={isGroup ? t.groupInfo : t.contactInfo}
              onClick={() => {
                if (isGroup) setShowGroupInfo((v) => !v);
                else setShowContactInfo((v) => !v);
              }}
              className="p-1.5 sm:p-2 rounded-xl text-indigo-700 dark:text-violet-300 hover:bg-indigo-100/70 dark:hover:bg-slate-800 min-h-[38px] min-w-[34px] sm:min-w-[40px] flex items-center justify-center"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* In-chat search bar */}
        {showSearch && (
          <div className="px-4 py-2 bg-white dark:bg-[#0D1320] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchInChatPlaceholder}
              className="flex-1 bg-transparent text-sm focus:outline-none"
            />
            <button type="button" onClick={() => { setShowSearch(false); setSearchQuery(''); }} aria-label={t.close}>
              <X className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        )}

        {/* Sticky pinned message banner */}
        {conversation.pinnedMessageId && (
          <div className="px-3 sm:px-4 py-2 bg-indigo-50/90 dark:bg-indigo-950/60 border-b border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => jumpToMessage(conversation.pinnedMessageId!)}
              className="flex items-center gap-2 min-w-0 flex-1 text-start"
            >
              <Pin className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-blue-900 dark:text-violet-300 truncate">
                  Message épinglé · {conversation.pinnedMessageSender || 'NEXILYA'}
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
                  {conversation.pinnedMessageText}
                </p>
              </div>
            </button>
            <button
              type="button"
              aria-label="Désépingler le message"
              onClick={() => void unpinConversationMessage(conversation.id)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Starred messages filter bar */}
        {showStarredOnly && (
          <div className="px-4 py-1.5 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              Messages importants ({visibleMessages.length})
            </span>
            <button
              type="button"
              onClick={() => setShowStarredOnly(false)}
              className="text-[11px] font-semibold underline"
            >
              Tout afficher
            </button>
          </div>
        )}

        {/* Messages stream */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-3">
          {visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {showStarredOnly ? 'Aucun message important pour le moment.' : t.noMessages}
              </p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const isOwn = msg.senderId === currentUser.uid;
              const safeMedia = getSafeMediaUrl(msg.mediaUrl);
              const isStarred = starredIds.includes(msg.id);
              const isPinned = conversation.pinnedMessageId === msg.id;
              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, uids]) => Array.isArray(uids) && uids.length > 0
              );

              const isSwipingThis = swipingMsg?.id === msg.id;
              const swipeDx = isSwipingThis ? swipingMsg.dx : 0;
              const isStickerMsg = msg.type === 'sticker' && !msg.deleted;
              const resolvedSticker = isStickerMsg ? resolveStickerFromMessage(msg) || ALL_STICKERS[0] : null;
              const isJumboEmoji = !msg.deleted && msg.type === 'text' && !safeMedia && isEmojiOnlyText(msg.text);

              return (
                <div
                  key={msg.id}
                  ref={(el) => {
                    msgRefs.current[msg.id] = el;
                  }}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} group rounded-2xl transition-colors relative ${
                    highlightedMsgId === msg.id ? 'bg-violet-500/15 ring-2 ring-violet-400/60 p-1 -m-1' : ''
                  }`}
                >
                  {msg.type === 'system' ? (
                    <div className="self-center my-1.5 px-3.5 py-1.5 rounded-full bg-indigo-100/85 dark:bg-indigo-950/75 border border-indigo-200/70 dark:border-indigo-800/60 text-[11px] text-indigo-900 dark:text-indigo-200 font-medium inline-flex items-center gap-1.5 shadow-sm">
                      {msg.text.startsWith('Appel vidéo') && <Video className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300 shrink-0" />}
                      {msg.text.startsWith('Appel audio') && <Phone className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300 shrink-0" />}
                      <span>{msg.text}</span>
                      <span className="font-mono text-[10px] opacity-70 tabular-nums">
                        {formatMessageTime(msg.createdAt, lang)}
                      </span>
                    </div>
                  ) : (
                    <>
                  {isGroup && !isOwn && (
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 px-1">
                      {msg.senderName}
                    </span>
                  )}
                  <div className={`relative flex items-center w-full ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    {/* Swipe-right reply indicator */}
                    {isSwipingThis && swipeDx > 6 && (
                      <div
                        aria-hidden="true"
                        style={{
                          opacity: Math.min(1, swipeDx / 42),
                          transform: `scale(${Math.min(1.08, 0.72 + (swipeDx / 46) * 0.32)})`,
                        }}
                        className={`absolute left-1 z-10 w-8 h-8 rounded-full flex items-center justify-center shadow-md pointer-events-none ${
                          swipeDx >= 46
                            ? 'bg-blue-800 text-white'
                            : 'bg-white/95 dark:bg-slate-800 text-blue-700 dark:text-violet-300 border border-indigo-200 dark:border-slate-700'
                        }`}
                      >
                        <Reply className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      onPointerDown={(e) => handleMsgPointerDown(msg, e)}
                      onPointerMove={handleMsgPointerMove}
                      onPointerUp={handleMsgPointerEnd}
                      onPointerCancel={handleMsgPointerEnd}
                      onContextMenu={(e) => {
                        if (msg.deleted) return;
                        e.preventDefault();
                        clearMsgLongPress();
                        openMsgActionMenu(msg);
                      }}
                      style={{
                        transform: isSwipingThis ? `translateX(${swipeDx}px)` : 'translateX(0px)',
                        transition: isSwipingThis ? 'none' : 'transform 180ms ease-out',
                      }}
                      className={`max-w-[88%] sm:max-w-[74%] relative sow-no-callout touch-pan-y ${
                        msg.deleted
                          ? 'rounded-3xl px-4.5 py-3 text-[15px] leading-relaxed shadow-sm bg-slate-200/70 dark:bg-slate-800/60 text-slate-500 italic'
                          : isStickerMsg
                            ? 'rounded-3xl p-2 bg-transparent'
                            : isOwn
                              ? 'rounded-3xl px-4.5 py-3 text-[15.5px] sm:text-base leading-relaxed shadow-sm bg-gradient-to-br from-blue-800 to-violet-700 text-white rounded-br-md'
                              : 'rounded-3xl px-4.5 py-3 text-[15.5px] sm:text-base leading-relaxed shadow-sm bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-indigo-200/60 dark:border-slate-700/70 rounded-bl-md'
                      }`}
                    >
                    {msg.forwardedFrom && !msg.deleted && (
                      <p className={`text-[11px] mb-1 italic ${isOwn && !isStickerMsg ? 'text-blue-200' : 'text-slate-400'}`}>
                        {t.forward} · {msg.forwardedFrom}
                      </p>
                    )}

                    {msg.replyToText && !msg.deleted && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (msgLongPressedRef.current || msgSwipedRef.current) return;
                          if (msg.replyToId) jumpToMessage(msg.replyToId);
                        }}
                        className={`mb-2 w-full text-start pl-2.5 pr-3 py-1.5 rounded-xl border-l-4 text-xs transition-opacity hover:opacity-95 ${
                          isOwn && !isStickerMsg
                            ? 'bg-white/15 border-cyan-300 text-blue-50'
                            : 'bg-indigo-50/90 dark:bg-slate-700/70 border-violet-500 text-slate-700 dark:text-slate-200 shadow-xs'
                        }`}
                      >
                        <p className={`font-bold text-[11px] truncate ${isOwn && !isStickerMsg ? 'text-cyan-200' : 'text-blue-900 dark:text-violet-300'}`}>
                          {msg.replyToSender}
                        </p>
                        <p className="truncate opacity-90">{msg.replyToText}</p>
                      </button>
                    )}

                    {msg.deleted ? (
                      <span>{t.deletedMessage}</span>
                    ) : isStickerMsg && resolvedSticker ? (
                      <div className="flex flex-col items-center">
                        <StickerGraphic sticker={resolvedSticker} size="lg" />
                      </div>
                    ) : (
                      <>
                        {msg.type === 'image' && safeMedia && (() => {
                          const needsFetch = !safeMedia.startsWith('data:');
                          const canShowImage =
                            !needsFetch ||
                            Boolean(loadedMediaIds[msg.id]) ||
                            shouldAutoLoadMedia(turboSettings, networkProfile, 'image');
                          if (!canShowImage) {
                            return (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                  setLoadedMediaIds((prev) => ({ ...prev, [msg.id]: true }));
                                  if (msg.mediaSize) recordDataUsage('images', msg.mediaSize);
                                }}
                                className={`mb-1.5 w-full min-w-[200px] p-3 rounded-xl flex items-center gap-3 text-left transition-colors ${
                                  isOwn
                                    ? 'bg-white/15 hover:bg-white/25 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                <Download className="w-5 h-5 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold truncate">Charger la photo</p>
                                  <p className="text-[11px] opacity-75 font-mono tabular-nums">
                                    {msg.mediaSize ? formatDataBytes(msg.mediaSize) : 'Mode économie'}
                                  </p>
                                </div>
                              </button>
                            );
                          }
                          return (
                            <div className="mb-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (msgLongPressedRef.current) return;
                                  setZoomPhoto({ url: safeMedia, name: msg.mediaName || 'photo-sowchat.jpg' });
                                }}
                                className="block rounded-xl overflow-hidden focus:outline-none"
                                aria-label="Agrandir la photo"
                              >
                                <img
                                  src={safeMedia}
                                  alt={msg.mediaName || 'Photo'}
                                  referrerPolicy="no-referrer"
                                  draggable={false}
                                  className="rounded-xl max-h-72 object-cover cursor-zoom-in"
                                />
                              </button>
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                  if (msg.mediaSize) recordDataUsage('images', msg.mediaSize);
                                  handleDownloadMedia(safeMedia, msg.mediaName || 'photo-sowchat.jpg');
                                }}
                                className={`inline-flex items-center gap-1.5 text-xs mt-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                                  isOwn
                                    ? 'bg-white/15 hover:bg-white/25 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-blue-900 dark:text-violet-300'
                                }`}
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>{t.download}</span>
                              </button>
                            </div>
                          );
                        })()}
                        {msg.type === 'video' && safeMedia && (() => {
                          const needsFetch = !safeMedia.startsWith('data:');
                          const canShowVideo =
                            !needsFetch ||
                            Boolean(loadedMediaIds[msg.id]) ||
                            shouldAutoLoadMedia(turboSettings, networkProfile, 'video');
                          if (!canShowVideo) {
                            return (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                  setLoadedMediaIds((prev) => ({ ...prev, [msg.id]: true }));
                                  if (msg.mediaSize) recordDataUsage('videos', msg.mediaSize);
                                }}
                                className={`mb-1.5 w-full min-w-[215px] p-3 rounded-xl flex items-center gap-3 text-left transition-colors ${
                                  isOwn
                                    ? 'bg-white/15 hover:bg-white/25 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${isOwn ? 'bg-white/20' : 'bg-blue-900 text-white'}`}>
                                  <Play className="w-4 h-4 ml-0.5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold truncate">Charger la vidéo</p>
                                  <p className="text-[11px] opacity-75 font-mono tabular-nums">
                                    {msg.mediaSize ? formatDataBytes(msg.mediaSize) : networkProfile.label}
                                  </p>
                                </div>
                              </button>
                            );
                          }
                          return (
                            <div className="mb-1.5">
                              <video src={safeMedia} controls preload="metadata" className="rounded-xl max-h-64 w-full" />
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                  if (msg.mediaSize) recordDataUsage('videos', msg.mediaSize);
                                  handleDownloadMedia(safeMedia, msg.mediaName || 'video-sowchat.mp4');
                                }}
                                className={`inline-flex items-center gap-1.5 text-xs mt-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                                  isOwn
                                    ? 'bg-white/15 hover:bg-white/25 text-white'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-blue-900 dark:text-violet-300'
                                }`}
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>{t.download} vidéo</span>
                              </button>
                            </div>
                          );
                        })()}
                        {msg.type === 'voice' && safeMedia && (
                          <VoiceBubblePlayer
                            src={safeMedia}
                            durationSec={msg.durationSec}
                            isOwn={isOwn}
                            shouldIgnoreTap={() => msgLongPressedRef.current || msgSwipedRef.current}
                            onDownload={() => handleDownloadMedia(safeMedia, msg.mediaName || 'vocal-sowchat.webm')}
                          />
                        )}
                        {msg.type === 'file' && (
                          <div className={`flex items-center gap-3 p-2.5 rounded-xl mb-1 ${isOwn ? 'bg-white/10' : 'bg-slate-100 dark:bg-slate-700/60'}`}>
                            <FileText className="w-5 h-5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">{msg.mediaName || 'Document'}</p>
                              <p className="text-[11px] opacity-75 font-mono tabular-nums">
                                {(msg.mediaSize || 0) >= 1024 * 1024
                                  ? `${((msg.mediaSize || 0) / (1024 * 1024)).toFixed(1)} Mo`
                                  : `${Math.max(1, Math.round((msg.mediaSize || 0) / 1024))} Ko`}
                              </p>
                            </div>
                            {safeMedia && (
                              <button
                                type="button"
                                onClick={() => handleDownloadMedia(safeMedia, msg.mediaName || 'document')}
                                aria-label={t.download}
                                title={t.download}
                                className="p-1.5 rounded-lg hover:bg-black/10 inline-flex items-center gap-1 text-xs"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                        {msg.text && (
                          <p
                            className={`whitespace-pre-wrap break-words ${
                              isJumboEmoji ? 'text-4xl sm:text-5xl leading-tight py-1 select-none' : ''
                            }`}
                          >
                            {splitTextByMentions(msg.text, [...chatParticipants, currentUser]).map((seg, i) =>
                              seg.isMention ? (
                                <span
                                  key={`${msg.id}-m-${i}`}
                                  className={`font-semibold underline decoration-dotted underline-offset-2 ${
                                    isOwn ? 'text-cyan-200' : 'text-violet-700 dark:text-violet-300'
                                  }`}
                                >
                                  {seg.text}
                                </span>
                              ) : (
                                <React.Fragment key={`${msg.id}-t-${i}`}>{seg.text}</React.Fragment>
                              )
                            )}
                          </p>
                        )}
                        {msg.text && (() => {
                          const textThreat = scanTextForThreats(msg.text);
                          if (textThreat.riskLevel === 'safe') return null;
                          return (
                            <div
                              className={`mt-2 p-2 rounded-xl border text-[11px] space-y-1.5 ${
                                isOwn
                                  ? 'bg-rose-950/60 border-rose-300/40 text-rose-100'
                                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100'
                              }`}
                            >
                              <p className="font-bold flex items-center gap-1">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                <span>{textThreat.title}</span>
                              </p>
                              <p className="opacity-90">{textThreat.reasons[0]}</p>
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {onOpenMetaAiWithPrompt && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenMetaAiWithPrompt(
                                        buildThreatAnalysisPrompt(msg.text, textThreat, msg.senderName)
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold"
                                  >
                                    Solutions Meta AI
                                  </button>
                                )}
                                {!isOwn && (
                                  <button
                                    type="button"
                                    onClick={() => onReport('message', msg.id, msg.senderName)}
                                    className="px-2 py-1 rounded-lg bg-white/90 text-rose-800 font-semibold"
                                  >
                                    Signaler
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </>
                    )}

                    <div
                      className={`flex items-center justify-end gap-1.5 mt-1.5 text-[11px] font-mono tabular-nums ${
                        isStickerMsg
                          ? 'px-2 py-0.5 rounded-full bg-white/85 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 shadow-xs'
                          : isOwn
                            ? 'text-blue-200'
                            : 'text-slate-400'
                      }`}
                    >
                      {isPinned && <Pin className="w-2.5 h-2.5 text-violet-300" aria-label="Épinglé" />}
                      {isStarred && <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" aria-label="Important" />}
                      {msg.edited && !msg.deleted && <span>{t.edited}</span>}
                      <span>{formatMessageTime(msg.createdAt, lang)}</span>
                      {(() => {
                        const readStatus = getMessageReadStatus(msg, currentUser.uid, lang);
                        if (!readStatus.applicable) return null;
                        return readStatus.isRead ? (
                          <span className={`inline-flex items-center gap-0.5 font-sans font-semibold ${isStickerMsg ? 'text-blue-700 dark:text-cyan-300' : 'text-cyan-300'}`}>
                            <CheckCheck className="w-3.5 h-3.5" aria-label={readStatus.label} />
                            <span>{readStatus.label}</span>
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-0.5 font-sans ${isStickerMsg ? 'text-slate-500 dark:text-slate-400' : 'text-blue-200/85'}`}>
                            <Check className="w-3.5 h-3.5" aria-label={readStatus.label} />
                            <span>{readStatus.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  </div>

                  {/* Emoji reaction counts */}
                  {!msg.deleted && reactionEntries.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-1 px-1">
                      {reactionEntries.map(([emoji, uids]) => {
                        const reacted = uids.includes(currentUser.uid);
                        return (
                          <button
                            key={`${msg.id}-r-${emoji}`}
                            type="button"
                            onClick={() =>
                              void toggleMessageReaction(
                                conversation.id,
                                msg.id,
                                emoji,
                                currentUser.uid,
                                msg.reactions
                              )
                            }
                            className={`px-2 py-0.5 rounded-full text-sm inline-flex items-center gap-1 border transition-colors ${
                              reacted
                                ? 'bg-indigo-100 dark:bg-violet-900/60 border-violet-400 text-blue-900 dark:text-violet-200 font-semibold'
                                : 'bg-white/90 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="text-[11px] font-mono tabular-nums">{uids.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick emoji reaction picker + expand "+" for any emoji */}
                  {!msg.deleted && reactionPickerMsgId === msg.id && (
                    <div className="mt-1.5 flex flex-col gap-1.5 z-20 max-w-xs w-full">
                      <div className="px-2 py-1 rounded-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 shadow-lg inline-flex items-center gap-1 w-fit animate-sow-in">
                        {REACTION_EMOJIS.map((emoji) => (
                          <button
                            key={`${msg.id}-pick-${emoji}`}
                            type="button"
                            onClick={() => {
                              setReactionPickerMsgId(null);
                              setFullReactionPickerMsgId(null);
                              recordRecentEmoji(currentUser.uid, emoji);
                              void toggleMessageReaction(
                                conversation.id,
                                msg.id,
                                emoji,
                                currentUser.uid,
                                msg.reactions
                              );
                            }}
                            className="w-8 h-8 rounded-full hover:bg-indigo-50 dark:hover:bg-slate-700 text-lg flex items-center justify-center transition-transform hover:scale-110"
                          >
                            {emoji}
                          </button>
                        ))}
                        <button
                          type="button"
                          aria-label="Choisir un autre emoji"
                          onClick={() =>
                            setFullReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          className="w-8 h-8 rounded-full bg-indigo-50 dark:bg-slate-700 text-blue-800 dark:text-violet-300 flex items-center justify-center hover:bg-indigo-100"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      {fullReactionPickerMsgId === msg.id && (
                        <EmojiStickerPicker
                          uid={currentUser.uid}
                          mode="reaction"
                          onSelectEmoji={(emoji) => {
                            recordRecentEmoji(currentUser.uid, emoji);
                            setReactionPickerMsgId(null);
                            setFullReactionPickerMsgId(null);
                            void toggleMessageReaction(
                              conversation.id,
                              msg.id,
                              emoji,
                              currentUser.uid,
                              msg.reactions
                            );
                          }}
                          onClose={() => {
                            setFullReactionPickerMsgId(null);
                            setReactionPickerMsgId(null);
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* Action bar on hover / mobile touch */}
                  {!msg.deleted && (
                    <div className="flex items-center gap-0.5 mt-1 opacity-80 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity px-1 sow-no-callout">
                      <button
                        type="button"
                        aria-label="Réagir"
                        onClick={() =>
                          setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                        }
                        className="p-1 rounded-md text-slate-400 hover:text-violet-600 dark:hover:text-violet-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      >
                        <SmilePlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t.reply}
                        onClick={() => setReplyTo(msg)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      >
                        <Reply className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t.forward}
                        onClick={() => setForwardingMsg(msg)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      >
                        <Forward className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={isStarred ? 'Retirer des importants' : 'Marquer important'}
                        onClick={() =>
                          setStarredIds(toggleStarredMessageId(currentUser.uid, conversation.id, msg.id))
                        }
                        className={`p-1 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800 ${
                          isStarred ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-amber-500' : ''}`} />
                      </button>
                      <button
                        type="button"
                        aria-label={isPinned ? 'Désépingler' : 'Épingler'}
                        onClick={() => {
                          if (isPinned) void unpinConversationMessage(conversation.id);
                          else void pinConversationMessage(conversation.id, msg, currentUser.uid);
                        }}
                        className={`p-1 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800 ${
                          isPinned ? 'text-violet-600 dark:text-violet-300' : 'text-slate-400 hover:text-violet-600'
                        }`}
                      >
                        {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        aria-label={t.copy}
                        onClick={() => handleCopy(msg)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      >
                        {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-blue-700" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      {isOwn && msg.type === 'text' && (
                        <button
                          type="button"
                          aria-label={t.edit}
                          onClick={() => {
                            setEditingMsg(msg);
                            setText(msg.text);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={t.delete}
                        onClick={() => setDeleteConfirmMsg(msg)}
                        className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      {!isOwn && (
                        <button
                          type="button"
                          aria-label={t.report}
                          onClick={() => onReport('message', msg.id, msg.senderName)}
                          className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  </>
                  )}
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="sow-panel border-t border-indigo-200/70 dark:border-indigo-900/60 px-3 sm:px-4 py-3 shrink-0 pb-safe">
          {uploadPct !== null && (
            <div className="mb-2 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/60">
              <div className="flex items-center justify-between text-[11px] font-medium text-blue-900 dark:text-violet-200 mb-1">
                <span>Envoi du média en cours…</span>
                <span className="font-mono tabular-nums">{uploadPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-indigo-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-700 to-violet-600 transition-all duration-150"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            </div>
          )}
          {fileError && (
            <p className="text-xs text-red-700 dark:text-red-400 mb-2 flex items-center justify-between">
              <span>{fileError}</span>
              <button type="button" onClick={() => setFileError('')} aria-label={t.close}>
                <X className="w-3.5 h-3.5" />
              </button>
            </p>
          )}
          {(replyTo || editingMsg) && (
            <div className="mb-2 px-3 py-2 rounded-xl bg-indigo-50/90 dark:bg-slate-800 border-l-4 border-violet-600 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-blue-900 dark:text-violet-300">
                  {editingMsg ? t.edit : `En réponse à ${replyTo?.senderName}`}
                </p>
                <p className="text-slate-600 dark:text-slate-300 truncate">
                  {editingMsg ? editingMsg.text : replyTo ? formatReplyPreview(replyTo) : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.cancel}
                onClick={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                  if (editingMsg) setText('');
                }}
                className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          )}

          {showEmoji && (
            <EmojiStickerPicker
              uid={currentUser.uid}
              mode="composer"
              onSelectEmoji={(emoji) => {
                recordRecentEmoji(currentUser.uid, emoji);
                handleInputChange(text + emoji);
              }}
              onSelectSticker={(stk) => void handleSendSticker(stk)}
              onClose={() => setShowEmoji(false)}
            />
          )}

          {isGroup && effectiveAdminOnlySend && isCurrentGroupAdmin && !isGroupClosed && (
            <div className="mb-2 px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800/70 flex items-center justify-between gap-2 text-[11px] text-violet-900 dark:text-violet-200">
              <span className="inline-flex items-center gap-1.5 truncate font-medium">
                <Shield className="w-3.5 h-3.5 shrink-0 text-violet-600 dark:text-violet-300" />
                <span>Envoi réservé aux admins uniquement</span>
              </span>
              <button
                type="button"
                onClick={() => void handleSetAdminOnlySend(false)}
                className="font-bold underline shrink-0 hover:opacity-80"
              >
                Autoriser tous
              </button>
            </div>
          )}

          {isGroupClosed ? (
            <div className="py-2 px-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-xs text-center text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{t.groupClosedBanner}</span>
            </div>
          ) : cannotSendBecauseAdminOnly ? (
            <div className="py-2.5 px-3 rounded-xl bg-violet-50/90 dark:bg-violet-950/40 border border-violet-200/80 dark:border-violet-800/60 text-xs text-center text-violet-950 dark:text-violet-200 flex items-center justify-center gap-2 font-medium">
              <Shield className="w-4 h-4 shrink-0 text-violet-600 dark:text-violet-300" />
              <span>{t.adminOnlyBanner}</span>
            </div>
          ) : isBlocked ? (
            <p className="text-xs text-center text-slate-500 dark:text-slate-400 py-2">
              Utilisateur bloqué — débloquez ce contact dans les paramètres pour écrire.
            </p>
          ) : isRecording ? (
            <div className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
              <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300 font-mono tabular-nums">
                <Mic className="w-4 h-4" />
                <span>{t.recording} · {formatDuration(recSec)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" /> {t.send}
                </button>
              </div>
            </div>
          ) : (
            <>
            {pendingOfflineCount > 0 && (
              <div className="mb-2 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-[11px] font-medium text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>
                  {pendingOfflineCount} message{pendingOfflineCount > 1 ? 's' : ''} en attente (envoi auto dès le retour de la connexion)
                </span>
              </div>
            )}
            {mentionMatch && mentionSuggestions.length > 0 && (
              <div className="mb-2 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-slate-700 shadow-lg overflow-hidden">
                {mentionSuggestions.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => handleSelectMention(u)}
                    className="w-full px-3 py-2 flex items-center gap-2.5 text-start hover:bg-indigo-50 dark:hover:bg-slate-700/70 transition-colors"
                  >
                    <Avatar name={u.fullName} src={u.photoUrl} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{u.fullName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">@{u.username}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                onChange={handleFilePick}
                className="sr-only"
              />
              <button
                type="button"
                aria-label="Émojis et stickers"
                title="Émojis et stickers"
                onClick={() => setShowEmoji((v) => !v)}
                className={`p-2.5 rounded-xl min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors ${
                  showEmoji
                    ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Smile className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label={t.attachFile}
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px] min-w-[42px] flex items-center justify-center"
              >
                <Paperclip className="w-5 h-5" />
              </button>
              <textarea
                ref={inputRef as unknown as React.RefObject<HTMLTextAreaElement>}
                rows={1}
                value={text}
                onChange={(e) => {
                  const target = e.currentTarget;
                  target.style.height = 'auto';
                  target.style.height = `${Math.min(120, Math.max(38, target.scrollHeight))}px`;
                  handleInputChange(target.value, target.selectionStart ?? undefined);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={t.typeMessage}
                aria-label={t.typeMessage}
                className="flex-1 min-w-0 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900/25 dark:focus:ring-violet-500/35 resize-none overflow-y-auto leading-relaxed max-h-32"
              />
              {text.trim().length > 0 ? (
                <button
                  type="submit"
                  disabled={sending}
                  aria-label={t.send}
                  className="p-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white min-h-[42px] min-w-[42px] flex items-center justify-center transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={t.voiceMessage}
                  onClick={() => void startRecording()}
                  className="p-2.5 rounded-xl bg-violet-700 hover:bg-violet-600 text-white min-h-[42px] min-w-[42px] flex items-center justify-center transition-colors"
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
            </form>
            </>
          )}
        </div>
      </div>

      {/* Direct Contact Info drawer (Create group with friend!) */}
      {!isGroup && showContactInfo && otherUser && (
        <aside className="w-full sm:w-80 sow-panel border-l border-indigo-200/70 dark:border-indigo-900/60 h-full overflow-y-auto p-5 absolute inset-0 sm:static z-20">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
              {t.contactInfo}
            </h3>
            <button type="button" onClick={() => setShowContactInfo(false)} aria-label={t.close}>
              <X className="w-4 h-4 text-slate-500" />
            </button>
          </div>
          <div className="flex flex-col items-center text-center mb-6">
            <Avatar name={otherUser.fullName} src={otherUser.photoUrl} size="xl" online={presence.online} className="mb-3" />
            <h4 className="font-bold text-lg text-slate-900 dark:text-white">{otherUser.fullName}</h4>
            <p className={`text-xs font-medium mt-0.5 ${presence.online ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
              {presence.text}
            </p>
            {otherUser.country && (
              <p className="text-xs text-violet-700 dark:text-violet-300 mt-0.5">
                {otherUser.country}
              </p>
            )}
            {otherUser.phoneVisible && otherUser.publicPhone && (
              <p className="text-xs font-mono text-slate-500 mt-1">{otherUser.publicPhone}</p>
            )}
            {otherUser.bio && (
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
                {otherUser.bio}
              </p>
            )}
          </div>

          <div className="space-y-2.5 pt-4 border-t border-indigo-200/70 dark:border-indigo-900/60">
            <button
              type="button"
              onClick={() => {
                setShowContactInfo(false);
                onCreateGroupWith(otherUser);
              }}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-blue-800 to-violet-700 hover:from-blue-700 hover:to-violet-600 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm"
            >
              <Users className="w-4 h-4" />
              {t.createGroupWith} {otherUser.fullName}
            </button>
            <button
              type="button"
              onClick={() => onToggleBlock(otherUser.uid)}
              className="w-full py-2.5 px-3 rounded-xl border border-indigo-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2"
            >
              <Ban className="w-4 h-4" />
              {isBlocked ? t.unblock : t.block}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowContactInfo(false);
                onReport('user', otherUser.uid, otherUser.fullName);
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Flag className="w-4 h-4" />
              {t.report}
            </button>
          </div>
        </aside>
      )}

      {/* Group info drawer */}
      {isGroup && showGroupInfo && groupDoc && (
        <aside className="w-full sm:w-80 sow-panel border-l border-indigo-200/70 dark:border-indigo-900/60 h-full overflow-y-auto p-5 absolute inset-0 sm:static z-20">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
              {t.groupInfo}
            </h3>
            <button type="button" onClick={() => setShowGroupInfo(false)} aria-label={t.close}>
              <X className="w-4 h-4 text-slate-500" />
            </button>
          </div>

          <div className="flex flex-col items-center text-center mb-5">
            <div className="relative mb-3">
              <Avatar name={groupDoc.name} src={groupDoc.photoUrl} size="xl" />
              {isCurrentGroupAdmin && !isGroupClosed && (
                <label
                  aria-label="Changer la photo du groupe"
                  className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-blue-800 text-white flex items-center justify-center cursor-pointer shadow-md"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <input type="file" accept="image/*" onChange={handleGroupPhotoUpload} className="sr-only" />
                </label>
              )}
            </div>
            {isCurrentGroupAdmin && !isGroupClosed ? (
              <div className="w-full space-y-2">
                <input
                  type="text"
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white/90 dark:bg-slate-800 border border-indigo-200/70 dark:border-slate-700 text-sm text-center font-semibold"
                />
                <textarea
                  rows={2}
                  value={editGroupDesc}
                  onChange={(e) => setEditGroupDesc(e.target.value)}
                  placeholder={t.groupDesc}
                  className="w-full px-3 py-2 rounded-lg bg-white/90 dark:bg-slate-800 border border-indigo-200/70 dark:border-slate-700 text-xs resize-none"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveGroupMeta()}
                  className="w-full py-2 rounded-lg bg-gradient-to-r from-blue-800 to-violet-700 text-white text-xs font-semibold"
                >
                  {t.save}
                </button>
              </div>
            ) : (
              <>
                <h4 className="font-bold text-base text-slate-900 dark:text-white">{groupDoc.name}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{groupDoc.description}</p>
                {isGroupClosed && (
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mt-2 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Groupe fermé
                  </p>
                )}
              </>
            )}
          </div>

          {isCurrentGroupAdmin && !isGroupClosed && (
            <div className="py-3 border-y border-indigo-200/70 dark:border-slate-800 mb-4 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  <span>Paramètres d’envoi du groupe</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Choisissez qui peut envoyer des messages, vocaux et stickers.
                </p>
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => void handleSetAdminOnlySend(false)}
                  className={`w-full p-2.5 rounded-xl border text-start transition-colors flex items-start gap-2.5 ${
                    !groupDoc.adminOnlySend
                      ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-700/60 dark:border-blue-500/60'
                      : 'bg-white/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      !groupDoc.adminOnlySend ? 'border-blue-700 dark:border-blue-400' : 'border-slate-400'
                    }`}
                  >
                    {!groupDoc.adminOnlySend && <span className="w-2 h-2 rounded-full bg-blue-700 dark:bg-blue-400" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Tout le monde (groupe ouvert)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tous les membres peuvent écrire et réagir.
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSetAdminOnlySend(true)}
                  className={`w-full p-2.5 rounded-xl border text-start transition-colors flex items-start gap-2.5 ${
                    groupDoc.adminOnlySend
                      ? 'bg-violet-50/90 dark:bg-violet-950/50 border-violet-600/70 dark:border-violet-500/70'
                      : 'bg-white/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      groupDoc.adminOnlySend ? 'border-violet-700 dark:border-violet-400' : 'border-slate-400'
                    }`}
                  >
                    {groupDoc.adminOnlySend && <span className="w-2 h-2 rounded-full bg-violet-700 dark:bg-violet-400" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Administrateurs uniquement
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ferme l’envoi aux membres ; seuls les admins écrivent.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className="mb-4">
            <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              {t.members} ({groupMembers.length})
            </h5>
            <ul className="space-y-2">
              {groupMembers.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={m.fullName || m.uid} size="xs" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">
                        {m.fullName || m.uid}
                      </p>
                      <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                        {m.role === 'admin' ? 'Administrateur' : 'Membre'}
                      </p>
                    </div>
                  </div>
                  {isCurrentGroupAdmin && m.uid !== currentUser.uid && !isGroupClosed && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={m.role === 'admin' ? t.demoteAdmin : t.promoteAdmin}
                        title={m.role === 'admin' ? t.demoteAdmin : t.promoteAdmin}
                        onClick={async () => {
                          const nextRole = m.role === 'admin' ? 'member' : 'admin';
                          await setGroupMemberRole(groupDoc.id, m.uid, nextRole);
                          const r = await getGroupDetails(groupDoc.id);
                          setGroupMembers(r.members);
                        }}
                        className="p-1.5 rounded-lg text-blue-800 dark:text-violet-300 hover:bg-indigo-100/70 dark:hover:bg-slate-800"
                      >
                        {m.role === 'admin' ? <ShieldOff className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        aria-label={t.removeMember}
                        onClick={async () => {
                          await removeOrLeaveGroupMember(groupDoc.id, conversation.id, m.uid);
                          const r = await getGroupDetails(groupDoc.id);
                          setGroupMembers(r.members);
                        }}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {isCurrentGroupAdmin && !isGroupClosed && (
            <div className="mb-5 pt-3 border-t border-indigo-200/70 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.addMember}</p>
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => void handleSearchMembers(e.target.value)}
                placeholder={t.searchUsersPlaceholder}
                className="w-full px-3 py-2 rounded-lg bg-white/90 dark:bg-slate-800 border border-indigo-200/70 dark:border-slate-700 text-xs mb-2"
              />
              {memberResults.map((u) => (
                <div key={u.uid} className="flex items-center justify-between py-1.5 text-xs">
                  <span className="truncate">{u.fullName}{u.country ? ` · ${u.country}` : ''}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await addGroupMember(groupDoc.id, conversation.id, u);
                      const r = await getGroupDetails(groupDoc.id);
                      setGroupMembers(r.members);
                      setMemberResults((prev) => prev.filter((x) => x.uid !== u.uid));
                    }}
                    className="p-1.5 rounded-lg text-blue-800 dark:text-violet-300 hover:bg-indigo-100/70 dark:hover:bg-slate-800"
                    aria-label={t.addMember}
                  >
                    <UserPlus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 pt-3 border-t border-indigo-200/70 dark:border-slate-800">
            {/* Share group invite link */}
            <button
              type="button"
              onClick={() => void handleShareGroupLink()}
              className="w-full py-2.5 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>{copiedLinkNotice ? 'Lien d’invitation copié !' : 'Partager le lien du groupe'}</span>
            </button>

            {isCurrentGroupAdmin && !isGroupClosed && (
              confirmCloseGroup ? (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
                  <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                    {t.closeGroupConfirm}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCloseGroup(false)}
                      className="flex-1 py-1.5 rounded-lg border border-amber-300 text-[11px] font-medium"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await closeGroup(groupDoc.id, conversation.id, currentUser.fullName, currentUser.uid);
                        setGroupDoc({ ...groupDoc, closed: true });
                        setConfirmCloseGroup(false);
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold"
                    >
                      {t.confirm}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCloseGroup(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2"
                >
                  <Lock className="w-4 h-4" /> {t.closeGroup}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onReport('group', groupDoc.id, groupDoc.name)}
              className="w-full py-2.5 px-3 rounded-xl border border-indigo-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2"
            >
              <Flag className="w-4 h-4" /> {t.report}
            </button>
            {confirmLeaveGroup ? (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-2">
                <p className="text-[11px] text-red-900 dark:text-red-200 leading-relaxed font-medium">
                  Voulez-vous vraiment quitter ce groupe ? Vous ne recevrez plus ses messages.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveGroup(false)}
                    className="flex-1 py-1.5 rounded-lg border border-red-300 dark:border-red-700 text-[11px] font-medium"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeOrLeaveGroupMember(groupDoc.id, conversation.id, currentUser.uid);
                      setShowGroupInfo(false);
                      onBack();
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                  >
                    Quitter
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmLeaveGroup(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" /> {t.leaveGroup}
              </button>
            )}
          </div>
        </aside>
      )}

      {/* Long-Press Message Action Sheet (prevents Android Google Search popup) */}
      {actionMsg && (() => {
        const isOwnAction = actionMsg.senderId === currentUser.uid;
        const isActionStarred = starredIds.includes(actionMsg.id);
        const isActionPinned = conversation.pinnedMessageId === actionMsg.id;
        return (
          <div
            className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 sow-no-callout"
            onClick={() => setActionMsg(null)}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-800 rounded-3xl p-4 shadow-2xl space-y-1.5 sow-no-callout animate-sow-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-indigo-100 dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {actionMsg.senderName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {formatReplyPreview(actionMsg)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActionMsg(null);
                    setShowSheetEmojiPicker(false);
                  }}
                  aria-label={t.close}
                  className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-1 py-1.5 px-1">
                {REACTION_EMOJIS.map((emoji) => {
                  const active = (actionMsg.reactions?.[emoji] || []).includes(currentUser.uid);
                  return (
                    <button
                      key={`sheet-react-${emoji}`}
                      type="button"
                      onClick={() => {
                        recordRecentEmoji(currentUser.uid, emoji);
                        setActionMsg(null);
                        setShowSheetEmojiPicker(false);
                        void toggleMessageReaction(
                          conversation.id,
                          actionMsg.id,
                          emoji,
                          currentUser.uid,
                          actionMsg.reactions
                        );
                      }}
                      className={`w-10 h-10 rounded-full text-xl flex items-center justify-center transition-transform hover:scale-110 ${
                        active ? 'bg-indigo-100 dark:bg-violet-900/60 ring-1 ring-violet-400' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {emoji}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="Plus d'émojis"
                  title="Plus d'émojis"
                  onClick={() => setShowSheetEmojiPicker((v) => !v)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                    showSheetEmojiPicker
                      ? 'bg-violet-700 text-white'
                      : 'bg-indigo-50 dark:bg-slate-800 text-blue-800 dark:text-violet-300 hover:bg-indigo-100'
                  }`}
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {showSheetEmojiPicker && (
                <EmojiStickerPicker
                  uid={currentUser.uid}
                  mode="reaction"
                  onSelectEmoji={(emoji) => {
                    recordRecentEmoji(currentUser.uid, emoji);
                    const target = actionMsg;
                    setActionMsg(null);
                    setShowSheetEmojiPicker(false);
                    void toggleMessageReaction(
                      conversation.id,
                      target.id,
                      emoji,
                      currentUser.uid,
                      target.reactions
                    );
                  }}
                  onClose={() => setShowSheetEmojiPicker(false)}
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setReplyTo(actionMsg);
                  setActionMsg(null);
                  window.requestAnimationFrame(() => inputRef.current?.focus());
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                <Reply className="w-4 h-4 text-blue-700 dark:text-violet-400" />
                <span>{t.reply}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setForwardingMsg(actionMsg);
                  setActionMsg(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                <Forward className="w-4 h-4 text-blue-700 dark:text-violet-400" />
                <span>{t.forward}</span>
              </button>

              {actionMsg.type === 'sticker' && (
                <button
                  type="button"
                  onClick={() => {
                    const stk = resolveStickerFromMessage(actionMsg);
                    if (stk) {
                      saveCustomSticker(currentUser.uid, stk);
                      setFileError('Sticker ajouté à vos stickers !');
                      window.setTimeout(() => setFileError(''), 3000);
                    }
                    setActionMsg(null);
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-300" />
                  <span>Ajouter à mes stickers</span>
                </button>
              )}


              <button
                type="button"
                onClick={() => {
                  setStarredIds(toggleStarredMessageId(currentUser.uid, conversation.id, actionMsg.id));
                  setActionMsg(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                <Star className={`w-4 h-4 text-amber-500 ${isActionStarred ? 'fill-amber-500' : ''}`} />
                <span>{isActionStarred ? 'Retirer des importants' : 'Marquer important'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isActionPinned) void unpinConversationMessage(conversation.id);
                  else void pinConversationMessage(conversation.id, actionMsg, currentUser.uid);
                  setActionMsg(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                {isActionPinned ? (
                  <PinOff className="w-4 h-4 text-violet-600 dark:text-violet-300" />
                ) : (
                  <Pin className="w-4 h-4 text-violet-600 dark:text-violet-300" />
                )}
                <span>{isActionPinned ? 'Désépingler' : 'Épingler dans la discussion'}</span>
              </button>

              {(actionMsg.text || actionMsg.mediaName) && (
                <button
                  type="button"
                  onClick={() => {
                    handleCopy(actionMsg);
                    setActionMsg(null);
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  <Copy className="w-4 h-4 text-slate-500" />
                  <span>{t.copy}</span>
                </button>
              )}

              {isOwnAction && actionMsg.type === 'text' && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMsg(actionMsg);
                    setText(actionMsg.text);
                    setActionMsg(null);
                    window.requestAnimationFrame(() => inputRef.current?.focus());
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  <Pencil className="w-4 h-4 text-slate-500" />
                  <span>{t.edit}</span>
                </button>
              )}

              {!isOwnAction && (
                <button
                  type="button"
                  onClick={() => {
                    onReport('message', actionMsg.id, actionMsg.senderName);
                    setActionMsg(null);
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-3 text-sm font-medium text-amber-700 dark:text-amber-300"
                >
                  <Flag className="w-4 h-4" />
                  <span>{t.report}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmMsg(actionMsg);
                  setActionMsg(null);
                }}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-3 text-sm font-semibold text-red-600 dark:text-red-400"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.delete}</span>
              </button>

              <button
                type="button"
                onClick={() => setActionMsg(null)}
                className="w-full mt-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Forward modal */}
      {forwardingMsg && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-base">{t.forward}</h3>
              <button type="button" onClick={() => setForwardingMsg(null)} aria-label={t.close}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-1 max-h-64 overflow-y-auto">
              {conversations
                .filter((c) => c.id !== conversation.id)
                .map((c) => {
                  const otherId = c.participantIds.find((id) => id !== currentUser.uid) || '';
                  const label = c.type === 'group' ? c.title || 'Groupe' : usersById[otherId]?.fullName || 'Contact';
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => void handleForwardTo(c)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-start"
                      >
                        <Avatar name={label} src={c.type === 'group' ? c.photoUrl : usersById[otherId]?.photoUrl} size="sm" />
                        <span className="text-sm font-medium truncate">{label}</span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmMsg && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                Supprimer le message
              </h3>
              <button
                type="button"
                onClick={() => setDeleteConfirmMsg(null)}
                aria-label={t.close}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {deleteConfirmMsg.senderId === currentUser.uid
                ? 'Choisissez comment vous souhaitez supprimer ce message :'
                : 'Ce message sera masqué uniquement pour vous sur cet appareil.'}
            </p>
            <div className="space-y-2 pt-1">
              {deleteConfirmMsg.senderId === currentUser.uid && (
                <button
                  type="button"
                  onClick={() => void handleDeleteForEveryone(deleteConfirmMsg)}
                  className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Supprimer pour tout le monde</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDeleteForMe(deleteConfirmMsg.id)}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Supprimer pour moi</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmMsg(null)}
                className="w-full py-2 px-4 rounded-xl text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 text-xs font-medium"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Fullscreen Photo Lightbox */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="w-full max-w-2xl flex items-center justify-between mb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => handleDownloadMedia(zoomPhoto.url, zoomPhoto.name)}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>{t.download}</span>
            </button>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              aria-label={t.close}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={zoomPhoto.url}
            alt={zoomPhoto.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
