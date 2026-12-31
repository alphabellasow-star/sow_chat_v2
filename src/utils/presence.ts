import type { ChatMessage, SupportedLang, UserPublic } from '../types/sowchat';
import { toDate } from './validation';

export const PRESENCE_STALE_MS = 90_000;

export interface PresenceDisplay {
  online: boolean;
  text: string;
}

const LOCALE_MAP: Record<SupportedLang, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  ar: 'ar-SA',
  es: 'es-ES',
  pt: 'pt-PT',
};

export function isUserOnline(
  user?: Pick<UserPublic, 'isOnline' | 'presenceHidden' | 'lastSeenAt'> | null,
  nowMs = Date.now(),
  staleTimeoutMs = PRESENCE_STALE_MS
): boolean {
  if (!user || user.presenceHidden) return false;
  const lastSeen = toDate(user.lastSeenAt);

  if (user.isOnline === false) {
    return false;
  }

  if (user.isOnline === true) {
    // If lastSeenAt is still a pending serverTimestamp (null), trust immediate online signal
    if (!lastSeen) return true;
    return nowMs - lastSeen.getTime() <= staleTimeoutMs;
  }

  // Legacy profile without explicit isOnline flag: online only if seen very recently
  if (!lastSeen) return false;
  return nowMs - lastSeen.getTime() <= 60_000;
}

export function formatPresenceLabel(
  user?: Pick<UserPublic, 'isOnline' | 'presenceHidden' | 'lastSeenAt' | 'country'> | null,
  lang: SupportedLang = 'fr',
  nowMs = Date.now()
): PresenceDisplay {
  if (!user) {
    return { online: false, text: 'SowChat' };
  }

  if (user.presenceHidden) {
    return { online: false, text: user.country || 'SowChat' };
  }

  if (isUserOnline(user, nowMs)) {
    const onlineLabel: Record<SupportedLang, string> = {
      fr: 'En ligne',
      en: 'Online',
      ar: 'متصل الآن',
      es: 'En línea',
      pt: 'Online',
    };
    return { online: true, text: onlineLabel[lang] || 'En ligne' };
  }

  const lastSeen = toDate(user.lastSeenAt);
  if (!lastSeen) {
    return { online: false, text: user.country || 'SowChat' };
  }

  const locale = LOCALE_MAP[lang] || 'fr-FR';
  const timeStr = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(lastSeen);

  const nowDate = new Date(nowMs);
  const sameDay =
    lastSeen.getFullYear() === nowDate.getFullYear() &&
    lastSeen.getMonth() === nowDate.getMonth() &&
    lastSeen.getDate() === nowDate.getDate();

  const yesterdayDate = new Date(nowDate);
  yesterdayDate.setDate(nowDate.getDate() - 1);
  const isYesterday =
    lastSeen.getFullYear() === yesterdayDate.getFullYear() &&
    lastSeen.getMonth() === yesterdayDate.getMonth() &&
    lastSeen.getDate() === yesterdayDate.getDate();

  if (sameDay) {
    const sameDayPrefix: Record<SupportedLang, string> = {
      fr: `En ligne à ${timeStr}`,
      en: `Last seen at ${timeStr}`,
      ar: `آخر ظهور الساعة ${timeStr}`,
      es: `En línea a las ${timeStr}`,
      pt: `Visto às ${timeStr}`,
    };
    return { online: false, text: sameDayPrefix[lang] || `En ligne à ${timeStr}` };
  }

  if (isYesterday) {
    const yesterdayPrefix: Record<SupportedLang, string> = {
      fr: `En ligne hier à ${timeStr}`,
      en: `Last seen yesterday at ${timeStr}`,
      ar: `آخر ظهور أمس ${timeStr}`,
      es: `En línea ayer a las ${timeStr}`,
      pt: `Visto ontem às ${timeStr}`,
    };
    return { online: false, text: yesterdayPrefix[lang] || `En ligne hier à ${timeStr}` };
  }

  const dayStr = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
  }).format(lastSeen);

  const otherDayPrefix: Record<SupportedLang, string> = {
    fr: `En ligne le ${dayStr} à ${timeStr}`,
    en: `Last seen ${dayStr} at ${timeStr}`,
    ar: `آخر ظهور ${dayStr} ${timeStr}`,
    es: `Últ. vez ${dayStr} ${timeStr}`,
    pt: `Visto em ${dayStr} às ${timeStr}`,
  };
  return { online: false, text: otherDayPrefix[lang] || `En ligne le ${dayStr} à ${timeStr}` };
}

export interface MessageReadStatus {
  applicable: boolean;
  isRead: boolean;
  readersCount: number;
  label: string;
}

export function getMessageReadStatus(
  msg: Pick<ChatMessage, 'senderId' | 'deleted' | 'readBy'>,
  currentUid: string,
  lang: SupportedLang = 'fr'
): MessageReadStatus {
  if (msg.senderId !== currentUid || msg.deleted) {
    return { applicable: false, isRead: false, readersCount: 0, label: '' };
  }
  const readers = (msg.readBy || []).filter((id) => id && id !== currentUid);
  const isRead = readers.length > 0;
  const labels = {
    read: { fr: 'Lu', en: 'Read', ar: 'مقروء', es: 'Leído', pt: 'Lida' },
    unread: { fr: 'Non lu', en: 'Unread', ar: 'غير مقروء', es: 'No leído', pt: 'Não lida' },
  };
  return {
    applicable: true,
    isRead,
    readersCount: readers.length,
    label: isRead ? labels.read[lang] || 'Lu' : labels.unread[lang] || 'Non lu',
  };
}
