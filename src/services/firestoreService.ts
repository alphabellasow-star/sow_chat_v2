import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AiHistoryMessage,
  AnnouncementDoc,
  CallRecord,
  CallStatus,
  CallType,
  ChatMessage,
  Conversation,
  GroupDoc,
  GroupMember,
  MessageType,
  NotificationDoc,
  NotificationType,
  PlatformSettings,
  ReportDoc,
  ReportStatus,
  ReportTargetType,
  SecurityAlertDoc,
  SecurityAlertSeverity,
  SecurityAlertStatus,
  SecurityAlertType,
  StatusPost,
  StatusView,
  StatusVisibility,
  SupportedLang,
  SupportTicketDoc,
  SupportTicketStatus,
  ThemeMode,
  TypingState,
  UserPrivate,
  UserPublic,
} from '../types/sowchat';
import { buildInternalHandle, generateDocId, makeDirectConversationId, sanitizeId } from '../utils/validation';
import { toggleReactionMap, type ReactionsMap } from '../utils/chatFeatures';

// ─── USERS & PROFILES ───────────────────────────────────────────────────────

function isOfflineOrTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  const code = (err as { code?: string })?.code?.toLowerCase() || '';
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('network')
  );
}

export async function getUserPublic(uid: string): Promise<UserPublic | null> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as UserPublic) : null;
  } catch (err) {
    if (isOfflineOrTransientError(err)) {
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) return cached.data() as UserPublic;
      } catch {
        // Cache miss; fall through to structured handler
      }
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function getUserPrivate(uid: string): Promise<UserPrivate | null> {
  const path = `users/${uid}/private/info`;
  const ref = doc(db, 'users', uid, 'private', 'info');
  try {
    const snap = await getDoc(ref);
    return snap.exists() ? (snap.data() as UserPrivate) : null;
  } catch (err) {
    if (isOfflineOrTransientError(err)) {
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) return cached.data() as UserPrivate;
      } catch {
        // Cache miss
      }
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(usernameLower: string): Promise<boolean> {
  const path = `usernames/${usernameLower}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', usernameLower));
    return !snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createOrEnsureUserProfile(params: {
  uid: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  country?: string;
  countryCode?: string;
  photoUrl?: string;
  phoneVisible?: boolean;
  language?: SupportedLang;
  theme?: ThemeMode;
  emailVerified?: boolean;
  phoneVerified?: boolean;
}): Promise<UserPublic> {
  const existing = await getUserPublic(params.uid);
  if (existing) return existing;

  const cleanFull = params.fullName.trim().slice(0, 80) || 'Utilisateur NEXILYA';
  const parts = cleanFull.split(/\s+/);
  const firstName = (params.firstName || parts[0] || '').trim().slice(0, 50);
  const lastName = (params.lastName || parts.slice(1).join(' ') || '').trim().slice(0, 50);

  const generated = params.username
    ? params.username.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 24)
    : buildInternalHandle(firstName, lastName, params.uid);
  let finalHandle = generated.length >= 3 ? generated : buildInternalHandle('sow', 'user', params.uid);
  let handleLower = finalHandle.toLowerCase();

  try {
    const avail = await isUsernameAvailable(handleLower);
    if (!avail) {
      finalHandle = buildInternalHandle(firstName || 'sow', `${lastName}_${Date.now().toString(36).slice(-3)}`, params.uid);
      handleLower = finalHandle.toLowerCase();
    }
  } catch {
    finalHandle = buildInternalHandle(firstName || 'sow', `${Date.now().toString(36).slice(-3)}`, params.uid);
    handleLower = finalHandle.toLowerCase();
  }

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', params.uid);
  const privRef = doc(db, 'users', params.uid, 'private', 'info');
  const claimRef = doc(db, 'usernames', handleLower);

  const phoneVisible = Boolean(params.phoneVisible);
  const pubPayload: Record<string, unknown> = {
    uid: params.uid,
    fullName: cleanFull,
    firstName,
    lastName,
    username: finalHandle,
    usernameLower: handleLower,
    bio: '',
    country: (params.country || '').slice(0, 64),
    countryCode: (params.countryCode || '').slice(0, 8),
    photoUrl: (params.photoUrl || '').slice(0, 160000),
    phoneVisible,
    publicPhone: phoneVisible ? (params.phone || '').slice(0, 24) : '',
    isVerified: false,
    isSuspended: false,
    deletionRequested: false,
    language: params.language || 'fr',
    theme: params.theme || 'light',
    isOnline: true,
    presenceHidden: false,
    lastSeenAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const privPayload: Record<string, unknown> = {
    uid: params.uid,
    email: (params.email || '').slice(0, 160),
    phone: (params.phone || '').slice(0, 24),
    birthDate: (params.birthDate || '').slice(0, 20),
    emailVerified: Boolean(params.emailVerified),
    phoneVerified: Boolean(params.phoneVerified),
    notificationsMessages: true,
    notificationsGroups: true,
    notificationsCalls: true,
    notificationsAnnouncements: true,
    statusVisibility: 'everyone',
    showReadReceipts: true,
    showOnlineStatus: true,
    blockedUserIds: [],
    updatedAt: serverTimestamp(),
  };

  batch.set(userRef, pubPayload);
  batch.set(privRef, privPayload);
  batch.set(claimRef, { uid: params.uid, createdAt: serverTimestamp() });

  try {
    await batch.commit();
    return (await getUserPublic(params.uid)) as UserPublic;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function updateUserPublicProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserPublic,
      | 'fullName'
      | 'firstName'
      | 'lastName'
      | 'username'
      | 'usernameLower'
      | 'bio'
      | 'country'
      | 'countryCode'
      | 'photoUrl'
      | 'phoneVisible'
      | 'publicPhone'
      | 'deletionRequested'
      | 'language'
      | 'theme'
      | 'isOnline'
      | 'presenceHidden'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPresence(
  uid: string,
  isOnline: boolean,
  presenceHidden = false
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline: presenceHidden ? false : isOnline,
      presenceHidden,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background presence heartbeat
  }
}

export function subscribeUserPublic(
  uid: string,
  onData: (user: UserPublic | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserPublic) : null);
    },
    () => onData(null)
  );
}

export async function updateUserPrivateSettings(
  uid: string,
  updates: Partial<Omit<UserPrivate, 'uid' | 'updatedAt'>>
): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function searchUsersDirectory(searchText: string, includeSuspended = false): Promise<UserPublic[]> {
  const path = 'users';
  try {
    const q = includeSuspended
      ? query(collection(db, 'users'), limit(50))
      : query(collection(db, 'users'), where('isSuspended', '==', false), limit(50));
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => d.data() as UserPublic);
    const needle = searchText.trim().toLowerCase().replace(/^@/, '');
    if (!needle) return all;
    return all.filter((u) => {
      const phoneMatch = u.phoneVisible && (u.publicPhone || '').toLowerCase().includes(needle);
      return (
        u.fullName.toLowerCase().includes(needle) ||
        (u.firstName || '').toLowerCase().includes(needle) ||
        (u.lastName || '').toLowerCase().includes(needle) ||
        (u.country || '').toLowerCase().includes(needle) ||
        phoneMatch
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeDirectoryUsers(
  onData: (users: UserPublic[]) => void,
  includeSuspended = false
): Unsubscribe {
  const q = includeSuspended
    ? query(collection(db, 'users'), limit(100))
    : query(collection(db, 'users'), where('isSuspended', '==', false), limit(60));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as UserPublic)),
    () => onData([])
  );
}

// ─── CONVERSATIONS & MESSAGES ───────────────────────────────────────────────

export function subscribeConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onErr?: (err: Error) => void
): Unsubscribe {
  const path = 'conversations';
  const q = query(
    collection(db, 'conversations'),
    where('participantIds', 'array-contains', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as Conversation));
    },
    (error) => {
      if (onErr) onErr(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function getOrCreateDirectConversation(currentUid: string, targetUser: UserPublic): Promise<Conversation> {
  const convId = makeDirectConversationId(currentUid, targetUser.uid);
  const convRef = doc(db, 'conversations', convId);
  try {
    const existing = await getDocFromServer(convRef);
    if (existing.exists()) {
      return existing.data() as Conversation;
    }
  } catch (err) {
    // Fallback to cache read if momentarily offline before attempting create
    try {
      const cached = await getDoc(convRef);
      if (cached.exists()) return cached.data() as Conversation;
    } catch {
      handleFirestoreError(err, OperationType.GET, `conversations/${convId}`);
    }
  }
  const participants = [currentUid, targetUser.uid].sort();
  const payload = {
    id: convId,
    type: 'direct' as const,
    participantIds: participants,
    title: '',
    photoUrl: '',
    lastMessageText: '',
    lastMessageType: 'text' as const,
    lastSenderId: '',
    createdBy: currentUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(convRef, payload);
    const nowIso = new Date().toISOString();
    return {
      id: convId,
      type: 'direct',
      participantIds: participants,
      title: '',
      photoUrl: '',
      lastMessageText: '',
      lastMessageType: 'text',
      lastSenderId: '',
      createdBy: currentUid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    // Handle concurrent creation race where the peer created the doc milliseconds earlier
    try {
      const retrySnap = await getDocFromServer(convRef);
      if (retrySnap.exists()) {
        return retrySnap.data() as Conversation;
      }
    } catch {
      // fall through to original error
    }
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}`);
  }
}

