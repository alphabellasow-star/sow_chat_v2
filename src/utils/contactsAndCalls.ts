import type { AppView, CallRecord, Conversation, UserPublic } from '../types/sowchat';

export interface LocalContact {
  id: string;
  name: string;
  phone: string;
  isSowChat: boolean;
  user?: UserPublic;
}

export function normalizePhoneDigits(phone?: string): string {
  return (phone || '').replace(/\D/g, '');
}

/**
 * Splits contacts into two sections separated by a line:
 * 1) Contacts using SowChat (top)
 * 2) Mobile/saved contacts not on SowChat (bottom)
 */
export function partitionContacts(
  directoryUsers: UserPublic[],
  localContacts: LocalContact[],
  currentUid: string
): { sowChatContacts: UserPublic[]; otherContacts: LocalContact[] } {
  const sowChatContacts = directoryUsers.filter(
    (u) => u.uid !== currentUid && !u.isSuspended
  );
  const sowChatUids = new Set(sowChatContacts.map((u) => u.uid));
  const sowChatPhones = new Set(
    sowChatContacts.map((u) => normalizePhoneDigits(u.publicPhone)).filter(Boolean)
  );

  const otherContacts = localContacts.filter((lc) => {
    if (lc.user && sowChatUids.has(lc.user.uid)) return false;
    const digits = normalizePhoneDigits(lc.phone);
    if (digits && sowChatPhones.has(digits)) return false;
    return true;
  });

  return { sowChatContacts, otherContacts };
}

/**
 * Returns true only if a conversation has at least one sent message.
 * Opening a chat without writing a message must NOT display it in the Chats tab.
 */
export function hasConversationMessages(conv: Conversation): boolean {
  const hasText = Boolean(conv.lastMessageText && conv.lastMessageText.trim().length > 0);
  const hasTimestamp = Boolean(conv.lastMessageAt && String(conv.lastMessageAt).trim().length > 0);
  const hasSender = Boolean(conv.lastSenderId && conv.lastSenderId.trim().length > 0);
  return hasText || hasTimestamp || hasSender;
}

/**
 * Filters conversations for the Chats list so only active conversations with messages appear.
 */
export function filterActiveConversations(conversations: Conversation[]): Conversation[] {
  return conversations.filter(hasConversationMessages);
}

/**
 * Floating AI Assistant + square '+' menu must only appear on the Chats list screen
 * (never over Admin, Calls, Statuses, Settings, or an active conversation composer).
 */
export function shouldShowChatFloatingControls(view: AppView, hasActiveConv: boolean): boolean {
  return view === 'chats' && !hasActiveConv;
}

/**
 * Returns call IDs eligible for deletion by a participant from call history.
 */
export function getParticipantCallIds(calls: CallRecord[], currentUid: string): string[] {
  return calls
    .filter((c) => c.callerId === currentUid || c.calleeIds.includes(currentUid))
    .map((c) => c.id);
}

export interface ChatListPrefs {
  pinnedIds: string[];
  archivedIds: string[];
  mutedIds: string[];
  unreadIds: string[];
}

const EMPTY_CHAT_PREFS: ChatListPrefs = {
  pinnedIds: [],
  archivedIds: [],
  mutedIds: [],
  unreadIds: [],
};

export function loadChatPrefs(uid: string): ChatListPrefs {
  if (typeof window === 'undefined' || !uid) return { ...EMPTY_CHAT_PREFS };
  try {
    const raw = localStorage.getItem(`sowchat_chat_prefs_${uid}`);
    if (!raw) return { ...EMPTY_CHAT_PREFS };
    const parsed = JSON.parse(raw) as Partial<ChatListPrefs>;
    return {
      pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
      archivedIds: Array.isArray(parsed.archivedIds) ? parsed.archivedIds : [],
      mutedIds: Array.isArray(parsed.mutedIds) ? parsed.mutedIds : [],
      unreadIds: Array.isArray(parsed.unreadIds) ? parsed.unreadIds : [],
    };
  } catch {
    return { ...EMPTY_CHAT_PREFS };
  }
}

export function saveChatPrefs(uid: string, prefs: ChatListPrefs): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`sowchat_chat_prefs_${uid}`, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function toggleListId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export function partitionPinnedAndArchived(
  sortedConversations: Conversation[],
  prefs: ChatListPrefs
): { main: Conversation[]; archived: Conversation[] } {
  const archivedSet = new Set(prefs.archivedIds);
  const pinnedSet = new Set(prefs.pinnedIds);
  const archived: Conversation[] = [];
  const pinned: Conversation[] = [];
  const regular: Conversation[] = [];

  for (const conv of sortedConversations) {
    if (archivedSet.has(conv.id)) {
      archived.push(conv);
    } else if (pinnedSet.has(conv.id)) {
      pinned.push(conv);
    } else {
      regular.push(conv);
    }
  }

  return { main: [...pinned, ...regular], archived };
}
