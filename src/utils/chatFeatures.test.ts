import test from 'node:test';
import assert from 'node:assert/strict';
import type { Conversation, UserPublic } from '../types/sowchat.ts';
import {
  countUnreadConversations,
  extractMentionQuery,
  findMentionedUsers,
  insertMentionAtCursor,
  isConversationUnread,
  splitTextByMentions,
  toggleReactionMap,
} from './chatFeatures.ts';

const sampleUsers: UserPublic[] = [
  {
    uid: 'u1',
    fullName: 'Mamadou Diallo',
    firstName: 'Mamadou',
    lastName: 'Diallo',
    username: 'mamadou.d',
    usernameLower: 'mamadou.d',
    phoneVisible: false,
    isVerified: false,
    isSuspended: false,
    language: 'fr',
    theme: 'light',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
  {
    uid: 'u2',
    fullName: 'Fatoumata Bah',
    firstName: 'Fatoumata',
    lastName: 'Bah',
    username: 'fatou_b',
    usernameLower: 'fatou_b',
    phoneVisible: false,
    isVerified: false,
    isSuspended: false,
    language: 'fr',
    theme: 'light',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  },
];

test('toggleReactionMap adds, toggles off, and cleans empty emoji entries', () => {
  const step1 = toggleReactionMap(undefined, '❤️', 'u1');
  assert.deepEqual(step1, { '❤️': ['u1'] });

  const step2 = toggleReactionMap(step1, '❤️', 'u2');
  assert.deepEqual(step2, { '❤️': ['u1', 'u2'] });

  const step3 = toggleReactionMap(step2, '❤️', 'u1');
  assert.deepEqual(step3, { '❤️': ['u2'] });

  const step4 = toggleReactionMap(step3, '❤️', 'u2');
  assert.deepEqual(step4, {});
});

test('extractMentionQuery and insertMentionAtCursor handle @ autocomplete cleanly', () => {
  const match = extractMentionQuery('Bonjour @mam', 12);
  assert.ok(match);
  assert.equal(match?.query, 'mam');
  assert.equal(match?.startIndex, 8);

  const inserted = insertMentionAtCursor('Bonjour @mam', match!, 'Mamadou Diallo');
  assert.equal(inserted.nextText, 'Bonjour @Mamadou Diallo ');
  assert.equal(inserted.nextCursor, 'Bonjour @Mamadou Diallo '.length);

  // Ignores email addresses (no whitespace before @)
  assert.equal(extractMentionQuery('test@gmail.com', 10), null);
});

test('findMentionedUsers and splitTextByMentions detect participants accurately', () => {
  const text = 'Salut @Mamadou Diallo, tu confirmes avec @fatou_b ?';
  const mentioned = findMentionedUsers(text, sampleUsers);
  assert.deepEqual(
    mentioned.map((u) => u.uid),
    ['u1', 'u2']
  );

  const segments = splitTextByMentions(text, sampleUsers);
  const mentionSegments = segments.filter((s) => s.isMention).map((s) => s.text);
  assert.deepEqual(mentionSegments, ['@Mamadou Diallo', '@fatou_b']);
});

test('isConversationUnread and countUnreadConversations reflect unreadBy and manual marks', () => {
  const convUnread: Conversation = {
    id: 'c1',
    type: 'direct',
    participantIds: ['me', 'u1'],
    lastMessageText: 'Salut !',
    lastSenderId: 'u1',
    unreadBy: ['me'],
    createdBy: 'u1',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
  const convOwnSent: Conversation = {
    id: 'c2',
    type: 'direct',
    participantIds: ['me', 'u2'],
    lastMessageText: 'Ok',
    lastSenderId: 'me',
    unreadBy: ['u2'],
    createdBy: 'me',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };
  const convReadManual: Conversation = {
    id: 'c3',
    type: 'direct',
    participantIds: ['me', 'u3'],
    lastMessageText: 'Merci',
    lastSenderId: 'u3',
    unreadBy: [],
    createdBy: 'u3',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  assert.equal(isConversationUnread(convUnread, 'me', []), true);
  assert.equal(isConversationUnread(convOwnSent, 'me', []), false);
  assert.equal(isConversationUnread(convReadManual, 'me', ['c3']), true);
  assert.equal(countUnreadConversations([convUnread, convOwnSent, convReadManual], 'me', ['c3']), 2);
});