export function subscribeMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ChatMessage));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function sendMessage(params: {
  conversationId: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text: string;
  replyTo?: { id: string; text: string; sender: string };
  forwardedFrom?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaMime?: string;
  mediaSize?: number;
  durationSec?: number;
  recipientIds?: string[];
  mentionedUids?: string[];
}): Promise<string> {
  const msgId = generateDocId('msg');
  const convRef = doc(db, 'conversations', params.conversationId);
  const msgRef = doc(db, 'conversations', params.conversationId, 'messages', msgId);

  const previewText =
    params.type === 'voice'
      ? '🎤 Message vocal'
      : params.type === 'sticker'
        ? `🎨 Sticker · ${params.text || 'NEXILYA'}`
        : params.type === 'image'
          ? params.text || '📷 Photo'
          : params.type === 'video'
            ? params.text || '🎬 Vidéo'
            : params.type === 'file'
              ? `📄 ${params.mediaName || 'Document'}`
              : params.text;

  const unreadRecipients = (params.recipientIds || [])
    .filter((id) => id && id !== params.senderId)
    .slice(0, 50);

  const batch = writeBatch(db);
  const msgPayload: Record<string, unknown> = {
    id: msgId,
    conversationId: params.conversationId,
    senderId: params.senderId,
    senderName: params.senderName.slice(0, 80),
    type: params.type,
    text: params.text.slice(0, 4000),
    edited: false,
    deleted: false,
    readBy: [params.senderId],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.replyTo) {
    msgPayload.replyToId = sanitizeId(params.replyTo.id);
    msgPayload.replyToText = params.replyTo.text.slice(0, 200);
    msgPayload.replyToSender = params.replyTo.sender.slice(0, 80);
  }
  if (params.forwardedFrom) msgPayload.forwardedFrom = params.forwardedFrom.slice(0, 80);
  if (params.mediaUrl) msgPayload.mediaUrl = params.mediaUrl;
  if (params.mediaName) msgPayload.mediaName = params.mediaName.slice(0, 160);
  if (params.mediaMime) msgPayload.mediaMime = params.mediaMime.slice(0, 120);
  if (typeof params.mediaSize === 'number') msgPayload.mediaSize = params.mediaSize;
  if (typeof params.durationSec === 'number') msgPayload.durationSec = params.durationSec;

  batch.set(msgRef, msgPayload);
  batch.update(convRef, {
    lastMessageText: previewText.slice(0, 240),
    lastMessageType: params.type,
    lastSenderId: params.senderId,
    lastMessageAt: serverTimestamp(),
    unreadBy: unreadRecipients,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const mentionSet = new Set((params.mentionedUids || []).filter((id) => id && id !== params.senderId));
    if (params.recipientIds && params.recipientIds.length > 0) {
      const targets = params.recipientIds.filter((id) => id !== params.senderId).slice(0, 10);
      await Promise.all(
        targets.map((recipientId) =>
          createNotification({
            userId: recipientId,
            type: mentionSet.has(recipientId)
              ? 'mention'
              : params.recipientIds && params.recipientIds.length > 2
                ? 'group'
                : 'message',
            title: mentionSet.has(recipientId) ? `${params.senderName} vous a mentionné` : params.senderName,
            body: previewText.slice(0, 180),
            linkConversationId: params.conversationId,
          }).catch(() => undefined)
        )
      );
    }
    return msgId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${params.conversationId}/messages/${msgId}`);
  }
}

export async function editMessage(conversationId: string, messageId: string, newText: string): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: newText.slice(0, 4000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMessage(conversationId: string, messageId: string): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: '',
      mediaUrl: '',
      mediaName: '',
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteConversationAndMessages(conversationId: string): Promise<void> {
  const convPath = `conversations/${conversationId}`;
  try {
    // Delete messages in chunks first while parent conversation still exists for security rule membership checks
    while (true) {
      const msgSnap = await getDocs(
        query(collection(db, 'conversations', conversationId, 'messages'), limit(300))
      );
      if (msgSnap.empty) break;
      const batch = writeBatch(db);
      msgSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (msgSnap.size < 300) break;
    }

    // Best-effort cleanup of typing indicators
    try {
      const typingSnap = await getDocs(
        query(collection(db, 'conversations', conversationId, 'typing'), limit(50))
      );
      if (!typingSnap.empty) {
        const batch = writeBatch(db);
        typingSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      // Non-fatal cleanup
    }

    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}

export async function markMessageRead(conversationId: string, messageId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      readBy: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background receipt update
  }
}

export async function markConversationRead(conversationId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      unreadBy: arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal unread badge clear
  }
}

export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string,
  uid: string,
  currentReactions?: ReactionsMap
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  const nextReactions = toggleReactionMap(currentReactions, emoji, uid);
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function pinConversationMessage(
  conversationId: string,
  msg: Pick<ChatMessage, 'id' | 'text' | 'type' | 'senderName' | 'mediaName'>,
  pinnedByUid: string
): Promise<void> {
  const path = `conversations/${conversationId}`;
  const preview =
    msg.type === 'sticker'
      ? `🎨 Sticker · ${msg.text || 'NEXILYA'}`
      : msg.text?.trim() ||
        (msg.type === 'voice'
          ? '🎤 Message vocal'
          : msg.type === 'image'
            ? '📷 Photo'
            : msg.type === 'video'
              ? '🎬 Vidéo'
              : msg.mediaName || 'Document');
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: sanitizeId(msg.id),
      pinnedMessageText: preview.slice(0, 200),
      pinnedMessageSender: msg.senderName.slice(0, 80),
      pinnedBy: pinnedByUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function unpinConversationMessage(conversationId: string): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: '',
      pinnedMessageText: '',
      pinnedMessageSender: '',
      pinnedBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeTyping(conversationId: string, onData: (states: TypingState[]) => void): Unsubscribe {
  const q = query(collection(db, 'conversations', conversationId, 'typing'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as TypingState));
    },
    () => onData([])
  );
}

export async function setTypingState(
  conversationId: string,
  uid: string,
  name: string,
  isTyping: boolean
): Promise<void> {
  try {
    await setDoc(doc(db, 'conversations', conversationId, 'typing', uid), {
      uid,
      name: name.slice(0, 80),
      isTyping,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Typing updates are best-effort
  }
}

// ─── GROUPS ─────────────────────────────────────────────────────────────────

export async function createGroupConversation(params: {
  creator: UserPublic;
  name: string;
  description: string;
  photoUrl?: string;
  adminOnlySend: boolean;
  members: UserPublic[];
}): Promise<Conversation> {
  const groupId = generateDocId('grp');
  const convId = generateDocId('gconv');
  const uniqueMembers = new Map<string, UserPublic>();
  uniqueMembers.set(params.creator.uid, params.creator);
  params.members.forEach((m) => uniqueMembers.set(m.uid, m));
  const memberList = Array.from(uniqueMembers.values()).slice(0, 50);
  const participantIds = memberList.map((m) => m.uid);

  const batch = writeBatch(db);
  const groupRef = doc(db, 'groups', groupId);
  const convRef = doc(db, 'conversations', convId);

  batch.set(groupRef, {
    id: groupId,
    conversationId: convId,
    name: params.name.trim().slice(0, 80),
    description: params.description.trim().slice(0, 300),
    photoUrl: (params.photoUrl || '').slice(0, 160000),
    createdBy: params.creator.uid,
    adminOnlySend: params.adminOnlySend,
    memberCount: memberList.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(convRef, {
    id: convId,
    type: 'group',
    participantIds,
    groupId,
    title: params.name.trim().slice(0, 100),
    photoUrl: (params.photoUrl || '').slice(0, 160000),
    adminOnlySend: params.adminOnlySend,
    lastMessageText: `Groupe créé par ${params.creator.fullName}`,
    lastMessageType: 'system',
    lastSenderId: params.creator.uid,
    lastMessageAt: serverTimestamp(),
    createdBy: params.creator.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const member of memberList) {
    const mId = `${groupId}_${member.uid}`;
    batch.set(doc(db, 'group_members', mId), {
      id: mId,
      groupId,
      uid: member.uid,
      fullName: member.fullName.slice(0, 80),
      username: member.username.slice(0, 32),
      role: member.uid === params.creator.uid ? 'admin' : 'member',
      joinedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    // Notify invited members
    await Promise.all(
      memberList
        .filter((m) => m.uid !== params.creator.uid)
        .slice(0, 10)
        .map((m) =>
          createNotification({
            userId: m.uid,
            type: 'invite',
            title: params.name,
            body: `${params.creator.fullName} vous a ajouté au groupe.`,
            linkConversationId: convId,
          }).catch(() => undefined)
        )
    );
    const snap = await getDoc(convRef);
    return snap.data() as Conversation;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}`);
  }
}

