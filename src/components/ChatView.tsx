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
  Play,
  Reply,
  Search,
  Send,
  Share2,
  Shield,
  ShieldAlert,
  ShieldOff,
  Smile,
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
  markMessageRead,
  removeOrLeaveGroupMember,
  searchUsersDirectory,
  sendMessage,
  setGroupMemberRole,
  setTypingState,
  subscribeMessages,
  subscribeTyping,
  subscribeUserPublic,
  updateGroupInfo,
} from '../services/firestoreService';
import { blobToDataUrl, compressImageToDataUrl, readFileAsDataUrl } from '../utils/media';
import { formatPresenceLabel, getMessageReadStatus } from '../utils/presence';
import { buildThreatAnalysisPrompt, scanTextForThreats } from '../utils/securityScanner';
import { formatDuration, formatMessageTime, getSafeMediaUrl, validateAttachmentFile } from '../utils/validation';
import { Avatar } from './Avatar';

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

const QUICK_EMOJIS = ['😊', '😂', '❤️', '🙏', '👍', '🔥', '🎉', '👏', '🤝', '🌍', '✨', '💯', '😮', '😢', '🙌', '📞'];

const VoiceBubblePlayer: React.FC<{
  src: string;
  durationSec?: number;
  isOwn: boolean;
  onDownload?: () => void;
}> = ({
  src,
  durationSec = 0,
  isOwn,
  onDownload,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDur, setTotalDur] = useState(durationSec);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  return (
    <div className="flex items-center gap-3 min-w-[200px]">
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
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
          isOwn ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-blue-900 text-white hover:bg-blue-800'
        }`}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className={`h-1.5 rounded-full overflow-hidden ${isOwn ? 'bg-white/25' : 'bg-slate-200 dark:bg-slate-700'}`}>
          <div
            className={`h-full rounded-full transition-all ${isOwn ? 'bg-white' : 'bg-blue-900 dark:bg-violet-400'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className={`flex justify-between text-[11px] font-mono tabular-nums mt-1 ${isOwn ? 'text-blue-100' : 'text-slate-500'}`}>
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(totalDur)}</span>
        </div>
      </div>
      {onDownload && (
        <button
          type="button"
          onClick={onDownload}
          aria-label="Télécharger le message vocal"
          title="Télécharger"
          className={`p-1.5 rounded-full transition-colors shrink-0 ${
            isOwn ? 'hover:bg-white/20 text-white/80' : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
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
  const typingTimeoutRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const latestMessagesRef = useRef<ChatMessage[]>([]);

  const isGroup = conversation.type === 'group';
  const otherUid = !isGroup ? conversation.participantIds.find((id) => id !== currentUser.uid) || '' : '';
  const otherUser = liveOtherUser || (otherUid ? usersById[otherUid] : undefined);
  const isBlocked = !isGroup && Boolean(otherUid) && blockedUserIds.includes(otherUid);
  const displayName = isGroup ? groupDoc?.name || conversation.title || 'Groupe' : otherUser?.fullName || 'Utilisateur SowChat';
  const displayPhoto = isGroup ? groupDoc?.photoUrl || conversation.photoUrl : otherUser?.photoUrl;
  const presence = useMemo(
    () => formatPresenceLabel(otherUser, lang, presenceNowMs),
    [otherUser, lang, presenceNowMs]
  );

  const myMemberRole = groupMembers.find((m) => m.uid === currentUser.uid)?.role;
  const isCurrentGroupAdmin = myMemberRole === 'admin';
  const isGroupClosed = isGroup && (Boolean(groupDoc?.closed) || Boolean(conversation.closed));
  const cannotSendBecauseAdminOnly = isGroup && Boolean(groupDoc?.adminOnlySend) && !isCurrentGroupAdmin;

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
      if (!showReadReceipts || document.visibilityState === 'hidden') return;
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
      void getGroupDetails(conversation.groupId).then(({ group, members }) => {
        setGroupDoc(group);
        setGroupMembers(members);
        if (group) {
          setEditGroupName(group.name);
          setEditGroupDesc(group.description || '');
        }
      });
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
    const notDeletedForMe = messages.filter((m) => !deletedForMeIds.includes(m.id));
    if (!needle) return notDeletedForMe;
    return notDeletedForMe.filter((m) => !m.deleted && m.text.toLowerCase().includes(needle));
  }, [messages, searchQuery, deletedForMeIds]);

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
          title: `Rejoindre ${groupDoc.name} sur SowChat`,
          text: `Rejoignez notre groupe "${groupDoc.name}" sur SowChat :`,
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

  const handleInputChange = (val: string) => {
    setText(val);
    void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, false);
    }, 3000);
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
        await sendMessage({
          conversationId: conversation.id,
          senderId: currentUser.uid,
          senderName: currentUser.fullName,
          type: 'text',
          text: trimmed,
          replyTo: replyTo
            ? { id: replyTo.id, text: replyTo.text || replyTo.type, sender: replyTo.senderName }
            : undefined,
          recipientIds: conversation.participantIds,
        });
        setReplyTo(null);
      }
      setText('');
      setShowEmoji(false);
      void setTypingState(conversation.id, currentUser.uid, currentUser.fullName, false);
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
          : 'Fichier trop volumineux (limite : 350 Ko pour PDF/Word/Excel/vidéo, 10 Mo avant compression photo).'
      );
      return;
    }

    setSending(true);
    try {
      let dataUrl = '';
      if (check.category === 'image') {
        dataUrl = await compressImageToDataUrl(file, 640, 0.72);
      } else {
        dataUrl = await readFileAsDataUrl(file);
      }
      await sendMessage({
        conversationId: conversation.id,
        senderId: currentUser.uid,
        senderName: currentUser.fullName,
        type: check.category === 'image' ? 'image' : check.category === 'video' ? 'video' : 'file',
        text: check.category === 'file' ? file.name : '',
        mediaUrl: dataUrl,
        mediaName: file.name,
        mediaMime: file.type,
        mediaSize: file.size,
        recipientIds: conversation.participantIds,
      });
    } catch {
      setFileError('Impossible d’envoyer ce fichier.');
    } finally {
      setSending(false);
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
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 24000 } : undefined);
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
        if (blob.size > 400_000) {
          setFileError('Message vocal trop long (limite ~45 secondes).');
          return;
        }
        const dataUrl = await blobToDataUrl(blob);
        await sendMessage({
          conversationId: conversation.id,
          senderId: currentUser.uid,
          senderName: currentUser.fullName,
          type: 'voice',
          text: '',
          mediaUrl: dataUrl,
          mediaName: `voice.${ext}`,
          mediaMime: resolvedMime,
          mediaSize: blob.size,
          durationSec: duration,
          recipientIds: conversation.participantIds,
        });
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecSec(0);
      recTimerRef.current = window.setInterval(() => {
        setRecSec((prev) => {
          if (prev >= 44) {
            recorder.stop();
            return 45;
          }
          return prev + 1;
        });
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

  const handleToggleAdminOnly = async () => {
    if (!groupDoc) return;
    await updateGroupInfo(groupDoc.id, conversation.id, {
      adminOnlySend: !groupDoc.adminOnlySend,
    });
    setGroupDoc({ ...groupDoc, adminOnlySend: !groupDoc.adminOnlySend });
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
                  {isGroupClosed && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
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

        {/* Messages stream */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-3">
          {visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.noMessages}</p>
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const isOwn = msg.senderId === currentUser.uid;
              const safeMedia = getSafeMediaUrl(msg.mediaUrl);
              const othersRead = msg.readBy.some((id) => id !== currentUser.uid);

              return (
                <div key={msg.id} className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} group`}>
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
                  <div
                    className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed relative shadow-sm ${
                      msg.deleted
                        ? 'bg-slate-200/70 dark:bg-slate-800/60 text-slate-500 italic'
                        : isOwn
                          ? 'bg-gradient-to-br from-blue-800 to-violet-700 text-white rounded-br-md'
                          : 'bg-white/95 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 border border-indigo-200/60 dark:border-slate-700/70 rounded-bl-md'
                    }`}
                  >
                    {msg.forwardedFrom && !msg.deleted && (
                      <p className={`text-[11px] mb-1 italic ${isOwn ? 'text-blue-200' : 'text-slate-400'}`}>
                        {t.forward} · {msg.forwardedFrom}
                      </p>
                    )}

                    {msg.replyToText && !msg.deleted && (
                      <div className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs ${isOwn ? 'bg-white/15 text-blue-50' : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300'}`}>
                        <p className="font-semibold text-[11px]">{msg.replyToSender}</p>
                        <p className="truncate">{msg.replyToText}</p>
                      </div>
                    )}

                    {msg.deleted ? (
                      <span>{t.deletedMessage}</span>
                    ) : (
                      <>
                        {msg.type === 'image' && safeMedia && (
                          <div className="mb-1.5">
                            <img
                              src={safeMedia}
                              alt={msg.mediaName || 'Photo'}
                              referrerPolicy="no-referrer"
                              className="rounded-xl max-h-72 object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => handleDownloadMedia(safeMedia, msg.mediaName || 'photo-sowchat.jpg')}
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
                        )}
                        {msg.type === 'video' && safeMedia && (
                          <div className="mb-1.5">
                            <video src={safeMedia} controls className="rounded-xl max-h-64 w-full" />
                            <button
                              type="button"
                              onClick={() => handleDownloadMedia(safeMedia, msg.mediaName || 'video-sowchat.mp4')}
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
                        )}
                        {msg.type === 'voice' && safeMedia && (
                          <VoiceBubblePlayer
                            src={safeMedia}
                            durationSec={msg.durationSec}
                            isOwn={isOwn}
                            onDownload={() => handleDownloadMedia(safeMedia, msg.mediaName || 'vocal-sowchat.webm')}
                          />
                        )}
                        {msg.type === 'file' && (
                          <div className={`flex items-center gap-3 p-2.5 rounded-xl mb-1 ${isOwn ? 'bg-white/10' : 'bg-slate-100 dark:bg-slate-700/60'}`}>
                            <FileText className="w-5 h-5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">{msg.mediaName || 'Document'}</p>
                              <p className="text-[11px] opacity-75 font-mono tabular-nums">
                                {Math.max(1, Math.round((msg.mediaSize || 0) / 1024))} Ko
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
                        {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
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

                    <div className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] font-mono tabular-nums ${isOwn ? 'text-blue-200' : 'text-slate-400'}`}>
                      {msg.edited && !msg.deleted && <span>{t.edited}</span>}
                      <span>{formatMessageTime(msg.createdAt, lang)}</span>
                      {(() => {
                        const readStatus = getMessageReadStatus(msg, currentUser.uid, lang);
                        if (!readStatus.applicable) return null;
                        return readStatus.isRead ? (
                          <span className="inline-flex items-center gap-0.5 text-cyan-300 font-sans font-semibold">
                            <CheckCheck className="w-3.5 h-3.5" aria-label={readStatus.label} />
                            <span>{readStatus.label}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-blue-200/85 font-sans">
                            <Check className="w-3.5 h-3.5" aria-label={readStatus.label} />
                            <span>{readStatus.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Action bar on hover / mobile touch */}
                  {!msg.deleted && (
                    <div className="flex items-center gap-1 mt-1 opacity-80 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity px-1">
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
          {fileError && (
            <p className="text-xs text-red-700 dark:text-red-400 mb-2 flex items-center justify-between">
              <span>{fileError}</span>
              <button type="button" onClick={() => setFileError('')} aria-label={t.close}>
                <X className="w-3.5 h-3.5" />
              </button>
            </p>
          )}
          {(replyTo || editingMsg) && (
            <div className="mb-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-blue-900 dark:text-violet-400">
                  {editingMsg ? t.edit : `${t.reply} · ${replyTo?.senderName}`}
                </p>
                <p className="text-slate-600 dark:text-slate-300 truncate">
                  {editingMsg ? editingMsg.text : replyTo?.text || replyTo?.type}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.cancel}
                onClick={() => {
                  setReplyTo(null);
                  setEditingMsg(null);
                  setText('');
                }}
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          )}

          {showEmoji && (
            <div className="mb-2 p-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex flex-wrap gap-1.5">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleInputChange(text + emoji)}
                  className="text-lg w-9 h-9 rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {isGroupClosed ? (
            <div className="py-2 px-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-xs text-center text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{t.groupClosedBanner}</span>
            </div>
          ) : cannotSendBecauseAdminOnly ? (
            <p className="text-xs text-center text-slate-500 dark:text-slate-400 py-2">
              {t.adminOnlyBanner}
            </p>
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
                aria-label="Emoji"
                onClick={() => setShowEmoji((v) => !v)}
                className="p-2.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px] min-w-[42px] flex items-center justify-center"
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
              <input
                type="text"
                value={text}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={t.typeMessage}
                aria-label={t.typeMessage}
                className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900/25 dark:focus:ring-violet-500/35"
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
            <label className="flex items-center justify-between gap-3 py-3 border-y border-indigo-200/70 dark:border-slate-800 text-xs cursor-pointer mb-4">
              <span className="font-medium text-slate-700 dark:text-slate-300">{t.adminOnlySend}</span>
              <input
                type="checkbox"
                checked={groupDoc.adminOnlySend}
                onChange={() => void handleToggleAdminOnly()}
                className="w-4 h-4 accent-blue-800"
              />
            </label>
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
                        await closeGroup(groupDoc.id, conversation.id, currentUser.fullName);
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
    </div>
  );
};
