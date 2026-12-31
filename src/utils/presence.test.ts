import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPresenceLabel, getMessageReadStatus, isUserOnline } from './presence.ts';

test('isUserOnline detects active users and rejects offline or stale users', () => {
  const now = new Date('2026-12-29T20:00:00Z').getTime();

  assert.equal(
    isUserOnline({ isOnline: true, lastSeenAt: new Date(now - 20_000) }, now),
    true
  );
  assert.equal(
    isUserOnline({ isOnline: false, lastSeenAt: new Date(now - 5_000) }, now),
    false
  );
  assert.equal(
    isUserOnline({ isOnline: true, lastSeenAt: new Date(now - 120_000) }, now),
    false
  );
  assert.equal(
    isUserOnline({ isOnline: true, presenceHidden: true, lastSeenAt: new Date(now - 5_000) }, now),
    false
  );
});

test('formatPresenceLabel displays En ligne when active and En ligne à HH:MM on exit', () => {
  const now = new Date('2026-12-29T19:58:00').getTime();
  const exitTime = new Date('2026-12-29T19:42:00');
  const yesterdayTime = new Date('2026-12-28T14:15:00');

  const onlineRes = formatPresenceLabel({ isOnline: true, lastSeenAt: new Date(now - 10_000) }, 'fr', now);
  assert.equal(onlineRes.online, true);
  assert.equal(onlineRes.text, 'En ligne');

  const offlineRes = formatPresenceLabel({ isOnline: false, lastSeenAt: exitTime }, 'fr', now);
  assert.equal(offlineRes.online, false);
  assert.match(offlineRes.text, /^En ligne à 19:42$/);

  const yesterdayRes = formatPresenceLabel({ isOnline: false, lastSeenAt: yesterdayTime }, 'fr', now);
  assert.equal(yesterdayRes.online, false);
  assert.match(yesterdayRes.text, /^En ligne hier à 14:15$/);
});

test('getMessageReadStatus distinguishes read vs unread sent messages', () => {
  const unread = getMessageReadStatus(
    { senderId: 'me', deleted: false, readBy: ['me'] },
    'me',
    'fr'
  );
  assert.equal(unread.applicable, true);
  assert.equal(unread.isRead, false);
  assert.equal(unread.label, 'Non lu');

  const read = getMessageReadStatus(
    { senderId: 'me', deleted: false, readBy: ['me', 'friend'] },
    'me',
    'fr'
  );
  assert.equal(read.applicable, true);
  assert.equal(read.isRead, true);
  assert.equal(read.label, 'Lu');

  const incoming = getMessageReadStatus(
    { senderId: 'friend', deleted: false, readBy: ['friend', 'me'] },
    'me',
    'fr'
  );
  assert.equal(incoming.applicable, false);
});