export function subscribeGroupDetails(
  groupId: string,
  onData: (group: GroupDoc | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'groups', groupId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as GroupDoc) : null);
    },
    () => onData(null)
  );
}

export async function getGroupDetails(groupId: string): Promise<{ group: GroupDoc | null; members: GroupMember[] }> {
  try {
    const groupSnap = await getDoc(doc(db, 'groups', groupId));
    const group = groupSnap.exists() ? (groupSnap.data() as GroupDoc) : null;
    const members: GroupMember[] = [];
    if (group) {
      const convSnap = await getDoc(doc(db, 'conversations', group.conversationId));
      const pIds: string[] = convSnap.exists() ? ((convSnap.data() as Conversation).participantIds || []) : [];
      const memberSnaps = await Promise.all(
        pIds.map((uid) => getDoc(doc(db, 'group_members', `${groupId}_${uid}`)).catch(() => null))
      );
      for (const ms of memberSnaps) {
        if (ms && ms.exists()) members.push(ms.data() as GroupMember);
      }
    }
    return { group, members };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `groups/${groupId}`);
  }
}

export async function updateGroupInfo(
  groupId: string,
  conversationId: string,
  updates: { name?: string; description?: string; photoUrl?: string; adminOnlySend?: boolean }
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), { ...updates, updatedAt: serverTimestamp() });
  const convUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) convUpdates.title = updates.name.slice(0, 100);
  if (updates.photoUrl !== undefined) convUpdates.photoUrl = updates.photoUrl.slice(0, 160000);
  if (updates.adminOnlySend !== undefined) convUpdates.adminOnlySend = updates.adminOnlySend;
  batch.update(doc(db, 'conversations', conversationId), convUpdates);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
  }
}

