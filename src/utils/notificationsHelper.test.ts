import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationConfig,
  parseNotificationDeepLink,
  shouldNotifyItem,
} from './notificationsHelper.ts';

test('buildNotificationConfig adds inline reply and conversation URL for messages', () => {
  const cfg = buildNotificationConfig({
    title: 'Mamadou',
    body: 'Salam !',
    conversationId: 'dm_a_b',
    type: 'message',
  });
  assert.equal(cfg.title, 'Mamadou');
  assert.equal(cfg.options.body, 'Salam !');
  assert.equal((cfg.options.data as { url: string }).url, '/?conv=dm_a_b');
  assert.ok(cfg.options.actions?.some((a) => a.action === 'reply' && a.type === 'text'));
});

test('buildNotificationConfig adds accept/decline actions and requireInteraction for calls', () => {
  const cfg = buildNotificationConfig({
    title: 'Fatou',
    body: 'Appel vidéo entrant',
    callId: 'call_123',
    type: 'call',
  });
  assert.equal(cfg.options.requireInteraction, true);
  assert.ok(cfg.options.actions?.some((a) => a.action === 'accept'));
  assert.ok(cfg.options.actions?.some((a) => a.action === 'decline'));
  assert.equal((cfg.options.data as { url: string }).url, '/?call=call_123');
});

test('shouldNotifyItem skips initial snapshot, read items, and already-seen IDs', () => {
  const seen = new Set(['n1']);
  assert.equal(shouldNotifyItem('n2', false, seen, false), false);
  assert.equal(shouldNotifyItem('n1', false, seen, true), false);
  assert.equal(shouldNotifyItem('n2', true, seen, true), false);
  assert.equal(shouldNotifyItem('n2', false, seen, true), true);
});

test('parseNotificationDeepLink extracts conversation, call action, and inline reply', () => {
  const msgLink = parseNotificationDeepLink('?conv=dm_1_2&reply=Bonjour%20ami');
  assert.equal(msgLink.conversationId, 'dm_1_2');
  assert.equal(msgLink.replyText, 'Bonjour ami');
  assert.equal(msgLink.callId, null);

  const callLink = parseNotificationDeepLink('?call=c_9&callAction=accept');
  assert.equal(callLink.callId, 'c_9');
  assert.equal(callLink.callAction, 'accept');
});

test('buildNotificationConfig displays safe sender profile photo and falls back cleanly on unsafe URLs', () => {
  const withPhoto = buildNotificationConfig({
    title: 'Maman',
    body: '🎤 Message vocal',
    conversationId: 'dm_me_mom',
    iconUrl: 'https://example.com/mom.jpg',
    type: 'message',
  });
  assert.equal(withPhoto.options.icon, 'https://example.com/mom.jpg');

  const withUnsafe = buildNotificationConfig({
    title: 'Inconnu',
    body: 'Salut',
    iconUrl: 'javascript:alert(1)',
    type: 'message',
  });
  assert.equal(withUnsafe.options.icon, '/pwa-192x192.png');
});
