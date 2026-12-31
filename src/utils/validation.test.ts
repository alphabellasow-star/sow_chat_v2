import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateUsername,
  validateEmail,
  normalizePhone,
  validateInternationalPhone,
  checkPasswordStrength,
  validateAttachmentFile,
  getSafeMediaUrl,
  formatDuration,
  sortConversationsByRecent,
  isStatusActive,
  projectPublicUser,
  getRateLimitLockoutMs,
  makeDirectConversationId,
  isRtlLanguage,
  validateBirthDate,
  buildInternalHandle,
  MAX_STATUS_VIDEO_SECONDS,
  validateStatusVideoDuration,
  normalizeStatusClipRange,
  isValidHttpsVideoUrl,
} from './validation';
import {
  COUNTRIES,
  detectCountryFromPhone,
  findCountryByCode,
  stripDialCode,
  swapPhoneDialCode,
} from './countries';
import type { Conversation, UserPublic } from '../types/sowchat';

test('validateUsername accepts valid handles and normalizes lowercase', () => {
  const res = validateUsername('@Alpha.Sow_24');
  assert.equal(res.ok, true);
  assert.equal(res.normalized, 'alpha.sow_24');
});

test('validateUsername rejects too short or illegal chars', () => {
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('bad handle!').ok, false);
});

test('validateEmail and international phone helpers', () => {
  assert.equal(validateEmail('alpha@sowchat.app'), true);
  assert.equal(validateEmail('not-an-email'), false);
  assert.equal(normalizePhone('+224', '620 00 11 22'), '+224620001122');
  assert.equal(normalizePhone('+224', '+224 620 00 11 22'), '+224620001122');
  assert.equal(normalizePhone('+224', '00224 620 00 11 22'), '+224620001122');
  assert.equal(validateInternationalPhone('+224620001122'), true);
  assert.equal(validateInternationalPhone('0620001122'), false);
});

test('checkPasswordStrength scores accurately', () => {
  assert.equal(checkPasswordStrength('1234').valid, false);
  const strong = checkPasswordStrength('SowChat!2026');
  assert.equal(strong.valid, true);
  assert.equal(strong.score, 4);
});

test('validateAttachmentFile blocks dangerous executables and supports large 50+ Mo media files up to 80 Mo', () => {
  assert.equal(validateAttachmentFile('malware.exe', 1024).ok, false);
  assert.equal(validateAttachmentFile('payload.sh', 512).ok, false);
  assert.equal(validateAttachmentFile('xss.svg', 512).ok, false);
  assert.equal(validateAttachmentFile('report.pdf', 120_000).ok, true);
  assert.equal(validateAttachmentFile('photo.jpg', 800_000).category, 'image');
  assert.equal(validateAttachmentFile('clip.mp4', 50 * 1024 * 1024).ok, true);
  assert.equal(validateAttachmentFile('huge.pdf', 2 * 1024 * 1024).ok, true);
  assert.equal(validateAttachmentFile('huge.pdf', 90 * 1024 * 1024).error, 'file_too_large');
});

test('getSafeMediaUrl blocks javascript, unsafe data URIs, traversal, and accepts /api/media files', () => {
  assert.equal(getSafeMediaUrl('javascript:alert(1)'), null);
  assert.equal(getSafeMediaUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(getSafeMediaUrl('/api/media/../secret.txt'), null);
  assert.equal(
    getSafeMediaUrl('/api/media/550e8400-e29b-41d4-a716-446655440000.mp4'),
    '/api/media/550e8400-e29b-41d4-a716-446655440000.mp4'
  );
  assert.equal(getSafeMediaUrl('https://sowchat.app/a.png'), 'https://sowchat.app/a.png');
  assert.equal(getSafeMediaUrl('data:audio/webm;base64,AAAA'), 'data:audio/webm;base64,AAAA');
});

test('formatDuration formats mm:ss and h:mm:ss for unlimited voice notes', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(75), '1:15');
  assert.equal(formatDuration(3665), '1:01:05');
});

test('sortConversationsByRecent orders newest first', () => {
  const mk = (id: string, iso: string): Conversation => ({
    id,
    type: 'direct',
    participantIds: ['a', 'b'],
    createdBy: 'a',
    createdAt: iso,
    updatedAt: iso,
    lastMessageAt: iso,
  });
  const sorted = sortConversationsByRecent([
    mk('old', '2026-01-01T10:00:00Z'),
    mk('new', '2026-01-01T12:00:00Z'),
    mk('mid', '2026-01-01T11:00:00Z'),
  ]);
  assert.deepEqual(sorted.map((c) => c.id), ['new', 'mid', 'old']);
});

test('isStatusActive checks 24h expiry', () => {
  const now = Date.parse('2026-05-01T12:00:00Z');
  assert.equal(isStatusActive({ expiresAt: '2026-05-01T13:00:00Z' }, now), true);
  assert.equal(isStatusActive({ expiresAt: '2026-05-01T11:00:00Z' }, now), false);
});