export async function setGroupSendPermission(
  groupId: string,
  conversationId: string,
  adminOnlySend: boolean,
  changedByUid: string,
  changedByName: string
): Promise<void> {
  const msgId = generateDocId('sys');
  const systemText = adminOnlySend
    ? `${changedByName} a réglé l’envoi aux administrateurs uniquement.`
    : `${changedByName} a autorisé tous les membres à envoyer des messages.`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), {
    adminOnlySend,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', conversationId), {
    adminOnlySend,
    lastMessageText: systemText.slice(0, 240),
    lastMessageType: 'system',
    lastSenderId: changedByUid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), {
    id: msgId,
    conversationId,
    senderId: changedByUid,
    senderName: changedByName.slice(0, 80),
    type: 'system',
    text: systemText,
    edited: false,
    deleted: false,
    readBy: [changedByUid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
  }
}

export async function addGroupMember(groupId: string, conversationId: string, user: UserPublic): Promise<void> {
  const mId = `${groupId}_${user.uid}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'group_members', mId), {
    id: mId,
    groupId,
    uid: user.uid,
    fullName: user.fullName.slice(0, 80),
    username: user.username.slice(0, 32),
    role: 'member',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', conversationId), {
    participantIds: arrayUnion(user.uid),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `group_members/${mId}`);
  }
}

export async function removeOrLeaveGroupMember(
  groupId: string,
  conversationId: string,
  uid: string
): Promise<void> {
  const mId = `${groupId}_${uid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'group_members', mId));
  batch.update(doc(db, 'conversations', conversationId), {
    participantIds: arrayRemove(uid),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    memberCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `group_members/${mId}`);
  }
}

