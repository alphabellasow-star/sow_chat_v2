import type { Conversation, StatusPost, SupportedLang, UserPublic } from '../types/sowchat';

// Security rules synchronicity constants (match firebase-blueprint.json)
export const MAX_USERNAME_LEN = 32;
export const MIN_USERNAME_LEN = 3;
export const MAX_FULLNAME_LEN = 80;
export const MAX_BIO_LEN = 240;
export const MAX_MESSAGE_LEN = 4000;
export const MAX_GROUP_NAME_LEN = 80;
export const MAX_GROUP_DESC_LEN = 300;
export const MAX_STATUS_TEXT_LEN = 500;
export const MAX_REPORT_DETAILS_LEN = 1000;
export const MAX_INLINE_BYTES = 300 * 1024; // 300 KB fast inline Firestore threshold
export const MAX_UPLOAD_BYTES = 80 * 1024 * 1024; // 80 MB media upload ceiling (status videos, files, unlimited voice)
export const MAX_ATTACHMENT_BYTES = MAX_UPLOAD_BYTES;
export const MAX_MEDIA_PREVIEW_CHARS = 540000;
export const MAX_STATUS_VIDEO_SECONDS = 120; // 2 minutes max for status videos

export const USERNAME_REGEX = /^[a-zA-Z0-9_.]{3,32}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export const DANGEROUS_EXTENSIONS = new Set([
  'exe',
  'bat',
  'cmd',
  'sh',
  'bash',
  'msi',
  'dll',
  'js',
  'mjs',
  'cjs',
  'vbs',
  'ps1',
  'scr',
  'com',
  'apk',
  'jar',
  'php',
  'py',
  'html',
  'htm',
  'svg',
]);

export const ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'mp4',
  'webm',
  'mov',
  'mp3',
  'm4a',
  'aac',
  'opus',
  'ogg',
  'wav',
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'txt',
  'rtf',
]);

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function generateDocId(prefix = 'id'): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  return sanitizeId(`${prefix}_${timePart}_${randomPart}`);
}

export function validateUsername(username: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = username.trim().replace(/^@+/, '');
  if (trimmed.length < MIN_USERNAME_LEN) {
    return { ok: false, normalized: trimmed.toLowerCase(), error: 'username_short' };
  }
  if (trimmed.length > MAX_USERNAME_LEN) {
    return { ok: false, normalized: trimmed.toLowerCase(), error: 'username_long' };
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return { ok: false, normalized: trimmed.toLowerCase(), error: 'username_invalid' };
  }
  return { ok: true, normalized: trimmed.toLowerCase() };
}

export function validateEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function normalizePhone(dialCode: string, localNumber: string): string {
  const dialDigits = dialCode.replace(/\D/g, '');
  const cleanDial = `+${dialDigits}`;
  const compactLocal = localNumber.replace(/[\s\-()]/g, '');
  let cleanLocal = compactLocal.replace(/\D/g, '');
  if (!cleanLocal) return '';
  if (compactLocal.startsWith(cleanDial)) {
    cleanLocal = compactLocal.slice(cleanDial.length).replace(/\D/g, '');
  } else if (compactLocal.startsWith(`00${dialDigits}`)) {
    cleanLocal = compactLocal.slice(2 + dialDigits.length).replace(/\D/g, '');
  }
  if (!cleanLocal) return '';
  return `${cleanDial}${cleanLocal}`;
}

export function validateInternationalPhone(phone: string): boolean {
  const normalized = phone.replace(/[\s\-()]/g, '');
  return /^\+[1-9]\d{6,14}$/.test(normalized);
}

export function validateBirthDate(dateStr: string): boolean {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  const year = parsed.getUTCFullYear();
  const currentYear = new Date().getUTCFullYear();
  return year >= 1900 && year <= currentYear - 13 && parsed.toISOString().slice(0, 10) === trimmed;
}