test('projectPublicUser strips hidden phone number', () => {
  const base: UserPublic = {
    uid: 'u1',
    fullName: 'Alpha',
    username: 'alpha',
    usernameLower: 'alpha',
    phoneVisible: false,
    publicPhone: '+224620001122',
    isVerified: false,
    isSuspended: false,
    language: 'fr',
    theme: 'light',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  assert.equal(projectPublicUser(base).publicPhone, undefined);
  assert.equal(projectPublicUser({ ...base, phoneVisible: true }).publicPhone, '+224620001122');
});

test('rate limit lockout, deterministic direct conversation ID, and Arabic RTL', () => {
  assert.equal(getRateLimitLockoutMs(4), 0);
  assert.equal(getRateLimitLockoutMs(5), 15_000);
  assert.equal(getRateLimitLockoutMs(6), 30_000);
  assert.equal(makeDirectConversationId('uidB', 'uidA'), makeDirectConversationId('uidA', 'uidB'));
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('fr'), false);
});

test('validateBirthDate validates format and minimum age', () => {
  assert.equal(validateBirthDate('2000-05-15'), true);
  assert.equal(validateBirthDate('2024-01-01'), false);
  assert.equal(validateBirthDate('1850-01-01'), false);
  assert.equal(validateBirthDate('invalid'), false);
  assert.equal(validateBirthDate('2001-02-30'), false);
});

test('buildInternalHandle generates valid unique lowercase handle without spaces or accents', () => {
  const h = buildInternalHandle('Aminata', 'Diallo Bah', 'AbCdEf12345');
  assert.equal(validateUsername(h).ok, true);
  assert.equal(h, h.toLowerCase());
  const h2 = buildInternalHandle('', '', '99xyz');
  assert.equal(validateUsername(h2).ok, true);
});

test('COUNTRIES contains worldwide dial codes with Guinée first and accurate helpers', () => {
  assert.ok(COUNTRIES.length >= 200);
  assert.equal(COUNTRIES[0].code, 'GN');
  assert.equal(COUNTRIES[0].dial, '+224');
  assert.equal(findCountryByCode('FR')?.dial, '+33');
  assert.equal(findCountryByCode('SN')?.dial, '+221');
  assert.equal(findCountryByCode('CI')?.dial, '+225');
  assert.equal(detectCountryFromPhone('+224623089244')?.code, 'GN');
  assert.equal(detectCountryFromPhone('+12425551234')?.code, 'BS');
  assert.equal(stripDialCode('+224 623 08 92 44', '+224'), '623089244');
  assert.equal(swapPhoneDialCode('+224623089244', '+221', '+224'), '+221623089244');
  assert.equal(swapPhoneDialCode('', '+33'), '+33');
});

test('validateStatusVideoDuration enforces strict 2-minute (120s) maximum', () => {
  assert.equal(MAX_STATUS_VIDEO_SECONDS, 120);
  assert.equal(validateStatusVideoDuration(120).ok, true);
  assert.equal(validateStatusVideoDuration(45.2).ok, true);
  assert.equal(validateStatusVideoDuration(120.1).ok, false);
  assert.equal(validateStatusVideoDuration(120.1).error, 'too_long');
  assert.equal(validateStatusVideoDuration(185).error, 'too_long');
  assert.equal(validateStatusVideoDuration(0).error, 'invalid');
  assert.equal(validateStatusVideoDuration(Number.NaN).error, 'invalid');
});

test('isValidHttpsVideoUrl accepts safe HTTPS video URLs and rejects insecure/malformed inputs', () => {
  assert.equal(isValidHttpsVideoUrl('https://cdn.example.com/status.mp4'), true);
  assert.equal(isValidHttpsVideoUrl('http://cdn.example.com/status.mp4'), false);
  assert.equal(isValidHttpsVideoUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpsVideoUrl('https://user:pass@example.com/v.mp4'), false);
  assert.equal(isValidHttpsVideoUrl('not a url'), false);
});

test('normalizeStatusClipRange extracts up to 2:00 segment from any 30-minute video', () => {
  const seg1 = normalizeStatusClipRange(1800, 600, 120);
  assert.deepEqual(seg1, { clipStartSec: 600, clipEndSec: 720, clipDurationSec: 120 });

  const clampedLen = normalizeStatusClipRange(1800, 600, 300);
  assert.deepEqual(clampedLen, { clipStartSec: 600, clipEndSec: 720, clipDurationSec: 120 });

  const nearEnd = normalizeStatusClipRange(1800, 1750, 120);
  assert.deepEqual(nearEnd, { clipStartSec: 1750, clipEndSec: 1800, clipDurationSec: 50 });

  const shortVid = normalizeStatusClipRange(42, 0, 120);
  assert.deepEqual(shortVid, { clipStartSec: 0, clipEndSec: 42, clipDurationSec: 42 });
});