export async function setGroupMemberRole(groupId: string, uid: string, role: 'admin' | 'member'): Promise<void> {
  const mId = `${groupId}_${uid}`;
  try {
    await updateDoc(doc(db, 'group_members', mId), { role });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `group_members/${mId}`);
  }
}

export async function joinGroupViaLink(groupId: string, user: UserPublic): Promise<Conversation | null> {
  const groupSnap = await getDoc(doc(db, 'groups', groupId));
  if (!groupSnap.exists()) {
    throw new Error('Groupe introuvable.');
  }
  const group = groupSnap.data() as GroupDoc;
  if (group.closed) {
    throw new Error('Ce groupe est fermé et n’accepte plus de nouveaux membres.');
  }
  const convId = group.conversationId;
  const mId = `${groupId}_${user.uid}`;
  const memberSnap = await getDoc(doc(db, 'group_members', mId));
  const convSnap = await getDoc(doc(db, 'conversations', convId));
  const conv = convSnap.exists() ? (convSnap.data() as Conversation) : null;

  if (memberSnap.exists() && conv) {
    return conv;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'group_members', mId), {
    id: mId,
    groupId,
    uid: user.uid,
    fullName: user.fullName.slice(0, 80),
    username: user.username.slice(0, 32),
    role: 'member',
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', convId), {
    participantIds: arrayUnion(user.uid),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...(conv || {
        id: convId,
        type: 'group',
        participantIds: [],
        createdBy: group.createdBy,
        createdAt: group.createdAt,
        updatedAt: new Date().toISOString(),
      }),
      participantIds: Array.from(new Set([...(conv?.participantIds || []), user.uid])),
    } as Conversation;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}`);
    return null;
  }
}

export async function closeGroup(
  groupId: string,
  conversationId: string,
  closedByName: string,
  closedByUid = 'system'
): Promise<void> {
  const msgId = generateDocId('sys');
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), {
    closed: true,
    closedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', conversationId), {
    closed: true,
    lastMessageText: `Groupe fermé par ${closedByName}`,
    lastMessageType: 'system',
    lastSenderId: closedByUid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), {
    id: msgId,
    conversationId,
    senderId: closedByUid,
    senderName: 'NEXILYA',
    type: 'system',
    text: `Ce groupe a été fermé par ${closedByName}.`,
    edited: false,
    deleted: false,
    readBy: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
  }
}

// ─── STATUSES (24H) ─────────────────────────────────────────────────────────

export function subscribeStatuses(uid: string, onData: (statuses: StatusPost[]) => void): Unsubscribe {
  const q = query(collection(db, 'statuses'), where('visibility', '==', 'everyone'), limit(150));
  const contactsQ = query(
    collection(db, 'statuses'),
    where('visibility', '==', 'contacts'),
    where('allowedViewerIds', 'array-contains', uid),
    limit(150)
  );
  const ownQ = query(collection(db, 'statuses'), where('authorId', '==', uid), limit(100));
  let publicItems: StatusPost[] = [];
  let contactItems: StatusPost[] = [];
  let ownItems: StatusPost[] = [];
  const merge = () => {
    const map = new Map<string, StatusPost>();
    [...publicItems, ...contactItems, ...ownItems].forEach((s) => map.set(s.id, s));
    onData(Array.from(map.values()));
  };
  const unsub1 = onSnapshot(q, (snap) => {
    publicItems = snap.docs.map((d) => d.data() as StatusPost);
    merge();
  }, () => merge());
  const unsub2 = onSnapshot(contactsQ, (snap) => {
    contactItems = snap.docs.map((d) => d.data() as StatusPost);
    merge();
  }, () => merge());
  const unsub3 = onSnapshot(ownQ, (snap) => {
    ownItems = snap.docs.map((d) => d.data() as StatusPost);
    merge();
  }, () => merge());
  return () => {
    unsub1();
    unsub2();
    unsub3();
  };
}

export async function createStatus(params: {
  author: UserPublic;
  type: 'text' | 'image' | 'video';
  content: string;
  bgGradient: string;
  mediaUrl?: string;
  clipStartSec?: number;
  clipEndSec?: number;
  visibility: StatusVisibility;
  allowedViewerIds?: string[];
}): Promise<void> {
  const statusId = generateDocId('st');
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const payload: Record<string, unknown> = {
    id: statusId,
    authorId: params.author.uid,
    authorName: params.author.fullName.slice(0, 80),
    authorUsername: params.author.username.slice(0, 32),
    authorPhoto: (params.author.photoUrl || '').slice(0, 160000),
    type: params.type,
    content: params.content.slice(0, 500),
    bgGradient: params.bgGradient.slice(0, 80),
    mediaUrl: (params.mediaUrl || '').slice(0, 550000),
    visibility: params.visibility,
    expiresAt,
    viewCount: 0,
    createdAt: serverTimestamp(),
  };
  if (
    params.type === 'video' &&
    typeof params.clipStartSec === 'number' &&
    typeof params.clipEndSec === 'number' &&
    params.clipEndSec > params.clipStartSec
  ) {
    payload.clipStartSec = Math.round(params.clipStartSec * 10) / 10;
    payload.clipEndSec = Math.round(params.clipEndSec * 10) / 10;
  }
  if (params.visibility === 'contacts') {
    payload.allowedViewerIds = Array.from(
      new Set((params.allowedViewerIds || []).filter((id) => id && id !== params.author.uid))
    ).slice(0, 50);
  }
  try {
    await setDoc(doc(db, 'statuses', statusId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `statuses/${statusId}`);
  }
}

export async function recordStatusView(statusId: string, viewer: UserPublic): Promise<void> {
  const viewRef = doc(db, 'statuses', statusId, 'views', viewer.uid);
  try {
    const existing = await getDoc(viewRef);
    if (existing.exists()) return;
    const batch = writeBatch(db);
    batch.set(viewRef, {
      viewerId: viewer.uid,
      viewerName: viewer.fullName.slice(0, 80),
      viewedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'statuses', statusId), { viewCount: increment(1) });
    await batch.commit();
  } catch {
    // View counter is best-effort
  }
}

export async function getStatusViews(statusId: string): Promise<StatusView[]> {
  try {
    const snap = await getDocs(query(collection(db, 'statuses', statusId, 'views'), limit(50)));
    return snap.docs.map((d) => d.data() as StatusView);
  } catch {
    return [];
  }
}

export async function deleteStatus(statusId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'statuses', statusId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `statuses/${statusId}`);
  }
}

// ─── CALLS (WEBRTC SIGNALING & HISTORY) ─────────────────────────────────────

export function subscribeCalls(uid: string, onData: (calls: CallRecord[]) => void): Unsubscribe {
  const outQ = query(collection(db, 'calls'), where('callerId', '==', uid), limit(30));
  const inQ = query(collection(db, 'calls'), where('calleeIds', 'array-contains', uid), limit(30));
  let outCalls: CallRecord[] = [];
  let inCalls: CallRecord[] = [];
  const merge = () => {
    const map = new Map<string, CallRecord>();
    [...outCalls, ...inCalls].forEach((c) => map.set(c.id, c));
    onData(Array.from(map.values()));
  };
  const u1 = onSnapshot(outQ, (s) => { outCalls = s.docs.map((d) => d.data() as CallRecord); merge(); }, () => merge());
  const u2 = onSnapshot(inQ, (s) => { inCalls = s.docs.map((d) => d.data() as CallRecord); merge(); }, () => merge());
  return () => { u1(); u2(); };
}

export async function createCallRecord(params: {
  caller: UserPublic;
  calleeIds: string[];
  conversationId?: string;
  type: CallType;
  isGroup: boolean;
  offerSdp?: string;
}): Promise<CallRecord> {
  const callId = generateDocId('call');
  const payload: Record<string, unknown> = {
    id: callId,
    callerId: params.caller.uid,
    callerName: params.caller.fullName.slice(0, 80),
    callerPhoto: (params.caller.photoUrl || '').slice(0, 160000),
    calleeIds: params.calleeIds.slice(0, 12),
    conversationId: params.conversationId || '',
    type: params.type,
    isGroup: params.isGroup,
    status: 'ringing',
    offerSdp: (params.offerSdp || '').slice(0, 20000),
    answerSdp: '',
    durationSec: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'calls', callId), payload);
    const label = params.type === 'video' ? 'Appel vidéo' : 'Appel audio';
    params.calleeIds.slice(0, 12).forEach((calleeId) => {
      if (calleeId !== params.caller.uid) {
        void createNotification({
          userId: calleeId,
          type: 'call',
          title: label,
          body: `${params.caller.fullName} vous appelle sur NEXILYA.`,
          linkConversationId: params.conversationId || '',
        }).catch(() => undefined);
      }
    });
    const snap = await getDoc(doc(db, 'calls', callId));
    return snap.data() as CallRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
  }
}

export async function updateCallRecord(
  callId: string,
  updates: { status?: CallStatus; offerSdp?: string; answerSdp?: string; durationSec?: number }
): Promise<void> {
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.offerSdp !== undefined) clean.offerSdp = updates.offerSdp.slice(0, 20000);
    if (updates.answerSdp !== undefined) clean.answerSdp = updates.answerSdp.slice(0, 20000);
    if (updates.durationSec !== undefined) clean.durationSec = Math.max(0, Math.min(86400, Math.round(updates.durationSec)));
    await updateDoc(doc(db, 'calls', callId), clean);
  } catch {
    // Call may already be in terminal state
  }
}

export async function deleteCallRecord(callId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'calls', callId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `calls/${callId}`);
  }
}

export function subscribeCallDoc(
  callId: string,
  onData: (call: CallRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => onData(snap.exists() ? (snap.data() as CallRecord) : null),
    () => undefined
  );
}

export async function addCallIceCandidate(
  callId: string,
  senderId: string,
  candidate: RTCIceCandidateInit
): Promise<void> {
  const candidateId = generateDocId('ice');
  const serialized = JSON.stringify(candidate).slice(0, 4000);
  try {
    await setDoc(doc(db, 'calls', callId, 'candidates', candidateId), {
      id: candidateId,
      callId,
      senderId,
      candidate: serialized,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Best-effort ICE signaling
  }
}

export async function sendCallControlMessage(
  callId: string,
  senderId: string,
  action:
    | 'request_ice_restart'
    | 'hold'
    | 'resume'
    | 'video_on'
    | 'video_off'
    | 'screen_on'
    | 'screen_off'
): Promise<void> {
  const candidateId = generateDocId('ctl');
  const serialized = JSON.stringify({ __sowchatControl: action, ts: Date.now() });
  try {
    await setDoc(doc(db, 'calls', callId, 'candidates', candidateId), {
      id: candidateId,
      callId,
      senderId,
      candidate: serialized,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Best-effort call control signaling
  }
}

export function subscribeCallIceCandidates(
  callId: string,
  onCandidate: (senderId: string, candidate: RTCIceCandidateInit) => void,
  onControl?: (
    senderId: string,
    action:
      | 'request_ice_restart'
      | 'hold'
      | 'resume'
      | 'video_on'
      | 'video_off'
      | 'screen_on'
      | 'screen_off'
  ) => void
): Unsubscribe {
  const q = query(collection(db, 'calls', callId, 'candidates'), limit(300));
  const seen = new Set<string>();
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added' || seen.has(change.doc.id)) return;
        seen.add(change.doc.id);
        const data = change.doc.data() as { senderId?: string; candidate?: string };
        if (!data.senderId || !data.candidate) return;
        try {
          const parsed = JSON.parse(data.candidate) as Record<string, unknown>;
          if (parsed && typeof parsed.__sowchatControl === 'string') {
            if (onControl) {
              const valid = new Set([
                'request_ice_restart',
                'hold',
                'resume',
                'video_on',
                'video_off',
                'screen_on',
                'screen_off',
              ]);
              if (valid.has(parsed.__sowchatControl)) {
                onControl(
                  data.senderId,
                  parsed.__sowchatControl as
                    | 'request_ice_restart'
                    | 'hold'
                    | 'resume'
                    | 'video_on'
                    | 'video_off'
                    | 'screen_on'
                    | 'screen_off'
                );
              }
            }
            return;
          }
          onCandidate(data.senderId, parsed as RTCIceCandidateInit);
        } catch {
          // Ignore malformed candidate
        }
      });
    },
    () => undefined
  );
}

// ─── REPORTS ────────────────────────────────────────────────────────────────

export async function createReport(params: {
  reporter: UserPublic;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel?: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportId = generateDocId('rep');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterId: params.reporter.uid,
      reporterName: params.reporter.fullName.slice(0, 80),
      targetType: params.targetType,
      targetId: sanitizeId(params.targetId),
      targetLabel: (params.targetLabel || '').slice(0, 120),
      reason: params.reason.slice(0, 120),
      details: (params.details || '').slice(0, 1000),
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function getReportsForAdmin(): Promise<ReportDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), limit(60)));
    return snap.docs.map((d) => d.data() as ReportDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function getMyReports(uid: string): Promise<ReportDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reports'), where('reporterId', '==', uid), limit(30)));
    return snap.docs.map((d) => d.data() as ReportDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function updateReportStatus(reportId: string, status: ReportStatus, adminNote = ''): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      adminNote: adminNote.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

// ─── NOTIFICATIONS ──────────────────────────────────────────────────────────

export function subscribeNotifications(uid: string, onData: (items: NotificationDoc[]) => void): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as NotificationDoc)
        .sort((a, b) => {
          const ta =
            a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : Date.parse(String(a.createdAt || 0)) || 0;
          const tb =
            b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : Date.parse(String(b.createdAt || 0)) || 0;
          return tb - ta;
        });
      onData(items);
    },
    () => onData([])
  );
}

export async function createNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkConversationId?: string;
}): Promise<void> {
  const notifId = generateDocId('ntf');
  await setDoc(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.userId,
    type: params.type,
    title: params.title.slice(0, 120),
    body: params.body.slice(0, 300),
    linkConversationId: params.linkConversationId || '',
    read: false,
    createdAt: serverTimestamp(),
  });
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch {
    // Non-fatal
  }
}

// ─── ANNOUNCEMENTS & PLATFORM SETTINGS ──────────────────────────────────────

export function subscribeAnnouncements(
  includeDrafts: boolean,
  onData: (items: AnnouncementDoc[]) => void
): Unsubscribe {
  const q = includeDrafts
    ? query(collection(db, 'announcements'), limit(30))
    : query(collection(db, 'announcements'), where('published', '==', true), limit(20));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as AnnouncementDoc)),
    () => onData([])
  );
}

export async function createAnnouncement(params: {
  author: UserPublic;
  title: string;
  body: string;
  priority: 'normal' | 'important';
  published: boolean;
}): Promise<void> {
  const id = generateDocId('ann');
  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      title: params.title.trim().slice(0, 120),
      body: params.body.trim().slice(0, 2000),
      priority: params.priority,
      authorId: params.author.uid,
      authorName: params.author.fullName.slice(0, 80),
      published: params.published,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function updateAnnouncement(
  id: string,
  updates: Partial<Pick<AnnouncementDoc, 'title' | 'body' | 'priority' | 'published'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'announcements', id), { ...updates, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `announcements/${id}`);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function getPlatformSettings(): Promise<PlatformSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'general'));
    return snap.exists() ? (snap.data() as PlatformSettings) : null;
  } catch {
    return null;
  }
}

export async function savePlatformSettings(settings: Omit<PlatformSettings, 'id' | 'updatedAt'>): Promise<void> {
  const ref = doc(db, 'platform_settings', 'general');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { ...settings, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { id: 'general', ...settings, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platform_settings/general');
  }
}

export async function adminUpdateUserModeration(
  uid: string,
  updates: Partial<Pick<UserPublic, 'isSuspended' | 'isVerified' | 'deletionRequested'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), { ...updates, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getAdminStats(): Promise<{ totalGroups: number }> {
  try {
    const snap = await getDocs(query(collection(db, 'groups'), limit(100)));
    return { totalGroups: snap.size };
  } catch {
    return { totalGroups: 0 };
  }
}

export async function checkIsAdminRole(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admin_roles', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ─── HELP / SUPPORT TICKETS ─────────────────────────────────────────────────

export async function createSupportTicket(params: {
  user: UserPublic;
  subject: string;
  message: string;
}): Promise<SupportTicketDoc> {
  const ticketId = generateDocId('sup');
  const payload = {
    id: ticketId,
    userId: params.user.uid,
    userName: params.user.fullName.slice(0, 80),
    userCountry: (params.user.country || '').slice(0, 64),
    subject: params.subject.trim().slice(0, 120),
    message: params.message.trim().slice(0, 2000),
    status: 'open' as SupportTicketStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'support_tickets', ticketId), payload);
    const snap = await getDoc(doc(db, 'support_tickets', ticketId));
    return snap.data() as SupportTicketDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_tickets/${ticketId}`);
  }
}