export function buildInternalHandle(firstName: string, lastName: string, uid: string): string {
  const raw = `${firstName}_${lastName}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const suffix = sanitizeId(uid).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'u1';
  const base = (raw || 'sow').slice(0, 22);
  const candidate = `${base}_${suffix}`;
  return candidate.length >= 3 ? candidate.slice(0, MAX_USERNAME_LEN) : `sow_${suffix}`;
}

export function checkPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  valid: boolean;
} {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return {
    score: Math.min(4, score) as 0 | 1 | 2 | 3 | 4,
    valid: password.length >= 8,
  };
}

export function validateAttachmentFile(
  fileName: string,
  sizeBytes: number
): { ok: boolean; category: 'image' | 'video' | 'file' | 'blocked'; error?: string } {
  const parts = fileName.toLowerCase().split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';

  if (!ext || DANGEROUS_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
    return { ok: false, category: 'blocked', error: 'file_blocked' };
  }
  if (sizeBytes <= 0) {
    return { ok: false, category: 'blocked', error: 'file_empty' };
  }
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
    if (sizeBytes > MAX_UPLOAD_BYTES) {
      return { ok: false, category: 'image', error: 'file_too_large' };
    }
    return { ok: true, category: 'image' };
  }
  if (['mp4', 'webm', 'mov'].includes(ext)) {
    if (sizeBytes > MAX_UPLOAD_BYTES) {
      return { ok: false, category: 'video', error: 'file_too_large' };
    }
    return { ok: true, category: 'video' };
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, category: 'file', error: 'file_too_large' };
  }
  return { ok: true, category: 'file' };
}

export function getSafeMediaUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (
    /^\/api\/media\/[a-f0-9-]+\.[a-z0-9]{2,5}$/i.test(trimmed) ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('data:audio/') ||
    trimmed.startsWith('data:video/') ||
    trimmed.startsWith('data:application/pdf') ||
    trimmed.startsWith('data:application/vnd.') ||
    trimmed.startsWith('data:application/msword') ||
    trimmed.startsWith('data:text/plain') ||
    trimmed.startsWith('data:text/csv') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return null;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function validateStatusVideoDuration(durationSec: number): {
  ok: boolean;
  durationSec: number;
  error?: 'invalid' | 'too_long';
} {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return { ok: false, durationSec: 0, error: 'invalid' };
  }
  const rounded = Math.round(durationSec * 10) / 10;
  if (rounded > MAX_STATUS_VIDEO_SECONDS) {
    return { ok: false, durationSec: rounded, error: 'too_long' };
  }
  return { ok: true, durationSec: rounded };
}

export function normalizeStatusClipRange(
  totalDurationSec: number,
  requestedStartSec: number,
  requestedClipDurationSec = MAX_STATUS_VIDEO_SECONDS
): { clipStartSec: number; clipEndSec: number; clipDurationSec: number } {
  const total = Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : MAX_STATUS_VIDEO_SECONDS;
  const minWindow = Math.min(1, total);
  const maxStart = Math.max(0, total - minWindow);
  const rawStart = Number.isFinite(requestedStartSec) ? requestedStartSec : 0;
  const clipStartSec = Math.round(Math.min(Math.max(0, rawStart), maxStart) * 10) / 10;
  const remaining = Math.max(0.1, total - clipStartSec);
  const maxAllowed = Math.min(MAX_STATUS_VIDEO_SECONDS, remaining);
  const rawLen = Number.isFinite(requestedClipDurationSec) && requestedClipDurationSec > 0
    ? requestedClipDurationSec
    : maxAllowed;
  const clipDurationSec = Math.round(Math.min(Math.max(minWindow, rawLen), maxAllowed) * 10) / 10;
  const clipEndSec = Math.round(Math.min(total, clipStartSec + clipDurationSec) * 10) / 10;
  return {
    clipStartSec,
    clipEndSec,
    clipDurationSec: Math.round((clipEndSec - clipStartSec) * 10) / 10,
  };
}

export function isValidHttpsVideoUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

export function formatMessageTime(value: unknown, lang: SupportedLang = 'fr'): string {
  const date = toDate(value);
  if (!date) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const localeMap: Record<SupportedLang, string> = {
    fr: 'fr-FR',
    en: 'en-US',
    ar: 'ar-SA',
    es: 'es-ES',
    pt: 'pt-PT',
  };

  if (sameDay) {
    return new Intl.DateTimeFormat(localeMap[lang], {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat(localeMap[lang], {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function sortConversationsByRecent(conversations: Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => {
    const tA = toDate(a.lastMessageAt || a.updatedAt || a.createdAt)?.getTime() || 0;
    const tB = toDate(b.lastMessageAt || b.updatedAt || b.createdAt)?.getTime() || 0;
    return tB - tA;
  });
}

export function isStatusActive(status: Pick<StatusPost, 'expiresAt'>, nowMs = Date.now()): boolean {
  const exp = toDate(status.expiresAt);
  if (!exp) return false;
  return exp.getTime() > nowMs;
}

export function projectPublicUser(user: UserPublic): Omit<UserPublic, 'publicPhone'> & { publicPhone?: string } {
  if (user.phoneVisible) {
    return { ...user };
  }
  const { publicPhone: _hidden, ...rest } = user;
  void _hidden;
  return rest;
}

export function getRateLimitLockoutMs(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  const exponent = Math.min(failedAttempts - 5, 4);
  return 15_000 * Math.pow(2, exponent); // 15s, 30s, 60s, 120s, 240s
}

export function makeDirectConversationId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return sanitizeId(`dm_${sorted[0].slice(0, 24)}_${sorted[1].slice(0, 24)}`);
}

export function isRtlLanguage(lang: SupportedLang): boolean {
  return lang === 'ar';
}
