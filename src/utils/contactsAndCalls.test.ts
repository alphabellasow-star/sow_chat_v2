import test from 'node:test';
import assert from 'node:assert/strict';
import type { CallRecord, UserPublic } from '../types/sowchat';
import {
  getParticipantCallIds,
  partitionContacts,
  shouldShowChatFloatingControls,
  type LocalContact,
} from './contactsAndCalls';

function makeUser(uid: string, fullName: string, publicPhone = '', isSuspended = false): UserPublic {
  return {
    uid,
    fullName,
    username: fullName.toLowerCase().replace(/\s+/g, '_'),
    usernameLower: fullName.toLowerCase().replace(/\s+/g, '_'),
    phoneVisible: Boolean(publicPhone),
    publicPhone,
    isVerified: true,
    isSuspended,
    language: 'fr',
    theme: 'light',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('partitionContacts puts active SowChat users on top and non-SowChat phone contacts below', () => {
  const users = [
    makeUser('me', 'Alpha Bella Sow', '+224620000000'),
    makeUser('u1', 'Mamadou Diallo', '+224 621 11 22 33'),
    makeUser('u2', 'Suspended User', '+224 622 00 00 00', true),
  ];
  const local: LocalContact[] = [
    { id: 'c1', name: 'Mamadou', phone: '+224621112233', isSowChat: true, user: users[1] },
    { id: 'c2', name: 'Mariama', phone: '+224629998877', isSowChat: false },
  ];

  const { sowChatContacts, otherContacts } = partitionContacts(users, local, 'me');
  assert.deepEqual(
    sowChatContacts.map((u) => u.uid),
    ['u1']
  );
  assert.deepEqual(
    otherContacts.map((c) => c.id),
    ['c2']
  );
});

test('shouldShowChatFloatingControls only shows floating AI + plus stack on Chats list', () => {
  assert.equal(shouldShowChatFloatingControls('chats', false), true);
  assert.equal(shouldShowChatFloatingControls('chats', true), false);
  assert.equal(shouldShowChatFloatingControls('admin', false), false);
  assert.equal(shouldShowChatFloatingControls('calls', false), false);
  assert.equal(shouldShowChatFloatingControls('statuses', false), false);
  assert.equal(shouldShowChatFloatingControls('settings', false), false);
});

test('getParticipantCallIds returns call IDs where current user is caller or callee', () => {
  const calls: CallRecord[] = [
    {
      id: 'call1',
      callerId: 'me',
      callerName: 'Alpha',
      calleeIds: ['u1'],
      type: 'audio',
      isGroup: false,
      status: 'ended',
      durationSec: 45,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:01:00.000Z',
    },
    {
      id: 'call2',
      callerId: 'u2',
      callerName: 'Fatou',
      calleeIds: ['me'],
      type: 'video',
      isGroup: false,
      status: 'missed',
      durationSec: 0,
      createdAt: '2026-01-01T11:00:00.000Z',
      updatedAt: '2026-01-01T11:00:00.000Z',
    },
    {
      id: 'call3',
      callerId: 'u2',
      callerName: 'Fatou',
      calleeIds: ['u1'],
      type: 'audio',
      isGroup: false,
      status: 'ended',
      durationSec: 12,
      createdAt: '2026-01-01T12:00:00.000Z',
      updatedAt: '2026-01-01T12:01:00.000Z',
    },
  ];

  assert.deepEqual(getParticipantCallIds(calls, 'me'), ['call1', 'call2']);
});

test('filterActiveConversations excludes empty chats with no sent messages', async () => {
  const { hasConversationMessages, filterActiveConversations } = await import('./contactsAndCalls.ts');
  const emptyConv = {
    id: 'dm_1',
    type: 'direct' as const,
    participantIds: ['me', 'u1'],
    lastMessageText: '',
    createdBy: 'me',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const activeConv = {
    ...emptyConv,
    id: 'dm_2',
    lastMessageText: 'Salut !',
    lastSenderId: 'me',
    lastMessageAt: '2026-01-01T00:05:00.000Z',
  };

  assert.equal(hasConversationMessages(emptyConv), false);
  assert.equal(hasConversationMessages(activeConv), true);
  assert.deepEqual(
    filterActiveConversations([emptyConv, activeConv]).map((c) => c.id),
    ['dm_2']
  );
});

test('partitionPinnedAndArchived places pinned chats first and isolates archived chats', async () => {
  const { partitionPinnedAndArchived, toggleListId } = await import('./contactsAndCalls.ts');
  const base = {
    type: 'direct' as const,
    participantIds: ['me', 'u1'],
    lastMessageText: 'Bonjour',
    createdBy: 'me',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const c1 = { ...base, id: 'c1' };
  const c2 = { ...base, id: 'c2' };
  const c3 = { ...base, id: 'c3' };

  const res = partitionPinnedAndArchived([c1, c2, c3], {
    pinnedIds: ['c3'],
    archivedIds: ['c2'],
    mutedIds: [],
    unreadIds: [],
  });

  assert.deepEqual(
    res.main.map((c) => c.id),
    ['c3', 'c1']
  );
  assert.deepEqual(
    res.archived.map((c) => c.id),
    ['c2']
  );
  assert.deepEqual(toggleListId(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggleListId(['a', 'b'], 'a'), ['b']);
});