export async function getMySupportTickets(uid: string): Promise<SupportTicketDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'support_tickets'), where('userId', '==', uid), limit(30)));
    return snap.docs.map((d) => d.data() as SupportTicketDoc);
  } catch {
    return [];
  }
}

export async function getAllSupportTickets(): Promise<SupportTicketDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'support_tickets'), limit(80)));
    return snap.docs.map((d) => d.data() as SupportTicketDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
}

export async function replySupportTicket(
  ticketId: string,
  adminReply: string,
  status: SupportTicketStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      adminReply: adminReply.trim().slice(0, 2000),
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
}

// ─── SECURITY / THREAT ALERTS (ADMIN ONLY) ──────────────────────────────────

export async function logSecurityAlert(params: {
  actorId: string;
  actorName: string;
  type: SecurityAlertType;
  severity: SecurityAlertSeverity;
  detail: string;
}): Promise<void> {
  const alertId = generateDocId('sec');
  try {
    await setDoc(doc(db, 'security_alerts', alertId), {
      id: alertId,
      type: params.type,
      severity: params.severity,
      actorId: sanitizeId(params.actorId),
      actorName: params.actorName.slice(0, 80) || 'Utilisateur',
      detail: params.detail.slice(0, 600),
      status: 'new' as SecurityAlertStatus,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Best-effort security telemetry write (must never crash sender UI)
  }
}

export async function getSecurityAlerts(): Promise<SecurityAlertDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'security_alerts'), limit(80)));
    return snap.docs.map((d) => d.data() as SecurityAlertDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'security_alerts');
  }
}

