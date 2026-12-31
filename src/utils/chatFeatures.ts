import type { Conversation, UserPublic } from '../types/sowchat';

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

export type ReactionsMap = Record<string, string[]>;

/**
 * Pure toggle of a user's emoji reaction on a message reactions map.
 * Removes empty emoji keys and caps distinct emojis to 10 (matching Firestore rules).
 */
export function toggleReactionMap(
  current: ReactionsMap | undefined,
  emoji: string,
  uid: string
): ReactionsMap {
  const next: ReactionsMap = {};
  if (current) {
    for (const [k, list] of Object.entries(current)) {
      if (Array.isArray(list) && list.length > 0) {
        next[k] = [...list];
      }
    }
  }

  const existing = next[emoji] || [];
  if (existing.includes(uid)) {
    const filtered = existing.filter((id) => id !== uid);
    if (filtered.length === 0) {
      delete next[emoji];
    } else {
      next[emoji] = filtered;
    }
  } else {
    if (!next[emoji] && Object.keys(next).length >= 10) {
      return next;
    }
    next[emoji] = [...existing, uid].slice(0, 50);
  }
  return next;
}

export interface MentionQueryMatch {
  query: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Detects an active `@query` right before the cursor for autocomplete.
 */
export function extractMentionQuery(text: string, cursorPos: number): MentionQueryMatch | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeCursor);
  const atIndex = before.lastIndexOf('@');
  if (atIndex === -1) return null;
  if (atIndex > 0 && !/\s/.test(before[atIndex - 1])) return null;
  const fragment = before.slice(atIndex + 1);
  if (/[\n\r]/.test(fragment) || fragment.length > 32) return null;
  // Allow one space inside full-name mention queries, stop after two spaces or punctuation
  if ((fragment.match(/\s/g) || []).length > 1) return null;
  return {
    query: fragment.toLowerCase(),
    startIndex: atIndex,
    endIndex: safeCursor,
  };
}

export function insertMentionAtCursor(
  text: string,
  match: MentionQueryMatch,
  displayName: string
): { nextText: string; nextCursor: number } {
  const cleanName = displayName.trim().replace(/\s+/g, ' ');
  const token = `@${cleanName} `;
  const nextText = text.slice(0, match.startIndex) + token + text.slice(match.endIndex);
  const nextCursor = match.startIndex + token.length;
  return { nextText, nextCursor };
}

export function findMentionedUsers(text: string, participants: UserPublic[]): UserPublic[] {
  if (!text || !text.includes('@') || participants.length === 0) return [];
  const lower = text.toLowerCase();
  const matched: UserPublic[] = [];
  const seen = new Set<string>();

  for (const user of participants) {
    if (!user?.uid || seen.has(user.uid)) continue;
    const fullTarget = `@${user.fullName.trim().toLowerCase()}`;
    const handleTarget = user.username ? `@${user.username.trim().toLowerCase()}` : '';
    const firstName = user.firstName?.trim().toLowerCase();
    const firstTarget = firstName && firstName.length >= 2 ? `@${firstName}` : '';

    if (
      (user.fullName.trim() && lower.includes(fullTarget)) ||
      (handleTarget && lower.includes(handleTarget)) ||
      (firstTarget && new RegExp(`(^|\\s)${escapeRegex(firstTarget)}(?=\\s|$|[.,!?;:])`, 'i').test(text))
    ) {
      seen.add(user.uid);
      matched.push(user);
    }
  }
  return matched;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface TextMentionSegment {
  text: string;
  isMention: boolean;
}

export function splitTextByMentions(
  text: string,
  participants: UserPublic[]
): TextMentionSegment[] {
  if (!text || !text.includes('@')) return [{ text, isMention: false }];
  const candidates = participants
    .flatMap((u) => {
      const names = [u.fullName?.trim(), u.username?.trim(), u.firstName?.trim()].filter(
        (n): n is string => Boolean(n && n.length >= 2)
      );
      return names.map((n) => `@${n}`);
    })
    .sort((a, b) => b.length - a.length);

  if (candidates.length === 0) {
    // Fallback highlight for generic @username tokens
    const parts = text.split(/(@[a-zA-Z0-9_.\u00C0-\u024F]+)/g);
    return parts
      .filter((p) => p.length > 0)
      .map((p) => ({ text: p, isMention: p.startsWith('@') && p.length > 1 }));
  }

  const pattern = new RegExp(`(${candidates.map(escapeRegex).join('|')})`, 'gi');
  const rawParts = text.split(pattern);
  const candidateSet = new Set(candidates.map((c) => c.toLowerCase()));
  return rawParts
    .filter((p) => p.length > 0)
    .map((p) => ({
      text: p,
      isMention: candidateSet.has(p.toLowerCase()),
    }));
}

const STARRED_KEY_PREFIX = 'sowchat_starred_';

export function loadStarredMessageIds(uid: string, convId: string): string[] {
  if (typeof window === 'undefined' || !uid || !convId) return [];
  try {
    const raw = localStorage.getItem(`${STARRED_KEY_PREFIX}${uid}_${convId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleStarredMessageId(uid: string, convId: string, msgId: string): string[] {
  const current = loadStarredMessageIds(uid, convId);
  const next = current.includes(msgId)
    ? current.filter((id) => id !== msgId)
    : [...current, msgId].slice(-200);
  if (typeof window !== 'undefined' && uid && convId) {
    try {
      localStorage.setItem(`${STARRED_KEY_PREFIX}${uid}_${convId}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function isConversationUnread(
  conv: Conversation,
  currentUid: string,
  manualUnreadIds: string[] = []
): boolean {
  if (manualUnreadIds.includes(conv.id)) return true;
  if (!conv.lastMessageText && !conv.lastMessageAt) return false;
  if (Array.isArray(conv.unreadBy) && conv.unreadBy.includes(currentUid)) {
    return conv.lastSenderId !== currentUid;
  }
  return false;
}

export function countUnreadConversations(
  conversations: Conversation[],
  currentUid: string,
  manualUnreadIds: string[] = []
): number {
  let count = 0;
  for (const conv of conversations) {
    if (isConversationUnread(conv, currentUid, manualUnreadIds)) {
      count += 1;
    }
  }
  return count;
}