export async function updateSecurityAlertStatus(alertId: string, status: SecurityAlertStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'security_alerts', alertId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `security_alerts/${alertId}`);
  }
}

export function subscribeSecurityAlerts(
  onData: (alerts: SecurityAlertDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'security_alerts'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as SecurityAlertDoc));
    },
    () => onData([])
  );
}

export function subscribeAdminAlertsCount(
  onUpdate: (counts: { newAlerts: number; openTickets: number }) => void
): Unsubscribe {
  let newAlerts = 0;
  let openTickets = 0;
  const emit = () => onUpdate({ newAlerts, openTickets });

  const u1 = onSnapshot(
    query(collection(db, 'security_alerts'), where('status', '==', 'new'), limit(50)),
    (snap) => { newAlerts = snap.size; emit(); },
    () => emit()
  );
  const u2 = onSnapshot(
    query(collection(db, 'support_tickets'), where('status', '==', 'open'), limit(50)),
    (snap) => { openTickets = snap.size; emit(); },
    () => emit()
  );
  return () => { u1(); u2(); };
}

// ─── PERSISTENT META AI / SOWCHAT AI HISTORY ─────────────────────────────────

export function subscribeAiHistory(
  uid: string,
  onData: (messages: AiHistoryMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'ai_messages'),
    orderBy('seq', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AiHistoryMessage));
    },
    () => onData([])
  );
}

export async function saveAiHistoryMessage(
  uid: string,
  params: { id: string; sender: 'user' | 'ai'; text: string; seq: number }
): Promise<void> {
  const msgId = sanitizeId(params.id) || generateDocId('ai');
  const trimmed = params.text.trim().slice(0, 8000);
  if (!trimmed) return;
  try {
    await setDoc(doc(db, 'users', uid, 'ai_messages', msgId), {
      id: msgId,
      sender: params.sender,
      text: trimmed,
      seq: Math.max(0, Math.round(params.seq)),
      favorite: false,
      feedback: '',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/ai_messages/${msgId}`);
  }
}

export async function updateAiHistoryMessage(
  uid: string,
  messageId: string,
  updates: { favorite?: boolean; feedback?: '' | 'up' | 'down' }
): Promise<void> {
  const clean: Record<string, unknown> = {};
  if (updates.favorite !== undefined) clean.favorite = updates.favorite;
  if (updates.feedback !== undefined) clean.feedback = updates.feedback;
  if (Object.keys(clean).length === 0) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'ai_messages', messageId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/ai_messages/${messageId}`);
  }
}

export async function clearAiHistory(uid: string): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'ai_messages'), limit(200)));
    if (snap.empty) return;
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/ai_messages`);
  }
}

